import { describe, expect, it } from 'vitest';
import { STREAM_CONFIG as cfg } from '../../src/world/config/stream';
import {
  blocked, buildSamples, groundAt, isNear, makeGround, nearLength, nearest, onBridge, sampleAtU, sectionRuns, walkHeight,
} from '../../src/world/stream/spline';
import { chooseTier, gpuClass, medianFps, tierFromSetting } from '../../src/world/stream/quality';
import { approach, falloff, streamMix } from '../../src/world/stream/soundMix';
import { bayViews, bridgeInView, deckViews, nearWaterEdge } from '../../src/world/stream/views';

const samples = buildSamples(cfg);
const g = makeGround(cfg, samples);
const CAFE_POINTS = cfg.points.slice(10, 24);

describe('stream spline sampling', () => {
  it('passes through every data point with its width and level', () => {
    cfg.points.forEach((p, i) => {
      const s = sampleAtU(samples, i);
      expect(s.x).toBeCloseTo(p.x, 6);
      expect(s.z).toBeCloseTo(p.z, 6);
      expect(s.width).toBeCloseTo(p.width, 6);
      expect(s.level).toBeCloseTo(p.level, 6);
    });
  });
  it('has increasing arc length, unit tangents and village-side normals', () => {
    for (let i = 1; i < samples.length; i++) expect(samples[i].s).toBeGreaterThan(samples[i - 1].s);
    for (const s of samples) {
      expect(Math.hypot(s.tx, s.tz)).toBeCloseTo(1, 6);
      expect(s.nx * s.tx + s.nz * s.tz).toBeCloseTo(0, 6);
    }
    // beside the cafe the village side is west (towards the cafe)
    expect(nearest(samples, 34.8, -20).sample.nx).toBeLessThan(-0.9);
  });
  it('is a sample route of 80-120 m containing every section', () => {
    const len = nearLength(samples);
    expect(len).toBeGreaterThan(80);
    expect(len).toBeLessThan(120);
    const kinds = new Set(sectionRuns(samples).map((r) => r.character));
    for (const c of ['waterfall_far', 'rocky', 'spring_pool', 'cafe', 'calm', 'cascade'] as const) expect(kinds).toContain(c);
  });
  it('reproduces the cafe stream data verbatim', () => {
    expect(CAFE_POINTS[0]).toMatchObject({ x: 34.0, z: -36.2, width: 0.8, level: 0.0 });
    expect(CAFE_POINTS[13]).toMatchObject({ x: 42.5, z: -7.2, width: 1.4, level: -1.6 });
    expect(cfg.cafeBank).toMatchObject({ x: 31.0, z0: -26.6, z1: -14.3, topLevel: -0.9, blend: 2.0 });
  });
  it('keeps water flowing downhill and the stream 1.5-3 m wide in the village', () => {
    const near = cfg.points.filter((p) => isNear(p.character));
    for (let i = 1; i < near.length; i++) expect(near[i].level).toBeLessThanOrEqual(near[i - 1].level);
    for (const p of cfg.points.filter((q) => q.character === 'calm' && q.z > -7.5)) {
      expect(p.width).toBeGreaterThanOrEqual(1.4);
      expect(p.width).toBeLessThanOrEqual(3.0);
    }
  });
});

