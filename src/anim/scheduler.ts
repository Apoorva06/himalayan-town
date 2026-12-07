// The town's animation scheduler: one per-frame hub (AnimHub calls tick() from a single useFrame) runs every CPU
// animation task at its own rate. Tiers: 'frame' (every frame), 30 Hz, 10 Hz, or 'distance' (rate from the camera
// distance: near = every frame, far = slower, very far = frozen). Shader animations need no task at all: they read the
// shared uTime uniform. Pure apart from the clock passed in; no per-frame allocation.
import type { Quality } from '../app/settings/sanitise'

export type Tier = 'frame' | 30 | 10 | 'distance'
export interface Vec3 { x: number; y: number; z: number }

export interface AnimTask {
  id: string
  tier: Tier
  /** lower runs first (e.g. wind 0, lights 10, creatures 20) */
  priority?: number
  /** world position for the 'distance' tier (read every tick, so a moving object can update it in place) */
  pos?: Vec3
  /** dt = seconds since this task last ran (accumulated), t = town time */
  update: (dt: number, t: number) => void
  enabled?: boolean
}

export interface QualityAnim {
  /** rate caps for the fixed tiers */
  tier30: number
  tier10: number
  /** distance tier: [maxDistance m, Hz] bands, nearest first; beyond the last band the task is frozen */
  bands: readonly (readonly [number, number])[]
  /** multiplier on particle counts, bird counts, cloth amplitude detail */
  counts: number
  /** shader animation fade-out distance (uAnimFar) */
  far: number
}

export const QUALITY_ANIM: Record<Quality, QualityAnim> = {
  high: { tier30: 30, tier10: 10, bands: [[15, 60], [35, 30], [70, 10], [120, 4]], counts: 1, far: 120 },
  medium: { tier30: 30, tier10: 10, bands: [[12, 60], [30, 30], [55, 10], [90, 3]], counts: 0.7, far: 90 },
  low: { tier30: 15, tier10: 5, bands: [[8, 30], [20, 15], [40, 5]], counts: 0.4, far: 50 },
}

/** Update rate (Hz) for a 'distance' task at `dist` metres. Infinity = every frame, 0 = frozen. */
export function lodRate(dist: number, quality: Quality): number {
  const b = QUALITY_ANIM[quality].bands
  for (let i = 0; i < b.length; i++) if (dist <= b[i][0]) return b[i][1] >= 60 ? Infinity : b[i][1]
  return 0
}

/** Rate (Hz) for any task under the given quality and camera position. */
export function taskRate(task: AnimTask, cam: Vec3, quality: Quality): number {
  const q = QUALITY_ANIM[quality]
  switch (task.tier) {
    case 'frame': return Infinity
    case 30: return q.tier30
    case 10: return q.tier10
    case 'distance': {
      if (!task.pos) return Infinity
      const dx = task.pos.x - cam.x, dy = task.pos.y - cam.y, dz = task.pos.z - cam.z
      return lodRate(Math.sqrt(dx * dx + dy * dy + dz * dz), quality)
    }
  }
}

interface Entry { task: AnimTask; acc: number; lead: number; rate: number }

export class Scheduler {
  private entries: Entry[] = []
  private count = 0
  /** town animation time in seconds; stops while paused (tab hidden) */
  time = 0
  paused = false
  quality: Quality = 'high'
  /** largest step a tick may take: after a long hitch nothing jumps */
  maxDt = 0.1
  readonly stats = { cpuMs: 0, cpuMsAvg: 0, calls: 0, frozen: 0, tasks: 0 }
  private readonly clock: () => number

  constructor(clock: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
    this.clock = clock
  }

  add(task: AnimTask): () => void {
    // stagger: spread tasks of the same rate across frames so 10 Hz work does not land on one frame
    const e: Entry = { task, acc: 0, lead: ((this.count++ * 0.618034) % 1) * 0.1, rate: 0 }
    this.entries.push(e)
    this.entries.sort((a, b) => (a.task.priority ?? 50) - (b.task.priority ?? 50))
    this.stats.tasks = this.entries.length
    return () => {
      const i = this.entries.indexOf(e)
      if (i >= 0) this.entries.splice(i, 1)
      this.stats.tasks = this.entries.length
    }
  }

  /** Run one frame. `cam` is read, never stored. */
  tick(dtIn: number, cam: Vec3): void {
    if (this.paused) return
    const t0 = this.clock()
    const dt = Math.min(Math.max(dtIn, 0), this.maxDt)
    this.time += dt
    let calls = 0, frozen = 0
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i]
      if (e.task.enabled === false) continue
      const rate = taskRate(e.task, cam, this.quality)
      e.rate = rate
      if (rate === Infinity) {
        e.task.update(dt + e.acc, this.time)
        e.acc = 0
        calls++
      } else if (rate <= 0) {
        frozen++ // frozen: no time accumulates, so it resumes smoothly instead of jumping
      } else {
        e.acc += dt
        if (e.acc + e.lead >= 1 / rate - 1e-6) {
          e.task.update(e.acc, this.time)
          e.acc = 0
          e.lead = 0
          calls++
        }
      }
    }
    const ms = this.clock() - t0
    this.stats.cpuMs = ms
    this.stats.cpuMsAvg += (ms - this.stats.cpuMsAvg) * 0.05
    this.stats.calls = calls
    this.stats.frozen = frozen
  }
}
