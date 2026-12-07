// Pure helpers for P2 weather and nature (unit-tested): snow accumulation, wind-chime strikes, harsingar fall.

/**
 * Snow cover 0..1 on upward surfaces after `minutes` of snowfall at `rate` (cover per minute at full snowfall),
 * starting from `start`, easing towards `max` (fresh snow settles fast on bare ground, slower as it deepens).
 */
export function snowCoverAt(minutes: number, start: number, rate: number, max = 1, intensity = 1): number {
  if (minutes <= 0 || rate <= 0 || intensity <= 0) return start
  const room = max - start
  return start + room * (1 - Math.exp((-rate * intensity * minutes) / Math.max(1e-3, room)))
}

/**
 * Wind chimes ring when a gust rises, not on a timer: a strike when the gust envelope crosses `threshold` upwards,
 * then at most one strike per `minGap` seconds while the gust stays high (chance grows with wind strength).
 */
export class ChimeTrigger {
  private last = -1e9
  private prevGust = 0
  private readonly threshold: number
  private readonly minGap: number
  constructor(threshold = 0.45, minGap = 0.7) { this.threshold = threshold; this.minGap = minGap }
  /** returns 0 (no strike) or a strike strength 0..1 */
  update(t: number, gust: number, strength: number, rnd: number): number {
    const rising = this.prevGust < this.threshold && gust >= this.threshold
    this.prevGust = gust
    if (t - this.last < this.minGap) return 0
    const chance = gust > this.threshold ? 0.08 + 0.25 * strength * gust : 0
    if (rising || rnd < chance) { this.last = t; return Math.min(1, 0.3 + gust * 0.5 + strength * 0.3) }
    return 0
  }
}

/** Harsingar (night jasmine) flower fall: phase 0..1 of flower i at time t; falls in the first 60 %, then rests. */
export function flowerPhase(t: number, seed: number, life: number): number {
  const off = (Math.sin(seed * 12.9898) * 43758.5453) % 1
  return (((t / life + Math.abs(off)) % 1) + 1) % 1
}
