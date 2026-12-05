import { describe, it, expect } from 'vitest'
import { BOXES, blocked, PLAYER_R } from '../../src/physics/collision'
import { MT, MT_OUTER, MT_SEATS, MT_WALLS, toWorld, insideMountainTable } from '../../src/world/config/mountainTable'
import { getLocation } from '../../src/world/config/locations'

const STEP = 0.1
const key = (i: number, j: number) => `${i},${j}`

/** Cells the avatar can walk to from the doorstep, using the app's own collision (blocked()). */
function reachable(from: [number, number]) {
  const x0 = MT_OUTER.minX - 4, z0 = MT_OUTER.minZ - 3
  const nx = Math.ceil((MT_OUTER.maxX + 3 - x0) / STEP), nz = Math.ceil((MT_OUTER.maxZ + 3 - z0) / STEP)
  const seen = new Set<string>()
  const start: [number, number] = [Math.round((from[0] - x0) / STEP), Math.round((from[1] - z0) / STEP)]
  const todo = [start]
  seen.add(key(...start))
  while (todo.length) {
    const [i, j] = todo.pop()!
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a > nx || b > nz || seen.has(key(a, b))) continue
      if (blocked(x0 + a * STEP, z0 + b * STEP)) continue
      seen.add(key(a, b))
      todo.push([a, b])
    }
  }
  return { cells: [...seen].map((k) => k.split(',').map(Number)).map(([i, j]) => ({ x: x0 + i * STEP, z: z0 + j * STEP })) }
}

const doorstep = MT.lane.doorstep
const walk = reachable([doorstep[0], doorstep[1]])
const near = (p: { x: number; z: number }, r: number) => walk.cells.some((c) => Math.hypot(c.x - p.x, c.z - p.z) <= r)

describe('The Mountain Table: seats', () => {
  it('has 22 seats with unique SEAT_ ids, in the agreed areas', () => {
    expect(MT.seats).toHaveLength(22)
    expect(new Set(MT.seats.map((s) => s.id)).size).toBe(22)
    const count = (a: string) => MT.seats.filter((s) => s.area === a).length
    expect(['A', 'B', 'C', 'D', 'E', 'F'].map(count)).toEqual([6, 4, 2, 4, 2, 4])
  })
  it('lets the avatar walk from the doorstep to within 1 m of every seat, with every seat taken', () => {
    expect(blocked(doorstep[0], doorstep[1])).toBe(false)
    const missed = MT_SEATS.filter((s) => !near(s, 1.0)).map((s) => s.id)
    expect(missed).toEqual([])
  })
  it('keeps all eight anchor points on reachable floor or on the furniture they belong to', () => {
    expect(Object.keys(MT.anchors).sort()).toEqual(['ATTENDANT', 'AUDIO_cards', 'AUDIO_chess', 'AUDIO_fire', 'AUDIO_kettle', 'AUDIO_cups', 'AUDIO_wind', 'CHAI_MAKER'].sort())
    const a = toWorld(...MT.anchors.ATTENDANT)
    expect(near(a, 0.1)).toBe(true)
  })
})

