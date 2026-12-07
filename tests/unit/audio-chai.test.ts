// A03.5: chai-cycle scheduler (ADK-N1, ADK-N2, ADK-N6, ADK-F1, ADK-F2). Seeded, so results are repeatable.
import { describe, expect, it } from 'vitest'
import { chaiCycles, chaiTimeline } from '../../src/audio/chai'

const EIGHT_HOURS = 8 * 3600
const bouts = chaiTimeline(42, EIGHT_HOURS)

describe('ADK-F1: frequency over an 8-hour simulation', () => {
  it('gap between cycles is 60–300 s with a mean of 120–180 s', () => {
    const gaps: number[] = []
    for (let i = 1; i < bouts.length; i++) gaps.push(bouts[i].start - bouts[i - 1].tail[3].t)
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(60)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(300)
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
    expect(mean).toBeGreaterThanOrEqual(120)
    expect(mean).toBeLessThanOrEqual(180)
  })
  it('6–14 strikes per bout, 0.45–0.75 s apart', () => {
    for (const b of bouts) {
      expect(b.strikes.length).toBeGreaterThanOrEqual(6)
      expect(b.strikes.length).toBeLessThanOrEqual(14)
      for (let i = 1; i < b.strikes.length; i++) {
        const iv = b.strikes[i].t - b.strikes[i - 1].t
        expect(iv).toBeGreaterThanOrEqual(0.45 - 1e-9)
        expect(iv).toBeLessThanOrEqual(0.75 + 1e-9)
      }
    }
    expect(new Set(bouts.map((b) => b.strikes.length)).size).toBeGreaterThan(6) // the whole range is used
  })
})

describe('ADK-F2: duty cycle', () => {
  it('crushing is audible ≤ 10% of café time', () => {
    const busy = bouts.reduce((a, b) => a + (b.strikes[b.strikes.length - 1].t - b.strikes[0].t + 0.4) + (b.scrape ? 1.2 : 0), 0)
    expect(busy / EIGHT_HOURS).toBeLessThanOrEqual(0.1)
  })
})

describe('ADK-N1: variation', () => {
  it('never the same sample twice in a row; gain ±2 dB (last −4), rate ±4%', () => {
    for (const b of bouts) {
      for (let i = 1; i < b.strikes.length; i++) expect(b.strikes[i].variant).not.toBe(b.strikes[i - 1].variant)
      b.strikes.forEach((s, i) => {
        const last = i === b.strikes.length - 1
        expect(s.gainDb).toBeGreaterThanOrEqual(last ? -6 : -2)
        expect(s.gainDb).toBeLessThanOrEqual(last ? -2 : 2)
        expect(s.rate).toBeGreaterThanOrEqual(0.96)
        expect(s.rate).toBeLessThanOrEqual(1.04)
      })
    }
  })
  it('no two of 200 bouts share the same sample/timing sequence', () => {
    const keys = bouts.slice(0, 200).map((b) => b.strikes.map((s) => `${s.sound}:${s.variant}:${(s.t - b.start).toFixed(3)}`).join('|'))
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('mortar characters rotate within a session', () => {
    expect(new Set(bouts.slice(0, 10).map((b) => b.strikes[0].sound)).size).toBeGreaterThanOrEqual(2)
  })
})

describe('ADK-N2: bout shape', () => {
  it('intervals shorten slightly mid-bout; final strike quieter than the bout median', () => {
    let mid = 0, edge = 0, nm = 0, ne = 0
    for (const b of bouts) {
      const iv = b.strikes.slice(1).map((s, i) => s.t - b.strikes[i].t)
      const m = Math.floor(iv.length / 2)
      mid += iv[m]; nm++
      edge += (iv[0] + iv[iv.length - 1]) / 2; ne++
      const gains = b.strikes.map((s) => s.gainDb).sort((a, c) => a - c)
      expect(b.strikes[b.strikes.length - 1].gainDb).toBeLessThan(gains[Math.floor(gains.length / 2)])
    }
    expect(mid / nm).toBeLessThan(edge / ne)
  })
  it('the scrape tail appears in 35–65% of 1,000 bouts', () => {
    const gen = chaiCycles(7)
    let n = 0
    for (let i = 0; i < 1000; i++) if (gen.next().value!.scrape) n++
    expect(n).toBeGreaterThanOrEqual(350)
    expect(n).toBeLessThanOrEqual(650)
  })
})

describe('ADK-N6: context', () => {
  it('kettle → bubbling → pour → cup follows 10–30 s after every bout', () => {
    for (const b of bouts) {
      const end = b.scrape ? b.scrape.t + 1.2 : b.strikes[b.strikes.length - 1].t
      const d = b.tail[0].t - end
      expect(d).toBeGreaterThanOrEqual(10)
      expect(d).toBeLessThanOrEqual(30)
      expect(b.tail.map((e) => e.type)).toEqual(['kettle', 'bubbling', 'pour', 'cup'])
    }
  })
  it('is deterministic for a seed', () => {
    expect(chaiTimeline(5, 3600)).toEqual(chaiTimeline(5, 3600))
    expect(chaiTimeline(5, 3600)).not.toEqual(chaiTimeline(6, 3600))
  })
})
