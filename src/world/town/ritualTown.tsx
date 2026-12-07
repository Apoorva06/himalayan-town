/**
 * The wishing ritual, end to end in the town (approved; stabilisation round, 8 Dec 2026). The guide (quick travel's
 * ritualFlow: Go-to "Make a wish · मन्नत माँगें") drives the steps; this adapter makes the world answer them:
 *   spring: the visitor stands at the reflection spot (the stream's own reflections), the guide waits there;
 *   write: the guide's ribbon card (private by default, opt-in anonymous share → moderation 'pending');
 *   carry: the ribbon, with the wish written on it, hangs from the visitor's right hand;
 *   tree: a glowing "tie here" ring at the cherry's tie ring; tie: the ribbon is knotted to the nearest free low bough
 *         (WishingTree.tieHere), the light-flower drifts up and blooms (4.5 s) in a close-up, then the camera eases back.
 * Wishes are kept in this browser (localStorage, read at start-up and wrapped in try/catch; no name, no server yet). The
 * board shows approved shared wishes first, then the seeded samples. closing.glow on the town bus makes every light-flower
 * and the Christmas fir glow together (a dev trigger in the Venue life panel; the scheduled event comes with events).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { create } from 'zustand';
import { makeEventId, townBus } from '../../events/bus';
import { boardWishes, BLOOM_SECONDS, DRIFT_SECONDS, makeWish, moderate, type Vec3, type Wish } from '../../ritual/logic';
import { createRibbonMesh, drawRibbon, loadHandwriting } from '../../ritual/ribbon';
import { wishUniforms } from '../../ritual/wishes';
import { groundHeight } from '../../physics/ground';
import { player } from '../../player/input';
import { setShot, clearShot } from '../../player/cameraShot';
import { requestStop } from '../../nav/walkHelp';
import { setRitualAdapter } from '../travel/controller';
import type { RitualAdapter, WishDraft } from '../travel/ritualFlow';
import { squareTrees } from '../landmarks/squareTrees';

/* ---------- the wishes kept in this browser ---------- */

export interface KeptWish extends Wish { at: number }
const KEY = 'town.wishes.v1';
function readKept(): KeptWish[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as KeptWish[]) : [];
    return Array.isArray(list) ? list.filter((w) => w && typeof w.text === 'string') : [];
  } catch { return []; }
}
function writeKept(list: KeptWish[]): void { try { window.localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private window: this visit only */ } }

export const useWishes = create<{ kept: KeptWish[] }>(() => ({ kept: typeof window === 'undefined' ? [] : readKept() }));
export function keepWish(w: Wish): void {
  const kept = [...useWishes.getState().kept, { ...w, at: Date.now() }];
  useWishes.setState({ kept }); writeKept(kept);
}
/** Dev moderation (the Venue life panel): approve every pending shared wish. */
export function approvePending(): number {
  let n = 0;
  const kept = useWishes.getState().kept.map((w) => (w.share && w.moderation === 'pending' ? (n++, { ...moderate(w, true), at: w.at }) : w));
  useWishes.setState({ kept }); writeKept(kept);
  return n;
}
/** The board's lines: approved shared wishes (newest first), then the seeded EN/HI samples. */
export const boardLines = (kept: KeptWish[]) => boardWishes(kept);
/** The closing ceremony (dev trigger now; the events system schedules it later). */
export function startClosingCeremony(on = true): void {
  townBus.emit('closing.glow', { eventId: makeEventId('ritual', Date.now()), origin: 'local', data: { at: 0, active: on } });
}

/* ---------- what the world shows during the ritual ---------- */

const shown = { carrying: null as WishDraft | null, tieHere: null as Vec3 | null };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
export const ritualView = shown;

const wait = (s: number) => new Promise<void>((r) => window.setTimeout(r, s * 1000));

