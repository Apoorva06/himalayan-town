// A small flock that now and then lifts off a roof at dusk, circles once or twice over the street and settles again.
// Pure and deterministic (unit-tested); Birds.tsx draws it with one InstancedMesh.
import { rng, uniform } from '../random'

export interface FlockConfig {
  count: number
  /** seconds between lifts (only inside the dusk window) */
  minGap: number; maxGap: number
  /** seconds in the air */
  flight: [number, number]
  /** circle height above the roof and radius (m) */
  height: [number, number]
  radius: number
  /** time-of-day window (0 = dusk, 0.5 = twilight, 1 = night) in which the flock may lift on its own */
  window: [number, number]
}

export const DEFAULT_FLOCK: FlockConfig = { count: 9, minGap: 50, maxGap: 140, flight: [16, 26], height: [6, 11], radius: 11, window: [0, 0.55] }

export interface Perch { x: number; y: number; z: number; alongX: number; alongZ: number; length: number }

export class FlockTimeline {
  private r: () => number
  private cfg: FlockConfig
  nextLift: number
  liftAt = -1
  duration = 0
  constructor(cfg: FlockConfig, seed: number, start = 0) {
    this.cfg = cfg
    this.r = rng(seed)
    this.nextLift = start + uniform(this.r, cfg.minGap * 0.3, cfg.maxGap * 0.6)
  }

  flying(t: number) { return this.liftAt >= 0 && t < this.liftAt + this.duration }

  /** true when the flock should lift on its own now (inside the dusk window, not already flying). */
  shouldLift(t: number, timeOfDay: number): boolean {
    if (this.flying(t) || t < this.nextLift) return false
    if (timeOfDay < this.cfg.window[0] || timeOfDay > this.cfg.window[1]) {
      this.nextLift = t + uniform(this.r, this.cfg.minGap, this.cfg.maxGap)
      return false
    }
    return true
  }

  /** Start a flight (own schedule or an event); the next one is scheduled after it lands. */
  lift(t: number) {
    if (this.flying(t)) return false
    this.liftAt = t
    this.duration = uniform(this.r, this.cfg.flight[0], this.cfg.flight[1])
    this.nextLift = t + this.duration + uniform(this.r, this.cfg.minGap, this.cfg.maxGap)
    return true
  }
}

const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }

export interface BirdPose { x: number; y: number; z: number; flap: number }

/** Position of bird i, `s` seconds into a flight of `dur` seconds (s outside the flight = on its perch spot). */
export function birdPose(i: number, n: number, s: number, dur: number, perch: Perch, cfg: FlockConfig, seed: number, out: BirdPose): BirdPose {
  const h = (k: number) => { const v = Math.sin((i + 1) * 12.9898 + seed * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v) }
  const along = (n > 1 ? i / (n - 1) - 0.5 : 0) * perch.length + (h(1) - 0.5) * 0.3
  const hx = perch.x + perch.alongX * along, hz = perch.z + perch.alongZ * along, hy = perch.y
  const w = s <= 0 || s >= dur ? 0 : smooth(0, 3.5 + h(2), s) * (1 - smooth(dur - 5 - h(3), dur - 0.3, s))
  if (w <= 0) { out.x = hx; out.y = hy; out.z = hz; out.flap = 0; return out }
  const R = cfg.radius * (0.8 + 0.4 * h(4))
  const H = cfg.height[0] + (cfg.height[1] - cfg.height[0]) * h(5)
  const om = (1.2 + 0.3 * h(6)) / Math.sqrt(R) // calmer turns on wider circles
  const th = s * om + h(7) * 0.6 + i * 0.12
  const cx = perch.x - perch.alongZ * R * 0.8, cz = perch.z + perch.alongX * R * 0.8 // circle beside the roof, over the street
  const px = cx + Math.cos(th) * R, pz = cz + Math.sin(th) * R
  const py = hy + H + Math.sin(s * 1.3 + i) * 0.6
  out.x = hx + (px - hx) * w
  out.z = hz + (pz - hz) * w
  out.y = hy + (py - hy) * Math.sin((w * Math.PI) / 2) // climb steeply, glide down at the end
  // wing beat: strong on take-off and landing, glides on the circle now and then
  const glide = Math.sin(s * 0.7 + i * 1.9) > 0.55 ? 0.25 : 1
  out.flap = Math.max(1 - smooth(0, 4, s) * (1 - glide), smooth(dur - 2.5, dur - 0.3, s))
  return out
}
