// Avatar locomotion blending (test only; see docs/animation/AVATAR_ANIMATION_PLAN.md). Pure functions.

export interface LocoWeights { idle: number; walk: number; run: number }

/** Blend weights for a ground speed (m/s): idle -> walk up to the walk clip's natural speed, walk -> run beyond it. */
export function locomotionWeights(speed: number, walkSpeed: number, runSpeed: number, out: LocoWeights): LocoWeights {
  const s = Math.max(0, speed)
  if (s <= walkSpeed) {
    const k = Math.min(1, s / Math.max(1e-3, walkSpeed * 0.5)) // full walk weight by half the walk speed
    out.idle = 1 - k; out.walk = k; out.run = 0
  } else {
    const k = Math.min(1, (s - walkSpeed) / Math.max(1e-3, runSpeed - walkSpeed))
    out.idle = 0; out.walk = 1 - k; out.run = k
  }
  return out
}

/** Playback rate that keeps the feet planted: ground speed / the clip's own foot speed, clamped to a natural range. */
export function clipTimeScale(speed: number, clipSpeed: number, lo = 0.6, hi = 1.7): number {
  if (clipSpeed <= 0) return 1
  return Math.min(hi, Math.max(lo, speed / clipSpeed))
}

/**
 * The speed an in-place walk or run clip "wants": while a foot is planted it slides backwards at the body's ground
 * speed. Given foot samples over one cycle (time, height, forward position), take the frames where the foot is within
 * `tol` metres of its lowest point and return the median backward speed.
 */
export function footSpeedFromSamples(t: number[], y: number[], z: number[], tol = 0.02): number {
  const minY = Math.min(...y)
  const v: number[] = []
  for (let i = 1; i < t.length; i++) {
    if (y[i] - minY > tol || y[i - 1] - minY > tol) continue
    const dt = t[i] - t[i - 1]
    if (dt > 0) v.push(Math.abs(z[i] - z[i - 1]) / dt)
  }
  if (!v.length) return 0
  v.sort((a, b) => a - b)
  return v[Math.floor(v.length / 2)]
}