export const TOWN_RITUAL: RitualAdapter = {
  onCarry(wish) { shown.carrying = wish; changed(); },
  onArriveTree() {
    const tree = squareTrees.wishing;
    const ring = tree?.anchors().find((a) => a.id === 'wishing_tree.tie_ring');
    shown.tieHere = ring ? (ring.position as Vec3) : null;
    requestStop(); // arrived: a continuous walk ends at the tree
    changed();
  },
  async tie(wish) {
    requestStop();
    const tree = squareTrees.wishing;
    shown.carrying = null; shown.tieHere = null; changed();
    keepWish(makeWish(wish.text, wish.shared));
    if (!tree) { await wait(DRIFT_SECONDS + BLOOM_SECONDS); return; }
    const gy = groundHeight(player.x, player.z);
    const at = tree.tieHere([player.x, gy + 1.3, player.z], wish.text);
    // the close-up: from beside the visitor, looking at the ribbon, then following the light-flower up as it opens
    const from = new THREE.Vector3(...at.ribbon), to = new THREE.Vector3(...at.flower);
    const side = new THREE.Vector3(player.x - to.x, 0, player.z - to.z).normalize();
    const t0 = performance.now();
    setShot((pos, look) => {
      const age = (performance.now() - t0) / 1000, k = Math.min(1, age / DRIFT_SECONDS), e = k * k * (3 - 2 * k);
      look.copy(from).lerp(to, e);
      pos.copy(look).addScaledVector(side, 2.0 - 0.4 * e).setY(look.y + 0.25);
    });
    await wait(DRIFT_SECONDS + BLOOM_SECONDS);
    clearShot(); // eased back to the follow camera
  },
  cancel() { shown.carrying = null; shown.tieHere = null; clearShot(); changed(); },
};

/** Plug the town's ritual into the guide (once, while the town is mounted). */
export function useTownRitual(): void {
  useEffect(() => { setRitualAdapter(TOWN_RITUAL); void loadHandwriting(); return () => setRitualAdapter(null); }, []);
}

/** The ribbon in the visitor's right hand (while carrying) and the glowing "tie here" ring at the cherry. */
export function RitualProps() {
  useTownRitual();
  const hand = useRef<THREE.Group>(null), ring = useRef<THREE.Mesh>(null);
  const ribbon = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; // sized before the texture exists (see Board)
    const r = createRibbonMesh(c);
    return { c, ...r };
  }, []);
  useEffect(() => {
    const draw = () => {
      const w = shown.carrying;
      if (w) { drawRibbon(ribbon.c, w.text); ribbon.texture.needsUpdate = true; }
    };
    listeners.add(draw); draw();
    return () => { listeners.delete(draw); ribbon.texture.dispose(); ribbon.mesh.geometry.dispose(); (ribbon.mesh.material as THREE.Material).dispose(); };
  }, [ribbon]);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd38a', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }), []);
  useFrame((st) => {
    const h = hand.current, g = ring.current;
    if (h) {
      h.visible = !!shown.carrying;
      if (h.visible) {
        const y = groundHeight(player.x, player.z), c = Math.cos(player.heading), s = Math.sin(player.heading);
        // right hand: local (-0.3, 1.0, 0.12) turned with the visitor; the cloth sways a little as they walk
        h.position.set(player.x - 0.3 * c + 0.12 * s, y + 1.0, player.z + 0.3 * s + 0.12 * c);
        h.rotation.set(Math.sin(st.clock.elapsedTime * 3) * 0.08, player.heading, 0);
      }
    }
    if (g) {
      g.visible = !!shown.tieHere;
      if (shown.tieHere) {
        g.position.set(shown.tieHere[0], shown.tieHere[1] + 1.25, shown.tieHere[2]);
        const p = 0.5 + 0.5 * Math.sin(st.clock.elapsedTime * 2.2); // a slow breath, never a blink
        ringMat.opacity = 0.35 + 0.35 * p; g.scale.setScalar(1 + 0.08 * p);
      }
    }
  });
  return (
    <>
      <group ref={hand} visible={false}><primitive object={ribbon.mesh} /></group>
      <mesh ref={ring} visible={false} rotation-x={-Math.PI / 2} material={ringMat} renderOrder={3}><ringGeometry args={[0.32, 0.42, 40]} /></mesh>
    </>
  );
}

// test only: the e2e check reads and drives these
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('test')) {
  Object.assign(window, { __ritualTown: { view: shown, wishes: () => useWishes.getState().kept, approvePending, ceremony: startClosingCeremony, board: () => boardLines(useWishes.getState().kept), ceremonyStart: () => wishUniforms.uCeremony.value } });
}
