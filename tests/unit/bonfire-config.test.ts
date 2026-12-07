import { describe, expect, it } from 'vitest'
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
