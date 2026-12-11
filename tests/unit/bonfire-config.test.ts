import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import meta from '../../src/world/config/terrain/B.json'
import { decodePng } from '../../src/world/terrain/png16'
import { gridFromPng, heightAt, type Heightfield } from '../../src/world/terrain/heightfield'
import { BONFIRES, checkLayout, fireColliders, fireDef, hitsAny, layoutFire, tierFor, validateFire } from '../../src/world/bonfire/config'

describe('bonfire config', () => {
  it('both fires are valid against the brief', () => {
    for (const f of BONFIRES.fires) expect(validateFire(f)).toEqual([])
  })
  it('tiers exist and scale down', () => {
    expect(tierFor('low').embers).toBeLessThan(tierFor('high').embers)
    expect(tierFor('low').effectsDistance).toBeLessThan(tierFor('high').effectsDistance)
  })
  for (const variant of ['suggested', 'current'] as const) {
    it(`layout is clean (${variant})`, () => {
      for (const f of BONFIRES.fires) {
        const l = layoutFire(f, variant)
        if (!l) continue
        expect(checkLayout(l)).toEqual([])
      }
    })
  }
  it('seat ids are stable and unique', () => {
    const l = layoutFire(fireDef('main'), 'suggested')!
    const ids = l.seats.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('main:bench_east:1')
    expect(ids.length).toBeGreaterThanOrEqual(15)
    expect(layoutFire(fireDef('spring'), 'suggested')!.seats.length).toBeGreaterThanOrEqual(4)
  })
  it('seats face the fire', () => {
    for (const f of BONFIRES.fires) {
      const l = layoutFire(f, 'suggested')!
      for (const s of l.seats) {
        const toFire = Math.atan2(l.x - s.x, l.z - s.z)
        const d = Math.abs(Math.atan2(Math.sin(toFire - s.heading), Math.cos(toFire - s.heading)))
        expect(d).toBeLessThan(0.45)
      }
    }
  })
  it('colliders block the fire and the seats, not the approach points', () => {
    const l = layoutFire(fireDef('main'), 'suggested')!
    const c = fireColliders(l)
    expect(hitsAny(c, l.x, l.z, 0.3)).toBe(true)
    expect(hitsAny(c, l.props[0].x, l.props[0].z, 0.3)).toBe(true)
    for (const s of l.seats) expect(hitsAny(c, s.approach.x, s.approach.z, 0.3)).toBe(false)
  })
})

describe('seats on the real ground (terrain B)', () => {
  it('every seat, the feet of whoever sits and its approach are on the same level: nothing buried, nothing floating', async () => {
    const png = await decodePng(new Uint8Array(readFileSync(`public/${meta.near.file}`)), (b) => new Uint8Array(inflateSync(b)))
    const t: Heightfield = { near: gridFromPng(meta.near, png), far: null }
    for (const f of BONFIRES.fires) {
      for (const s of layoutFire(f, 'suggested')!.seats) {
        const at = heightAt(t, s.x, s.z)
        const feet = heightAt(t, s.x + Math.sin(s.heading) * 0.45, s.z + Math.cos(s.heading) * 0.45)
        expect(Math.abs(feet - at), s.id).toBeLessThan(0.04)
        expect(Math.abs(heightAt(t, s.approach.x, s.approach.z) - at), s.id).toBeLessThan(0.04)
      }
    }
  })
})
