import { describe, expect, it } from 'vitest';
import {
  BLOOM_SECONDS, bloom, boardWishes, BUD_SWELL, driftPosition, petalOpen, canRead, ceremonyGlow, chooseTier, cleanWish, defaultFir, dist, distanceToPath, drift, DRIFT_SECONDS,
  makeWish, minPairDistance, moderate, nearestFreeRibbon, placeRibbons, placeWishes, privacyTag, REACH, resolveCollisions, ribbonFace,
  SAMPLE_WISHES, tierRadiusAt, visitorSpots, WISH_MAX, WORLD,
} from '../../src/ritual/logic';

describe('wish placement on the tree', () => {
  const tree = defaultFir();

  it.each([50, 200, 500])('places %i wishes without overlap', (n) => {
    const { slots, spacing } = placeWishes(n, tree);
    expect(slots).toHaveLength(n);
    expect(minPairDistance(slots)).toBeGreaterThanOrEqual(spacing - 1e-9);
    expect(spacing).toBeGreaterThanOrEqual(0.3); // 500 wishes still keep 30 cm apart
  });

  it('puts every wish just outside a tier of the tree, facing outwards', () => {
    for (const s of placeWishes(200, tree).slots) {
      const t = tree.tiers[s.tier];
      const r = Math.hypot(s.position[0], s.position[2]);
      expect(r).toBeCloseTo(tierRadiusAt(t, s.position[1]) + 0.08, 6);
      expect(s.position[0] * s.normal[0] + s.position[2] * s.normal[2]).toBeGreaterThan(0);
      expect(Math.hypot(...s.normal)).toBeCloseTo(1, 6);
    }
  });

  it('is deterministic for a seed and respects a height band', () => {
    expect(placeWishes(30, tree, { seed: 3 })).toEqual(placeWishes(30, tree, { seed: 3 }));
    const low = placeWishes(40, tree, { minY: 0.9, maxY: 2.4 }).slots;
    expect(low.every((s) => s.position[1] >= 0.9 && s.position[1] <= 2.4)).toBe(true);
  });

  it('shrinks spacing instead of overlapping when the band is crowded', () => {
    const { slots, spacing } = placeWishes(300, tree, { minY: 1.2, maxY: 1.6, spacing: 0.6 });
    expect(spacing).toBeLessThan(0.6);
    expect(minPairDistance(slots)).toBeGreaterThanOrEqual(spacing - 1e-9);
  });
});

describe('light-flower bloom (slower, visible)', () => {
  const T = DRIFT_SECONDS + BLOOM_SECONDS;
  it('opens over 4–5 s after the bud has drifted up, ending fully open, glowing and a little larger', () => {
    expect(BLOOM_SECONDS).toBeGreaterThanOrEqual(4);
    expect(BLOOM_SECONDS).toBeLessThanOrEqual(5);
    expect(bloom(0)).toEqual({ scale: 0, open: 0, glow: 0, sparkle: 0 });
    const end = bloom(T);
    expect(end.open).toBe(1);
    expect(end.glow).toBe(1);
    expect(end.scale).toBeCloseTo(1.25, 9);
  });
  it('is a glowing closed bud while it drifts up', () => {
    for (const t of [BUD_SWELL, DRIFT_SECONDS * 0.5, DRIFT_SECONDS]) {
      const b = bloom(t);
      expect(b.open).toBe(0);
      expect(b.scale).toBeCloseTo(1, 9);
      expect(b.glow).toBeCloseTo(0.5, 9);
    }
  });
  it('opens, glows and grows monotonically', () => {
    let prev = bloom(0);
    for (let t = 0; t <= T * 1.2; t += 0.05) {
      const b = bloom(t);
      expect(b.open).toBeGreaterThanOrEqual(prev.open);
      expect(b.glow).toBeGreaterThanOrEqual(prev.glow - 1e-12);
      expect(b.scale).toBeGreaterThanOrEqual(prev.scale - 1e-12);
      prev = b;
    }
  });
  it('unfurls the petals one by one', () => {
    const q = 0.3;
    const opens = [0, 1, 2, 3, 4].map((k) => petalOpen(q, k));
    for (let k = 1; k < 5; k++) expect(opens[k]).toBeLessThanOrEqual(opens[k - 1]);
    expect(opens[1]).toBeLessThan(opens[0]);
    expect(petalOpen(0.1, 4)).toBe(0); // the last petal is still closed when the first is opening
    for (let k = 0; k < 5; k++) expect(petalOpen(1, k)).toBe(1);
  });
  it('sends up sparkles near the end of opening, not before', () => {
    expect(bloom(DRIFT_SECONDS + BLOOM_SECONDS * 0.85).sparkle).toBeCloseTo(1, 6);
    expect(bloom(DRIFT_SECONDS).sparkle).toBeLessThan(0.01);
    expect(bloom(DRIFT_SECONDS * 0.5).sparkle).toBeLessThan(0.01);
  });
  it('drifts from the ribbon to its place, mirroring the shader', () => {
    const from: [number, number, number] = [5, 1.3, 0], to: [number, number, number] = [2, 8, 1];
    driftPosition(from, to, 0, 0.3).forEach((v, i) => expect(v).toBeCloseTo(from[i], 9));
    expect(driftPosition(from, to, DRIFT_SECONDS, 0.3).map((v) => +v.toFixed(9))).toEqual(to);
    expect(driftPosition(from, to, DRIFT_SECONDS / 2, 0.3)[1]).toBeGreaterThan((from[1] + to[1]) / 2); // a soft lift
  });
});

