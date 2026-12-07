// A01.3, A01.4, A01.7, A04.1, A06.1, A06.4 and multiplayer safety: pools, format choice, ducking, voices, dedup.
import { describe, expect, it } from 'vitest'
import {
  chooseFormat, duckStep, EventDeduper, footstepParams, selectVoices, shouldPlay,
} from '../../src/audio/policy'
import { emitterTimeline, NoRepeatPool } from '../../src/audio/random'
import { DEFAULT_AUDIO_SETTINGS, parseAudioSettings } from '../../src/audio/settings'

describe('one-shot pools: no obvious repetition', () => {
  it('never repeats a sample within the last half of the pool, across 10,000 picks', () => {
    for (const n of [2, 3, 5, 8, 10]) {
      const pool = new NoRepeatPool(n, 123)
      const picks = Array.from({ length: 10000 }, () => pool.next())
      const memory = Math.floor(n / 2)
      let repeats = 0
      for (let i = 1; i < picks.length; i++) {
        for (let k = 1; k <= memory; k++) if (i - k >= 0 && picks[i] === picks[i - k]) repeats++
      }
      expect(repeats).toBe(0)
      const counts = Array.from({ length: n }, (_, v) => picks.filter((p) => p === v).length)
      for (const c of counts) expect(Math.abs(c - 10000 / n)).toBeLessThan(10000 / n * 0.1) // even use
    }
  })
  it('a pool of one always returns 0', () => expect(new NoRepeatPool(1, 1).next()).toBe(0))
  it('emitter gaps stay within [minGap, maxGap] and variants do not repeat back to back', () => {
    const gen = emitterTimeline({ sound: 'x', minGap: 4, maxGap: 15 }, 3, 9)
    let prev = gen.next().value!
    for (let i = 0; i < 2000; i++) {
      const e = gen.next().value!
      expect(e.t - prev.t).toBeGreaterThanOrEqual(4)
      expect(e.t - prev.t).toBeLessThanOrEqual(15)
      expect(e.variant).not.toBe(prev.variant)
      prev = e
    }
  })
})

describe('AUD-08: format choice by canPlayType', () => {
  it('Opus/WebM when supported ("probably" or "maybe"), else MP3', () => {
    expect(chooseFormat(() => 'probably')).toBe('webm')
    expect(chooseFormat(() => 'maybe')).toBe('webm')
    expect(chooseFormat(() => '')).toBe('mp3')
    expect(chooseFormat((m) => (m.includes('mpeg') ? 'probably' : ''))).toBe('mp3') // old Safari
  })
})

describe('AUD-04: ducking envelope', () => {
  it('reaches −6 dB within 150 ms and recovers within 1 s', () => {
    let db = 0
    for (let t = 0; t < 0.15 + 1e-9; t += 0.01) db = duckStep(db, true, 0.01)
    expect(db).toBeCloseTo(-6, 6)
    for (let t = 0; t < 1 + 1e-9; t += 0.01) db = duckStep(db, false, 0.01)
    expect(db).toBeCloseTo(0, 6)
  })
  it('never goes below −6 dB or above 0 dB', () => {
    expect(duckStep(-6, true, 1)).toBe(-6)
    expect(duckStep(0, false, 1)).toBe(0)
  })
})

describe('multiplayer safety', () => {
  it('a remote event id plays once; a new id plays; ids expire after the TTL', () => {
    const d = new EventDeduper(30)
    expect(d.accept('a', 0)).toBe(true)
    expect(d.accept('a', 1)).toBe(false)
    expect(d.accept('b', 2)).toBe(true)
    expect(d.accept('a', 40)).toBe(true)
  })
  it('local-only sounds never play for remote events', () => {
    expect(shouldPlay(true, 'remote')).toBe(false)
    expect(shouldPlay(true, 'local')).toBe(true)
    expect(shouldPlay(false, 'remote')).toBe(true)
  })
})

describe('AUD-09: voice limit', () => {
  it('keeps at most the limit, loudest first, and drops inaudible (< −60 dB) voices', () => {
    const audible: Record<string, number> = {}
    for (let i = 0; i < 50; i++) audible[`s${i}`] = (i + 1) / 50
    audible.silent = 0.0005
    const keep = selectVoices(audible, 32)
    expect(keep).toHaveLength(32)
    expect(keep[0]).toBe('s49')
    expect(keep).not.toContain('silent')
  })
})

describe('A04.1: footsteps', () => {
  it('faster walking is a little louder and brighter, within sane ranges', () => {
    const slow = footstepParams(1.0, 0.5), fast = footstepParams(3.5, 0.5)
    expect(fast.gainDb).toBeGreaterThan(slow.gainDb)
    expect(fast.rate).toBeGreaterThan(slow.rate)
    for (const s of [0, 1.4, 5]) for (const j of [0, 1]) {
      const p = footstepParams(s, j)
      expect(p.gainDb).toBeLessThanOrEqual(1.5)
      expect(p.rate).toBeGreaterThan(0.9)
      expect(p.rate).toBeLessThan(1.1)
    }
  })
})

describe('A06.1: audio settings', () => {
  it('falls back field by field and clamps', () => {
    expect(parseAudioSettings(null)).toEqual(DEFAULT_AUDIO_SETTINGS)
    expect(parseAudioSettings('{bad')).toEqual(DEFAULT_AUDIO_SETTINGS)
    const s = parseAudioSettings(JSON.stringify({ master: 2, buses: { music: 0.1 }, muted: true }))
    expect(s.master).toBe(1)
    expect(s.buses.music).toBe(0.1)
    expect(s.buses.ambient).toBe(DEFAULT_AUDIO_SETTINGS.buses.ambient)
    expect(s.muted).toBe(true)
  })
})
