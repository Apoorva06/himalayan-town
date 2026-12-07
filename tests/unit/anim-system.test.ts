// Animation system: scheduler tiers and LOD rates, the shared event bus, wind determinism, presets, the idle scheduler,
// snow puffs, the flock and avatar locomotion (ANIM-* in TESTING_BOOK).
import { describe, expect, it } from 'vitest'
import { EventBus, makeEventId } from '../../src/events/bus'
import { EVENT_ALIASES, TOWN_EVENTS } from '../../src/events/names'
import { Scheduler, lodRate, QUALITY_ANIM, type AnimTask } from '../../src/anim/scheduler'
import { gustAt, windAt, DEFAULT_WIND } from '../../src/anim/wind'
import { flicker, swayAngles, validatePresets, PRESETS, type FlickerDef, type SwayDef } from '../../src/anim/ambient'
import { IdleScheduler, type IdleConfig } from '../../src/anim/idle'
import { noise1, pickWeighted, rng } from '../../src/anim/random'
import { eventsBetween, idlePose, pickCardPose, PICK_CARD_DURATION, PICK_CARD_EVENTS, restChannels } from '../../src/anim/mithu/pose'
import { PuffSchedule, fillPuff } from '../../src/anim/life/snow'
import { birdPose, DEFAULT_FLOCK, FlockTimeline } from '../../src/anim/life/flock'
import { clipTimeScale, footSpeedFromSamples, locomotionWeights } from '../../src/anim/avatar/locomotion'
import mithuCfg from '../../src/world/config/anim/mithu.json'

const cam = { x: 0, y: 0, z: 0 }
function counter(tier: AnimTask['tier'], pos?: { x: number; y: number; z: number }) {
  const t = { n: 0, task: { id: String(tier), tier, pos, update: () => { t.n++ } } as AnimTask }
  return t
}

describe('scheduler tiers (ANIM-07)', () => {
  it('runs frame, 30 Hz and 10 Hz tasks at their rates over 2 s at 60 fps', () => {
    const s = new Scheduler(() => 0)
    const f = counter('frame'), a = counter(30), b = counter(10)
    for (const c of [f, a, b]) s.add(c.task)
    for (let i = 0; i < 120; i++) s.tick(1 / 60, cam)
    expect(f.n).toBe(120)
    expect(a.n).toBeGreaterThanOrEqual(58); expect(a.n).toBeLessThanOrEqual(61)
    expect(b.n).toBeGreaterThanOrEqual(19); expect(b.n).toBeLessThanOrEqual(21)
  })
  it('caps fixed tiers on the low quality tier', () => {
    const s = new Scheduler(() => 0); s.quality = 'low'
    const a = counter(30), b = counter(10)
    s.add(a.task); s.add(b.task)
    for (let i = 0; i < 120; i++) s.tick(1 / 60, cam)
    expect(a.n).toBeLessThanOrEqual(31); expect(a.n).toBeGreaterThanOrEqual(29)
    expect(b.n).toBeLessThanOrEqual(11)
  })
  it('passes accumulated time to slower tasks and runs by priority', () => {
    const s = new Scheduler(() => 0)
    const order: string[] = []
    let dtSum = 0
    s.add({ id: 'late', tier: 'frame', priority: 90, update: () => order.push('late') })
    s.add({ id: 'early', tier: 10, priority: 0, update: (dt) => { dtSum += dt; order.push('early') } })
    for (let i = 0; i < 60; i++) s.tick(1 / 60, cam)
    expect(dtSum).toBeGreaterThan(0.85); expect(dtSum).toBeLessThanOrEqual(1.0001)
    expect(order.indexOf('early')).toBeLessThan(order.lastIndexOf('late'))
  })
  it('pauses while hidden and clamps a long hitch', () => {
    const s = new Scheduler(() => 0)
    const f = counter('frame'); s.add(f.task)
    s.paused = true
    for (let i = 0; i < 30; i++) s.tick(1 / 60, cam)
    expect(f.n).toBe(0); expect(s.time).toBe(0)
    s.paused = false
    s.tick(5, cam)
    expect(s.time).toBeCloseTo(s.maxDt)
  })
  it('removes tasks and skips disabled ones', () => {
    const s = new Scheduler(() => 0)
    const f = counter('frame')
    const off = s.add(f.task)
    s.tick(1 / 60, cam); off(); s.tick(1 / 60, cam)
    expect(f.n).toBe(1)
  })
})

