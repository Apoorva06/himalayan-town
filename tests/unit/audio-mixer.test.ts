// A05.2–A05.5: the pure zone mixer. T01 / AUD-01 / AUD-02 audio-bleed limits, quiet zones, no venue bleed,
// equal-power crossfades and the 1.5 s smoothing.
import { describe, expect, it } from 'vitest'
import { mix, smoothToward, sourceFactor, toDb, zoneShares } from '../../src/audio/mixer'
import type { SoundscapeConfig, Vec2 } from '../../src/audio/types'
import example from '../../src/audio/soundscape.example.json'

const cfg = example as unknown as SoundscapeConfig
const zone = (id: string) => cfg.zones.find((z) => z.id === id)!
const centre = (id: string): Vec2 => ({ x: zone(id).shape.x, z: zone(id).shape.z })
const stageAt = (p: Vec2) => mix(p, cfg).audible['stage-music']
const REF = stageAt(centre('square'))
const stageDb = (p: Vec2) => toDb(stageAt(p) / REF)

/** Points spread over a zone's shape (centre, rings / grid out to the edge). */
function pointsIn(id: string): Vec2[] {
  const s = zone(id).shape
  const pts: Vec2[] = []
  if (s.type === 'circle') {
    for (let r = 0; r <= s.r; r += s.r / 4) for (let a = 0; a < 2 * Math.PI; a += Math.PI / 6) pts.push({ x: s.x + r * Math.cos(a), z: s.z + r * Math.sin(a) })
  } else {
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) pts.push({ x: s.x - s.w / 2 + (s.w * i) / 4, z: s.z - s.d / 2 + (s.d * j) / 4 })
  }
  return pts
}

describe('T01 / AUD-01: stage music bleed (example layout)', () => {
  it('square is the 0 dB reference', () => expect(stageDb(centre('square'))).toBeCloseTo(0, 6))
  it('main bonfire ≤ −18 dB everywhere in the clearing', () => {
    for (const p of pointsIn('bonfire')) expect(stageDb(p)).toBeLessThanOrEqual(-18)
  })
  it('community hall ≤ −24 dB', () => { for (const p of pointsIn('hall')) expect(stageDb(p)).toBeLessThanOrEqual(-24) })
  it('café ≤ −14 dB', () => { for (const p of pointsIn('cafe')) expect(stageDb(p)).toBeLessThanOrEqual(-14) })
  it('spring and stars ≤ −60 dB (inaudible)', () => {
    for (const id of ['spring', 'stars']) for (const p of pointsIn(id)) expect(stageDb(p)).toBeLessThanOrEqual(-60)
  })
  it('music allowance equals the configured zone value at zone centres', () => {
    for (const id of ['square', 'cafe', 'spring', 'bonfire', 'fortune', 'hall', 'stars']) {
      expect(mix(centre(id), cfg).musicGain).toBeCloseTo(zone(id).musicAllowance, 6)
    }
    expect(mix({ x: 0, z: 80 }, cfg).musicGain).toBeCloseTo(cfg.outdoor.musicAllowance, 6) // lanes 0.5
  })
})

describe('AUD-02: community stage and main stage isolated (≤ −24 dB)', () => {
  it('community stage at the main-stage audience', () => {
    const own = mix(centre('hall'), cfg).audible['community-stage']
    for (const p of pointsIn('square')) expect(toDb(mix(p, cfg).audible['community-stage'] / own)).toBeLessThanOrEqual(-24)
  })
  it('main stage at the community-hall audience', () => {
    for (const p of pointsIn('hall')) expect(stageDb(p)).toBeLessThanOrEqual(-24)
  })
})

describe('no bleed between neighbouring venues', () => {
  it('the current zone takes priority: inside a zone its share is 1', () => {
    for (const id of ['cafe', 'spring', 'fortune', 'hall']) {
      const m = mix(centre(id), cfg)
      expect(m.current).toBe(id)
      expect(m.shares[id]).toBe(1)
    }
  })
  it('the hidden spring overrides the café feather behind it', () => {
    for (const p of pointsIn('spring')) expect(zoneShares(cfg.zones, p).shares.spring).toBe(1)
  })
  it('café sources (chai counter, adrak) are below −60 dB at the spring and occluded outside', () => {
    const counter = { id: 'c', sound: '', bus: 'ambient' as const, pos: { x: 44, z: -2 }, zone: 'cafe' }
    for (const p of pointsIn('spring')) {
      const { shares, outside } = zoneShares(cfg.zones, p)
      expect(toDb(sourceFactor(counter, cfg.zones, shares, outside, 0.5).gain)).toBeLessThanOrEqual(-60)
    }
    const door = zoneShares(cfg.zones, { x: 40, z: -12 }) // in the lane outside the café
    const f = sourceFactor(counter, cfg.zones, door.shares, door.outside, 0.5)
    expect(toDb(f.gain)).toBeCloseTo(-12, 0) // wall: −12 dB
    expect(f.lowpass).toBeLessThan(2000) // and ~1.5 kHz low-pass
  })
  it('an indoor venue hears another indoor venue at ≤ −24 dB before distance', () => {
    const p = centre('fortune')
    const { shares, outside } = zoneShares(cfg.zones, p)
    const cafeSrc = { id: 'x', sound: '', bus: 'ambient' as const, pos: centre('cafe'), zone: 'cafe' }
    expect(toDb(sourceFactor(cafeSrc, cfg.zones, shares, outside, 0.5).gain)).toBeLessThanOrEqual(-24)
  })
  it('unowned nature sources (the stream) stay audible in quiet zones', () => {
    expect(mix(centre('spring'), cfg).sourceGains.stream).toBe(1)
  })
})

describe('AUD-06: crossfades', () => {
  it('walking café → lane → square, total bed power changes < 3 dB per second at walking pace', () => {
    const path: Vec2[] = []
    for (let x = 40; x >= 0; x -= 0.14) path.push({ x, z: x > 20 ? 0 : 0 }) // 1.4 m/s at 10 Hz
    const power = path.map((p) => Object.values(mix(p, cfg).bedGains).reduce((a, g) => a + g * g, 0))
    for (let i = 10; i < power.length; i++) expect(Math.abs(10 * Math.log10(power[i] / power[i - 10]))).toBeLessThan(3)
  })
  it('smoothing reaches ≥ 95% of a change after 1.5 s and has no jump in the first frame', () => {
    let g = 0
    for (let t = 0; t < 1.5; t += 1 / 60) g = smoothToward(g, 1, 1 / 60)
    expect(g).toBeGreaterThanOrEqual(0.95)
    expect(smoothToward(0, 1, 1 / 60)).toBeLessThan(0.05)
  })
})
