import { describe, expect, it } from 'vitest';
import config from '../../src/world/config/travel.json';
import buildings from '../../src/world/config/townBuildings.json';
import { findFreeSpot, frameToWorld, headingTo, placeArrival, resolveArrival, type Destination, type TravelWorld } from '../../src/world/travel/anchors';
import { lineClear, planTransition, sampleTransition, type TransitionTiming } from '../../src/world/travel/transition';
import { newlyDiscovered, parseDiscovered, visibleDestinations, loadDiscovered, saveDiscovered, DISCOVERED_KEY } from '../../src/world/travel/discovery';
import { createEventBus, moveAllowed } from '../../src/world/travel/bus';
import { guideIndex, RITUAL_START, ritualStep, type RitualEvent, type RitualState } from '../../src/world/travel/ritualFlow';

const DESTS = config.destinations as unknown as Destination[];
const T = config.transition as TransitionTiming;
const world = (over: Partial<TravelWorld> = {}): TravelWorld => ({ buildings: {}, places: {}, landmarks: {}, ...over });
const close = (a: number, b: number, e = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(e);

describe('travel: destination resolution', () => {
  const cabin = { x: 10, z: 20, rotationY: 0, footprint: { w: 6, d: 8 } };
  const dest: Destination = { id: 'c', en: 'C', hi: 'स', icon: 'card', anchor: { frame: 'building:cabin', front: 2 } };

  it('stands in front of an unrotated building, facing it', () => {
    const a = resolveArrival(dest, world({ buildings: { cabin } }))!;
    close(a.x, 10); close(a.z, 26); // centre + d/2 + 2 along +z
    close(a.heading, Math.PI); // facing -z, back at the building
  });

  it('follows the building when it is moved and turned', () => {
    const turned = { ...cabin, x: -5, z: 3, rotationY: 90 };
    const a = resolveArrival(dest, world({ buildings: { cabin: turned } }))!;
    close(a.x, -5 + 6); close(a.z, 3); // local +z → world +x at 90°
    close(a.heading, -Math.PI / 2); // facing -x
    const r = 37 * Math.PI / 180, b = resolveArrival(dest, world({ buildings: { cabin: { ...cabin, rotationY: 37 } } }))!;
    close(b.x, 10 + 6 * Math.sin(r)); close(b.z, 20 + 6 * Math.cos(r));
  });

  it('stand/look offsets are local to the frame (explorers bridge style)', () => {
    const ic = { x: 25, z: -22, rotationY: -90, footprint: { w: 9, d: 12 } };
    const d = DESTS.find((x) => x.id === 'explorers_bridge')!;
    const a = resolveArrival(d, world({ buildings: { international_cafe: ic } }))!;
    close(a.x, 32.4, 1e-6); close(a.z, -28.6, 1e-6); close(a.lookX, 35.6, 1e-6);
  });

  it('places: first matching alternative name, else the fallback frame', () => {
    const d = DESTS.find((x) => x.id === 'whispering_garden')!;
    const viaOld = resolveArrival(d, world({ places: { 'Harsingar garden': { x: -7, z: -26, rotationY: 0 } } }))!;
    close(viaOld.lookX, -7); close(viaOld.z, -21);
    const viaFallback = resolveArrival(d, world())!;
    close(viaFallback.lookX, -1.65);
  });

  it('the wishing tree uses the `wishing_tree.arrival` anchor, else the fallback beside the main stage', () => {
    const d = DESTS.find((x) => x.id === 'wishing_tree')!;
    expect(d.anchor.frame).toBe('landmark:wishing_tree.arrival');
    expect(resolveArrival(d, world())).toBeNull(); // no stage, no landmark
    const stage = { x: 13, z: -3, rotationY: -84.6, footprint: { w: 8, d: 5 } };
    const fb = resolveArrival(d, world({ buildings: { main_stage: stage } }))!;
    const spot = frameToWorld(stage, 6.5, 3.5);
    close(fb.x, spot.x); close(fb.z, spot.z); // beside the stage, follows it
    // the registered anchor is the standing spot itself, facing along its local +z (towards the tree)
    const reg = resolveArrival(d, world({ landmarks: { 'wishing_tree.arrival': { x: 2, z: 1, rotationY: 90 } } }))!;
    close(reg.x, 2); close(reg.z, 1); close(reg.lookX, 5); close(reg.lookZ, 1);
  });

  it('every configured building destination resolves against townBuildings.json', () => {
    const b = Object.fromEntries(buildings.buildings.map((x) => [x.id, { x: x.x, z: x.z, rotationY: x.rotationY, footprint: x.footprint }]));
    for (const d of DESTS) expect(resolveArrival(d, world({ buildings: b })), d.id).not.toBeNull();
  });

  it('unknown frame without fallback = null', () => {
    expect(resolveArrival({ anchor: { frame: 'building:nope', front: 1 } }, world())).toBeNull();
  });

  it('headingTo matches the player convention (move = sin h, cos h)', () => {
    const h = headingTo(0, 0, 3, 4);
    close(Math.sin(h) * 5, 3); close(Math.cos(h) * 5, 4);
  });
});

describe('travel: free-spot search', () => {
  const wall = (x: number, z: number) => x > -1 && x < 1 && z > -1 && z < 1; // a 2 m block round the origin
  it('keeps a free point as is', () => expect(findFreeSpot(5, 5, wall)).toEqual({ x: 5, z: 5 }));
  it('nudges a blocked point to the nearest free spot', () => {
    const p = findFreeSpot(0.2, 0, wall)!;
    expect(wall(p.x, p.z)).toBe(false);
    expect(Math.hypot(p.x - 0.2, p.z)).toBeLessThanOrEqual(1.6);
  });
  it('prefers the side towards the look target', () => {
    const p = findFreeSpot(0, 0, wall, { lookX: 0, lookZ: 10 })!;
    expect(p.z).toBeGreaterThan(0.9);
  });
  it('gives up (null) when everything near is blocked', () => expect(findFreeSpot(0, 0, () => true, { maxR: 2 })).toBeNull());
  it('placeArrival re-faces the look point after a nudge', () => {
    const a = placeArrival({ x: 0, z: 0, lookX: 0, lookZ: 10, heading: 0 }, wall)!;
    close(a.heading, headingTo(a.x, a.z, 0, 10));
  });
});

describe('travel: hidden places', () => {
  const places = [{ id: 'spring', x: 0, z: 0, r: 5 }];
  it('a walking step into the radius discovers it', () => expect(newlyDiscovered({ x: 7, z: 0 }, { x: 4.5, z: 0 }, places, new Set())).toEqual(['spring']));
  it('a travel jump does not', () => expect(newlyDiscovered({ x: 40, z: 0 }, { x: 1, z: 0 }, places, new Set())).toEqual([]));
  it('no previous sample (just arrived) does not', () => expect(newlyDiscovered(null, { x: 1, z: 0 }, places, new Set())).toEqual([]));
  it('already inside does not re-trigger; known stays known', () => {
    expect(newlyDiscovered({ x: 1, z: 0 }, { x: 2, z: 0 }, places, new Set())).toEqual([]);
    expect(newlyDiscovered({ x: 7, z: 0 }, { x: 4, z: 0 }, places, new Set(['spring']))).toEqual([]);
  });
  it('hidden destinations are listed only once discovered', () => {
    const ids = (k: Set<string>) => visibleDestinations(DESTS, k).map((d) => d.id);
    expect(ids(new Set())).not.toContain('secret_spring');
    expect(ids(new Set())).toHaveLength(14);
    expect(ids(new Set(['secret_spring']))).toContain('secret_spring');
  });
  it('storage: round trip, malformed data, failing storage', () => {
    const mem: Record<string, string> = {};
    saveDiscovered(new Set(['a', 'b']), { setItem: (k, v) => { mem[k] = v; } });
    expect([...loadDiscovered({ getItem: (k) => mem[k] ?? null })]).toEqual(['a', 'b']);
    expect(mem[DISCOVERED_KEY]).toBeDefined();
    expect(parseDiscovered('{oops').size).toBe(0);
    expect(parseDiscovered('[1,"x"]')).toEqual(new Set(['x']));
    expect(loadDiscovered({ getItem: () => { throw new Error('blocked'); } }).size).toBe(0);
    expect(() => saveDiscovered(new Set(['a']), { setItem: () => { throw new Error('quota'); } })).not.toThrow();
  });
});

describe('travel: ritual flow', () => {
  const run = (events: RitualEvent[], s: RitualState = RITUAL_START) => events.reduce(ritualStep, s);
  const wish = { text: '  peace at home  ', shared: false };
  it('walks the four steps in order', () => {
    const steps: string[] = [];
    let s = RITUAL_START;
    for (const e of [{ type: 'START' }, { type: 'ARRIVE_SPRING' }, { type: 'REFLECTED' }, { type: 'WISH_WRITTEN', wish }, { type: 'ARRIVE_TREE' }, { type: 'TIE' }, { type: 'BLOOMED' }] as RitualEvent[]) {
      s = ritualStep(s, e); steps.push(s.step);
    }
    expect(steps).toEqual(['toSpring', 'reflecting', 'writing', 'carrying', 'atTree', 'tying', 'bloomed']);
    expect(s.wish).toEqual({ text: 'peace at home', shared: false }); // trimmed, private by default
  });
  it('ignores events out of order (no tying without a ribbon)', () => {
    expect(run([{ type: 'TIE' }]).step).toBe('idle');
    expect(run([{ type: 'START' }, { type: 'ARRIVE_TREE' }]).step).toBe('toSpring');
    expect(run([{ type: 'START' }, { type: 'ARRIVE_SPRING' }, { type: 'REFLECTED' }, { type: 'WISH_WRITTEN', wish: { text: '   ', shared: false } }]).step).toBe('writing');
  });
  it('cancel writing returns to the reflection; leaving the tree keeps the ribbon', () => {
    const w = run([{ type: 'START' }, { type: 'ARRIVE_SPRING' }, { type: 'REFLECTED' }, { type: 'WISH_CANCELLED' }]);
    expect(w.step).toBe('reflecting');
    const t = run([{ type: 'START' }, { type: 'ARRIVE_SPRING' }, { type: 'REFLECTED' }, { type: 'WISH_WRITTEN', wish }, { type: 'ARRIVE_TREE' }, { type: 'LEAVE_TREE' }]);
    expect(t.step).toBe('carrying'); expect(t.wish?.text).toBe('peace at home');
  });
  it('CANCEL resets from anywhere; START again after a bloom', () => {
    expect(run([{ type: 'START' }, { type: 'CANCEL' }])).toEqual(RITUAL_START);
    expect(ritualStep({ step: 'bloomed', wish: null }, { type: 'START' }).step).toBe('toSpring');
  });
  it('guide index 1–4', () => {
    expect(['toSpring', 'reflecting', 'writing', 'carrying', 'atTree', 'bloomed'].map((s) => guideIndex(s as RitualState['step']))).toEqual([1, 1, 2, 3, 4, 4]);
  });
});

describe('travel: transition timing', () => {
  it('a far trip fades: 0.8–1.2 s, full mist while it moves', () => {
    const p = planTransition(80, false, true, T);
    expect(p.kind).toBe('fade');
    expect(p.total).toBeGreaterThanOrEqual(800); expect(p.total).toBeLessThanOrEqual(1200);
    expect(sampleTransition(p, 0).mist).toBe(0);
    expect(sampleTransition(p, 0).move).toBe(0);
    if (p.kind !== 'fade') return;
    const mid = sampleTransition(p, p.moveAt);
    expect(mid.mist).toBe(1); expect(mid.move).toBe(1);
    expect(sampleTransition(p, p.moveAt - 1).move).toBe(0);
    expect(sampleTransition(p, p.total)).toEqual({ mist: 0, move: 1, done: true });
  });
  it('mist rises and falls smoothly (no jump bigger than 10% in 16 ms)', () => {
    const p = planTransition(80, false, false, T);
    let last = 0;
    for (let t = 0; t <= p.total; t += 16) { const m = sampleTransition(p, t).mist; expect(Math.abs(m - last)).toBeLessThan(0.1); last = m; }
  });
  it('a short clear hop glides; reduce motion never glides and is shorter', () => {
    expect(planTransition(10, false, true, T).kind).toBe('glide');
    expect(planTransition(10, false, false, T).kind).toBe('fade');
    const r = planTransition(10, true, true, T);
    expect(r.kind).toBe('fade');
    expect(r.total).toBeLessThan(planTransition(80, false, true, T).total);
    const g = planTransition(10, false, true, T);
    expect(sampleTransition(g, g.total / 2).move).toBeCloseTo(0.5, 5);
  });
  it('lineClear samples the straight line', () => {
    const wall = (x: number) => x > 4 && x < 5;
    expect(lineClear(0, 0, 10, 0, wall)).toBe(false);
    expect(lineClear(0, 0, 3, 0, wall)).toBe(true);
  });
});

describe('travel: events', () => {
  it('delivers each id once (de-duplicated)', () => {
    const bus = createEventBus();
    const got: string[] = [];
    const off = bus.on('travel.arrive', (e) => got.push(e.id));
    const e = { id: 't1:arrive', travelId: 't1', who: 'me', to: 'temple', x: 1, z: 2, heading: 0, at: 0 };
    expect(bus.emit('travel.arrive', e)).toBe(true);
    expect(bus.emit('travel.arrive', { ...e })).toBe(false);
    bus.emit('travel.arrive', { ...e, id: 't2:arrive' });
    expect(got).toEqual(['t1:arrive', 't2:arrive']);
    off();
    bus.emit('travel.arrive', { ...e, id: 't3:arrive' });
    expect(got).toHaveLength(2);
  });
  it('remembers a bounded number of ids', () => {
    const bus = createEventBus(2);
    const n = { n: 0 };
    bus.on('travel.depart', () => n.n++);
    const d = (id: string) => ({ id, travelId: id, who: 'me', to: 'x', from: { x: 0, z: 0 }, at: 0 });
    bus.emit('travel.depart', d('a')); bus.emit('travel.depart', d('b')); bus.emit('travel.depart', d('c'));
    bus.emit('travel.depart', d('a')); // forgotten after 2 newer ids: delivered again
    expect(n.n).toBe(4);
  });
});

describe('travel and the multiplayer speed rule', () => {
  const depart = { id: 't1:depart', travelId: 't1', who: 'me', to: 'temple', from: { x: 0, z: 0 }, at: 1000 };
  const arrive = { id: 't1:arrive', travelId: 't1', who: 'me', to: 'temple', x: 40, z: -30, heading: 0, at: 2200 };
  it('a walk or run passes; a jump without travel.depart is refused', () => {
    expect(moveAllowed({ x: 0, z: 0, t: 0 }, { x: 0.4, z: 0, t: 100 })).toBe(true);
    expect(moveAllowed({ x: 0, z: 0, t: 2200 }, { x: 40, z: -30, t: 2300 })).toBe(false);
  });
  it('a jump onto its own travel arrival, soon after travel.depart, passes; anything else does not', () => {
    expect(moveAllowed({ x: 0, z: 0, t: 1000 }, { x: 40.3, z: -30, t: 2300 }, { depart, arrive })).toBe(true);
    expect(moveAllowed({ x: 0, z: 0, t: 2200 }, { x: 20, z: 20, t: 2300 }, { depart, arrive })).toBe(false);          // not the arrival
    expect(moveAllowed({ x: 0, z: 0, t: 8900 }, { x: 40, z: -30, t: 9000 }, { depart, arrive })).toBe(false);         // too late
    expect(moveAllowed({ x: 0, z: 0, t: 2200 }, { x: 40, z: -30, t: 2300 }, { depart, arrive: { ...arrive, who: 'other' } })).toBe(false);
    expect(moveAllowed({ x: 0, z: 0, t: 2200 }, { x: 40, z: -30, t: 2300 }, { depart })).toBe(false);                 // no arrival yet
  });
});
