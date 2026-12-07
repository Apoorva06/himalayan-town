/**
 * Roads and ground roll-out on terrain B (7 Dec 2026): the assisted-walking nav map, baked over the new ground with the
 * town's own walking rules (buildings, the stream and its trench, steep banks and wall faces, with the log footbridge and
 * the temple steps open), reaches every venue's front from the arrival; the structures' walking heights are sane.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import meta from '../../src/world/config/terrain/B.json'
import layout from '../../src/world/config/townBuildings.proposal.json'
import { decodePng } from '../../src/world/terrain/png16'
import { gridFromPng, heightAt, slopeAt, type Heightfield } from '../../src/world/terrain/heightfield'
import { buildTownCollision } from '../../src/world/town/colliders'
import { blocked as worldBlocked, setCollisionWorld } from '../../src/physics/collision'
import { streamBlocks } from '../../src/world/town/streamGround'
import { inStructure, stairEnd, streamBankNear, structureHeight, STRUCTURES } from '../../src/world/landscape/structures'
import { bakeSome, createNavGrid, nearestWalkable } from '../../src/nav/navGrid'
import { findPath } from '../../src/nav/astar'
import type { TownBuilding } from '../../src/world/town/layout'

let t: Heightfield
let grid: ReturnType<typeof createNavGrid>
const buildings = layout.buildings as unknown as TownBuilding[]
beforeAll(async () => {
  const png = await decodePng(new Uint8Array(readFileSync(`public/${meta.near.file}`)), (b) => new Uint8Array(inflateSync(b)))
  t = { near: gridFromPng(meta.near, png), far: null }
  const built = buildTownCollision(buildings, {}, [])
  setCollisionWorld(built.world)
  const blocked = (x: number, z: number) => worldBlocked(x, z)
    || (!inStructure(x, z) && slopeAt(t, x, z, 0.3) > meta.rules.maxWalkSlope)
    || (!inStructure(x, z) && streamBlocks(x, z, 0.3))
  grid = createNavGrid(built.world.bounds, 0.5)
  while (!bakeSome(grid, blocked, 1e9)) { /* bake all */ }
}, 240000)

describe('click-to-walk reaches every venue over the new ground (terrain B)', () => {
  const arrival: [number, number] = [-0.9, 50]
  const venues = buildings.filter((b) => b.kind === 'venue' || b.kind === 'shop')
  for (const v of venues) {
    it(v.id, () => {
      const r = (v.rotationY * Math.PI) / 180
      const front: [number, number] = [v.x + Math.sin(r) * (v.footprint.d / 2 + 1.6), v.z + Math.cos(r) * (v.footprint.d / 2 + 1.6)]
      expect(nearestWalkable(grid, ...arrival, 1), 'arrival on the map').not.toBeNull()
      expect(nearestWalkable(grid, ...front, 2), `${v.id} front on the map`).not.toBeNull()
      expect(findPath(grid, arrival, front), `${v.id}: a route from the arrival`).not.toBeNull()
    })
  }
})

describe('landscape structures', () => {
  it('the log footbridge and the temple steps carry the walker between their two ends', () => {
    for (const s of [...STRUCTURES.logBridges, ...STRUCTURES.stairs]) {
      const [ax, az] = s.from, [bx, bz] = s.to
      for (let k = 0; k <= 10; k++) {
        const x = ax + (bx - ax) * k / 10, z = az + (bz - az) * k / 10
        const h = structureHeight(x, z, (x, z) => heightAt(t, x, z))
        expect(h, `${s.id} at ${k}`).not.toBeNull()
        const g = (x: number, z: number) => heightAt(t, x, z)
        const ends = [stairEnd(s.from, g), stairEnd(s.to, g), g(ax, az), g(bx, bz)], bank = streamBankNear((ax + bx) / 2, (az + bz) / 2)
        const lo = Math.min(...ends) - 0.05, hi = Math.max(...ends, bank) + 0.3
        expect(h!).toBeGreaterThanOrEqual(lo); expect(h!).toBeLessThanOrEqual(hi)
      }
    }
  })
})
