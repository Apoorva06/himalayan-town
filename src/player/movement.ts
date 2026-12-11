import { MOVEMENT } from '../world/config/movement';

/**
 * One frame of the visitor's movement intent (pure; stabilisation C1/C2). Speeds and turning ease in and out (dt-based, so
 * the feel is the same at any frame rate); collisions are applied afterwards by slideMove.
 */
export interface Motion { speed: number; turn: number }
export interface MoveInput { forward: number; turn: number; run: boolean }

const ease = (from: number, to: number, perSecond: number, dt: number) => {
  const step = perSecond * dt;
  return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
};

export function stepMotion(m: Motion, input: MoveInput, dt: number, cfg = MOVEMENT): Motion {
  const top = input.forward >= 0 ? (input.run ? cfg.run : cfg.walk) : cfg.walk * cfg.backwards;
  const target = input.forward * top;
  // speeding up takes `accelerate` seconds to walking speed; slowing down (or reversing) takes `decelerate`
  const slowing = Math.abs(target) < Math.abs(m.speed) || Math.sign(target) !== Math.sign(m.speed);
  // between the walk and the brisk walk the change is gentler than starting or stopping
  const pacing = Math.sign(target) === Math.sign(m.speed) && Math.min(Math.abs(target), Math.abs(m.speed)) >= cfg.walk - 1e-6;
  const rate = pacing ? (cfg.run - cfg.walk) / cfg.paceChange : slowing ? cfg.walk / cfg.decelerate : cfg.walk / cfg.accelerate;
  const speed = ease(m.speed, target, rate, dt);
  const turnTarget = input.turn * cfg.turnRate;
  const turn = m.turn + (turnTarget - m.turn) * (1 - Math.exp(-dt / cfg.turnEase));
  return { speed, turn: Math.abs(turn) < 1e-4 && turnTarget === 0 ? 0 : turn };
}

/**
 * Stuck recovery (C2): if the visitor's spot is blocked (a venue loaded round them, a placement move, a door leaf), the
 * nearest free spot within `reach` metres, searched in rings outwards; null if none (they stay put).
 */
export function unstick(x: number, z: number, blocked: (x: number, z: number) => boolean, reach = MOVEMENT.unstickReach): { x: number; z: number } | null {
  if (!blocked(x, z)) return null;
  for (let r = 0.1; r <= reach + 1e-9; r += 0.1) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / 0.1));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!blocked(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
