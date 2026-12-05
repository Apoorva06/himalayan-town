// Far-away low detail for building interiors (town-wide, T2, 4 Dec 2026): the pure switching logic and the venue data.
import { describe, it, expect } from 'vitest'
import { START, distanceToBox, stepDetail, type DetailState } from '../../src/world/detail/detailLevel'
import { VENUE_DETAIL } from '../../src/world/config/venueDetail'
import { ROOMS } from '../../src/world/cameraSpaces'

const RULE = { showWithin: 18, hideBeyond: 21, fade: 0.6 }
const run = (s: DetailState, distances: number[], inside = false, dt = 1 / 30) => {
  const out: DetailState[] = []
  for (const d of distances) { s = stepDetail(s, d, inside, RULE, dt); out.push(s) }
  return out
}

describe('venue detail: switching', () => {
  it('measures the distance to the nearest point of the footprint (0 inside)', () => {
    const b = { minX: 0, maxX: 4, minZ: 0, maxZ: 2 }
    expect(distanceToBox(2, 1, b)).toBe(0)
    expect(distanceToBox(7, 1, b)).toBe(3)
    expect(distanceToBox(7, 6, b)).toBe(5)
  })
  it('starts with the full interior drawn (so its shaders are prepared at load)', () => {
    expect(START).toEqual({ full: true, cover: 0, interior: true })
  })
  it('hides the interior only once the window cards are fully opaque, after the fade', () => {
    const frames = run(START, Array(40).fill(30))
    const firstHidden = frames.findIndex((f) => !f.interior)
    expect(frames.every((f, i) => i < firstHidden ? f.interior : true)).toBe(true)
    expect(frames[firstHidden].cover).toBe(1)
    expect(firstHidden).toBeGreaterThanOrEqual(Math.floor(0.6 * 30) - 1) // about the fade time
  })
  it('coming back: draws the interior at once (behind the opaque cards), then fades the cards out', () => {
    const far = run(START, Array(40).fill(30)).at(-1)!
    const back = run(far, Array(30).fill(10))
    expect(back[0].interior).toBe(true)
    expect(back[0].cover).toBeGreaterThan(0.9)
    expect(back.at(-1)!.cover).toBe(0)
  })
  it('never switches back and forth near the threshold (dead band between 18 and 21 m)', () => {
    // walking back and forth between 17.5 and 21.5 m, and standing at 19-20 m with small jitter
    let s = START, changes = 0
    const path = [...Array(300)].map((_, i) => 19.5 + Math.sin(i / 7) * 0.9)
    for (const d of path) { const n = stepDetail(s, d, false, RULE, 1 / 30); if (n.full !== s.full) changes++; s = n }
    expect(changes).toBe(0)
    s = START; changes = 0
    for (let i = 0; i < 600; i++) { const d = 19.5 + Math.sin(i / 40) * 2; const n = stepDetail(s, d, false, RULE, 1 / 30); if (n.full !== s.full) changes++; s = n }
    expect(changes).toBe(2 * Math.ceil(600 / (2 * Math.PI * 40)) - 1) // once each way per swing past both edges, no more
  })
  it('always draws the full interior when the visitor is inside, wherever the camera is', () => {
    const far = run(START, Array(40).fill(30)).at(-1)!
    const s = stepDetail(far, 50, true, RULE, 1 / 30)
    expect(s).toEqual({ full: true, cover: 0, interior: true })
  })
  it('every venue entry is consistent: a dead band, a fade, a room that exists', () => {
    for (const [id, c] of Object.entries(VENUE_DETAIL)) {
      expect(c.hideBeyond, id).toBeGreaterThan(c.showWithin)
      expect(c.fade, id).toBeGreaterThan(0)
      expect(ROOMS.some((r) => r.id === c.room), id).toBe(true)
    }
  })
})
