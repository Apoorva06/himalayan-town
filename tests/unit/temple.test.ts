import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildTemple } from '../../src/world/buildings/temple/build';
import { ANCHORS, BELL, CELLA, COLLIDERS, DIYA_STAND, heightAt, PLATFORM, POSTS, RAMP, ROOFS, STEPS, TOP_Y, VERANDA } from '../../src/world/config/temple';
import { findFights } from './zfight';

const R = 0.3; // the town's walking circle
const blocked = (x: number, z: number) => COLLIDERS.some(([a, b, c, d]) => x > a - R && x < b + R && z > c - R && z < d + R);

/** Walks a polyline in 5 cm steps; returns the first blocked point, or null. */
function walk(points: [number, number][]): [number, number] | null {
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1], [x1, z1] = points[i];
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.05);
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n;
      if (blocked(x, z)) return [x, z];
    }
  }
  return null;
}

describe('pagoda temple: layout', () => {
  it('has twelve veranda posts on the square', () => {
    expect(POSTS).toHaveLength(12);
    expect(new Set(POSTS.map((p) => p.join())).size).toBe(12);
    for (const [x, z] of POSTS) expect(Math.max(Math.abs(x), Math.abs(z))).toBeCloseTo(VERANDA.half);
  });

  it('roofs step in and up, each tier above the last', () => {
    for (let i = 1; i < ROOFS.length; i++) {
      expect(ROOFS[i].eave).toBeLessThan(ROOFS[i - 1].eave);
      expect(ROOFS[i].eaveY).toBeGreaterThan(ROOFS[i - 1].topY);
    }
    expect(TOP_Y).toBeGreaterThan(12);
    expect(TOP_Y).toBeLessThan(18);
  });

  it('the lowest eave leaves headroom on the veranda path', () => {
    expect(ROOFS[0].eaveY - PLATFORM.height).toBeGreaterThan(2.3);
  });
});

describe('pagoda temple: step-free access', () => {
  it('front steps rise at most 18 cm each', () => {
    let prev = 0;
    for (let z = PLATFORM.maxZ + STEPS.tread * STEPS.count + 0.5; z >= PLATFORM.maxZ - 0.1; z -= 0.02) {
      const y = heightAt(0, z);
      expect(y - prev).toBeLessThanOrEqual(STEPS.riser + 1e-9);
      prev = y;
    }
    expect(prev).toBeCloseTo(PLATFORM.height);
  });

  it('the ramp is no steeper than 1:12 and reaches the platform level', () => {
    const x = (RAMP.minX + RAMP.maxX) / 2;
    let prev = heightAt(x, RAMP.bottomZ + 0.5);
    for (let z = RAMP.bottomZ; z >= RAMP.landingZ; z -= 0.1) {
      const y = heightAt(x, z);
      expect(Math.abs(y - prev)).toBeLessThanOrEqual(0.1 / 12 + 1e-9);
      prev = y;
    }
    expect(prev).toBeCloseTo(PLATFORM.height);
  });

  it('a visitor can walk up the ramp onto the platform and round to the door', () => {
    const x = (RAMP.minX + RAMP.maxX) / 2;
    expect(walk([[x, RAMP.bottomZ + 1], [x, (RAMP.landingZ + RAMP.topZ) / 2], [8, (RAMP.landingZ + RAMP.topZ) / 2], [8, 8], [0, 8], [0, VERANDA.half + 0.5]])).toBeNull();
  });

  it('a visitor can climb the steps to the door', () => {
    expect(walk([[0, 16], [0, CELLA.half + 0.6]])).toBeNull();
  });

  it('the veranda path goes all the way round the shrine (pradakshina)', () => {
    const m = (CELLA.half + VERANDA.half) / 2;
    expect(walk([[0, m], [m, m], [m, -m], [-m, -m], [-m, m], [0, m]])).toBeNull();
    expect(VERANDA.half - VERANDA.post / 2 - CELLA.half).toBeGreaterThanOrEqual(0.9); // clear width
  });

  it('the platform edge stops visitors walking off the drop, except at the steps and the ramp', () => {
    expect(walk([[-6, 8], [-6, 14]])).not.toBeNull();
    expect(walk([[6, -5], [6, -12]])).not.toBeNull();
    expect(walk([[-8, 0], [-13, 0]])).not.toBeNull();
    expect(walk([[8, 5], [13, 5]])).not.toBeNull();
  });
});

