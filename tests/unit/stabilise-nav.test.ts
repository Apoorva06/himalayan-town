// Assisted walking prototype: nav grid, route finding, road assist, route following (pure).
import { describe, it, expect } from 'vitest';
import { bakeSome, createNavGrid, walkable, cellOf } from '../../src/nav/navGrid';
import { findPath, lineFree } from '../../src/nav/astar';
import { followRoute, junctions, roadAssist, type Road } from '../../src/nav/assist';

// a room 6 x 6 m with a 1.2 m door in its south wall, a table in the middle; walker radius 0.3
const R = 0.3;
const walls = (x: number, z: number) =>
  (z > -R && z < 0.2 + R && x > -3 - R && x < 3 + R && !(x > -0.6 + R && x < 0.6 - R)) || // south wall, door gap 1.2 m
  (z > 6 - R && z < 6.2 + R && x > -3 - R && x < 3 + R) || (x > -3.2 - R && x < -3 + R && z > -R && z < 6.2 + R) ||
  (x > 3 - R && x < 3.2 + R && z > -R && z < 6.2 + R) || (Math.abs(x) < 0.6 + R && Math.abs(z - 3) < 0.6 + R);

describe('nav grid and route finding', () => {
  const g = createNavGrid({ minX: -6, maxX: 6, minZ: -6, maxZ: 9 }, 0.2);
  while (!bakeSome(g, walls, 50));
  it('bakes the door as walkable and the walls as blocked', () => {
    expect(walkable(g, ...cellOf(g, 0, 0.1))).toBe(true);
    expect(walkable(g, ...cellOf(g, 1.5, 0.1))).toBe(false);
  });
  it('finds a way from outside through the door round the table, every leg walkable', () => {
    const p = findPath(g, [4, -3], [0, 5])!;
    expect(p).not.toBeNull();
    for (let i = 1; i < p.length; i++) expect(lineFree(g, p[i - 1], p[i]) || i === p.length - 1).toBe(true);
    // it must go through the door
    expect(p.some(([x, z]) => Math.abs(x) < 0.6 && z > -0.5 && z < 0.7) || p.some((q, i) => i > 0 && p[i - 1][1] < 0 && q[1] > 0.2)).toBe(true);
    expect(p[p.length - 1]).toEqual([0, 5]);
  });
  it('returns null when there is no way', () => {
    const shut = createNavGrid({ minX: -6, maxX: 6, minZ: -6, maxZ: 9 }, 0.2);
    while (!bakeSome(shut, (x, z) => walls(x, z) || (Math.abs(x) < 1 && z > -0.5 && z < 0.7), 50));
    expect(findPath(shut, [4, -3], [0, 5])).toBeNull();
  });
});

describe('road assist', () => {
  const road: Road = { points: [[0, 0], [0, 40]], width: 4 };
  it('turns gently towards the road direction, never more than the cap', () => {
    const t = roadAssist([road], [], 0, 10, 0.3, 1, 0); // heading 0.3 rad off the road (towards +x)
    expect(t).toBeLessThan(0); expect(t).toBeGreaterThanOrEqual(-0.3);
  });
  it('does nothing in the middle when aligned, with turn input, off the road, or far off its direction', () => {
    expect(roadAssist([road], [], 0.5, 10, 0, 1, 0)).toBe(0);
    expect(roadAssist([road], [], 0, 10, 0.3, 1, 0.5)).toBe(0);
    expect(roadAssist([road], [], 5, 10, 0.3, 1, 0)).toBe(0);
    expect(roadAssist([road], [], 0, 10, 1.2, 1, 0)).toBe(0);
    expect(roadAssist([road], [], 0, 10, 0.3, 0, 0)).toBe(0);
  });
  it('near an edge, pulls back in slightly', () => {
    expect(roadAssist([road], [], 1.9, 10, 0, 1, 0)).toBeLessThan(0);   // right of centre (+x) facing +z: turn towards -x
    expect(roadAssist([road], [], -1.9, 10, 0, 1, 0)).toBeGreaterThan(0);
    expect(roadAssist([road], [], 1.9, 10, Math.PI, 1, 0)).toBeGreaterThan(0); // walking the other way
  });
  it('lets the visitor choose at a fork (two roads fit the heading), but keeps helping past a side turning', () => {
    const fork: Road = { points: [[0, 20], [6, 40]], width: 2 };
    expect(junctions([road, fork]).length).toBeGreaterThan(0);
    expect(roadAssist([road, fork], [], 0.3, 21, 0.15, 1, 0)).toBe(0);
    const side: Road = { points: [[0, 20], [10, 20]], width: 2 }; // at right angles: not a choice for someone walking on
    expect(roadAssist([road, side], [], 0, 20.5, 0.3, 1, 0)).toBeLessThan(0);
  });
  it('follows a bend: starts turning before the visitor drifts off', () => {
    const bend: Road = { points: [[0, 0], [0, 10], [5, 18]], width: 4 };
    expect(roadAssist([bend], [], 0, 8.5, 0, 1, 0)).toBeGreaterThan(0); // the road turns towards +x ahead
  });
});

describe('route following', () => {
  it('walks the legs and stops at the end', () => {
    const route: [number, number][] = [[0, 5], [5, 5]];
    let x = 0, z = 0, h = 0;
    for (let k = 0; k < 2000; k++) {
      const c = followRoute(route, x, z, h);
      if (!c) break;
      h += c.turn * 2 * 0.016; x += Math.sin(h) * c.forward * 2.4 * 0.016; z += Math.cos(h) * c.forward * 2.4 * 0.016;
    }
    expect(route.length).toBe(0);
    expect(Math.hypot(x - 5, z - 5)).toBeLessThan(0.35);
  });
});
