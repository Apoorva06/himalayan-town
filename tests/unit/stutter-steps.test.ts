// Stutter fix (13 Dec 2026): the walkable map's finishing step runs a little per frame. The stepped versions must give
// exactly the answers of the one-go versions, however finely they are cut.
import { describe, it, expect } from 'vitest';
import { bakeSome, clearance, clearanceSteps, createNavGrid } from '../../src/nav/navGrid';
import { connectedAreas, connectedAreasSteps } from '../../src/nav/pockets';

const run = <T>(gen: Generator<void, T>): { value: T; yields: number } => {
  let yields = 0;
  for (;;) { const r = gen.next(); if (r.done) return { value: r.value, yields }; yields++; }
};

describe('finishing step spread over frames', () => {
  const ring = (x: number, z: number) => { const r = Math.hypot(x - 5, z - 5); return r > 1.2 && r < 1.6; };
  const g = createNavGrid({ minX: 0, maxX: 12, minZ: 0, maxZ: 12 }, 0.2);
  while (!bakeSome(g, (x, z) => ring(x, z) || (x > 9 && x < 9.4 && z > 2 && z < 6), 50, undefined, Infinity, false));
  it('bakeSome without finish leaves the clearance to the caller', () => { expect(g.clear).toBeNull(); });
  it('clearance in steps equals clearance in one go', () => {
    const steps = run(clearanceSteps(g, 4, 3));
    expect(steps.yields).toBeGreaterThan(10);
    expect(Array.from(steps.value)).toEqual(Array.from(clearance(g, 4)));
  });
  it('connected areas in steps equal connected areas in one go', () => {
    const steps = run(connectedAreasSteps(g, [1, 1], 97));
    const once = connectedAreas(g, [1, 1]);
    expect(steps.yields).toBeGreaterThan(10);
    expect(Array.from(steps.value.label)).toEqual(Array.from(once.label));
    expect(steps.value.sizes).toEqual(once.sizes);
    expect(steps.value.main).toBe(once.main);
  });
});
