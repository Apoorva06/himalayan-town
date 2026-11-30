import { describe, it, expect } from 'vitest'
import { blocked, boxFor, BOUNDS } from '../../src/physics/collision'
import { seeded } from '../../src/world/seeded'

describe('seeded random', () => {
  it('is deterministic and stays in [0, 1)', () => {
    const a = seeded(42), b = seeded(42)
    for (let i = 0; i < 1000; i++) {
      const v = a()
      expect(v).toBe(b())
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe('collision (current prototype behaviour)', () => {
  it('blocks the Christmas tree but not the open square', () => {
    expect(blocked(-5, -5)).toBe(true)
    expect(blocked(5, 5)).toBe(false)
  })
  it('lets the player spawn at the entrance', () => {
    expect(blocked(0, 46)).toBe(false)
  })
  it('blocks the world boundary', () => {
    expect(blocked(BOUNDS.maxX + 1, 0)).toBe(true)
    expect(blocked(0, BOUNDS.minZ - 1)).toBe(true)
  })
  it('blocks the bonfires and spring pool', () => {
    expect(blocked(-22, -53)).toBe(true)
    expect(blocked(37, -42)).toBe(true)
    expect(blocked(31, -38)).toBe(true)
  })
  it('swaps width and depth for 90° rotated buildings', () => {
    const b = boxFor(0, 0, 6, 4, Math.PI / 2)
    expect(b.maxX - b.minX).toBeCloseTo(4)
    expect(b.maxZ - b.minZ).toBeCloseTo(6)
  })
})