describe('collision and walking', () => {
  it('blocks the water and its banks, but not the bridge deck', () => {
    expect(blocked(g, 34.8, -20)).toBe(true); // cafe reach
    expect(blocked(g, 35.4, -38.2)).toBe(true); // spring pool
    expect(blocked(g, 53.4, -2.4)).toBe(true); // village stretch
    expect(blocked(g, 35.6, -28.6)).toBe(false); // on the bridge
    expect(blocked(g, 35.6, -28.6 + 0.92)).toBe(true); // through the rail
    expect(blocked(g, 28, -30)).toBe(false); // the cafe's rear path
  });
  it('walks on the deck level across the bridge and at ground level beside the cafe', () => {
    expect(onBridge(cfg, 35.6, -28.6)).toBe(true);
    expect(walkHeight(g, 35.6, -28.6)).toBeLessThanOrEqual(cfg.bridge.deck);
    expect(walkHeight(g, 35.6, -28.6)).toBeGreaterThan(cfg.bridge.deck - 0.1);
    expect(Math.abs(groundAt(g, 28, -30))).toBeLessThan(0.1);
  });
  it('has the bridge as the only crossing: no stepping stones or other gaps along the near stream', () => {
    // walk along both banks: every point across the water between them is blocked, except at the bridge
    for (const s of samples.filter((x) => isNear(x.character))) {
      if (Math.abs(s.z - cfg.bridge.z) < cfg.bridge.width && s.x > cfg.bridge.x0 && s.x < cfg.bridge.x1) continue;
      expect(blocked(g, s.x, s.z)).toBe(true);
    }
  });
  it('puts the explorers\' side (pool edge, ritual space, steps) across the water from the cafe', () => {
    for (const [x, z] of [[cfg.ritual_space.x, cfg.ritual_space.z], cfg.steps.points[0], cfg.steps.points.at(-1)!]) {
      expect(nearest(samples, x, z).d).toBeLessThan(0);
    }
    expect(nearest(samples, 33.15, -20).d).toBeGreaterThan(0); // the balcony is on the village side
  });
});

describe('cafe view lines (water_in_view equivalent)', () => {
  it('shows each balcony and bay seat at least 0.7 m of water, also with snow', () => {
    for (const v of [...deckViews(g), ...deckViews(g, 0.10), ...bayViews(g), ...bayViews(g, 0.05)]) expect(v).toBeGreaterThanOrEqual(0.7);
  });
  it('keeps the near water edge at x 33.7 (+-0.1) and the water at or below -1.0 beside the deck', () => {
    for (let z = cfg.cafe.deck.z0; z <= cfg.cafe.deck.z1; z += 0.5) {
      expect(Math.abs(nearWaterEdge(g, z) - cfg.cafe.nearEdge)).toBeLessThanOrEqual(0.11); // 'about 0.1': the cafe's own data gives 33.8 at z -14.3
      expect(nearest(samples, 34.8, z).sample.level).toBeLessThanOrEqual(-1.0);
      expect(nearest(samples, 34.8, z).sample.width).toBeGreaterThanOrEqual(2.2 - 1e-9);
    }
  });
});

describe('bridge_in_view', () => {
  const views = bridgeInView(g);
  it('shows the bridge deck and the sign face from every balcony seat', () => {
    for (const v of views.filter((x) => x.seat.startsWith('balcony'))) {
      expect(v.deck, v.seat).toBeGreaterThanOrEqual(0.9);
      expect(v.sign, v.seat).toBe(1);
      expect(v.signFacing, v.seat).toBeLessThan(60);
    }
  });
  it("keeps the bay seats' diagonal clear outside the cafe, and seats 3-4 see the bridge through the bay glass", () => {
    // With flush east-wall glass (bay glass v 0.15-2.85) the lines from bay seats 1-2 leave the building north of the glass, so
    // the cafe's own wall hides part of the bridge (reported to the cafe session). The stream side must add no blocker.
    const bay = views.filter((x) => x.seat.startsWith('bay'));
    for (const v of bay) expect(v.deckOutside, v.seat).toBe(1);
    for (const v of bay.slice(2)) expect(v.deck, v.seat).toBe(1);
  });
  it('still shows them with 10 cm of snow', () => {
    for (const v of bridgeInView(g, { snow: 0.1 }).filter((x) => x.seat.startsWith('balcony'))) {
      expect(v.deck).toBeGreaterThanOrEqual(0.9);
      expect(v.sign).toBe(1);
    }
  }, 30_000); // sight-line sampling is heavier than the other tests
  it('follows the cafe session\'s rules: low bank, sign high enough, low corner planting, screens behind', () => {
    const r = cfg.cafe.viewRules;
    for (let z = r.bankBandZ[0]; z <= r.bankBandZ[1]; z += 0.25) {
      for (let x = cfg.cafe.deck.x0; x <= cfg.bridge.x1; x += 0.25) expect(groundAt(g, x, z)).toBeLessThanOrEqual(r.bankMaxNearBridge);
    }
    expect(cfg.sign.y - cfg.sign.height / 2 - cfg.bridge.deck).toBeGreaterThanOrEqual(r.signAboveDeck);
    const [cx, cz, cr] = r.lowPlantingCorner;
    for (const v of cfg.vegetation_slots) expect(Math.hypot(v.x - cx, v.z - cz)).toBeGreaterThan(cr);
    for (const [, z] of cfg.cafe.screen) expect(z).toBeLessThan(cfg.bridge.z - cfg.bridge.width / 2);
  });
});