describe('pagoda temple: geometry', () => {
  const model = buildTemple();
  it('builds every part with finite positions', () => {
    for (const [part, g] of Object.entries(model.parts)) {
      const a = g!.attributes.position.array as Float32Array;
      expect(a.length, part).toBeGreaterThan(0);
      expect(a.every(Number.isFinite), part).toBe(true);
    }
  });
  it('stays inside the platform footprint (eaves included) and under the finial height', () => {
    for (const g of Object.values(model.parts)) {
      g!.computeBoundingBox();
      const b = g!.boundingBox!;
      expect(b.max.y).toBeLessThanOrEqual(TOP_Y + 0.05);
      expect(b.min.x).toBeGreaterThan(PLATFORM.minX - 0.5);
      expect(b.max.x).toBeLessThan(RAMP.maxX + RAMP.parapet + 0.1);
    }
  });
  it('is the same every time (seeded)', () => {
    const again = buildTemple();
    expect(again.triangles).toBe(model.triangles);
    expect(Array.from(again.parts.roof!.attributes.position.array.slice(0, 30))).toEqual(Array.from(model.parts.roof!.attributes.position.array.slice(0, 30)));
  });
  it('stays within a landmark budget of 60k triangles', () => {
    expect(model.triangles).toBeLessThan(60000);
  });
});

describe('pagoda temple: no flicker (z-fighting)', () => {
  const model = buildTemple();
  const fights = findFights(Object.entries(model.parts).map(([label, geometry]) => ({ label, geometry: geometry!, doubleSided: ['soffit', 'metal', 'brass'].includes(label) })));
  it('the shrine interior shares no surface with its walls or the doorway', () => {
    expect(fights.filter((f) => f.labels.includes('dark') && f.at[1] < CELLA.top)).toEqual([]);
  });
  it('the coping stones do not overlap at the platform corners', () => {
    expect(fights.filter((f) => f.labels.every((l) => l === 'stone') && Math.abs(f.at[1] - (PLATFORM.height + 0.01)) < 0.01)).toEqual([]);
  });
  it('the gallery panels sit clear of the slats', () => {
    expect(fights.filter((f) => f.labels.includes('dark') && f.labels.includes('timber'))).toEqual([]);
  });
});

describe('pagoda temple: headroom and interaction anchors', () => {
  const model = buildTemple();
  it('the pendants over the entrance clear a visitor head', () => {
    const tip = new THREE.Vector3();
    const lowest = Math.min(...model.pendants.map((m) => tip.set(0, -0.31, 0).applyMatrix4(m).y));
    expect(lowest - PLATFORM.height).toBeGreaterThan(1.95);
  });
  it('the bell hangs above head height from the tie beam; its rope is within reach', () => {
    expect(BELL.rimY - PLATFORM.height).toBeGreaterThanOrEqual(2.05);
    expect(BELL.ropeEndY - PLATFORM.height).toBeGreaterThanOrEqual(1.8);
    expect(BELL.ropeEndY - PLATFORM.height).toBeLessThanOrEqual(2.0);
    expect(VERANDA.sidePosts).toContain(BELL.x); // under a tie beam
    expect(BELL.z).toBeGreaterThan(CELLA.half);
    expect(BELL.z).toBeLessThan(VERANDA.half);
  });
  it('anchors are unique, and each standing spot is walkable, on the platform and within reach', () => {
    expect(new Set(ANCHORS.map((a) => a.id)).size).toBe(ANCHORS.length);
    expect(ANCHORS.map((a) => a.kind).sort()).toEqual(['light-diya', 'ring-bell']);
    for (const a of ANCHORS) {
      expect(blocked(a.stand[0], a.stand[2]), a.id).toBe(false);
      expect(heightAt(a.stand[0], a.stand[2]), a.id).toBeCloseTo(PLATFORM.height);
      expect(Math.hypot(a.at[0] - a.stand[0], a.at[2] - a.stand[2]), a.id).toBeLessThan(a.reach);
    }
  });
  it('a visitor can walk from the top of the steps to the diya stand and to the bell', () => {
    const d = ANCHORS.find((a) => a.kind === 'light-diya')!.stand, b = ANCHORS.find((a) => a.kind === 'ring-bell')!.stand;
    expect(walk([[0, PLATFORM.maxZ - 0.5], [d[0], d[2]]])).toBeNull();
    expect(walk([[0, PLATFORM.maxZ - 0.5], [0, (CELLA.half + VERANDA.half) / 2 + 0.1], [b[0], b[2]]])).toBeNull();
    expect(DIYA_STAND.topY - PLATFORM.height).toBeGreaterThan(0.8);
    expect(DIYA_STAND.topY - PLATFORM.height).toBeLessThan(1.05);
  });
});