describe('closing ceremony wave', () => {
  it('rises from the base and then every wish glows together', () => {
    expect(ceremonyGlow(0, 2, 14)).toBe(0);
    expect(ceremonyGlow(1, 1, 14)).toBeGreaterThan(ceremonyGlow(1, 12, 14));
    for (const y of [1, 7, 13]) expect(ceremonyGlow(7, y, 14)).toBe(1);
  });
});

describe('visitors around the tree', () => {
  it('gives 40 visitors spots at least 1.2 m apart, outside the 6 m ring', () => {
    const spots = visitorSpots(40);
    expect(spots).toHaveLength(40);
    for (let i = 0; i < spots.length; i++) {
      expect(Math.hypot(spots[i][0], spots[i][2])).toBeGreaterThanOrEqual(6 - 1e-9);
      for (let j = i + 1; j < spots.length; j++) expect(dist(spots[i], spots[j])).toBeGreaterThanOrEqual(1.2 - 1e-6);
    }
  });
});

describe('reflection tier', () => {
  it('honours an explicit override', () => {
    expect(chooseTier({ override: 'low', deviceMemoryGB: 32 })).toBe('low');
    expect(chooseTier({ override: 'high', isMobile: true })).toBe('high');
  });
  it('gives the laptop the real reflection and weak or software GPUs the fallback', () => {
    expect(chooseTier({ renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', deviceMemoryGB: 8, cores: 8 })).toBe('high');
    expect(chooseTier({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' })).toBe('low');
    expect(chooseTier({ deviceMemoryGB: 2 })).toBe('low');
    expect(chooseTier({ isMobile: true, deviceMemoryGB: 4 })).toBe('low');
    expect(chooseTier({ isMobile: true, deviceMemoryGB: 8, cores: 8 })).toBe('high');
    expect(chooseTier({})).toBe('high');
  });
});

describe('flowers fill the whole fir, ribbons stay within reach', () => {
  const tree = defaultFir();
  const top = tree.tiers[tree.tiers.length - 1];

  it.each([200, 500])('spreads %i flowers over every tier of the crown', (n) => {
    const { slots } = placeWishes(n, tree);
    const tiers = new Set(slots.map((s) => s.tier));
    expect(tiers.size).toBe(tree.tiers.length);
    expect(Math.max(...slots.map((s) => s.position[1]))).toBeGreaterThan(top.y0);
  });

  it('favours the outer branch tips (lower, outer part of each tier)', () => {
    const { slots } = placeWishes(500, tree);
    const frac = slots.map((s) => (s.position[1] - tree.tiers[s.tier].y0) / tree.tiers[s.tier].height);
    expect(frac.reduce((a, b) => a + b, 0) / frac.length).toBeLessThan(0.25);
  });

  it.each([1, 50, 500])('ties %i ribbons only within reach, without overlap', (n) => {
    const { slots, spacing } = placeRibbons(n, tree);
    expect(slots).toHaveLength(n);
    for (const s of slots) {
      expect(s.position[1]).toBeGreaterThanOrEqual(REACH.minY);
      expect(s.position[1]).toBeLessThanOrEqual(REACH.maxY);
      expect(Math.hypot(s.position[0], s.position[2])).toBeGreaterThan(tree.tiers[0].radius - 0.7); // a standing visitor reaches it
    }
    if (n > 1) expect(minPairDistance(slots)).toBeGreaterThanOrEqual(spacing - 1e-9);
    if (n === 500) expect(spacing).toBeGreaterThanOrEqual(0.15);
  });

  it('offers the free ribbon spot nearest the visitor', () => {
    const at: [number, number, number] = [0, 0, -6.1];
    const s = nearestFreeRibbon(at, [], tree);
    expect(Math.hypot(s.position[0] - at[0], s.position[2] - at[2])).toBeLessThan(1.5);
    const taken = nearestFreeRibbon(at, [s], tree);
    expect(dist(taken.position, s.position)).toBeGreaterThanOrEqual(0.25);
  });

  it('drifts the flower up gently and settles it', () => {
    expect(drift(0)).toBe(0);
    expect(drift(DRIFT_SECONDS)).toBe(1);
    expect(drift(DRIFT_SECONDS * 2)).toBe(1);
    let prev = 0;
    for (let t = 0; t <= DRIFT_SECONDS; t += 0.1) { const d = drift(t); expect(d).toBeGreaterThanOrEqual(prev); prev = d; }
  });
});

describe('the walkable scene', () => {
  it('puts the spring 25–40 m from the fir with a path between', () => {
    const d = Math.hypot(WORLD.spring[0], WORLD.spring[2]);
    expect(d).toBeGreaterThanOrEqual(25);
    expect(d).toBeLessThanOrEqual(40);
    expect(Math.hypot(WORLD.path[0][0], WORLD.path[0][2])).toBeLessThan(WORLD.squareRadius + 1);
    expect(dist(WORLD.path[WORLD.path.length - 1], WORLD.reflectionSpot)).toBeLessThan(1.5);
    expect(distanceToPath(WORLD.path[2][0], WORLD.path[2][2])).toBe(0);
  });
  it('keeps the visitor out of the fir and the pool, inside the world', () => {
    const circles = [{ x: 0, z: 0, r: WORLD.firBlock }, { x: WORLD.spring[0], z: WORLD.spring[2], r: 2.6 }];
    const p = resolveCollisions([1, 0, 1], circles);
    expect(Math.hypot(p[0], p[2])).toBeCloseTo(WORLD.firBlock, 6);
    const q = resolveCollisions([WORLD.spring[0], 0, WORLD.spring[2] + 1], circles);
    expect(Math.hypot(q[0] - WORLD.spring[0], q[2] - WORLD.spring[2])).toBeCloseTo(2.6, 6);
    const far = resolveCollisions([100, 0, 0], circles);
    expect(Math.hypot(far[0], far[2])).toBeCloseTo(WORLD.bounds, 6);
    expect(resolveCollisions([20, 0, 20], circles)).toEqual([20, 0, 20]);
  });
});

describe('wish privacy and visibility', () => {
  it('is private by default: only the writer can read it, others see a folded ribbon', () => {
    const w = makeWish('  peace   for all ');
    expect(w).toEqual({ text: 'peace for all', share: false, moderation: 'none' });
    expect(canRead(w, 'self')).toBe(true);
    expect(canRead(w, 'other')).toBe(false);
    expect(ribbonFace(w, 'other')).toBe('blank');
    expect(privacyTag(w)).toBe('Only you can read this');
    expect(moderate(w, true)).toEqual(w); // a private wish can never be made public by a moderator
  });
  it('a shared wish waits for moderation, then anyone nearby can read it (no name)', () => {
    const w = makeWish('snow for the orchards', true);
    expect(w.moderation).toBe('pending');
    expect(privacyTag(w)).toBe('Waiting for moderation');
    expect(canRead(w, 'other')).toBe(false);
    const ok = moderate(w, true);
    expect(canRead(ok, 'other')).toBe(true);
    expect(ribbonFace(ok, 'other')).toBe('text');
    expect(Object.keys(ok).sort()).toEqual(['moderation', 'share', 'text']); // nothing identifies the writer
    const no = moderate(w, false);
    expect(canRead(no, 'other')).toBe(false);
    expect(canRead(no, 'self')).toBe(true);
  });
  it('the town board shows only approved shared wishes, then the seeded samples', () => {
    const priv = makeWish('secret'), pending = makeWish('waiting', true), ok = moderate(makeWish('shared one', true), true);
    const board = boardWishes([priv, pending, ok]);
    expect(board[0]).toBe('shared one');
    expect(board).not.toContain('secret');
    expect(board).not.toContain('waiting');
    expect(SAMPLE_WISHES.length).toBeGreaterThanOrEqual(10);
    expect(SAMPLE_WISHES.length).toBeLessThanOrEqual(15);
    expect(SAMPLE_WISHES.some((x) => /[ऀ-ॿ]/.test(x))).toBe(true);
    expect(board.slice(1)).toEqual(SAMPLE_WISHES);
  });
  it('trims and limits wish text', () => {
    expect(cleanWish('  a   b ')).toBe('a b');
    expect(cleanWish('x'.repeat(200))).toHaveLength(WISH_MAX);
  });
});
