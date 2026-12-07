/**
 * Quick travel and the guided ritual, wired to the town (the only impure part of src/world/travel).
 * Per-frame work (the mist, the glide) runs in requestAnimationFrame and writes to the DOM and the shared `player`
 * object directly; React only sees the panel state (open, busy, discovered places, ritual step).
 */
import { create } from 'zustand';
import config from '../config/travel.json';
import { useTown } from '../town/store';
import { player } from '../../player/input';
import { blocked } from '../../physics/collision';
import { groundHeight } from '../../physics/ground';
import { cancelWalk } from '../../nav/walkHelp';
import { activeGround } from '../town/ground';
import { useSettings } from '../../app/settings/store';
import { placeArrival, resolveArrival, type Destination, type Frame, type TravelWorld, type Arrival } from './anchors';
import { lerpAngle, lineClear, planTransition, sampleTransition, type TransitionTiming } from './transition';
import { loadDiscovered, newlyDiscovered, saveDiscovered, type HiddenPlace } from './discovery';
import { travelEvents } from './bus';
import { RITUAL_START, ritualStep, STUB_ADAPTER, type RitualAdapter, type RitualEvent, type RitualState, type WishDraft } from './ritualFlow';

export const DESTINATIONS = config.destinations as unknown as Destination[];
export const RITUAL = config.ritual;
export const ACTIVITY = config.activityStatus as { demo: boolean; live: Record<string, { en: string; hi: string }> };
const TIMING = config.transition as TransitionTiming;

/* ---------- the world the anchors resolve against ---------- */

const landmarks: Record<string, Frame> = {};
/**
 * Hook for landmark components: tell quick travel where a landmark stands (rotationY in degrees). The wishing tree
 * registers 'wishing_tree' (its trunk base and facing); the stream registers 'spring' (the still pool's centre, local
 * +z towards the reflection spot). Until then travel.json's fallback frames are used.
 */
export function registerTravelLandmark(id: string, frame: Frame | null): void {
  if (frame) landmarks[id] = frame; else delete landmarks[id];
}

/** Places from the ground shown now (the suggested layout or the current one), so arrivals follow the live layout. */
function placesNow(): Record<string, Frame> {
  const g = activeGround();
  return {
    'Christmas tree': { x: g.square.tree[0], z: g.square.tree[1], rotationY: 0 },
    ...Object.fromEntries(g.areas.map((a) => [a.name, { x: a.centre[0], z: a.centre[1], rotationY: 0 }])),
  };
}

/**
 * The wishing tree's arrival anchor, `wishing_tree.arrival`: the spot a visitor stands on, facing along its local +z
 * (towards the tree). The tree component (worktree-xmas-tree) registers it; until then it is derived from the ground's
 * wishingTree slot (just outside its ring, on the main stage's side, facing the trunk), else travel.json's fallback.
 */
function wishingArrival(buildings: Record<string, Frame>): Frame | null {
  const t = activeGround().wishingTree;
  if (!t) return null;
  const stage = buildings.main_stage, sx = stage ? stage.x - t.slot.x : 0, sz = stage ? stage.z - t.slot.z : 1, l = Math.hypot(sx, sz) || 1;
  const r = t.ring.r + 1.2, x = t.slot.x + (sx / l) * r, z = t.slot.z + (sz / l) * r;
  return { x, z, rotationY: (Math.atan2(t.slot.x - x, t.slot.z - z) * 180) / Math.PI };
}

export function travelWorld(): TravelWorld {
  const buildings: Record<string, Frame> = {};
  for (const b of useTown.getState().buildings) buildings[b.id] = { x: b.x, z: b.z, rotationY: b.rotationY, footprint: b.footprint };
  const marks = { ...landmarks };
  if (!marks['wishing_tree.arrival']) { const w = wishingArrival(buildings); if (w) marks['wishing_tree.arrival'] = w; }
  return { buildings, places: placesNow(), landmarks: marks };
}

/**
 * Arrival check: the shared collision (the town's collision grid through physics/collision) plus the shared ground-height
 * hook: a spot on a ledge or a step (more than 0.35 m height change within 0.4 m), or one boxed in (fewer than 3 of 8
 * directions free at 0.6 m), is not an arrival spot.
 */
export function arrivalBlocked(x: number, z: number): boolean {
  if (blocked(x, z)) return true;
  const hs = [groundHeight(x, z), groundHeight(x + 0.4, z), groundHeight(x - 0.4, z), groundHeight(x, z + 0.4), groundHeight(x, z - 0.4)];
  if (Math.max(...hs) - Math.min(...hs) > 0.35) return true;
  // not a stuck spot: the visitor must be able to step away in at least 3 of 8 directions (0.6 m)
  let free = 0;
  for (let k = 0; k < 8 && free < 3; k++) { const a = (k * Math.PI) / 4; if (!blocked(x + Math.sin(a) * 0.6, z + Math.cos(a) * 0.6)) free++; }
  return free < 3;
}