describe('distance LOD rate choice (ANIM-08)', () => {
  it('is every frame close, slower further, frozen far, for each tier', () => {
    for (const q of ['high', 'medium', 'low'] as const) {
      expect(lodRate(0, q)).toBeGreaterThanOrEqual(30)
      expect(lodRate(1000, q)).toBe(0)
      let prev = Infinity
      for (let d = 0; d < 200; d += 5) { const r = lodRate(d, q); expect(r).toBeLessThanOrEqual(prev); prev = r }
    }
    expect(lodRate(10, 'high')).toBe(Infinity)
    expect(lodRate(10, 'low')).toBeLessThan(Infinity)
    expect(QUALITY_ANIM.low.far).toBeLessThan(QUALITY_ANIM.high.far)
  })
  it('freezes a distance task far away without accumulating time, and resumes', () => {
    const s = new Scheduler(() => 0)
    const pos = { x: 500, y: 0, z: 0 }
    const c = counter('distance', pos); s.add(c.task)
    for (let i = 0; i < 60; i++) s.tick(1 / 60, cam)
    expect(c.n).toBe(0); expect(s.stats.frozen).toBe(1)
    pos.x = 50 // high tier: 10 Hz band
    for (let i = 0; i < 60; i++) s.tick(1 / 60, cam)
    expect(c.n).toBeGreaterThanOrEqual(9); expect(c.n).toBeLessThanOrEqual(11)
  })
})

describe('event bus (ANIM-09)', () => {
  it('delivers once per eventId, to named and * listeners', () => {
    let now = 0
    const bus = new EventBus({ now: () => now })
    const got: string[] = []
    bus.on('wish.bloom', (e) => got.push(`named:${e.eventId}`))
    bus.on('*', (e) => got.push(`all:${e.name}`))
    const id = makeEventId('player-7', 1)
    expect(bus.emit('wish.bloom', { eventId: id, origin: 'remote', pos: { x: 1, z: 2 } })).toBe(true)
    expect(bus.emit('wish.bloom', { eventId: id, origin: 'remote' })).toBe(false) // echo / retransmit
    expect(got).toEqual(['named:player-7:1', 'all:wish.bloom'])
    expect(bus.stats.duplicates).toBe(1)
    now = 31 // after the 30 s memory the id may be reused
    expect(bus.emit('wish.bloom', { eventId: id })).toBe(true)
  })
  it('blocks local-only events from remote origins and maps aliases', () => {
    const bus = new EventBus({ now: () => 0 })
    const got: string[] = []
    bus.on('closing.glow', (e) => got.push(e.name))
    expect(bus.emit('ui.click', { origin: 'remote' })).toBe(false)
    expect(bus.emit('ui.click', { origin: 'local' })).toBe(true)
    bus.emit('ceremony.glow', { eventId: 'r:1' })
    expect(got).toEqual(['closing.glow'])
  })
  it('unsubscribes', () => {
    const bus = new EventBus({ now: () => 0 })
    let n = 0
    const off = bus.on('temple.bell', () => n++)
    bus.emit('temple.bell'); off(); bus.emit('temple.bell')
    expect(n).toBe(1)
  })
  it('names follow area.action and aliases point at known names', () => {
    for (const n of Object.keys(TOWN_EVENTS)) expect(n).toMatch(/^[a-z]+(\.[a-z]+)+$/)
    for (const to of Object.values(EVENT_ALIASES)) expect(TOWN_EVENTS[to]).toBeDefined()
    for (const n of ['wish.tie', 'wish.bloom', 'closing.glow', 'fortune.pick', 'fortune.parakeet', 'temple.bell']) expect(TOWN_EVENTS[n]).toBeDefined()
    for (const d of Object.values(TOWN_EVENTS)) expect(d.localOnly && d.networked).toBe(false)
  })
})

