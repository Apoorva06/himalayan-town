// Seeded randomness and one-shot pools (A01.4). Pure and deterministic for a given seed.

/** mulberry32: small, fast, seedable PRNG returning [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const uniform = (r: () => number, lo: number, hi: number) => lo + (hi - lo) * r()
export const intIn = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

/** Standard normal via Box–Muller. */
export function gaussian(r: () => number): number {
  const u = Math.max(r(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}

/**
 * Random pick without obvious repetition: a shuffle bag that also never repeats any of the last
 * `memory` picks (default: half the pool), including across bag refills.
 */
export class NoRepeatPool {
  private bag: number[] = []
  private recent: number[] = []
  private readonly r: () => number
  private readonly n: number
  private readonly memory: number

  constructor(size: number, seed: number, memory?: number) {
    this.n = size
    this.r = rng(seed)
    this.memory = Math.min(Math.max(0, size - 1), memory ?? Math.floor(size / 2))
  }

  next(): number {
    if (this.n <= 1) return 0
    if (this.bag.length === 0) {
      this.bag = Array.from({ length: this.n }, (_, i) => i)
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.r() * (i + 1))
        ;[this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]
      }
    }
    let k = this.bag.findIndex((v) => !this.recent.includes(v))
    if (k < 0) k = 0
    const v = this.bag.splice(k, 1)[0]
    this.recent.push(v)
    if (this.recent.length > this.memory) this.recent.shift()
    return v
  }
}

/** Ambient one-shot emitter: next event time with a gap drawn uniformly in [minGap, maxGap] seconds. */
export interface EmitterSpec { sound: string; minGap: number; maxGap: number; gainDb?: [number, number]; rate?: [number, number] }

export function* emitterTimeline(spec: EmitterSpec, poolSize: number, seed: number, start = 0) {
  const r = rng(seed)
  const pool = new NoRepeatPool(poolSize, seed ^ 0x9e3779b9)
  let t = start + uniform(r, spec.minGap * 0.3, spec.maxGap)
  for (;;) {
    const [g0, g1] = spec.gainDb ?? [-2, 2]
    const [r0, r1] = spec.rate ?? [0.96, 1.04]
    yield { t, sound: spec.sound, variant: pool.next(), gainDb: uniform(r, g0, g1), rate: uniform(r, r0, r1) }
    t += uniform(r, spec.minGap, spec.maxGap)
  }
}
