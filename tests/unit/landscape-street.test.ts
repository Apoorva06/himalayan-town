/**
 * Representative artisan-street section (landscape integration, 6 Dec 2026), on terrain B: entrance access to every
 * shop (step-free from the street, not blocked), the street stays clear of the sample's trees, benches, planters and
 * signposts, the walk along the section is never stopped by a slope, and every placement is on the terrain's map.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import meta from '../../src/world/config/terrain/B.json'
import ground from '../../src/world/config/townGround.proposal.json'
import layout from '../../src/world/config/townBuildings.proposal.json'
import sample from '../../src/world/config/landscape/streetSample.json'
import slots from '../../src/world/config/townShops.json'
import { decodePng } from '../../src/world/terrain/png16'
import { gridFromPng, heightAt, slopeAt, type Heightfield } from '../../src/world/terrain/heightfield'
import { blockedWorld } from '../../src/world/config/shops'
import { sampleCircles } from '../../src/world/landscape/sample'

let t: Heightfield
beforeAll(async () => {
  const png = await decodePng(new Uint8Array(readFileSync(`public/${meta.near.file}`)), (b) => new Uint8Array(inflateSync(b)))
  t = { near: gridFromPng(meta.near, png), far: null }
})
const street = ground.paths.find((p) => p.kind === 'street')!
function nearestOnStreet(x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 0 }
  const P = street.points
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz
    const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0
    const cx = ax + dx * u, cz = az + dz * u, d = Math.hypot(x - cx, z - cz)
    if (d < best.d) best = { d, x: cx, z: cz }
  }
  return best
}
const shops = layout.buildings.filter((b) => (slots.slots as Record<string, string>)[b.id])

describe('shop entrances on terrain B (step-free, open)', () => {
  for (const b of shops) {
    it(`${b.id} (${(slots.slots as Record<string, string>)[b.id]})`, () => {
      const id = (slots.slots as Record<string, string>)[b.id], r = (b.rotationY * Math.PI) / 180
      const at = { x: b.x, z: b.z, rotY: r }
      const fx = Math.sin(r), fz = Math.cos(r)
      const vx = b.x + fx * 3.3, vz = b.z + fz * 3.3 // the visitor's spot on the apron, in front of the counter
      expect(blockedWorld(id, vx, vz, at, 0.3), 'the visitor spot is free').toBe(false)
      const s = nearestOnStreet(vx, vz)
      const rise = Math.abs(heightAt(t, vx, vz) - heightAt(t, s.x, s.z))
      expect(rise / Math.max(1, s.d), 'street to shop front within 1:12').toBeLessThanOrEqual(1 / 12)
      for (let k = 0; k <= 10; k++) {
        const x = s.x + (vx - s.x) * k / 10, z = s.z + (vz - s.z) * k / 10
        expect(slopeAt(t, x, z, 0.3), 'no wall or steep bank on the way in').toBeLessThanOrEqual(meta.rules.maxWalkSlope)
      }
    })
  }
})

describe('the street through the sample section', () => {
  const inSection = street.points.filter(([, z]) => z >= sample.section.streetFrom && z <= sample.section.streetTo)
  it('no tree, bench, planter or signpost on the street (its width plus a metre each side)', () => {
    for (const c of sampleCircles()) expect(nearestOnStreet(c.x, c.z).d - c.r, `${c.x},${c.z}`).toBeGreaterThan(street.width / 2 + 1.0)
  })
  it('the walk along the section is never stopped by a slope', () => {
    for (const [x, z] of inSection) expect(slopeAt(t, x, z, 0.3)).toBeLessThanOrEqual(meta.rules.maxWalkSlope)
  })
  it('every placement lies on the near terrain map and inside the section', () => {
    const s = sample.section
    for (const p of [...sample.plants, ...sample.benches, ...sample.planters, ...sample.signposts]) {
      expect(p.x).toBeGreaterThanOrEqual(s.x0 - 4); expect(p.x).toBeLessThanOrEqual(s.x1 + 4)
      expect(p.z).toBeGreaterThanOrEqual(s.z0 - 4); expect(p.z).toBeLessThanOrEqual(s.z1 + 4)
    }
  })
  it('trees are not lined up along both sides of the street (no pair facing each other across it within 3 m)', () => {
    const trees = sample.plants.filter((p) => /^(deodar|bluepine|silverfir)/.test(p.item)).filter((p) => nearestOnStreet(p.x, p.z).d < 8)
    let pairs = 0
    for (const a of trees) for (const b of trees) {
      if (a === b) continue
      const na = nearestOnStreet(a.x, a.z), nb = nearestOnStreet(b.x, b.z)
      if (Math.hypot(na.x - nb.x, na.z - nb.z) < 3 && Math.hypot(a.x - b.x, a.z - b.z) > 6) pairs++
    }
    expect(pairs).toBe(0)
  })
})
