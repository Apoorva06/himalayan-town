import { readFileSync, existsSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { buildMountainTable } from '../../src/world/buildings/mountainTable/build'
import { fitScale, MODEL_IDS, MODEL_SEATS, placements } from '../../src/world/buildings/mountainTable/placements'
import { MT } from '../../src/world/config/mountainTable'
import { TALL_ADULT } from '../../src/player/avatarSize'
import { TOPS } from '../../src/world/buildings/mountainTable/placements'
import { cameraFree, ROOMS } from '../../src/world/cameraSpaces'

// Render cost of The Mountain Table (budgets are provisional until measured on a phone; see docs/cafe/MOUNTAIN_TABLE_PLAN.md).
describe('The Mountain Table: procedural part', () => {
  const built = buildMountainTable()
  const meshes = [...built.parts.values()].reduce((n, m) => n + m.size, 0)
  const triangles = [...built.parts.values()].flatMap((m) => [...m.values()]).reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0)
  it('merges thousands of pieces into about a hundred meshes', () => {
    console.log(`Mountain Table, procedural: ${built.pieceCount} pieces -> ${meshes} merged meshes (+ ${built.planes.length} boards and cards, ${built.rugs.length} rugs), ${Math.round(triangles)} triangles`)
    expect(meshes).toBeLessThanOrEqual(110) // measured 93: each wall stays separate for the indoor cutaway
  })
  it('stays inside its triangle budget', () => {
    expect(triangles).toBeLessThan(120000) // measured 113,382 after the second review (natural firs, board, cushions, map)
  })
})

describe('The Mountain Table: models', () => {
  const list = placements()
  const stats = JSON.parse(readFileSync('tools/models/stats.json', 'utf8')) as Record<string, { triangles: number }>
  const manifest = JSON.parse(readFileSync('public/assets/assets.manifest.json', 'utf8')) as { assets: { id: string; license: string }[] }
  it('uses only processed models that are in the manifest as CC0', () => {
    for (const id of new Set(list.map((p) => p.model))) {
      expect(existsSync(`public/assets/models/props/${id}.glb`), id).toBe(true)
      expect(manifest.assets.find((a) => a.id === `model-${id}`)?.license, id).toBe('CC0-1.0')
      expect(MODEL_IDS).toContain(id)
    }
  })
  it('puts a model on every seat that has no hand-built seat', () => {
    const seats = list.filter((p) => ['chair-leather', 'chair-painted', 'stool-block', 'stool-turned', 'armchair-upholstered'].includes(p.model))
    expect(seats).toHaveLength(MODEL_SEATS.size)
    for (const s of MT.seats.filter((q) => MODEL_SEATS.has(q.id))) {
      expect(seats.some((p) => Math.abs(p.x - (s.x - MT.interior.w / 2)) < 1e-6 && Math.abs(p.z - (s.z - MT.interior.d / 2)) < 1e-6), s.id).toBe(true)
    }
  })
  it('keeps the placed models inside their triangle budget', () => {
    const total = list.reduce((n, p) => n + stats[p.model].triangles, 0)
    console.log(`Mountain Table, models: ${list.length} placed, ${new Set(list.map((p) => p.model)).size} files, ${total} triangles`)
    expect(total).toBeLessThan(210000) // measured 205,302 (fireside tea table and tea set, milk can)
  })
  it('scales a model to the size asked for', () => {
    const s = fitScale(new THREE.Vector3(1.4, 1.0, 1.4), { w: 1.3, h: 0.76, d: 1.3 })
    expect([s.x, s.y, s.z].map((v) => +v.toFixed(3))).toEqual([0.929, 0.76, 0.929])
    expect(fitScale(new THREE.Vector3(0.2, 0.8, 0.2), { h: 0.4 }).x).toBeCloseTo(0.5)
  })
})

describe('The Mountain Table: real-world dimensions', () => {
  const built = buildMountainTable()
  const local = (X: number, Z: number) => ({ x: X - MT.interior.w / 2, z: Z - MT.interior.d / 2 })
  it('has a door and beams that clear a tall adult (1.9 m) with room to spare', () => {
    expect(MT.entrance.height).toBeGreaterThanOrEqual(TALL_ADULT + 0.3)
    expect(MT.entrance.z[1] - MT.entrance.z[0]).toBeGreaterThanOrEqual(1.2) // two people, or a wheelchair, side by side
    expect(MT.wallHeight - 0.24).toBeGreaterThanOrEqual(TALL_ADULT + 0.5) // underside of the ceiling beams
  })
  it('hangs nothing lower than 2.0 m except directly over a table or the counter', () => {
    const tables = [...MT.tables, ...MT.fixed.filter((f) => f.kind === 'counter')].map((x) => ({ ...local(x.x, x.z), r: Math.max(x.w, x.d) / 2 + 0.15 }))
    const models = placements().filter((p) => p.model.startsWith('lantern') && p.y > 1.2).map((p) => ({ name: p.model, x: p.x, z: p.z, bottom: p.y }))
    const low = [...built.hangers, ...models].filter((h) => h.bottom < 2.0)
    expect(low.length).toBeGreaterThan(0)
    for (const h of low) expect(tables.some((tb) => Math.hypot(h.x - tb.x, h.z - tb.z) <= tb.r), `${h.name} at ${h.bottom.toFixed(2)} m`).toBe(true)
  })
  it('keeps the camera out of every lamp and lantern hanging in the room (its bottom and 10 cm above)', () => {
    const models = placements().filter((p) => p.model.startsWith('lantern') && p.y > 1.2).map((p) => ({ name: p.model, x: p.x, z: p.z, bottom: p.y }))
    const signs = built.hangers.filter((h) => h.name.endsWith(' sign'))
    expect(signs.map((s) => s.name)).toEqual(['Strangers to Stories sign', 'Postcards from Somewhere sign'])
    for (const h of signs) expect(cameraFree(MT.centre.x + h.x, h.bottom + 0.05, MT.centre.z + h.z, ROOMS[0]), h.name).toBe(false)
    const lamps = [...built.hangers.filter((h) => h.name.endsWith('lamp')), ...models].filter((h) => Math.abs(h.x) < MT.interior.w / 2) // inside, not the porch
    expect(lamps.length).toBe(5) // the two hanging name boards are checked below
    for (const h of lamps) for (const dy of [0.02, 0.1]) {
      // building coordinates are centred on the café's centre
      expect(cameraFree(MT.centre.x + h.x, h.bottom + dy, MT.centre.z + h.z, ROOMS[0]), `${h.name} at ${h.bottom.toFixed(2)} m`).toBe(false)
    }
  })
  it('sets table heights for the seats beside them', () => {
    expect(TOPS.A).toBeCloseTo(0.81, 2) // dining height with chairs (about 0.46 m seats): 0.30-0.35 m of knee room
    expect(TOPS.C).toBeGreaterThan(0.7)
    expect(TOPS.B - 0.21).toBeGreaterThan(0.22) // low table above the floor cushions, as at a chabudai or chowki
    expect(TOPS.B - 0.21).toBeLessThan(0.34)
    expect(TOPS.F).toBeGreaterThan(0.4) // tea table level with the armchair seats
    expect(TOPS.F).toBeLessThan(0.55)
  })
})
