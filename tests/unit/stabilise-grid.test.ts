// Stabilisation A2: the collision grid gives the same answers as testing every box and circle.
import { describe, it, expect } from 'vitest';
import { blocked, boxesNear, setCollisionWorld, BOUNDS, type OrientedBox, type Circle } from '../../src/physics/collision';
import { townCameraSolid } from '../../src/world/town/colliders';

function rnd(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

describe('collision grid', () => {
  it('matches brute force for the walker and the camera', () => {
    const r = rnd(7);
    const boxes: OrientedBox[] = Array.from({ length: 300 }, () => ({ x: r() * 100 - 50, z: r() * 120 - 70, hw: 0.1 + r() * 4, hd: 0.1 + r() * 4, rot: r() * 6.28, rounded: r() > 0.5, top: 2 + r() * 8, bottom: r() > 0.8 ? 2.2 : 0 }));
    const circles: Circle[] = Array.from({ length: 300 }, () => ({ x: r() * 100 - 50, z: r() * 120 - 70, r: 0.2 + r() }));
    const world = { bounds: BOUNDS, boxes, circles, extra: [] };
    const pts = Array.from({ length: 5000 }, () => [r() * 110 - 55, r() * 130 - 75, r() * 6]);
    setCollisionWorld(null);
    const slow = pts.map(([x, z, y]) => {
      setCollisionWorld(null);
      return [townCameraSolid(boxes, x, y, z)];
    });
    setCollisionWorld(world);
    // brute-force walker answer, computed with a copy of the world that is not the active one (no grid)
    const brute = pts.map(([x, z]) => {
      const hit = boxes.some((o) => !o.cameraOnly && (o.bottom ?? 0) < 2.1 && (() => { const c = Math.cos(o.rot), s = Math.sin(o.rot), dx = x - o.x, dz = z - o.z, lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c); if (!o.rounded) return lx < o.hw + 0.3 && lz < o.hd + 0.3; const ox = Math.max(lx - o.hw, 0), oz = Math.max(lz - o.hd, 0); return ox * ox + oz * oz < 0.09; })())
        || circles.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.3) ** 2);
      return hit || x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ;
    });
    pts.forEach(([x, z, y], i) => {
      expect(townCameraSolid(boxesNear(x, z), x, y, z)).toBe(slow[i][0]);
      expect(blocked(x, z)).toBe(brute[i]);
    });
    setCollisionWorld(null);
  });
});
