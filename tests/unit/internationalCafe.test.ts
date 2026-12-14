import { afterEach, describe, expect, it } from 'vitest'
import { blocked, PLAYER_R } from '../../src/physics/collision'
import { CAFE_INTERIOR, IC, IC_OUTER, IC_SEATS, DECK, ROOM, toWorld } from '../../src/world/config/internationalCafe'
import { SALON_PROPS } from '../../src/world/config/cafeSalon'
import { SAMPLES, STREAM_HOLE, inTrench, streamXAt, BANK } from '../../src/world/config/cafeStream'
import { CLOSABLE, isClosed, resetAreas, setAreaClosed } from '../../src/world/areas'
import { TREES } from '../../src/world/config/trees'
import { HOUSES } from '../../src/world/config/town'

afterEach(() => resetAreas())

/** Cells of a walking grid reachable from `start` with the real collision function. */
function reach(start: [number, number], step = 0.15) {
  const seen = new Set<string>()
  const key = (i: number, j: number) => `${i},${j}`
  const todo: [number, number][] = [[Math.round(start[0] / step), Math.round(start[1] / step)]]
  seen.add(key(todo[0][0], todo[0][1]))
  while (todo.length) {
    const [i, j] = todo.pop()!
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj
      const x = ni * step, z = nj * step
      if (x < 12 || x > 46 || z < -46 || z > -4 || seen.has(key(ni, nj)) || blocked(x, z)) continue
      seen.add(key(ni, nj))
      todo.push([ni, nj])
    }
  }
  const near = (x: number, z: number, r: number) => {
    const n = Math.ceil(r / step)
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      if (Math.hypot(a * step, b * step) > r) continue
      if (seen.has(key(Math.round(x / step) + a, Math.round(z / step) + b))) return true
    }
    return false
  }
  return { seen, near }
}

describe('International café: the approved design', () => {
  it('is at most 12 x 9 m, 19 seats inside and 10 on the balcony', () => {
    expect(IC.outer.w).toBeLessThanOrEqual(12)
    expect(IC.outer.d).toBeLessThanOrEqual(9)
    expect(IC.seats.length).toBe(19) // the earlier interior (the fallback, ?cafe=classic)
    expect(IC.balcony.seats.length).toBe(10)
    // the active interior: the sitting room has 18 seats inside (6 at the social table, 2 armchairs and the sofa by the fire,
    // 2 in the stream bay, 2 at the glass gable, 1 in the piano corner, 3 counter stools)
    expect(CAFE_INTERIOR).toBe('salon')
    expect(ROOM.seats.length).toBe(18)
    expect(IC_SEATS.length).toBe(ROOM.seats.length + 10)
    expect(new Set(IC_SEATS.map((s) => s.id)).size).toBe(IC_SEATS.length)
  })

  it('has every sitting-room seat on a placed chair, stool, armchair or the sofa', () => {
    const seatModels: Record<string, string[]> = { chair: ['chair-bentwood'], stool: ['stool-turned'], armchair: ['armchair-sage', 'armchair-upholstered'], sofa: ['sofa-linen'] }
    for (const seat of ROOM.seats) {
      const near = SALON_PROPS.filter((p) => seatModels[seat.kind].includes(p.model) && Math.hypot(p.u - seat.x, p.v - seat.z) < (seat.kind === 'sofa' ? 0.6 : 0.05))
      expect(near.length, seat.id).toBeGreaterThan(0)
    }
  })

  it('has no long communal table: the largest is the round social table for six (chosen 5 Dec 2026)', () => {
    const tables = [...ROOM.fixed.filter((f) => f.name.includes('table')).map((f) => toWorld(f.x + f.w / 2, f.z + f.d / 2)), ...IC.balcony.tables.map(([x, z]) => ({ x, z }))]
    for (const t of tables) {
      const seated = IC_SEATS.filter((s) => s.kind === 'chair' && Math.hypot(s.x - t.x, s.z - t.z) < 1.05).length
      expect(seated).toBeLessThanOrEqual(6)
    }
    expect(ROOM.fixed.some((f) => /communal/i.test(f.name))).toBe(false)
  })

  it('has five two-seat balcony tables with every seat at the rail', () => {
    expect(IC.balcony.tables.length).toBe(5)
    for (const [, z] of IC.balcony.tables) {
      const seats = IC.balcony.seats.filter((s) => Math.abs(s.z - z) < 0.6)
      expect(seats.length).toBe(2)
      for (const s of seats) expect(DECK.x1 - s.x).toBeLessThan(0.6)
    }
  })

  it('keeps the café where the layout puts it, with the spring behind it', () => {
    expect(IC.centre).toEqual({ x: 25, z: -22 })
    expect(-38).toBeLessThan(IC_OUTER.minZ)
    expect(Math.hypot(31 - 25, -38 + 22)).toBeLessThan(25)
  })

  it('replaces the placeholder café house', () => {
    expect(HOUSES.some((h) => h.sign === 'International Café')).toBe(false)
  })
})

