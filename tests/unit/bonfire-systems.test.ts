import { describe, expect, it } from 'vitest'
import { BONFIRES, clearingPaths, clearingTrees, fireColliders, fireDef, hitsAny, layoutFire } from '../../src/world/bonfire/config'
import { createNavGrid, bakeSome, nearestWalkable } from '../../src/nav/navGrid'
import { findPath } from '../../src/nav/astar'
import { fireFlicker, maxFrameStep } from '../../src/world/bonfire/light'
import { due, timeline, distanceGain, CRACKLE_POOLS } from '../../src/world/bonfire/sound'
import { gesture, nearestSeat, occupantOf, occupy, onOccupancy, playerSeat, registerSeats, release, seatStep, sit, stand, unregisterSeats, type Seat } from '../../src/player/seat'
import { seatsOf } from '../../src/world/bonfire/seats'
import { clearingMasks } from '../../src/world/bonfire/masks'
import { FIRE_CLIPS, SEAT_HEIGHTS } from '../../src/anim/library/clips/fire'
import { MIXAMO_CLIPS } from '../../src/anim/library/mixamo'
import { BONFIRE_CLIPS, clipFor, seatHeightOf } from '../../src/world/bonfire/clips'
import streamTown from '../../src/world/config/streamTown.json'
import groundProposal from '../../src/world/config/townGround.proposal.json'
import { buildSamples, nearest } from '../../src/world/stream/spline'
import type { StreamConfig } from '../../src/world/config/stream'

const R = 0.3 // walker radius (PLAYER_R)

/** A nav grid round a fire with only the clearing's own colliders (and the walker's radius), baked fully. */
function navFor(id: string) {
  const l = layoutFire(fireDef(id), 'suggested')!
  const c = fireColliders(l)
  const b = { minX: l.x - 18, maxX: l.x + 18, minZ: l.z - 18, maxZ: l.z + 18 }
  const g = createNavGrid(b, 0.2)
  bakeSome(g, (x, z) => hitsAny(c, x, z, R), 1e9, () => 0)
  return { l, g, c }
}

describe('bonfire reachability (shared nav grid and A*)', () => {
  for (const id of ['main', 'spring']) {
    it(`every ${id} seat is reachable from the approach path`, () => {
      const { l, g } = navFor(id)
      const yaw = l.yaw, r0 = id === 'main' ? 12 : 4.5
      const from: [number, number] = [l.x + Math.sin(yaw) * r0, l.z + Math.cos(yaw) * r0]
      for (const s of l.seats) {
        const p = findPath(g, from, [s.approach.x, s.approach.z])
        expect(p, s.id).not.toBeNull()
      }
    })
  }
  it('the main approach keeps a clear 1.8 m width into the clearing', () => {
    const { l, c } = navFor('main')
    // along the approach bearing, from the clearing's edge to the seats' ring, a 1.8 m wide band is free of colliders
    for (let r = 4.2; r <= 12; r += 0.2) for (const off of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const x = l.x + Math.sin(l.yaw) * r + Math.cos(l.yaw) * off, z = l.z + Math.cos(l.yaw) * r - Math.sin(l.yaw) * off
      expect(hitsAny(c, x, z, 0), `r ${r.toFixed(1)} off ${off}`).toBe(false)
    }
  })
  it('there is room to move: a walking ring between the fire and the seats', () => {
    const { l, g } = navFor('main')
    let free = 0, all = 0
    for (let a = 0; a < 360; a += 10) {
      const x = l.x + Math.sin((a * Math.PI) / 180) * (l.ring.r + 1.0), z = l.z + Math.cos((a * Math.PI) / 180) * (l.ring.r + 1.0)
      all++; if (nearestWalkable(g, x, z, 0.15)) free++
    }
    expect(free / all).toBeGreaterThan(0.95)
  })
  it('the fire, every seat prop and every trunk block walking', () => {
    for (const f of BONFIRES.fires) {
      const l = layoutFire(f, 'suggested')!
      const c = fireColliders(l)
      expect(hitsAny(c, l.x, l.z, R)).toBe(true)
      for (const p of l.props) expect(hitsAny(c, p.x, p.z, R), p.def.id).toBe(true)
      // the clearing's trees come from the shared vegetation pass (8 Dec 2026): none drawn or collided here
      expect(l.vegetation.some((q) => q.item.startsWith('deodar'))).toBe(false)
      // the exported tree layout keeps clear of the seats, the fire and the approach line
      for (const t of clearingTrees(l)) {
        expect(Math.hypot(t.x - l.x, t.z - l.z)).toBeGreaterThan(l.def.purpose === 'gather' ? 8 : 4.5)
        for (const s of l.seats) expect(Math.hypot(t.x - s.x, t.z - s.z)).toBeGreaterThan(1.5)
      }
    }
  })
})