export const destinationById = (id: string) => DESTINATIONS.find((d) => d.id === id);

/** Where a destination's visitor arrives, nudged onto a free spot (null: unknown or nowhere free). */
export function arrivalFor(id: string): Arrival | null {
  const d = destinationById(id);
  const a = d && resolveArrival(d, travelWorld());
  return a ? placeArrival(a, arrivalBlocked) : null;
}

/* ---------- panel state ---------- */

interface TravelState {
  open: boolean;
  busy: string | null;
  discovered: Set<string>;
  ritual: RitualState;
  /** destination activity ids with something on now (demo data until events are wired) */
  live: Record<string, { en: string; hi: string }>;
  setOpen: (open: boolean) => void;
}

export const useTravel = create<TravelState>((set) => ({
  open: false,
  busy: null,
  discovered: loadDiscovered(),
  ritual: RITUAL_START,
  live: { ...ACTIVITY.live },
  setOpen: (open) => set({ open }),
}));

/** Hook for live events later: mark a destination's activity as on (or off with null). */
export function setActivity(activity: string, label: { en: string; hi: string } | null): void {
  const live = { ...useTravel.getState().live };
  if (label) live[activity] = label; else delete live[activity];
  useTravel.setState({ live });
}

/* ---------- the transition ---------- */

let mist: { el: HTMLElement; caption: HTMLElement | null } | null = null;
/** The mist overlay registers itself here (TravelMist). */
export function setMistElement(el: HTMLElement | null, caption: HTMLElement | null = null): void { mist = el ? { el, caption } : null; }

let seq = 0;
const who = 'me'; // the local visitor; the multiplayer layer will put the session id here

/**
 * Travels the visitor to a destination: a soft fade (or a short glide), the avatar set down on a free spot facing the
 * place, and travel.depart / travel.arrive on the event bus. Resolves with the arrival (null if it could not go).
 */
export function travelTo(id: string): Promise<Arrival | null> {
  const s = useTravel.getState();
  const dest = destinationById(id);
  if (s.busy || !dest) return Promise.resolve(null);
  const arrival = arrivalFor(id);
  if (!arrival) return Promise.resolve(null);
  const from = { x: player.x, z: player.z, heading: player.heading };
  const dist = Math.hypot(arrival.x - from.x, arrival.z - from.z);
  const plan = planTransition(dist, useSettings.getState().reducedMotion, lineClear(from.x, from.z, arrival.x, arrival.z, blocked), TIMING);
  const travelId = `${who}-${Date.now().toString(36)}-${++seq}`;
  // travel needs the walking visitor: from the tour, enter the town first (the App's own button)
  const enter = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Enter the town');
  enter?.click();
  cancelWalk();   // a click-to-walk route in progress ends here
  useTravel.setState({ busy: id, open: false });
  travelEvents.emit('travel.depart', { id: `${travelId}:depart`, travelId, who, to: id, from: { x: from.x, z: from.z }, at: Date.now() });
  if (mist?.caption) mist.caption.textContent = `${dest.en} · ${dest.hi}`;
  const start = performance.now();
  return new Promise((resolve) => {
    let moved = false;
    const frame = () => {
      const t = sampleTransition(plan, performance.now() - start);
      if (mist) mist.el.style.opacity = String(t.mist);
      if (plan.kind === 'glide') {
        player.x = from.x + (arrival.x - from.x) * t.move;
        player.z = from.z + (arrival.z - from.z) * t.move;
        player.heading = lerpAngle(from.heading, arrival.heading, t.move);
      } else if (t.move >= 1 && !moved) {
        moved = true;
        player.x = arrival.x; player.z = arrival.z; player.heading = arrival.heading;
      }
      if (!t.done) { requestAnimationFrame(frame); return; }
      player.x = arrival.x; player.z = arrival.z; player.heading = arrival.heading;
      if (mist) mist.el.style.opacity = '0';
      cancelWalk();   // and nothing walks on by itself after arriving
      useTravel.setState({ busy: null });
      travelEvents.emit('travel.arrive', { id: `${travelId}:arrive`, travelId, who, to: id, x: arrival.x, z: arrival.z, heading: arrival.heading, at: Date.now() });
      resolve(arrival);
    };
    requestAnimationFrame(frame);
  });
}

/* ---------- hidden places ---------- */

function hiddenPlaces(): HiddenPlace[] {
  const out: HiddenPlace[] = [];
  for (const d of DESTINATIONS) {
    if (!d.hidden) continue;
    const a = resolveArrival(d, travelWorld());
    if (a) out.push({ id: d.id, x: a.lookX, z: a.lookZ, r: d.discoverRadius ?? 4 });
  }
  return out;
}