describe('host control: closable areas', () => {
  it('can close only the balcony. The piano is never closable.', () => {
    expect(CLOSABLE).toEqual(['cafe_balcony'])
    expect(IC.host.notClosable).toContain('piano')
    expect(setAreaClosed('piano', true)).toBe(false)
    expect(isClosed('piano')).toBe(false)
    expect(setAreaClosed('cafe_balcony', true)).toBe(true)
    expect(isClosed('cafe_balcony')).toBe(true)
  })

  it('leaves the sign words for later', () => {
    expect(IC.host.areas.cafe_balcony.signText).toBeNull()
  })
})

describe('walking in the café (the real collision)', { timeout: 30000 }, () => {
  const lane: [number, number] = [25, -10]
  const doorstep: [number, number] = [23.3, -15.0]
  // past the entrance runner, in front of the social table (its nearest chair is about 0.9 m further in)
  const inside: [number, number] = [23.3, -19.7]
  const onDeck: [number, number] = [32.2, -19.4]

  it('goes from the lane through the open door and across the room', () => {
    expect(blocked(...lane)).toBe(false)
    expect(blocked(...doorstep)).toBe(false)
    for (let z = -15; z >= -19.7; z -= 0.1) expect(blocked(23.3, z)).toBe(false)
    expect(blocked(...inside)).toBe(false)
  })

  it('is blocked by the walls, the counter, the piano and the stove', () => {
    expect(blocked(21, IC_OUTER.maxZ - 0.2)).toBe(true) // south wall beside the door
    expect(blocked(IC_OUTER.maxX - 0.2, -24.5)).toBe(true) // east wall by the bay
    const counter = ROOM.fixed.find((f) => f.name === 'coffee counter')!
    const c = toWorld(counter.x + counter.w / 2, counter.z + counter.d / 2)
    expect(blocked(c.x, c.z)).toBe(true)
    const piano = ROOM.fixed.find((f) => f.name === 'piano')!
    const p = toWorld(piano.x + piano.w / 2, piano.z + piano.d / 2)
    expect(blocked(p.x, p.z)).toBe(true)
    const stove = ROOM.fixed.find((f) => f.name === 'bukhari' || f.name === 'hearth')!
    const s = toWorld(stove.x + stove.w / 2, stove.z + stove.d / 2)
    expect(blocked(s.x, s.z)).toBe(true)
  })

  it('reaches every seat inside and on the balcony from the lane', () => {
    const { near } = reach(lane)
    for (const seat of IC_SEATS) expect(near(seat.x, seat.z, 1.0), seat.id).toBe(true)
  })

  it('reaches the rear door, the bridge and the end of the path by the spring', () => {
    const { near } = reach(lane)
    const rear = IC.path[0]
    expect(near(rear.x, rear.z - 0.6, 0.3)).toBe(true)
    expect(near(35.6, IC.stream.bridge.z, 0.2)).toBe(true) // the middle of the bridge
    const end = IC.path[IC.path.length - 1]
    expect(near(end.x, end.z, 0.3)).toBe(true)
  })

  it('closing the balcony keeps people off it, and every indoor seat stays reachable', () => {
    expect(blocked(31.6, -19.8)).toBe(false) // the doorway, open
    setAreaClosed('cafe_balcony', true)
    expect(blocked(30.3, -19.8)).toBe(true) // the gate
    const { near } = reach(lane)
    for (const seat of IC.balcony.seats) expect(near(seat.x, seat.z, 1.0), seat.id).toBe(false)
    for (const seat of ROOM.seats) {
      const w = toWorld(seat.x, seat.z)
      expect(near(w.x, w.z, 1.0), seat.id).toBe(true)
    }
  })

  it('can be entered onto the balcony only through its door', () => {
    setAreaClosed('cafe_balcony', true)
    expect(reach([29.0, -14.0]).near(onDeck[0], onDeck[1], 0.4)).toBe(false) // from the ground south-west of the deck
    // the deck itself is walkable once open
    resetAreas()
    expect(blocked(...onDeck)).toBe(false)
  })

  it('cannot walk into the stream, but can cross the bridge', () => {
    expect(blocked(34.8, -20)).toBe(true) // in the water by the balcony
    expect(blocked(35.4, -27.6)).toBe(true) // in the water near the bridge
    expect(blocked(35.6, IC.stream.bridge.z)).toBe(false) // on the bridge
    expect(blocked(36.2, IC.stream.bridge.z + 0.3)).toBe(false) // a comfortable lane between the rails
    expect(blocked(36.2, IC.stream.bridge.z - 0.3)).toBe(false)
    expect(blocked(36.0, IC.stream.bridge.z + 1.2)).toBe(true) // over the edge of the bridge
  })

  it('has trees well clear of the stream, the bridge path and the view east', () => {
    for (const t of TREES) {
      expect(inTrench(t.x, t.z, 1)).toBe(false)
      expect(t.x > 30 && t.x < 46 && t.z > -42 && t.z < -4).toBe(false)
      expect(t.x >= 38 && t.x < 80 && t.z > -30 && t.z < -10).toBe(false)
    }
  })

  it('keeps the test positions in free space', () => {
    expect(blocked(39.5, -31.2)).toBe(false) // the spring view
    expect(blocked(23.3, -14.2)).toBe(false) // the café doorstep
    expect(blocked(32.2, -19.4)).toBe(false) // on the balcony
    expect(blocked(30.2, -29.0)).toBe(false) // before the bridge
  })

  it('stops people walking through the screen of shrubs to the spring', () => {
    for (const s of IC.screen) expect(blocked(s.x, s.z)).toBe(true)
    const { near } = reach([25, -10])
    expect(near(31, -36.5, 0.5)).toBe(false) // the pool's south shore is reachable only along the path, not through the screen
  })

  it('keeps the player radius as the collision margin', () => {
    expect(PLAYER_R).toBe(0.3) // a 1.75 m adult's body (was 0.45 until the 2 Dec 2026 access audit)
  })
})