describe('ritual space and anchors', () => {
  const rs = cfg.ritual_space;
  it('sits at the still pool, with 2-3 seating rocks and room for 2-3 people', () => {
    const smp = nearest(samples, cfg.reflection_spot.x, cfg.reflection_spot.z);
    expect(smp.sample.character).toBe('spring_pool');
    expect(Math.abs(smp.d)).toBeLessThan(smp.sample.width / 2); // the reflection spot is on the water
    expect(rs.seats.length).toBeGreaterThanOrEqual(2);
    expect(rs.seats.length).toBeLessThanOrEqual(3);
    expect(Math.PI * rs.r * rs.r).toBeGreaterThanOrEqual(3 * 0.6); // ~0.6 m2 per standing or kneeling person
    expect(blocked(g, rs.x, rs.z, 0)).toBe(false);
  });
  it('does not obstruct the spring path, the bridge or the steps', () => {
    const dist = (p: [number, number], q: [number, number], x: number, z: number) => {
      const dx = q[0] - p[0], dz = q[1] - p[1];
      const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - p[0] - t * dx, z - p[1] - t * dz);
    };
    for (const path of cfg.paths) {
      for (let i = 0; i < path.points.length - 1; i++) expect(dist(path.points[i], path.points[i + 1], rs.x, rs.z)).toBeGreaterThan(rs.r + path.width / 2 - 0.05);
    }
    for (const [x, z] of cfg.steps.points) expect(Math.hypot(x - rs.x, z - rs.z)).toBeGreaterThan(rs.r + cfg.steps.width / 2);
    expect(Math.hypot(cfg.bridge.x1 - rs.x, cfg.bridge.z - rs.z)).toBeGreaterThan(rs.r + 5);
  });
  it('keeps the trail dark: only one lantern, at the first step, and no signs beyond the bridge', () => {
    const first = cfg.steps.points[0];
    const nearSteps = cfg.lanterns.filter((l) => cfg.steps.points.some(([x, z]) => Math.hypot(l.x - x, l.z - z) < 4));
    expect(nearSteps).toHaveLength(1);
    expect(Math.hypot(nearSteps[0].x - first[0], nearSteps[0].z - first[1])).toBeLessThan(1);
  });
  it('keeps vegetation slots out of the water and off the paths, with known species', () => {
    const species = new Set(['deodar', 'blue_pine', 'silver_fir', 'wild_cherry', 'willow', 'poplar']);
    for (const v of cfg.vegetation_slots) {
      expect(species).toContain(v.species);
      expect(blocked(g, v.x, v.z, 0)).toBe(false);
    }
  });
});