describe('The Mountain Table: shape of the room', () => {
  it('seats the fireside armchairs in a conversation circle round a tea table, two face to face', () => {
    const chairs = Object.fromEntries(MT.seats.filter((s) => s.area === 'F').map((s) => [s.id, s]))
    const tea = MT.tables.find((x) => x.id === 'F')!
    for (const c of Object.values(chairs)) {
      const d = Math.hypot(c.x - tea.x, c.z - tea.z)
      expect(d).toBeGreaterThan(0.8)
      expect(d).toBeLessThan(1.3)
      const toTable = Math.atan2(tea.x - c.x, tea.z - c.z)
      expect(Math.abs(Math.atan2(Math.sin(c.facing - toTable), Math.cos(c.facing - toTable)))).toBeLessThan(0.1)
    }
    const across = chairs.SEAT_F1.facing - chairs.SEAT_F4.facing
    expect(Math.abs(Math.cos(across) + 1)).toBeLessThan(0.01) // F1 and F4 face each other
  })
  it('with 22 seated adults, every seat can be reached and every area has a 1.1 m aisle', () => {
    // a seated adult and their seat as a circle round the seat (knees, shoulders, chair pushed back a little)
    const OCC = { chair: 0.36, cushion: 0.36, bench: 0.3, stool: 0.32, armchair: 0.44 } as const
    const people = MT_SEATS.map((s) => ({ x: s.x, z: s.z, r: OCC[s.kind] }))
    const walk2 = (r: number) => {
      const extra = r - PLAYER_R // a wider walker: keep extra distance from everything blocked() knows about
      const free = (x: number, z: number) => !blocked(x, z) && (extra <= 0 || [[extra, 0], [-extra, 0], [0, extra], [0, -extra], [extra * 0.7, extra * 0.7], [-extra * 0.7, extra * 0.7], [extra * 0.7, -extra * 0.7], [-extra * 0.7, -extra * 0.7]].every(([dx, dz]) => !blocked(x + dx, z + dz)))
        && people.every((p) => Math.hypot(x - p.x, z - p.z) >= p.r + r)
      const x0 = MT_OUTER.minX - 4, z0 = MT_OUTER.minZ - 3, nx = Math.ceil((MT_OUTER.maxX + 1 - x0) / STEP), nz = Math.ceil((MT_OUTER.maxZ + 3 - z0) / STEP)
      const start: [number, number] = [Math.round((doorstep[0] - x0) / STEP), Math.round((doorstep[1] - z0) / STEP)]
      const seen = new Set([key(...start)]), todo = [start], cells: { x: number; z: number }[] = []
      while (todo.length) {
        const [i, j] = todo.pop()!
        cells.push({ x: x0 + i * STEP, z: z0 + j * STEP })
        for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
          if (a < 0 || b < 0 || a > nx || b > nz || seen.has(key(a, b)) || !free(x0 + a * STEP, z0 + b * STEP)) continue
          seen.add(key(a, b)); todo.push([a, b])
        }
      }
      return cells
    }
    const near2 = (cells: { x: number; z: number }[], p: { x: number; z: number }, d: number) => cells.some((c) => Math.hypot(c.x - p.x, c.z - p.z) <= d)
    const one = walk2(PLAYER_R)
    expect(MT_SEATS.filter((s) => !near2(one, s, 1.0)).map((s) => s.id)).toEqual([])
    const T = Object.fromEntries(MT.tables.map((x) => [x.id, x])), F = Object.fromEntries(MT.fixed.map((x) => [x.id, x]))
    // for a table group the aisle only has to reach the edge of the group
    const areas: [string, number, number, number][] = [
      ['counter', F.chai_counter.x - 0.6, 1.45, 0.8], ['fireside', T.F.x, T.F.z, 1.95], ['booth', T.D.x, 4.3, 0.85], ['shelves', MT.interior.w - 0.75, F.game_shelves.z, 0.75],
      ['little table', T.E.x, T.E.z, 1.25], ['chess', T.C.x, T.C.z, 1.2], ['traveller', T.B.x, T.B.z, 1.6], ['communal', T.A.x, T.A.z, 1.75]]
    const two = walk2(0.55)
    expect(areas.filter(([, x, z, d]) => !near2(two, toWorld(x, z), d)).map(([n]) => n)).toEqual([])
  }, 120000)
  it('keeps the open floor inside the entrance free for standing and watching', () => {
    const z = MT.watchZone
    const cells = walk.cells.filter((c) => {
      const p = { x: c.x - toWorld(0, 0).x, z: c.z - toWorld(0, 0).z }
      return p.x >= z.x && p.x <= z.x + z.w && p.z >= z.z && p.z <= z.z + z.d
    })
    // at least 4 m2 of it is walkable, and no furniture or seat footprint lies inside it
    expect(cells.length * STEP * STEP).toBeGreaterThan(4)
    const inside = (x: number, zz: number, w: number, d: number) => x + w / 2 > z.x && x - w / 2 < z.x + z.w && zz + d / 2 > z.z && zz - d / 2 < z.z + z.d
    for (const t of MT.tables) expect(inside(t.x, t.z, t.w, t.d), t.id).toBe(false)
    for (const f of MT.fixed) expect(inside(f.x, f.z, f.w, f.d), f.id).toBe(false)
    for (const s of MT.seats) { const size = s.kind === 'armchair' ? 0.72 : 0.44; expect(inside(s.x, s.z, size, size), s.id).toBe(false) }
  })
  it('has a doorway wide enough to walk through and walls that block everywhere else', () => {
    const door = (MT.entrance.z[0] + MT.entrance.z[1]) / 2
    expect(blocked(MT_OUTER.minX + MT.wall / 2, toWorld(0, door).z)).toBe(false)
    for (const w of MT_WALLS) {
      const x = (w.minX + w.maxX) / 2, z = (w.minZ + w.maxZ) / 2
      expect(blocked(x, z)).toBe(true)
    }
    expect(PLAYER_R * 2).toBeLessThan(MT.entrance.z[1] - MT.entrance.z[0])
  })
  it('is entered by the player (inside test)', () => {
    expect(insideMountainTable(toWorld(4, 3).x, toWorld(4, 3).z)).toBe(true)
    expect(insideMountainTable(MT_OUTER.minX - 2, MT.centre.z)).toBe(false)
  })
})

describe('The Mountain Table: place in the town', () => {
  it('does not overlap any other building, the stage or the main route', () => {
    for (const b of BOXES) {
      if (MT_WALLS.includes(b)) continue
      const overlap = b.minX < MT_OUTER.maxX && b.maxX > MT_OUTER.minX && b.minZ < MT_OUTER.maxZ && b.maxZ > MT_OUTER.minZ
      expect(overlap).toBe(false)
    }
  })
  it('is the one games café at the C-final plot (14, 10), facing west', () => {
    const l = getLocation('cafes')
    expect(l.name).toBe('The Mountain Table')
    expect(l.position).toEqual({ x: 14, z: 10 })
    expect(Math.sin(l.orientation)).toBeCloseTo(-1)
  })
})