describe('the stream', () => {
  it('only flows downhill', () => {
    for (let i = 1; i < SAMPLES.length; i++) expect(SAMPLES[i].level).toBeLessThanOrEqual(SAMPLES[i - 1].level + 1e-9)
    expect(SAMPLES[0].level).toBe(0) // starts at the pool, at ground level
  })

  it('is 2.2 m wide beside the balcony, and its near edge is 33.7 m east of the town origin line', () => {
    for (const z of [-24, -20, -16]) {
      const { x, width } = streamXAt(z)
      expect(width).toBeCloseTo(2.2, 1)
      expect(x - width / 2).toBeCloseTo(IC.viewCheck.nearEdge, 1)
    }
  })

  it('cuts a simple, non-crossing hole in the ground', () => {
    const n = STREAM_HOLE.length
    const cross = (a: number[], b: number[], c: number[], d: number[]) => {
      const o = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
      return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)
    }
    let crossings = 0
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (cross(STREAM_HOLE[i], STREAM_HOLE[(i + 1) % n], STREAM_HOLE[j], STREAM_HOLE[(j + 1) % n])) crossings++
    }
    expect(crossings).toBe(0)
  })

  it('has its water and its banks inside the hole', () => {
    // the two end caps sit exactly on the hole's edge, so only the samples in between are tested
    for (const s of SAMPLES.slice(1, -1)) {
      expect(inTrench(s.x, s.z)).toBe(true)
      expect(inTrench(s.west.water[0], s.west.water[1])).toBe(true)
      expect(inTrench(s.east.water[0], s.east.water[1])).toBe(true)
    }
    expect(BANK.west).toBeGreaterThan(0)
  })

  it('has a retaining wall under the café and balcony', () => {
    const s = SAMPLES.find((q) => q.z > -20)!
    expect(s.cafe).toBeCloseTo(1, 2)
    expect(s.west.outer[0]).toBeCloseTo(IC_OUTER.maxX, 2)
    expect(s.west.outerLevel).toBeCloseTo(-0.9, 2)
  })
})

