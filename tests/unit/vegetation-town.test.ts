/**
 * Town-wide vegetation (user brief, 8 Dec 2026): approved library items only, a small palette (draw calls), deodar
 * dominant, the brief's deciduous trees present, and nothing planted on a road, in a building, in the square, inside the
 * Whispering Garden, in a fire's ring, or in the sightlines from the square to the venue fronts.
 */
import { describe, it, expect } from 'vitest'
import veg from '../../src/world/config/landscape/vegetationTown.json'
import ground from '../../src/world/config/townGround.proposal.json'
import layout from '../../src/world/config/townBuildings.proposal.json'
import review from '../../src/world/config/vegetation/review.json'
import { findItem } from '../../src/world/vegetation/library/catalogue'
import { townTrunks } from '../../src/world/landscape/townVegetation'

const seg = (px: number, pz: number, a: number[], b: number[]) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t)
}
const polyDist = (pts: number[][], x: number, z: number) => Math.min(...pts.slice(1).map((p, i) => seg(x, z, pts[i], p)))

describe('town vegetation data', () => {
  const all = [...veg.trees, ...veg.plants]
  it('uses approved library items only, from a small palette', () => {
    const items = new Set(all.map((p) => p.item))
    expect(items.size).toBeLessThanOrEqual(20)
    for (const i of items) { expect(findItem(i), i).not.toBeNull(); expect((review.items as Record<string, string>)[i], i).toBe('approved') }
  })
  it('deodar dominates; chinar, willow, poplar and padam are there', () => {
    const n = (s: string) => veg.trees.filter((t) => t.item.startsWith(s)).length
    expect(n('deodar')).toBeGreaterThan(veg.trees.length * 0.45)
    for (const s of ['chinar', 'willow', 'poplar', 'cherry']) expect(n(s), s).toBeGreaterThan(0)
  })
  it('no tree on a road, in a building or its front, in the square or inside the Whispering Garden', () => {
    const wg = ground.whisperingGarden
    for (const t of veg.trees) {
      for (const p of ground.paths) if (p.points.length > 1) expect(polyDist(p.points, t.x, t.z), `${t.item} on ${p.name}`).toBeGreaterThan(p.width / 2 + 1.0)
      for (const b of layout.buildings) {
        const a = (b.rotationY * Math.PI) / 180, dx = t.x - b.x, dz = t.z - b.z
        const lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a)
        expect(Math.abs(lx) < b.footprint.w / 2 + 1 && Math.abs(lz) < b.footprint.d / 2 + 1, `${t.item} in ${b.id}`).toBe(false)
      }
      expect(Math.hypot(t.x, t.z), 'the square').toBeGreaterThan(14)
      expect(((t.x - wg.centre[0]) / wg.radius[0]) ** 2 + ((t.z - wg.centre[1]) / wg.radius[1]) ** 2, 'the garden').toBeGreaterThan(1)
      for (const [fx, fz, fr] of [[-24, -51.75, 6], [27.5, -40.7, 4]]) expect(Math.hypot(t.x - fx, t.z - fz), 'a fire ring').toBeGreaterThan(fr)
    }
  })
  it('the square sees every venue front: no trunk in those sightlines', () => {
    const venues = layout.buildings.filter((b) => b.kind === 'venue' || b.kind === 'shop' || b.kind === 'stage')
    for (const v of venues) {
      const a = (v.rotationY * Math.PI) / 180, f = [v.x + Math.sin(a) * (v.footprint.d / 2 + 1), v.z + Math.cos(a) * (v.footprint.d / 2 + 1)]
      for (const t of townTrunks()) expect(seg(t.x, t.z, [0, 0], f) - t.r, `${v.id}`).toBeGreaterThan(1.5)
    }
  })
})
