import { describe, expect, it } from 'vitest';
import {
  BLOOM_SECONDS, bloom, ceremonyGlow, chooseTier, cleanWish, defaultFir, dist, makeWish, minPairDistance,
  placeWishes, tierRadiusAt, visitorSpots, WISH_MAX,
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

describe('light-flower bloom curve', () => {
  it('lasts 2–3 s, starts closed and ends fully open and glowing', () => {
    expect(BLOOM_SECONDS).toBeGreaterThanOrEqual(2);
    expect(BLOOM_SECONDS).toBeLessThanOrEqual(3);
    expect(bloom(0)).toEqual({ scale: 0, open: 0, glow: 0, sparkle: 0 });
    const end = bloom(BLOOM_SECONDS);
    expect(end.scale).toBe(1);
    expect(end.open).toBe(1);
    expect(end.glow).toBe(1);
  });

  it('is a bud first (petals closed while it swells), then opens monotonically', () => {
    expect(bloom(BLOOM_SECONDS * 0.2).open).toBe(0);
    expect(bloom(BLOOM_SECONDS * 0.2).scale).toBeGreaterThan(0.5);
    let prev = { open: 0, glow: 0 };
    for (let t = 0; t <= BLOOM_SECONDS * 1.2; t += 0.05) {
      const b = bloom(t);
      expect(b.open).toBeGreaterThanOrEqual(prev.open);
      expect(b.glow).toBeGreaterThanOrEqual(prev.glow - 1e-12);
      prev = b;
    }
  });

  it('sparkles near the end of opening, faintly afterwards', () => {
    expect(bloom(BLOOM_SECONDS * 0.9).sparkle).toBeCloseTo(1, 6);
    expect(bloom(BLOOM_SECONDS * 0.3).sparkle).toBeLessThan(0.01);
    expect(bloom(BLOOM_SECONDS * 1.5).sparkle).toBeLessThan(0.01);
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

describe('wish privacy', () => {
  it('is private by default and only pending moderation when shared', () => {
    expect(makeWish('  peace   for all ').visibility).toBe('private');
    expect(makeWish('peace', true).visibility).toBe('public-anonymous-pending-moderation');
    expect(cleanWish('  a   b ')).toBe('a b');
    expect(cleanWish('x'.repeat(200))).toHaveLength(WISH_MAX);
  });
});