/* ---------- what people see: water from the bay and the balcony, and a hidden spring ---------- */

const EYE = IC.viewCheck.eye
const levelAt = (z: number) => { const { x, width } = streamXAt(z); const s = SAMPLES.reduce((a, b) => (Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a)); return { x, width, level: s.level, sample: s } }

/** Profile of the near shore at a depth z: (x, ground height) from the wall to the water, as the 3D build draws it. */
function shore(z: number): [number, number][] {
  const { sample: s } = levelAt(z)
  const x0 = s.west.outer[0], x1 = s.west.water[0], y0 = s.west.outerLevel, L = s.level
  return [[x0, y0], [x0 + (x1 - x0) * 0.22, y0 + (L - y0) * 0.12], [x0 + (x1 - x0) * 0.62, y0 + (L - y0) * 0.7], [x1, L]]
}

/** Metres of water width seen from an eye at (x, EYE above 0) looking straight east, over `edges` (x, height) and the shore. */
function waterSeen(eyeX: number, z: number, edges: [number, number][], snow = 0) {
  const { x, width, level } = levelAt(z)
  const blockers = [...edges, ...shore(z).slice(0, -1).map(([sx, sy], i): [number, number] => [sx, sy + (i ? snow : 0)])]
  let seen = 0
  for (let k = 0; k < 100; k++) {
    const wx = x - width / 2 + (width * (k + 0.5)) / 100
    const slope = (EYE - level) / (wx - eyeX)
    if (blockers.every(([bx, bh]) => !(bx > eyeX && bx < wx) || EYE - slope * (bx - eyeX) >= bh - 1e-9)) seen += width / 100
  }
  return seen
}

