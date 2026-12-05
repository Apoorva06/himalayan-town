// Phase 2 characters: behaviour runner determinism, events once per action, chai scheduler ranges, anchor resolution,
// npcs.json validity, and no lights in the character code.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { rng } from '../../src/anim/random'
import { BehaviourRunner, strikePhase } from '../../src/characters/npc/runner'
import { CHAI, chaiBout, chaiGap } from '../../src/characters/npc/chai'
import { plannerFor } from '../../src/characters/npc/routines'
import { NPC_CONFIG, npcConfigErrors, runnerFor } from '../../src/characters/npc/config'
import { resolveAnchor, type VenueAnchors } from '../../src/characters/npc/anchors'
import { MT, toWorld as mtWorld } from '../../src/world/config/mountainTable'
import { HOF, ROT_Y, toWorld as hofWorld } from '../../src/world/config/houseOfFortune'
import { STRIKE_AT, STRIKE_CYCLE } from '../../src/characters/clips'
import { classifyColour } from '../../src/characters/body'

const chai = () => runnerFor(NPC_CONFIG.npcs.find((n) => n.id === 'mt_chai_maker')!)

describe('behaviour runner', () => {
  it('is deterministic: same seed -> same plan, whichever order times are asked in', () => {
    const a = chai(), b = chai()
    const ts = [0, 3, 50, 400, 1200, 2.5, 900]
    for (const t of [...ts].sort((x, y) => x - y)) a.at(t)
    for (const t of ts) expect(b.at(t).step).toEqual(a.at(t).step)
    expect(JSON.stringify(a.cycle(5))).toBe(JSON.stringify(chai().cycle(5)))
  })
  it('different seeds give different plans', () => {
    const p = plannerFor(NPC_CONFIG.routines.chai_cycle)
    expect(JSON.stringify(new BehaviourRunner(p, 1).cycle(0))).not.toBe(JSON.stringify(new BehaviourRunner(p, 2).cycle(0)))
  })
  it('cycles tile time with no gaps', () => {
    const r = chai()
    for (let k = 1; k < 20; k++) expect(r.cycle(k).start).toBeCloseTo(r.cycle(k - 1).start + r.cycle(k - 1).dur, 9)
  })
  it('fires every runner event exactly once, whatever the frame steps', () => {
    for (const seed of [1, 7, 99]) {
      const r = runnerFor({ ...NPC_CONFIG.npcs[0], seed })
      const expected: string[] = []
      for (let k = 0; ; k++) {
        const c = r.cycle(k)
        if (c.start > 1500) break
        for (const s of c.steps) for (const e of s.events ?? []) { const at = c.start + s.start + e.t; if (at > 0 && at <= 1500) expected.push(`${e.event}@${at.toFixed(6)}`) }
      }
      const got: string[] = []
      const rand = rng(seed)
      let t = 0
      while (t < 1500) { const t1 = Math.min(1500, t + 0.004 + rand() * 0.08); r.eventsBetween(t, t1, (e, at) => got.push(`${e.event}@${at.toFixed(6)}`)); t = t1 }
      expect(got).toEqual(expected)
      expect(expected.filter((e) => e.startsWith('chai.strike')).length).toBeGreaterThan(5)
    }
  })
  it('shared scene seed: musicians and audience agree on the piece', () => {
    const mus = NPC_CONFIG.npcs.find((n) => n.id === 'kh_santoor')!, aud = NPC_CONFIG.npcs.find((n) => n.id === 'kh_audience_2')!
    const a = runnerFor(mus), b = runnerFor(aud)
    for (let k = 0; k < 5; k++) {
      const play = a.cycle(k).steps.find((s) => s.label === 'performance')!
      const clapStart = b.cycle(k).steps.find((s) => s.label === 'applause')!.start
      expect(clapStart).toBeCloseTo(play.start + play.dur, 6)
      expect(a.cycle(k).dur).toBeCloseTo(b.cycle(k).dur, 6)
    }
  })
})

