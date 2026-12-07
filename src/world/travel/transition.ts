/**
 * Quick travel transitions (pure): a soft fade to warm mist and back, or a short glide for a near, clear hop.
 * Never an instant jump. Reduce motion = fade only (a little shorter).
 */

export interface TransitionTiming {
  fadeOut: number; hold: number; fadeIn: number;
  reducedFadeOut: number; reducedHold: number; reducedFadeIn: number;
  glideMaxDistance: number; glideMs: number;
}

export type TransitionPlan =
  | { kind: 'fade'; fadeOut: number; hold: number; fadeIn: number; total: number; moveAt: number }
  | { kind: 'glide'; total: number };

/** Fade or glide: a glide only for a short hop with a clear straight line, and never with reduce motion. */
export function planTransition(distance: number, reducedMotion: boolean, lineClear: boolean, t: TransitionTiming): TransitionPlan {
  if (!reducedMotion && lineClear && distance <= t.glideMaxDistance) return { kind: 'glide', total: t.glideMs };
  const fadeOut = reducedMotion ? t.reducedFadeOut : t.fadeOut;
  const hold = reducedMotion ? t.reducedHold : t.hold;
  const fadeIn = reducedMotion ? t.reducedFadeIn : t.fadeIn;
  return { kind: 'fade', fadeOut, hold, fadeIn, total: fadeOut + hold + fadeIn, moveAt: fadeOut + hold / 2 };
}

const smooth = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

/**
 * The transition at time ms since it began: mist opacity (0..1), how far along the move is (0 = still at the start,
 * 1 = at the arrival) and whether it has finished. A fade moves in one step while the mist is full.
 */
export function sampleTransition(plan: TransitionPlan, ms: number): { mist: number; move: number; done: boolean } {
  const done = ms >= plan.total;
  if (plan.kind === 'glide') {
    const k = smooth(ms / plan.total);
    // a faint veil in the middle of the glide softens the motion
    return { mist: 0.18 * Math.sin(Math.PI * Math.min(1, Math.max(0, ms / plan.total))), move: k, done };
  }
  const { fadeOut, hold } = plan;
  let mist: number;
  if (ms <= fadeOut) mist = smooth(ms / fadeOut);
  else if (ms <= fadeOut + hold) mist = 1;
  else mist = 1 - smooth((ms - fadeOut - hold) / plan.fadeIn);
  return { mist: done ? 0 : mist, move: ms >= plan.moveAt ? 1 : 0, done };
}

/** Whether the straight line between two points stays walkable (sampled every `step` metres). */
export function lineClear(ax: number, az: number, bx: number, bz: number, blocked: (x: number, z: number) => boolean, step = 0.5): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(d / step));
  for (let i = 1; i < n; i++) if (blocked(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
  return true;
}

/** Shortest-way heading blend (radians) for a glide. */
export function lerpAngle(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