describe('spring fire placement', () => {
  const cfg = streamTown as unknown as StreamConfig
  const samples = buildSamples(cfg)
  const l = layoutFire(fireDef('spring'), 'suggested')!
  it('the fire is at least 3 m from the water', () => {
    // distance from the fire's ring to the water's edge, over every sample of the drawn stream (0.35 m apart)
    let edge = Infinity
    for (const q of samples) if (q.character !== 'waterfall_far') edge = Math.min(edge, Math.hypot(l.x - q.x, l.z - q.z) - q.width / 2)
    expect(edge - l.ring.r).toBeGreaterThanOrEqual(fireDef('spring').minWaterDistance ?? 3)
    expect(Math.abs(nearest(samples, l.x, l.z).d)).toBeGreaterThan(3)
  })
  it('keeps clear of the reflection spot and the wish ritual space', () => {
    const rs = (streamTown as { reflection_spot: { x: number; z: number; radius: number } }).reflection_spot
    const rt = (streamTown as { ritual_space: { x: number; z: number; r: number } }).ritual_space
    expect(Math.hypot(l.x - rs.x, l.z - rs.z)).toBeGreaterThan(rs.radius + 2.5)
    expect(Math.hypot(l.x - rt.x, l.z - rt.z)).toBeGreaterThan(rt.r + 3)
    for (const p of l.props) {
      expect(Math.hypot(p.x - rs.x, p.z - rs.z)).toBeGreaterThan(rs.radius + 0.6)
      expect(Math.hypot(p.x - rt.x, p.z - rt.z)).toBeGreaterThan(rt.r + 0.6)
    }
  })
  it('the main bonfire is in its clearing, not in the square (CLAUDE.md rule)', () => {
    const m = layoutFire(fireDef('main'), 'suggested')!
    const area = (groundProposal as { areas: { name: string; centre: [number, number] }[] }).areas.find((a) => a.name === 'Forest bonfire')!
    expect(Math.hypot(m.x - area.centre[0], m.z - area.centre[1])).toBeLessThan(1)
    expect(Math.hypot(m.x, m.z)).toBeGreaterThan(30) // the square is round (0, 0)
  })
  it('the clearings join the town paths that end near them', () => {
    const m = layoutFire(fireDef('main'), 'suggested')!
    const paths = clearingPaths(m, (groundProposal as { paths: { points: [number, number][]; width: number }[] }).paths)
    expect(paths.some((p) => p.joins)).toBe(true)
  })
})

describe('flicker (no strobe)', () => {
  it('stays in a gentle range and changes smoothly between frames', () => {
    for (const depth of [0.12, 0.16]) {
      let lo = 9, hi = 0
      for (let t = 0; t < 120; t += 0.05) { const v = fireFlicker(t, 3, depth); lo = Math.min(lo, v); hi = Math.max(hi, v) }
      expect(lo).toBeGreaterThan(0.55); expect(hi).toBeLessThan(1.45)
      expect(maxFrameStep(3, depth)).toBeLessThan(0.03) // under 3% per frame at 60 fps
    }
  })
})

describe('generative fire sound', () => {
  const a = fireDef('main').audio
  it('crackles come at about the configured rate, from all three pools, with varied level and pitch; pops are rarer', () => {
    const tl = timeline(0, 42, a)
    const ev = [...due(tl, 120, a, 1, 0.6)]
    const crackles = ev.filter((e) => e.kind === 'crackle'), pops = ev.filter((e) => e.kind === 'pop')
    expect(crackles.length / 120).toBeGreaterThan(a.cracklesPerSecond * 0.35)
    expect(crackles.length / 120).toBeLessThan(a.cracklesPerSecond * 2.5)
    for (const p of CRACKLE_POOLS) expect(crackles.some((c) => c.sound === p)).toBe(true)
    expect(new Set(crackles.map((c) => c.rate.toFixed(2))).size).toBeGreaterThan(20)
    expect(pops.length).toBeGreaterThan(5); expect(pops.length).toBeLessThan(crackles.length / 10)
    expect(ev.some((e) => e.kind === 'settle')).toBe(true); expect(ev.some((e) => e.kind === 'hiss')).toBe(true)
    // no repeating pattern: the gaps between crackles are not periodic
    const gaps = crackles.slice(1).map((c, i) => (c.t - crackles[i].t).toFixed(6))
    expect(new Set(gaps).size).toBeGreaterThan(gaps.length * 0.98)
    expect(crackles.length / 120).toBeLessThan(a.cracklesPerSecond * 2.5)
  })
  it('fades with distance and is out of reach of the Whispering Garden', () => {
    expect(distanceGain(a.refDistance, a)).toBeCloseTo(1)
    expect(distanceGain(20, a)).toBeLessThan(0.15)
    const m = layoutFire(fireDef('main'), 'suggested')!
    const wg = (groundProposal as { whisperingGarden: { centre: [number, number]; radius: [number, number] } }).whisperingGarden
    const edge = Math.hypot(m.x - wg.centre[0], m.z - wg.centre[1]) - Math.max(...wg.radius)
    expect(edge).toBeGreaterThan(a.maxDistance - 6) // nothing is scheduled beyond maxDistance
  })
})