describe('chai-cycle scheduler (TECHNICAL_SPEC §6.2)', () => {
  it('gaps, strike counts and intervals stay in range', () => {
    const r = rng(42)
    let sum = 0
    for (let i = 0; i < 2000; i++) {
      const g = chaiGap(r); sum += g
      expect(g).toBeGreaterThanOrEqual(CHAI.gapMin); expect(g).toBeLessThanOrEqual(CHAI.gapMax)
      const b = chaiBout(r)
      expect(b.strikes.length).toBeGreaterThanOrEqual(6); expect(b.strikes.length).toBeLessThanOrEqual(14)
      for (let k = 1; k < b.strikes.length; k++) {
        const d = b.strikes[k] - b.strikes[k - 1]
        expect(d).toBeGreaterThanOrEqual(CHAI.intervalMin - CHAI.jitter - 1e-9); expect(d).toBeLessThanOrEqual(CHAI.intervalMax + CHAI.jitter + 1e-9)
      }
      expect(b.gains[b.gains.length - 1]).toBeLessThan(0)
    }
    expect(sum / 2000).toBeGreaterThan(120); expect(sum / 2000).toBeLessThan(160)
  })
  it('the pestle impact is phase-locked to each scheduled strike', () => {
    const s = [0.35, 0.9, 1.5, 2.02]
    for (const t of s) expect(strikePhase(s, t, STRIKE_AT, STRIKE_CYCLE)).toBeCloseTo(STRIKE_AT, 9)
    expect(strikePhase(s, 0, STRIKE_AT, STRIKE_CYCLE)).toBe(0)
    expect(strikePhase(s, 9, STRIKE_AT, STRIKE_CYCLE)).toBe(STRIKE_CYCLE)
  })
})

describe('anchors and config', () => {
  const venues: Record<string, VenueAnchors> = {
    mountain_table: { data: MT, toWorld: mtWorld, rotDeg: 0 },
    fortune_cabin: { data: HOF, toWorld: (x, z) => hofWorld(x, z), rotDeg: (ROT_Y * 180) / Math.PI },
  }
  it('resolves venue anchors from their exported data', () => {
    const a = resolveAnchor({ venue: 'mountain_table', ref: 'anchors.CHAI_MAKER', faceDeg: 10 }, venues)!
    const w = mtWorld(MT.anchors.CHAI_MAKER[0], MT.anchors.CHAI_MAKER[1])
    expect(a.x).toBeCloseTo(w.x); expect(a.z).toBeCloseTo(w.z); expect(a.yawDeg).toBe(10)
    const s = resolveAnchor({ venue: 'fortune_cabin', ref: 'anchors.tarot_room.reader_seat', pose: 'chair' }, venues)!
    const seat = HOF.anchors.tarot_room.reader_seat, sw = hofWorld(seat.x, seat.z)
    expect(s.x).toBeCloseTo(sw.x); expect(s.y).toBeCloseTo(seat.y); expect(s.yawDeg).toBeCloseTo(seat.faceDeg + (ROT_Y * 180) / Math.PI)
  })
  it('missing venues or refs resolve to null (the NPC is skipped, never misplaced)', () => {
    expect(resolveAnchor({ venue: 'nowhere', ref: 'a' }, venues)).toBeNull()
    expect(resolveAnchor({ venue: 'mountain_table', ref: 'anchors.NOPE' }, venues)).toBeNull()
  })
  it('every static-venue NPC anchor resolves', () => {
    for (const n of NPC_CONFIG.npcs.filter((n) => n.anchor.venue in venues)) expect(resolveAnchor(n.anchor, venues), n.id).not.toBeNull()
  })
  it('the Kashmiri hall anchors exist in its venue.json', () => {
    const nav = JSON.parse(readFileSync('public/assets/venues/kashmiri/venue.json', 'utf-8')).nav
    const v = { kashmiri_hall: { data: nav, toWorld: (x: number, y: number) => ({ x, z: -y }), rotDeg: 0 } }
    for (const n of NPC_CONFIG.npcs.filter((n) => n.anchor.venue === 'kashmiri_hall')) expect(resolveAnchor(n.anchor, v), n.id).not.toBeNull()
  })
  it('npcs.json is valid (looks, routines, clips, unique ids)', () => {
    expect(npcConfigErrors()).toEqual([])
  })
  it('palette classification of the CC0 body', () => {
    expect(classifyColour(0.95, 0.8, 0.3)).toBe('hair')
    expect(classifyColour(0.3, 0.45, 0.8)).toBe('bottom')
    expect(classifyColour(0.05, 0.05, 0.05)).toBe('eye')
  })
})

describe('no lights', () => {
  it('character code adds no three.js lights (emissive and sprites only)', () => {
    const files: string[] = []
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f) && !p.includes('gallery')) files.push(p) } }
    walk('src/characters')
    expect(files.length).toBeGreaterThan(8)
    for (const f of files) expect(readFileSync(f, 'utf-8'), f).not.toMatch(/PointLight|SpotLight|pointLight|spotLight|RectAreaLight/)
  })
})
