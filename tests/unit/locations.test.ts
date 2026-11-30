import { describe, it, expect } from 'vitest'
import { LOCATIONS, getLocation } from '../../src/world/config/locations'
import { SOUND_ZONES } from '../../src/world/config/soundZones'
import { TREE, MAIN_FIRE, SMALL_FIRE, STAGE, SPAWN } from '../../src/world/config/landmarks'
import { nearestPlace } from '../../src/world/places'
import { blocked } from '../../src/physics/collision'

const IDS = ['entrance', 'square', 'stage', 'community', 'fire_main', 'cafe_main', 'cafes', 'market', 'art', 'poetry', 'books', 'gifts', 'flowers', 'trail', 'spring', 'fire_small', 'stars']
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const square = getLocation('square')
const radius = square.bounds.kind === 'circle' ? square.bounds.r : 0

describe('LOC-01 registry', () => {
  it('has exactly the 17 spec IDs', () => {
    expect(LOCATIONS.map((l) => l.id).sort()).toEqual([...IDS].sort())
  })
  it('gives every location a name and a known sound zone', () => {
    const zones = new Set(SOUND_ZONES.map((z) => z.id))
    for (const l of LOCATIONS) {
      expect(l.name.length).toBeGreaterThan(0)
      expect(zones.has(l.soundZone)).toBe(true)
    }
  })
})

describe('LOC-02 labels and readout', () => {
  it('marks reserved labels as coming', () => {
    for (const l of LOCATIONS) if (l.status === 'reserved') expect(l.label?.comingSoon).toBe(true)
  })
  it('announces places by position', () => {
    expect(nearestPlace(SPAWN.x, SPAWN.z)).toBe('Town entrance')
    expect(nearestPlace(0, 0)).toBe('Central square')
    expect(nearestPlace(-27, -36)).toBe('Kashmiri community hall')
    expect(nearestPlace(60, 55)).toBe('')
  })
})

describe('LOC-03 layout rules', () => {
  it('keeps both bonfires out of the square', () => {
    for (const f of [MAIN_FIRE, SMALL_FIRE]) expect(dist(f, square.position)).toBeGreaterThan(radius)
  })
  it('keeps the tree in the square and the stage beside it', () => {
    expect(dist(TREE, square.position)).toBeLessThan(radius)
    expect(dist(STAGE, TREE)).toBeLessThan(25)
  })
  it('keeps the community hall separate from the stage (at least 30 m)', () => {
    expect(dist(getLocation('community').position, STAGE)).toBeGreaterThanOrEqual(30)
  })
  it('puts the spring behind the cafe, within 25 m', () => {
    const cafe = getLocation('cafe_main'), spring = getLocation('spring')
    const dx = spring.position.x - cafe.position.x, dz = spring.position.z - cafe.position.z
    // a negative dot product with the facing direction means "behind"
    expect(dx * Math.sin(cafe.orientation) + dz * Math.cos(cafe.orientation)).toBeLessThan(0)
    expect(dist(spring.position, cafe.position)).toBeLessThanOrEqual(25)
  })
  it('spawns the player on free ground', () => {
    expect(blocked(SPAWN.x, SPAWN.z)).toBe(false)
  })
})
