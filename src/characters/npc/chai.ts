// The chai-cycle scheduler (TECHNICAL_SPEC §6.2), pure and seeded: the same numbers drive the sound (adrak kutna
// strikes) and the chai-maker's pestle, so a strike is only ever heard when it is seen.
//   wait: mean 150 s, clamped to [60, 300]
//   bout: 6-14 strikes, 0.45-0.75 s apart (+-40 ms jitter), a slight speed-up mid-bout, a softer final strike,
//         a scrape / grind tail half the time
export interface ChaiBout { strikes: number[]; gains: number[]; scrape: boolean }

export const CHAI = { gapMean: 150, gapMin: 60, gapMax: 300, strikesMin: 6, strikesMax: 14, intervalMin: 0.45, intervalMax: 0.75, jitter: 0.04, scrapeChance: 0.5 } as const

/** Seconds between cycles: exponential around the mean, clamped. */
export function chaiGap(r: () => number): number {
  const e = -Math.log(1 - Math.min(0.999999, r())) * (CHAI.gapMean - CHAI.gapMin)
  return Math.min(CHAI.gapMax, Math.max(CHAI.gapMin, CHAI.gapMin + e))
}

/** One bout: strike times from 0 (the first strike lands after a short lift), gains (dB) and the scrape tail. */
export function chaiBout(r: () => number): ChaiBout {
  const n = CHAI.strikesMin + Math.floor(r() * (CHAI.strikesMax - CHAI.strikesMin + 1))
  const base = CHAI.intervalMin + r() * (CHAI.intervalMax - CHAI.intervalMin)
  const strikes: number[] = [], gains: number[] = []
  let t = 0.35
  for (let i = 0; i < n; i++) {
    strikes.push(t)
    // speed-up in the middle third of the bout, back to the base rhythm at the end
    const mid = i / Math.max(1, n - 1)
    const k = mid > 0.33 && mid < 0.67 ? 0.88 : 1
    const step = Math.min(CHAI.intervalMax, Math.max(CHAI.intervalMin, base * k)) + (r() * 2 - 1) * CHAI.jitter
    t += step
    gains.push(i === n - 1 ? -4 : (r() * 2 - 1) * 2)
  }
  return { strikes, gains, scrape: r() < CHAI.scrapeChance }
}