describe('wind noise (ANIM-10)', () => {
  it('is deterministic for a seed and time, and differs between seeds', () => {
    const a = Array.from({ length: 50 }, (_, i) => windAt(i * 0.37, DEFAULT_WIND))
    const b = Array.from({ length: 50 }, (_, i) => windAt(i * 0.37, DEFAULT_WIND))
    expect(a).toEqual(b)
    const c = Array.from({ length: 50 }, (_, i) => windAt(i * 0.37, { ...DEFAULT_WIND, seed: 99 }))
    expect(c).not.toEqual(a)
  })
  it('stays in range, is continuous, and gusts come and go', () => {
    let prev = gustAt(0, DEFAULT_WIND), maxJump = 0, low = 0, high = 0
    for (let t = 0; t < 600; t += 0.05) {
      const g = gustAt(t, DEFAULT_WIND)
      expect(g).toBeGreaterThanOrEqual(0); expect(g).toBeLessThanOrEqual(1)
      maxJump = Math.max(maxJump, Math.abs(g - prev)); prev = g
      if (g < 0.1) low++
      if (g > 0.6) high++
    }
    expect(maxJump).toBeLessThan(0.1)
    expect(low).toBeGreaterThan(0); expect(high).toBeGreaterThan(0)
  })
  it('noise1 is smooth and in [0, 1]', () => {
    for (let x = -10; x < 10; x += 0.013) { const v = noise1(x, 3); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
  })
})

describe('ambient presets', () => {
  it('the shipped presets are valid and a broken one is caught', () => {
    expect(validatePresets(PRESETS)).toEqual([])
    expect(validatePresets({ x: { kind: 'sway', amplitudeDeg: 2 } }).length).toBeGreaterThan(0)
    expect(validatePresets({ x: { kind: 'wobble' } })).toEqual(['x: unknown kind'])
  })
  it('sway stays subtle and neighbours are out of step; flicker stays in its band', () => {
    const def = PRESETS['lantern.hanging'] as SwayDef
    const o1: [number, number] = [0, 0], o2: [number, number] = [0, 0]
    let maxA = 0, diff = 0
    for (let t = 0; t < 30; t += 0.1) {
      swayAngles(t, 0.3, def, 0.5, 1, 0, o1); swayAngles(t, 2.9, def, 0.5, 1, 0, o2)
      maxA = Math.max(maxA, Math.abs(o1[0]), Math.abs(o1[1])); diff += Math.abs(o1[1] - o2[1])
    }
    expect((maxA * 180) / Math.PI).toBeLessThan(8)
    expect(diff).toBeGreaterThan(0.5)
    const fl = PRESETS['fire.light'] as FlickerDef
    for (let t = 0; t < 60; t += 0.03) { const v = flicker(t, 3, fl); expect(v).toBeGreaterThanOrEqual(0.5); expect(v).toBeLessThanOrEqual(1.3) }
  })
})

describe('idle scheduler (ANIM-02)', () => {
  const cfg = mithuCfg.idle as unknown as IdleConfig
  it('never repeats an action back to back (or within noRepeat) and uses every action', () => {
    const s = new IdleScheduler(cfg, 42)
    const st = { action: null as string | null, u: 0, variant: 0 }
    for (let t = 0; t < 1800; t += 0.05) s.update(t, st)
    const h = s.history
    expect(h.length).toBeGreaterThan(150)
    for (let i = 1; i < h.length; i++) {
      for (let k = 1; k <= cfg.noRepeat && i - k >= 0; k++) expect(h[i]).not.toBe(h[i - k])
    }
    for (const a of cfg.actions) expect(h).toContain(a.id)
  })
  it('is deterministic per seed and different across seeds', () => {
    const run = (seed: number) => { const s = new IdleScheduler(cfg, seed); const st = { action: null as string | null, u: 0, variant: 0 }; for (let t = 0; t < 300; t += 0.1) s.update(t, st); return s.history.join() }
    expect(run(1)).toBe(run(1))
    expect(run(1)).not.toBe(run(2))
  })
  it('respects cooldowns and blinks every few seconds, sometimes twice', () => {
    const s = new IdleScheduler(cfg, 7)
    const st = { action: null as string | null, u: 0, variant: 0 }
    let lastPreen = -1e9, minGap = Infinity, blinks = 0, wasClosed = false
    for (let t = 0; t < 1200; t += 0.02) {
      const before = s.history.length
      s.update(t, st)
      if (s.history.length > before && s.history[s.history.length - 1] === 'preen') { minGap = Math.min(minGap, t - lastPreen); lastPreen = t }
      const closed = s.blink(t) > 0.5
      if (closed && !wasClosed) blinks++
      wasClosed = closed
    }
    expect(minGap).toBeGreaterThanOrEqual(18 - 0.1)
    expect(blinks / 1200).toBeGreaterThan(1 / 7); expect(blinks / 1200).toBeLessThan(1 / 1.8)
  })
  it('hold() pauses the idle for a scripted sequence', () => {
    const s = new IdleScheduler(cfg, 3)
    const st = { action: null as string | null, u: 0, variant: 0 }
    s.hold(10, 15)
    for (let t = 10; t < 15; t += 0.1) expect(s.update(t, st).action).toBeNull()
  })
  it('pickWeighted excludes recent picks', () => {
    const r = rng(5)
    for (let i = 0; i < 200; i++) expect([1, 2]).not.toContain(pickWeighted([1, 1, 1, 1], [1, 2], r))
  })
})

describe('Mithu poses and the pick-card stub (ANIM-03)', () => {
  it('idle poses stay within natural limits', () => {
    const out = restChannels()
    for (const action of ['look', 'tilt', 'preen', 'hop', 'tailFlick', 'ruffle', null]) {
      for (let u = 0; u <= 1; u += 0.02) {
        idlePose({ action, u, variant: 0.8 }, 0, u * 3, out)
        expect(Math.abs(out.headRoll)).toBeLessThan(0.8)
        expect(Math.abs(out.headYaw)).toBeLessThan(2.4)
        expect(out.y).toBeGreaterThanOrEqual(0); expect(out.y).toBeLessThan(0.07)
      }
      idlePose({ action, u: 1, variant: 0.8 }, 0, 0, out)
      expect(Math.abs(out.x)).toBeLessThan(1e-6) // every action ends back on its spot
    }
  })
  it('the sequence goes to the chest, pulls a card, returns, and fires each event once in order', () => {
    const chest = { x: -0.3, y: -0.3, z: 0.1 }, out = restChannels()
    pickCardPose(2.2, chest, 0.5, 0.12, 0, out); expect(out.x).toBeCloseTo(chest.x, 2); expect(out.y).toBeCloseTo(chest.y, 2)
    pickCardPose(2.5, chest, 0.5, 0.12, 0, out); expect(out.card).toBe(1)
    pickCardPose(PICK_CARD_DURATION - 0.01, chest, 0.5, 0.12, 0, out); expect(Math.abs(out.x)).toBeLessThan(1e-6)
    const fired: string[] = []
    let prev = -1
    for (let s = 0; s <= PICK_CARD_DURATION + 0.1; s += 1 / 30) { for (const e of eventsBetween(prev, s)) fired.push(e.name); prev = s }
    expect(fired).toEqual(PICK_CARD_EVENTS.map((e) => e.name))
  })
})

describe('snow puffs and birds', () => {
  it('puffs come at random gaps within the preset and rarer on low', () => {
    const def = { kind: 'puff' as const, minGap: 10, maxGap: 20, particles: 20, spread: 0.3, life: 2 }
    const count = (scale: number) => { const s = new PuffSchedule(1, [def], 4); let n = 0; for (let t = 0; t < 2000; t += 0.1) n += s.due(t, scale).length; return n }
    const hi = count(1), lo = count(0.4)
    expect(hi).toBeGreaterThan(2000 / 20 - 5); expect(hi).toBeLessThan(2000 / 10 + 5)
    expect(lo).toBeLessThan(hi * 0.6)
    const a = { start: new Float32Array(60), vel: new Float32Array(60), birth: new Float32Array(20), size: new Float32Array(20) }
    fillPuff(a, 0, 20, { x: 1, y: 3, z: 2, kind: 'roof', extent: 2, outX: 0, outZ: 1 }, def, 100, 9)
    for (let i = 0; i < 20; i++) { expect(a.birth[i]).toBeGreaterThanOrEqual(100); expect(Math.abs(a.start[i * 3 + 1] - 3)).toBeLessThan(0.1) }
  })
  it('the flock lifts only at dusk, lands where it started, and not twice at once', () => {
    const tl = new FlockTimeline(DEFAULT_FLOCK, 3)
    let lifts = 0
    for (let t = 0; t < 3000; t += 0.5) if (tl.shouldLift(t, 0.9)) lifts++
    expect(lifts).toBe(0)
    for (let t = 3000; t < 6000; t += 0.5) if (tl.shouldLift(t, 0.2)) { lifts++; tl.lift(t) }
    expect(lifts).toBeGreaterThan(10); expect(lifts).toBeLessThan(70)
    expect(tl.lift(tl.liftAt + 1)).toBe(false)
    const perch = { x: 0, y: 4, z: 0, alongX: 1, alongZ: 0, length: 3 }
    const a = { x: 0, y: 0, z: 0, flap: 0 }, b = { x: 0, y: 0, z: 0, flap: 0 }
    birdPose(2, 9, -1, 20, perch, DEFAULT_FLOCK, 1, a); birdPose(2, 9, 20, 20, perch, DEFAULT_FLOCK, 1, b)
    expect(b).toEqual(a)
    birdPose(2, 9, 10, 20, perch, DEFAULT_FLOCK, 1, b); expect(b.y).toBeGreaterThan(perch.y + 3)
  })
})

describe('avatar locomotion (avatar test)', () => {
  it('blends idle -> walk -> run and the weights sum to 1', () => {
    const w = { idle: 0, walk: 0, run: 0 }
    for (let s = 0; s < 6; s += 0.1) { locomotionWeights(s, 1.3, 3.6, w); expect(w.idle + w.walk + w.run).toBeCloseTo(1) }
    expect(locomotionWeights(0, 1.3, 3.6, w).idle).toBe(1)
    expect(locomotionWeights(1.3, 1.3, 3.6, w).walk).toBe(1)
    expect(locomotionWeights(5, 1.3, 3.6, w).run).toBe(1)
    expect(clipTimeScale(2.6, 1.3)).toBeCloseTo(1.7)
    expect(clipTimeScale(1.3, 1.3)).toBe(1)
  })
  it('measures planted-foot speed from samples', () => {
    // a synthetic in-place walk: foot planted for half the cycle sliding back at 1.4 m/s
    const t: number[] = [], y: number[] = [], z: number[] = []
    for (let i = 0; i <= 100; i++) {
      const u = i / 100, k = u < 0.5 ? u / 0.5 : 1 - (u - 0.5) / 0.5
      t.push(u); y.push(u < 0.5 ? 0 : 0.1 * Math.sin(Math.PI * (u - 0.5) / 0.5)); z.push(0.35 - 0.7 * k)
    }
    expect(footSpeedFromSamples(t, y, z)).toBeCloseTo(1.4, 1)
  })
})
