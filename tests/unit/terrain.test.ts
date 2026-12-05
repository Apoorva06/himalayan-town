/**
 * W01 terrain (NAV-03, NAV-04, NAV-09, COL-04): the generated heightmaps read back exactly, the pads are flat, every
 * building sits on its pad (no floating or burying beyond 5 cm), the main routes stay within the step-free limit along
 * their whole length and nowhere meet a slope the walker is stopped by, and the files match what the generator recorded.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'
import metaA from '../../src/world/config/terrain/A.json'
import metaB from '../../src/world/config/terrain/B.json'
import ground from '../../src/world/config/townGround.proposal.json'
import layout from '../../src/world/config/townBuildings.proposal.json'
import { decodePng } from '../../src/world/terrain/png16'
import { gridFromPng, heightAt, sampleGrid, slopeAt, type Heightfield } from '../../src/world/terrain/heightfield'
import { wallStones } from '../../src/world/terrain/walls'

const file = (f: string) => readFileSync(`public/${f}`)

function suite(V: string, meta: typeof metaA) {
let t: Heightfield
beforeAll(async () => {
  const near = await decodePng(new Uint8Array(file(meta.near.file)), (b) => new Uint8Array(inflateSync(b)))
  const far = await decodePng(new Uint8Array(file(meta.far.file)), (b) => new Uint8Array(inflateSync(b)))
  t = { near: gridFromPng(meta.near, near), far: gridFromPng(meta.far, far) }
})

describe(`NAV-09 heightAt [terrain ${V}]`, () => {
  it('returns the grid heights at grid points and blends bilinearly between them', () => {
    const g = t.near, k = 140 * g.n + 200
    const x = g.x0 + 200 * g.step, z = g.z0 + 140 * g.step
    expect(heightAt(t, x, z)).toBeCloseTo(g.data[k], 5)
    const mid = (g.data[k] + g.data[k + 1] + g.data[k + g.n] + g.data[k + g.n + 1]) / 4
    expect(heightAt(t, x + g.step / 2, z + g.step / 2)).toBeCloseTo(mid, 5)
  })
  it('hands over to the far map outside the near map without a step', () => {
    expect(Number.isNaN(sampleGrid(t.near, 200, 0))).toBe(true)
    expect(Number.isFinite(heightAt(t, 200, 0))).toBe(true)
    const n = meta.near
    for (const [x, z] of [[n.x0 + 4, -10], [n.x0 + n.size - 4, -10], [0, n.z0 + 4], [0, n.z0 + n.size - 4]]) {
      expect(Math.abs(sampleGrid(t.near, x, z) - sampleGrid(t.far!, x, z))).toBeLessThan(0.6)
    }
  })
  it('keeps the gate at the datum and the square at its level', () => {
    expect(heightAt(t, -0.9, 52)).toBeCloseTo(0, 1)
    expect(heightAt(t, 0, 0)).toBeCloseTo(meta.pads.find((p) => p.id === 'square')!.level, 2)
  })
})

describe(`NAV-04 pads and buildings [terrain ${V}]`, () => {
  const pads = Object.fromEntries(meta.pads.map((p) => [p.id, p.level]))
  it('every building stands on a flat pad: no corner floats or is buried by more than 5 cm', () => {
    for (const b of layout.buildings) {
      const r = (b.rotationY * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
      for (let u = -0.5; u <= 0.5; u += 0.25) for (let v = -0.5; v <= 0.5; v += 0.25) {
        const lx = u * b.footprint.w, lz = v * b.footprint.d
        const h = heightAt(t, b.x + lx * c + lz * s, b.z - lx * s + lz * c)
        expect(Math.abs(h - pads[b.id]), `${b.id} at ${u},${v}`).toBeLessThanOrEqual(0.05)
      }
    }
  })
  it('the square is level (slope at most 2%)', () => {
    for (let a = 0; a < 16; a++) for (const rr of [0, 4, 8, 10.5]) {
      const x = rr * Math.cos(a * Math.PI / 8), z = rr * Math.sin(a * Math.PI / 8)
      expect(Math.abs(heightAt(t, x, z) - meta.pads.find((p) => p.id === 'square')!.level)).toBeLessThan(0.01)
    }
  })
})

/** Points every `step` m along a polyline. */
function along(points: number[][], step: number) {
  const out: [number, number, number][] = []
  let s = 0
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], L = Math.hypot(bx - ax, bz - az)
    for (let d = 0; d < L; d += step) out.push([s + d, ax + (bx - ax) * d / L, az + (bz - az) * d / L])
    s += L
  }
  return out
}

