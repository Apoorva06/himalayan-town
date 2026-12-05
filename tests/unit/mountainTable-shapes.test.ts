import { describe, it, expect } from 'vitest'
import { snowSlope } from '../../src/world/buildings/mountainTable/shapes'

describe('The Mountain Table: soft roof snow', () => {
  const g = snowSlope(10, 4, 0.56, 3, 0.2)
  const p = g.attributes.position, n = g.attributes.normal
  it('spans the whole ridge length', () => {
    let min = Infinity, max = -Infinity
    for (let i = 0; i < p.count; i++) { min = Math.min(min, p.getX(i)); max = Math.max(max, p.getX(i)) }
    expect(min).toBeCloseTo(-5)
    expect(max).toBeCloseTo(5)
  })
  it('faces up and out, so it is seen from above', () => {
    let up = 0
    for (let i = 0; i < n.count; i++) if (n.getY(i) > 0) up++
    expect(up / n.count).toBeGreaterThan(0.8) // the rolled lip at the eave faces down and out
  })
})
