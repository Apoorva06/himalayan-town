// Chai-cycle scheduler (TECHNICAL_SPEC §6.2, A03.5): pure and seeded.
// wait (60–300 s, mean ≈150) → adrak bout (6–14 strikes, 0.45–0.75 s apart, speed-up mid-bout, softer last strike,
// 50% scrape tail) → 10–30 s later: kettle boil → bubbling → pour → cup set down → repeat.
import { gaussian, intIn, NoRepeatPool, rng, uniform } from './random'

export type ChaiEventType = 'strike' | 'scrape' | 'kettle' | 'bubbling' | 'pour' | 'cup'

export interface ChaiEvent {
  t: number
  type: ChaiEventType
  /** Sound id (mortar character for strikes). */
  sound: string
  variant: number
  gainDb: number
  rate: number
}

export interface ChaiOptions {
  gapMean: number
  gapMin: number
  gapMax: number
  strikesMin: number
  strikesMax: number
  intervalMin: number
  intervalMax: number
  jitter: number
  scrapeChance: number
  kettleDelayMin: number
  kettleDelayMax: number
  /** Mortar characters (sound ids) used this session; one per bout, rotating. */
  characters: string[]
  /** Strike samples per character, and scrape samples. */
  strikeCount: number
  scrapeCount: number
  scrapeSound: string
}

export const CHAI_DEFAULTS: ChaiOptions = {
  gapMean: 150, gapMin: 60, gapMax: 300,
  strikesMin: 6, strikesMax: 14,
  intervalMin: 0.45, intervalMax: 0.75, jitter: 0.04,
  scrapeChance: 0.5,
  kettleDelayMin: 10, kettleDelayMax: 30,
  characters: ['cafe.adrak.steel', 'cafe.adrak.stone'],
  strikeCount: 8, scrapeCount: 3, scrapeSound: 'cafe.adrak.scrape',
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export interface Bout { start: number; strikes: ChaiEvent[]; scrape: ChaiEvent | null; tail: ChaiEvent[] }

/**
 * Infinite generator of chai cycles from time `start`. Each yielded Bout is self-contained, so the engine can
 * pull one cycle at a time and drop (not replay) cycles that fell due while the tab was hidden (ADK-F5).
 */
export function* chaiCycles(seed: number, start = 0, opts: Partial<ChaiOptions> = {}): Generator<Bout> {
  const o = { ...CHAI_DEFAULTS, ...opts }
  const r = rng(seed)
  const pools = new Map<string, NoRepeatPool>()
  const pool = (sound: string, n: number) => {
    if (!pools.has(sound)) pools.set(sound, new NoRepeatPool(n, (seed * 31 + pools.size * 7919) >>> 0, Math.floor(n / 2)))
    return pools.get(sound)!.next()
  }
  // per session: 2–3 characters in a seeded order
  const chars = [...o.characters].sort(() => r() - 0.5)
  let t = start
  let bout = 0
  for (;;) {
    t += clamp(o.gapMean + gaussian(r) * 60, o.gapMin, o.gapMax)
    const ch = chars[bout % chars.length]
    const n = intIn(r, o.strikesMin, o.strikesMax)
    const base = uniform(r, o.intervalMin + 0.03, o.intervalMax)
    const strikes: ChaiEvent[] = []
    let ts = t
    for (let i = 0; i < n; i++) {
      const last = i === n - 1
      strikes.push({
        t: ts, type: 'strike', sound: ch, variant: pool(ch, o.strikeCount),
        gainDb: uniform(r, -2, 2) - (last ? 4 : 0),
        rate: uniform(r, 0.96, 1.04),
      })
      // speed up in the middle of the bout (up to 8% shorter), plus timing jitter, kept within range
      const mid = Math.sin(Math.PI * (i + 0.5) / n)
      const iv = clamp(base * (1 - 0.08 * mid) + uniform(r, -o.jitter, o.jitter), o.intervalMin, o.intervalMax)
      ts += iv
    }
    const lastStrike = strikes[strikes.length - 1].t
    let end = lastStrike
    let scrape: ChaiEvent | null = null
    if (r() < o.scrapeChance) {
      end = lastStrike + uniform(r, 0.4, 0.8)
      scrape = { t: end, type: 'scrape', sound: o.scrapeSound, variant: pool(o.scrapeSound, o.scrapeCount), gainDb: uniform(r, -3, 0), rate: uniform(r, 0.96, 1.04) }
      end += 1.2
    }
    const k = end + uniform(r, o.kettleDelayMin, o.kettleDelayMax)
    const pour = k + uniform(r, 9, 13)
    const tail: ChaiEvent[] = [
      { t: k, type: 'kettle', sound: 'cafe.kettle.boil', variant: 0, gainDb: uniform(r, -2, 0), rate: 1 },
      { t: k + 6, type: 'bubbling', sound: 'cafe.chai.bubbling', variant: 0, gainDb: uniform(r, -3, 0), rate: 1 },
      { t: pour, type: 'pour', sound: 'cafe.pour.chai', variant: 0, gainDb: uniform(r, -2, 0), rate: uniform(r, 0.97, 1.03) },
      { t: pour + uniform(r, 4, 7), type: 'cup', sound: 'cafe.cup.setdown', variant: pool('cafe.cup.setdown', 3), gainDb: uniform(r, -2, 1), rate: uniform(r, 0.96, 1.04) },
    ]
    yield { start: t, strikes, scrape, tail }
    t = tail[tail.length - 1].t
    bout++
  }
}

/** All events of the cycles that start before `duration` seconds (for tests and the playground). */
export function chaiTimeline(seed: number, duration: number, opts: Partial<ChaiOptions> = {}): Bout[] {
  const out: Bout[] = []
  for (const b of chaiCycles(seed, 0, opts)) {
    if (b.start > duration) break
    out.push(b)
  }
  return out
}