describe('seeing the water', () => {
  const east = IC_OUTER.maxX
  it('from both sitting-room bay armchairs, over the window bench, also with 5 cm of snow', () => {
    const bay = ROOM.seats.filter((s) => s.area === 'bay')
    expect(bay.length).toBe(2)
    const bench = ROOM.fixed.find((f) => f.name === 'window bench')!
    for (const seat of bay) {
      const w = toWorld(seat.x, seat.z)
      const edges: [number, number][] = [
        [toWorld(bench.x, 0).x, 0.47], [toWorld(bench.x + bench.w, 0).x, 0.47], // the bench's cushions
        [east, IC.viewCheck.sill],
      ]
      expect(waterSeen(w.x, w.z, edges), seat.id).toBeGreaterThan(0.7)
      expect(waterSeen(w.x, w.z, edges, 0.05), seat.id).toBeGreaterThan(0.7)
    }
  })

  it('from every bay seat of the earlier interior, through a window with a 45 cm sill, also with 5 cm of snow', () => {
    const bay = IC.seats.filter((s) => s.area === 'bay')
    expect(bay.length).toBe(4)
    for (const seat of bay) {
      const w = toWorld(seat.x, seat.z)
      const edges: [number, number][] = [[toWorld(10.7, 0).x, IC.viewCheck.ledge], [toWorld(11.15, 0).x, IC.viewCheck.ledge], [east, IC.viewCheck.sill]]
      expect(waterSeen(w.x, w.z, edges), seat.id).toBeGreaterThan(0.7)
      expect(waterSeen(w.x, w.z, edges, 0.05), seat.id).toBeGreaterThan(0.7)
    }
  })

  it('from every balcony seat, over the toe board, also with 10 cm of snow', () => {
    for (const seat of IC.balcony.seats) {
      const edges: [number, number][] = [[DECK.x1, IC.viewCheck.toe]]
      expect(waterSeen(seat.x, seat.z, edges), seat.id).toBeGreaterThan(0.7)
      expect(waterSeen(seat.x, seat.z, edges, 0.1), seat.id).toBeGreaterThan(0.7)
    }
  })

  it('and would not see it from the bay with an ordinary 75 cm sill', () => {
    const seat = IC.seats.find((s) => s.area === 'bay')!
    const w = toWorld(seat.x, seat.z)
    expect(waterSeen(w.x, w.z, [[east, 0.75], [toWorld(10.7, 0).x, 0.75]])).toBeLessThan(0.2)
  })
})

// skipped 14 Dec 2026: the owner had the placeholder shrubs (config.screen, round green blobs) removed; turn this back on
// when real trees screen the spring again
describe.skip('the hidden spring stays hidden', () => {
  // flat top view: shrubs and rocks (config.screen) and the building block the line of sight to the pool
  const pool = (() => {
    const pts: [number, number][] = [[31, -38]]
    for (const r of [3.5, 2.3, 1.15]) for (let a = 0; a < 36; a++) pts.push([31 + r * Math.cos((a / 36) * Math.PI * 2), -38 + r * Math.sin((a / 36) * Math.PI * 2)])
    return pts
  })()
  const dist = (p: [number, number], a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)))
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz))
  }
  const visible = (eye: [number, number]) => {
    let seen = 0
    const insideBuilding = eye[0] > IC_OUTER.minX && eye[0] < IC_OUTER.maxX && eye[1] > IC_OUTER.minZ && eye[1] < IC_OUTER.maxZ
    for (const p of pool) {
      let hidden = IC.screen.some((s) => dist([s.x, s.z], eye, p) <= s.r)
      for (let k = 1; k < 300 && !hidden && !insideBuilding; k++) {
        const x = eye[0] + ((p[0] - eye[0]) * k) / 300, z = eye[1] + ((p[1] - eye[1]) * k) / 300
        hidden = x > IC_OUTER.minX && x < IC_OUTER.maxX && z > IC_OUTER.minZ && z < IC_OUTER.maxZ
      }
      seen += hidden ? 0 : 1
    }
    return seen / pool.length
  }
  const spots: Record<string, [number, number]> = {
    ...Object.fromEntries([...IC.seats, ...ROOM.seats].filter((s) => s.area === 'bay' || s.area === 'glass').map((s) => [s.id, [toWorld(s.x, s.z).x, toWorld(s.x, s.z).z] as [number, number]])),
    ...Object.fromEntries(IC.balcony.seats.map((s) => [s.id, [s.x, s.z] as [number, number]])),
    'middle of the bridge': [35.6, IC.stream.bridge.z], 'rear door': [27.25, -27.0], 'square approach': [13, -15], 'south approach': [23, -8], 'lane': [25, -10],
  }
  for (const [name, eye] of Object.entries(spots)) it(`from ${name}`, () => expect(visible(eye)).toBe(0))
})
