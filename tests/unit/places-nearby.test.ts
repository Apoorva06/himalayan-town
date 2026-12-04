import { describe, it, expect } from 'vitest'
import { nearbyPlaces } from '../../src/world/places'
import { getLocation } from '../../src/world/config/locations'

describe('nearby places (walking without floating labels)', () => {
  const mt = getLocation('cafes').position
  it('names The Mountain Table ahead when walking towards it', () => {
    // standing 10 m west of it, facing east (+x is heading pi/2)
    expect(nearbyPlaces(mt.x - 10, mt.z, Math.PI / 2)).toContain('The Mountain Table (ahead, 10 m)')
  })
  it('puts a place on the left or right correctly', () => {
    // facing +z, a place to the +x side is on the left
    expect(nearbyPlaces(mt.x - 10, mt.z, 0)).toContain('The Mountain Table (left, 10 m)')
    expect(nearbyPlaces(mt.x + 10, mt.z, 0)).toContain('The Mountain Table (right, 10 m)')
  })
  it('leaves out the place you are already at, and places far away', () => {
    expect(nearbyPlaces(mt.x - 10, mt.z, 0, 'The Mountain Table')).not.toContain('The Mountain Table')
    expect(nearbyPlaces(200, 200, 0)).toBe('')
  })
})
