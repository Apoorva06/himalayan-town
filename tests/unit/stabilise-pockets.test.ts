// Zero stuck spots: walkable pockets cut off from the town's main area are found, and recovery lands on the main area.
import { describe, it, expect } from 'vitest';
import { bakeSome, createNavGrid } from '../../src/nav/navGrid';
import { connectedAreas, nearestMain, onMainArea, pockets } from '../../src/nav/pockets';

describe('pockets', () => {
  // open ground with a closed ring of wall (a pocket inside) and a short wall (no pocket)
  const ring = (x: number, z: number) => { const r = Math.hypot(x - 5, z - 5); return r > 1.2 && r < 1.6; };
  const g = createNavGrid({ minX: 0, maxX: 12, minZ: 0, maxZ: 12 }, 0.2);
  while (!bakeSome(g, (x, z) => ring(x, z) || (x > 9 && x < 9.4 && z > 2 && z < 6), 50));
  const a = connectedAreas(g, [1, 1]);
  it('finds the pocket inside the ring and nothing else', () => {
    const p = pockets(g, a);
    expect(p).toHaveLength(1);
    expect(Math.hypot(p[0].at[0] - 5, p[0].at[1] - 5)).toBeLessThan(1.3);
    expect(onMainArea(g, a, 1, 1)).toBe(true);
    expect(onMainArea(g, a, 5, 5)).toBe(false);
  });
  it('recovery from the pocket lands on the main area, just outside the ring', () => {
    const q = nearestMain(g, a, 5, 5)!;
    expect(onMainArea(g, a, q[0], q[1])).toBe(true);
    expect(Math.hypot(q[0] - 5, q[1] - 5)).toBeLessThan(2.4);
  });
});
