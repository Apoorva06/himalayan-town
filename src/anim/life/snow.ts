// Snow puffs: now and then a little snow slides off a branch or a roof edge and falls as powder.
// Pure timing and particle-fill logic (unit-tested); SnowPuffs.tsx owns the pooled GPU buffer.
import type { PuffDef } from '../ambient'
import { rng, uniform } from '../random'

export interface PuffSource {
  x: number; y: number; z: number
  kind: 'branch' | 'roof'
  /** length of the edge or branch the snow can leave from (m) */
  extent: number
  /** the edge's direction (unit, xz) and the outward push of a roof slide */
  alongX?: number; alongZ?: number; outX?: number; outZ?: number
}

/** Seeded schedule: next spawn time per source, gaps uniform in [minGap, maxGap] (scaled by 1/rateScale). */
export class PuffSchedule {
  private r: () => number
  private defs: PuffDef[]
  next: number[]
  constructor(n: number, defs: PuffDef[], seed: number, start = 0) {
    this.defs = defs
    this.r = rng(seed)
    // first puffs spread over the first gap, so a scene never opens with all of them at once
    this.next = Array.from({ length: n }, (_, i) => start + uniform(this.r, 0.2, 1) * defs[i].maxGap * 0.6)
  }

  /** Indices of sources due at time t (and reschedules them). rateScale < 1 makes puffs rarer (low tier). */
  due(t: number, rateScale = 1, out: number[] = []): number[] {
    out.length = 0
    for (let i = 0; i < this.next.length; i++) {
      if (t >= this.next[i]) {
        out.push(i)
        const d = this.defs[i]
        this.next[i] = t + uniform(this.r, d.minGap, d.maxGap) / Math.max(0.1, rateScale)
      }
    }
    return out
  }
}

/**
 * Fill `count` particles from index `at` for one puff: a clump that leaves the edge together, then spreads as it falls.
 * Arrays are the pooled attributes (start xyz, velocity xyz, birth, size).
 */
export function fillPuff(a: { start: Float32Array; vel: Float32Array; birth: Float32Array; size: Float32Array },
  at: number, count: number, src: PuffSource, def: PuffDef, t: number, seed: number) {
  const r = rng(seed)
  const along = uniform(r, -0.5, 0.5) * src.extent
  const ax = src.alongX ?? 1, az = src.alongZ ?? 0
  const cx = src.x + ax * along, cz = src.z + az * along
  const roof = src.kind === 'roof'
  for (let k = 0; k < count; k++) {
    const i = at + k
    const s = def.spread * Math.sqrt(r())
    const ang = r() * Math.PI * 2
    a.start[i * 3] = cx + Math.cos(ang) * s * (roof ? 0.3 : 0.5) + ax * uniform(r, -1, 1) * def.spread
    a.start[i * 3 + 1] = src.y + uniform(r, -0.05, 0.05)
    a.start[i * 3 + 2] = cz + Math.sin(ang) * s * (roof ? 0.3 : 0.5) + az * uniform(r, -1, 1) * def.spread
    const push = roof ? uniform(r, 0.4, 0.9) : uniform(r, 0, 0.2)
    a.vel[i * 3] = (src.outX ?? 0) * push + uniform(r, -0.15, 0.15)
    a.vel[i * 3 + 1] = uniform(r, -0.3, 0.1)
    a.vel[i * 3 + 2] = (src.outZ ?? 0) * push + uniform(r, -0.15, 0.15)
    a.birth[i] = t + uniform(r, 0, 0.25) * (k / count)
    a.size[i] = k < count * 0.3 ? uniform(r, 0.05, 0.09) : uniform(r, 0.015, 0.04) // a few clumps, then fine powder
  }
}