describe('seats: ids, occupancy, sitting and standing', () => {
  const seats: Seat[] = seatsOf([layoutFire(fireDef('main'), 'suggested')!])
  it('stable ids and an occupancy hook', () => {
    registerSeats('test', seats)
    const log: [string, string | null][] = []
    const off = onOccupancy((id, who) => log.push([id, who]))
    expect(occupy(seats[0].id, 'a')).toBe(true)
    expect(occupy(seats[0].id, 'b')).toBe(false)
    expect(occupantOf(seats[0].id)).toBe('a')
    release(seats[0].id)
    expect(log).toEqual([[seats[0].id, 'a'], [seats[0].id, null]])
    off(); unregisterSeats('test')
    expect(seats.map((s) => s.id)).toEqual(layoutFire(fireDef('main'), 'suggested')!.seats.map((s) => s.id))
  })
  it('sits only when asked and near; gestures toggle; movement stands up smoothly; nothing is automatic', () => {
    const s = seats[2]
    expect(nearestSeat(seats, s.approach.x, s.approach.z)?.id).toBe(s.id)
    expect(sit(s, { x: s.x + 5, z: s.z + 5, heading: 0 })).toBe(false) // too far
    expect(sit(s, { x: s.approach.x, z: s.approach.z, heading: 0 })).toBe(true)
    // sitting down takes about a second, the body moves smoothly onto the seat
    let prev = seatStep(0.016, false)!
    for (let i = 0; i < 90; i++) { const p = seatStep(0.016, false)!; expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.05); prev = p }
    expect(playerSeat.phase).toBe('seated')
    expect(Math.hypot(prev.x - s.x, prev.z - s.z)).toBeLessThan(0.01)
    // staying seated by itself: no automatic standing
    for (let i = 0; i < 600; i++) seatStep(0.016, false)
    expect(playerSeat.phase).toBe('seated')
    gesture('hands'); expect(playerSeat.gesture).toBe('hands')
    gesture('rub'); expect(playerSeat.gesture).toBe('rub')
    gesture('rub'); expect(playerSeat.gesture).toBe(null)
    gesture('chai'); expect(playerSeat.gesture).toBe('chai')
    expect(occupantOf(s.id)).toBe('local')
    // movement input stands up
    seatStep(0.016, true)
    expect(playerSeat.phase).toBe('up')
    for (let i = 0; i < 80; i++) { const p = seatStep(0.016, false); if (p) { expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.05); prev = p } }
    expect(playerSeat.phase).toBe('none')
    expect(Math.hypot(prev.x - s.approach.x, prev.z - s.approach.z)).toBeLessThan(0.05)
    expect(occupantOf(s.id)).toBe(null)
    stand() // no effect when not sitting
    expect(playerSeat.phase).toBe('none')
  })
})

describe('bonfire clips (behind the clip interface)', () => {
  it('every action has a clip for every seat height, ready for Mixamo replacement', () => {
    const ids = new Set(FIRE_CLIPS.map((c) => c.id))
    for (const h of SEAT_HEIGHTS) for (const a of ['seat.idle', 'seat.hands', 'seat.rub', 'seat.chai']) expect(ids.has(clipFor(a, h)) || clipFor(a, h) in MIXAMO_CLIPS, `${a} ${h}`).toBe(true)
    for (const e of Object.values(BONFIRE_CLIPS)) expect(e.mixamo.length).toBeGreaterThan(3)
    expect(seatHeightOf('stone')).toBe('stone'); expect(seatHeightOf('halfLog')).toBe('log'); expect(seatHeightOf('bench')).toBe('bench')
  })
})

describe('clearing ground masks', () => {
  it('trodden in front of the seats and on the approach; no drift on the path', () => {
    const l = layoutFire(fireDef('main'), 'suggested')!
    const paths = clearingPaths(l, (groundProposal as { paths: { points: [number, number][]; width: number }[] }).paths)
    const m = clearingMasks(l, paths, [], 64)
    const at = (x: number, z: number, ch: number) => {
      const i = Math.floor(((x - m.box[0]) / m.box[2]) * m.size), j = Math.floor(((z - m.box[1]) / m.box[2]) * m.size)
      return m.ground[(j * m.size + i) * 4 + ch] / 255
    }
    for (const s of l.seats) expect(at(s.approach.x, s.approach.z, 0)).toBeGreaterThan(0.6)
    const p = paths[0].points[5]
    expect(at(p[0], p[1], 0)).toBeGreaterThan(0.5)
  })
})
