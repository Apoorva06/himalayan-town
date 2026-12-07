// The single town wind. One direction, a base strength and slow gusts from deterministic value noise, so every client
// with the same seed and time sees the same gusts. AnimHub updates it once per frame and writes the shared uniforms
// (uWindDir, uWind, uGust). Cloth, lanterns, smoke and snow read those uniforms; the vegetation library's optional wind
// (vegUniforms.uWind / uTime in the trees branch) is driven through shareWindWith().
import { noise1 } from './random'

export interface WindConfig {
  /** direction the wind blows towards, degrees from +x towards +z */
  dirDeg: number
  /** base strength 0..1 (0.25 = a still December evening, 0.6 = breezy, 1 = strong) */
  strength: number
  /** how much gusts add on top, 0..1 */
  gust: number
  /** typical seconds between gust peaks */
  gustPeriod: number
  seed: number
}

export const DEFAULT_WIND: WindConfig = { dirDeg: 200, strength: 0.3, gust: 0.5, gustPeriod: 7, seed: 7 }

/** Gust envelope 0..1 at time t: two octaves of value noise, sharpened so gusts are occasional, not constant. */
export function gustAt(t: number, cfg: Pick<WindConfig, 'gustPeriod' | 'seed'>): number {
  const x = t / Math.max(0.5, cfg.gustPeriod)
  const n = 0.7 * noise1(x, cfg.seed) + 0.3 * noise1(x * 2.7 + 13.1, cfg.seed + 1)
  const s = Math.min(1, Math.max(0, (n - 0.35) / 0.55))
  return s * s * (3 - 2 * s)
}

/** Effective wind strength at time t (0..~2). Deterministic for a given config. */
export function windAt(t: number, cfg: WindConfig): number {
  return cfg.strength * (1 + cfg.gust * 1.6 * gustAt(t, cfg))
}

/** A {value} uniform, as three.js uses them. */
export interface U<T> { value: T }

export class TownWind {
  cfg: WindConfig
  /** current values (read by CPU animations; mirrored into uniforms) */
  strength = 0
  gust = 0
  dirX = 1
  dirZ = 0
  constructor(cfg: WindConfig = DEFAULT_WIND) { this.cfg = { ...cfg } }

  update(t: number) {
    const r = (this.cfg.dirDeg * Math.PI) / 180
    // the direction wanders a few degrees with the gusts
    const wobble = (noise1(t / 11, this.cfg.seed + 5) - 0.5) * 0.35
    this.dirX = Math.cos(r + wobble)
    this.dirZ = Math.sin(r + wobble)
    this.gust = gustAt(t, this.cfg)
    this.strength = this.cfg.strength * (1 + this.cfg.gust * 1.6 * this.gust)
  }
}

/** Vegetation hook: call once per frame after wind.update (AnimHub does this when given vegUniforms). */
export function shareWindWith(veg: { uWind: U<number>; uTime: U<number> }, wind: TownWind, t: number, scale = 1) {
  veg.uWind.value = wind.strength * scale
  veg.uTime.value = t
}
