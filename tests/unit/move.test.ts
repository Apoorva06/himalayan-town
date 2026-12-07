/** slideMove (src/physics/move.ts): the shared walking step. It slides round obstacles but never enters them. */
import { describe, expect, it } from 'vitest';
import { slideMove } from '../../src/physics/move';

const R = 0.3;
// a wall along z = 0 (everything with z < R is blocked) and a post (circle) at the origin
const wall = (_x: number, z: number) => z < R;
const post = (x: number, z: number) => Math.hypot(x, z) < 0.2 + R;

describe('slideMove', () => {
  it('walks freely when nothing is in the way', () => {
    expect(slideMove(0, 5, 0.1, 0, wall)).toEqual([0.1, 5]);
  });
  it('does not drift sideways when walking head-on into a flat wall', () => {
    const [x, z] = slideMove(0, R + 0.001, 0, -0.075, wall);
    expect(x).toBe(0);
    expect(z).toBeCloseTo(R + 0.001);
  });
  it('slides along a wall met at an angle', () => {
    const [x, z] = slideMove(0, R + 0.001, 0.05, -0.05, wall);
    expect(x).toBeGreaterThan(0);
    expect(wall(x, z)).toBe(false);
  });
  it('slips round a post met almost head-on (the door-jamb case), never entering it', () => {
    // about 85 degrees from the surface: aimed 0.04 m off the post's centre line
    let x = 0.04, z = 0.5 + 0.001;
    for (let i = 0; i < 400; i++) {
      [x, z] = slideMove(x, z, 0, -0.075, post);
      expect(post(x, z)).toBe(false);
    }
    expect(z).toBeLessThan(0);   // got past it
  });
  it('walks on round a door post corner when the heading drifts slightly towards it (balcony door, 4 Dec 2026)', () => {
    // the jamb: a box x in [-1, 0], z in [0, 1], with the 0.3 m body round it. Walking west 0.28 m south of its corner, with a
    // heading 0.8 degrees off (1 mm a step towards the jamb). The old step crept along that 1 mm into the corner and stalled.
    const jamb = (x: number, z: number) => Math.hypot(Math.max(-1 - x, 0, x), Math.max(0 - z, 0, z - 1)) < R;
    let x = 0.15, z = -0.28, moved = 0;
    for (let i = 0; i < 12; i++) {
      const [nx, nz] = slideMove(x, z, -0.075, 0.001, jamb);
      expect(jamb(nx, nz)).toBe(false);
      moved += x - nx; x = nx; z = nz;
    }
    expect(x).toBeLessThan(-0.5);       // through: 12 steps cover 0.65 m or more
    expect(moved).toBeGreaterThan(0.6); // no stalling on the way
  });
  it('slips round a post even when the heading drifts towards its centre line', () => {
    let x = 0.04, z = 0.5 + 0.001;
    for (let i = 0; i < 60; i++) {
      [x, z] = slideMove(x, z, -0.001, -0.075, post);
      expect(post(x, z)).toBe(false);
    }
    expect(z).toBeLessThan(0);
  });
  it('never returns a blocked position from a free one, in any direction', () => {
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const [x, z] = slideMove(0.1, 0.52, Math.sin(a) * 0.075, Math.cos(a) * 0.075, post);
      expect(post(x, z)).toBe(false);
    }
  });
});