describe(`NAV-03 step-free main routes [terrain ${V}]`, () => {
  const mains = ground.paths.filter((p) => p.kind === 'main' || p.kind === 'street')
  it('no stretch of a main route is steeper than 1:12 (over 2 m)', () => {
    for (const p of mains) {
      const pts = along(p.points, 0.25)
      for (let i = 0; i + 8 < pts.length; i++) {
        const g = Math.abs(heightAt(t, pts[i + 8][1], pts[i + 8][2]) - heightAt(t, pts[i][1], pts[i][2])) / (pts[i + 8][0] - pts[i][0])
        expect(g, `${p.name} at ${pts[i][1].toFixed(1)},${pts[i][2].toFixed(1)}`).toBeLessThanOrEqual(1 / 12 + 1e-3)
      }
    }
  })
  it('the automated walk along every main route is never blocked by a steep slope or a wall', () => {
    for (const p of mains) for (const [, x, z] of along(p.points, 0.25)) {
      expect(slopeAt(t, x, z, 0.3), `${p.name} at ${x.toFixed(1)},${z.toFixed(1)}`).toBeLessThanOrEqual(meta.rules.maxWalkSlope)
    }
  })
  it('the generator recorded the same limits', () => {
    for (const p of meta.report.paths.filter((x) => x.kind === 'main' || x.kind === 'street')) expect(p.maxGrade).toBeLessThanOrEqual(1 / 12 + 1e-3)
  })
})

describe(`terrain views (user guidance 5 Dec 2026) [terrain ${V}]`, () => {
  it('no hill hides the square or the stage from the arrival and the main lanes', () => {
    for (const s of meta.report.sightlines) expect(s.clear, `${s.from} -> ${s.to}`).toBe(true)
  })
  it('every venue is level with or above the square and its front is in view from it', () => {
    for (const v of meta.report.venues) {
      expect(v.aboveSquare, v.id).toBeGreaterThanOrEqual(-0.01)
      expect(v.frontSignClear, v.id).toBe(true)
    }
  })
})

describe(`regeneration determinism [terrain ${V}]`, () => {
  it('the files on disk are the ones the generator recorded', () => {
    for (const [k, f] of [['height', meta.near.file], ['far', meta.far.file], ['splat', meta.splat.file]] as const) {
      expect(createHash('sha256').update(file(f)).digest('hex'), k).toBe(meta.sha256[k])
    }
  })
  it('wall stones are the same every time and stay within their wall', () => {
    const w = meta.walls[0]
    expect(wallStones(w.points, 7)).toEqual(wallStones(w.points, 7))
    const lo = Math.min(...w.points.map((p) => p[2])), hi = Math.max(...w.points.map((p) => p[3]))
    for (const s of wallStones(w.points, 7)) { expect(s.y).toBeGreaterThanOrEqual(lo); expect(s.y).toBeLessThanOrEqual(hi) }
  })
})

describe(`the shared stream on the terrain [terrain ${V}]`, async () => {
  const { streamOnTerrain } = await import('../../src/world/terrain/streamOnTerrain')
  const cfg = (await import('../../src/world/config/streamTown.json')).default as unknown as Parameters<typeof streamOnTerrain>[0]
  it('has a base height for every stream point and its water never runs uphill', () => {
    expect(meta.stream?.base.length).toBe(cfg.points.length)
    const moved = streamOnTerrain(cfg, meta.stream!.base)
    const near = moved.points.filter((p) => !p.character.startsWith('waterfall'))
    for (let i = 1; i < near.length; i++) expect(near[i].level, `point ${i}`).toBeLessThanOrEqual(near[i - 1].level + 1e-6)
  })
  it('keeps the café reach at the café floor (the deck rides at the café pad level)', () => {
    const moved = streamOnTerrain(cfg, meta.stream!.base) as unknown as { cafe: { deck: { level: number } } }
    const pad = meta.pads.find((p) => p.id === 'international_cafe')!.level
    expect(Math.abs(moved.cafe.deck.level - pad)).toBeLessThan(0.02)
  })
})
}

suite('A', metaA)
suite('B', metaB as unknown as typeof metaA)
