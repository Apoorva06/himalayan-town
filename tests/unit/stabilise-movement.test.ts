// Stabilisation C1/C2: walking eases in and out at the approved speeds, the same at any frame rate; stuck recovery.
import { joystickPace } from '../../src/player/input';
import { describe, it, expect } from 'vitest';
import { stepMotion, unstick, type Motion } from '../../src/player/movement';
import { MOVEMENT } from '../../src/world/config/movement';

const run = (fps: number, secs: number, input: { forward: number; turn: number; run: boolean }, m: Motion = { speed: 0, turn: 0 }) => {
  let dist = 0;
  for (let i = 0; i < fps * secs; i++) { m = stepMotion(m, input, 1 / fps); dist += m.speed / fps; }
  return { m, dist };
};

describe('movement', () => {
  it('reaches the approved walking and running speeds, easing in', () => {
    expect(MOVEMENT.walk).toBe(2.4); expect(MOVEMENT.run).toBe(3.2);
    expect(run(60, 0.1, { forward: 1, turn: 0, run: false }).m.speed).toBeLessThan(MOVEMENT.walk);
    expect(run(60, 1, { forward: 1, turn: 0, run: false }).m.speed).toBeCloseTo(2.4);
    expect(run(60, 2, { forward: 1, turn: 0, run: true }).m.speed).toBeCloseTo(MOVEMENT.run);
  });
  it('stops within a short distance and is frame-rate independent', () => {
    const walking = { speed: 2.4, turn: 0 };
    const stop = run(60, 1, { forward: 0, turn: 0, run: false }, walking);
    expect(stop.m.speed).toBe(0);
    expect(stop.dist).toBeLessThan(0.25);
    const a = run(20, 3, { forward: 1, turn: 0, run: false }).dist, b = run(60, 3, { forward: 1, turn: 0, run: false }).dist;
    expect(Math.abs(a - b)).toBeLessThan(0.1);
  });
  it('eases turning to the configured rate', () => {
    expect(run(60, 0.05, { forward: 0, turn: 1, run: false }).m.turn).toBeLessThan(MOVEMENT.turnRate * 0.5);
    expect(run(60, 1, { forward: 0, turn: 1, run: false }).m.turn).toBeCloseTo(MOVEMENT.turnRate, 2);
  });
  it('steps out of a collider to the nearest free spot', () => {
    const blocked = (x: number, z: number) => Math.abs(x) < 0.5 && Math.abs(z) < 2;
    const p = unstick(0.2, 0, blocked)!;
    expect(blocked(p.x, p.z)).toBe(false);
    expect(Math.hypot(p.x - 0.2, p.z)).toBeLessThan(0.45);
    expect(unstick(3, 3, blocked)).toBeNull();
  });
});

describe('the joystick pushed to its edge is the faster pace', () => {
  it('starts near the edge and does not flicker just inside it', () => {
    expect(joystickPace(0.9, false)).toBe(false)
    expect(joystickPace(0.97, false)).toBe(true)
    expect(joystickPace(0.9, true)).toBe(true)
    expect(joystickPace(0.7, true)).toBe(false)
  })
  it('changes between walk and brisk walk over about a third of a second', () => {
    const walking = run(60, 1, { forward: 1, turn: 0, run: false }).m
    const soon = run(60, 0.1, { forward: 1, turn: 0, run: true }, walking).m.speed
    expect(soon).toBeGreaterThan(MOVEMENT.walk); expect(soon).toBeLessThan(MOVEMENT.run - 0.3)
    expect(run(60, 0.5, { forward: 1, turn: 0, run: true }, walking).m.speed).toBeCloseTo(MOVEMENT.run)
  })
})