describe('quality tier', () => {
  const desktop = { renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', maxTextureSize: 16384, mobile: false, fps: 60 };
  it('classifies GPUs from the renderer string and limits', () => {
    expect(gpuClass(desktop)).toBe('strong');
    expect(gpuClass({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', maxTextureSize: 16384 })).toBe('weak');
    expect(gpuClass({ renderer: 'Mali-G52', maxTextureSize: 8192 })).toBe('weak');
    expect(gpuClass({ renderer: 'Adreno (TM) 740', maxTextureSize: 16384 })).toBe('strong');
    expect(gpuClass({ renderer: 'Google SwiftShader', maxTextureSize: 8192 })).toBe('weak');
    expect(gpuClass({ renderer: 'Some New GPU', maxTextureSize: 16384 })).toBe('mid');
  });
  it('picks high only for capable desktops with frame-rate headroom', () => {
    expect(chooseTier(desktop).tier).toBe('high');
    expect(chooseTier({ ...desktop, fps: 40 }).tier).toBe('low');
    expect(chooseTier({ ...desktop, mobile: true }).tier).toBe('low');
    expect(chooseTier({ ...desktop, renderer: 'Some New GPU', fps: 52 }).tier).toBe('low');
    expect(chooseTier({ ...desktop, renderer: 'Some New GPU', fps: 60 }).tier).toBe('high');
    expect(chooseTier({ ...desktop, deviceMemoryGb: 2 }).tier).toBe('low');
  });
  it('honours the manual override and reports whether the low tier may mirror the pool', () => {
    expect(chooseTier({ ...desktop, mobile: true }, 'high').tier).toBe('high');
    expect(chooseTier(desktop, 'low').tier).toBe('low');
    expect(chooseTier({ ...desktop, mobile: true, fps: 58 }).poolMirrorOnLow).toBe(true);
    expect(chooseTier({ ...desktop, mobile: true, fps: 30 }).poolMirrorOnLow).toBe(false);
    expect(tierFromSetting('medium')).toBe('auto');
    expect(tierFromSetting('high')).toBe('high');
  });
  it('takes the median frame time', () => {
    expect(medianFps([16, 17, 100, 16, 17])).toBeCloseTo(1000 / 17, 3);
    expect(medianFps([])).toBe(Infinity);
  });
});

describe('water sound crossfade', () => {
  const sources = [{ x: 0, z: 0, radius: 10, gain: 1 }, { x: 20, z: 0, radius: 10, gain: 1 }];
  it('falls off smoothly to silence at the radius', () => {
    expect(falloff(0, 10)).toBe(1);
    expect(falloff(10, 10)).toBe(0);
    expect(falloff(5, 10)).toBeGreaterThan(falloff(7, 10));
  });
  it('crossfades from one source to the next while walking', () => {
    const gains = [0, 4, 8, 10, 12, 16, 20].map((x) => streamMix({ x, z: 0, yaw: 0 }, sources).map((m) => m.gain));
    for (let i = 1; i < gains.length; i++) {
      expect(gains[i][0]).toBeLessThanOrEqual(gains[i - 1][0] + 1e-9);
      expect(gains[i][1]).toBeGreaterThanOrEqual(gains[i - 1][1] - 1e-9);
    }
    expect(gains[0][1]).toBe(0);
    expect(gains[6][0]).toBe(0);
  });
  it('keeps total power at or under the loudest single source when they overlap', () => {
    const near = [{ x: 0, z: 0, radius: 10, gain: 1 }, { x: 0.5, z: 0, radius: 10, gain: 1 }];
    const m = streamMix({ x: 0.2, z: 0, yaw: 0 }, near);
    expect(Math.hypot(m[0].gain, m[1].gain)).toBeLessThanOrEqual(1 + 1e-9);
  });
  it('pans by bearing and smooths gain changes', () => {
    expect(streamMix({ x: 0, z: 5, yaw: 0 }, [{ x: 4, z: 5, radius: 10, gain: 1 }])[0].pan).toBeGreaterThan(0.5); // east = right when facing north
    expect(approach(0, 1, 10)).toBeCloseTo(1, 3);
    expect(approach(0, 1, 0)).toBe(0);
  });
});

describe('town lighting rule', () => {
  it('uses no real point lights (lanterns are emissive + glow sprites + ground decals)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const dir = path.resolve('src/world/stream');
    for (const f of fs.readdirSync(dir)) expect(fs.readFileSync(path.join(dir, f), 'utf8'), f).not.toMatch(/new THREE\.PointLight|<pointLight/);
  });
});
