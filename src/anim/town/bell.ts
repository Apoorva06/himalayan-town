// The temple bell, struck: a decaying pendulum that starts at the strike, so the movement and the sound (same
// 'temple.bell' event) begin on the same frame. Pure.

export const BELL = { amplitude: 0.2, period: 1.05, decay: 2.4 }

/** Swing angle (radians) `s` seconds after the strike (0 before it). Starts at rest moving outward: sin, not cos. */
export function bellSwing(s: number, b = BELL): number {
  if (s <= 0) return 0
  return b.amplitude * Math.exp(-s / b.decay) * Math.sin((2 * Math.PI * s) / b.period)
}

/** True once the swing is too small to see (the task stops updating). */
export const bellSettled = (s: number, b = BELL) => s > 0 && b.amplitude * Math.exp(-s / b.decay) < 0.002