/* ---------- the guided ritual ---------- */

let adapter: RitualAdapter = STUB_ADAPTER;
/** Hook for the real ritual: plug it in (null = back to the stub). */
export function setRitualAdapter(next: RitualAdapter | null): void { adapter = next ?? STUB_ADAPTER; }
let reflectTimer = 0;

function dispatch(e: RitualEvent): void {
  const before = useTravel.getState().ritual;
  const after = ritualStep(before, e);
  if (after === before) return;
  useTravel.setState({ ritual: after });
  if (after.step === before.step) return;
  // side effects of entering a step
  if (after.step === 'reflecting' && before.step === 'toSpring') {
    const own = adapter.onArriveSpring?.();
    window.clearTimeout(reflectTimer);
    if (!own) reflectTimer = window.setTimeout(() => dispatch({ type: 'REFLECTED' }), RITUAL.reflectSeconds * 1000);
  }
  if (after.step === 'writing' && adapter.openWishCard) {
    adapter.openWishCard().then((w) => dispatch(w ? { type: 'WISH_WRITTEN', wish: w } : { type: 'WISH_CANCELLED' }));
  }
  if (after.step === 'carrying' && before.step === 'writing') adapter.onCarry?.(after.wish!);
  if (after.step === 'atTree') adapter.onArriveTree?.(after.wish!, [player.x, 0, player.z]);
  if (after.step === 'tying') {
    const done = adapter.tie ? adapter.tie(after.wish!) : new Promise<void>((r) => window.setTimeout(r, RITUAL.bloomSeconds * 1000));
    done.then(() => dispatch({ type: 'BLOOMED' }));
  }
  if (after.step === 'idle') { window.clearTimeout(reflectTimer); adapter.cancel?.(); }
}

/** The guide's controller (what the buttons call; the real ritual may call dispatch too). */
export const ritualFlow = {
  /** "Make a wish": begin, and go to the spring's reflection spot (the spring counts as discovered for this flow). */
  start(): void {
    dispatch({ type: 'START' });
    adapter.start?.();
  },
  goToSpring: () => travelTo(RITUAL.spring).then((a) => { if (a) dispatch({ type: 'ARRIVE_SPRING' }); }),
  goToTree: () => travelTo(RITUAL.tree).then((a) => { if (a) dispatch({ type: 'ARRIVE_TREE' }); }),
  onArriveSpring: () => dispatch({ type: 'ARRIVE_SPRING' }),
  onArriveTree: () => dispatch({ type: 'ARRIVE_TREE' }),
  write: (wish: WishDraft) => dispatch({ type: 'WISH_WRITTEN', wish }),
  tie: () => dispatch({ type: 'TIE' }),
  cancel: () => dispatch({ type: 'CANCEL' }),
  dispatch,
};

/* ---------- the watcher (4 Hz): discoveries on foot, ritual steps on foot, the wish hint ---------- */

let prev: { x: number; z: number } | null = null;
/** One watcher tick; returns whether the visitor is near the wishing tree (for the "Make a wish" hint). */
export function watchTick(): boolean {
  const cur = { x: player.x, z: player.z };
  const s = useTravel.getState();
  if (!s.busy) {
    const found = newlyDiscovered(prev, cur, hiddenPlaces(), s.discovered);
    if (found.length) {
      const discovered = new Set([...s.discovered, ...found]);
      saveDiscovered(discovered);
      useTravel.setState({ discovered });
    }
    prev = cur;
  } else prev = null; // a travel is not a walk
  const near = (id: string, r: number) => { const d = destinationById(id); const a = d && resolveArrival(d, travelWorld()); return !!a && Math.hypot(cur.x - a.x, cur.z - a.z) <= r; };
  const step = s.ritual.step;
  if (!s.busy && step === 'toSpring' && near(RITUAL.spring, RITUAL.arriveRadius)) dispatch({ type: 'ARRIVE_SPRING' });
  if (!s.busy && step === 'carrying' && near(RITUAL.tree, RITUAL.arriveRadius)) dispatch({ type: 'ARRIVE_TREE' });
  if (!s.busy && step === 'atTree' && !near(RITUAL.tree, RITUAL.arriveRadius * 2)) dispatch({ type: 'LEAVE_TREE' });
  return near(RITUAL.tree, RITUAL.hintRadius);
}

// dev server only: hooks for the review screenshots and checks (window.__travel)
if (import.meta.env.DEV) {
  (window as unknown as { __travel: unknown }).__travel = { travelTo, arrivalFor, arrivalBlocked, ritualFlow, useTravel, player, blocked, DESTINATIONS, registerTravelLandmark };
}
