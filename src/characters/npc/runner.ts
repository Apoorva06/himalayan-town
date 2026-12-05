// The NPC behaviour runner: a tiny deterministic state machine. A ROUTINE plans one cycle at a time from a seeded
// random stream (cycle k always gets the same plan for the same seed), so every client can reproduce any NPC from
// { routine, seed, startAt } alone: multiplayer syncs those three values, never poses. Pure: no three.js, no clock.
import { hash1, rng } from '../../anim/random'

export interface PlanEvent { t: number; event: string; data?: Record<string, unknown> }
export interface PlannedStep {
  clip: string
  /** seconds from the cycle start */
  start: number
  dur: number
  speed?: number
  /** events the runner emits itself (relative to the step start); clip markers are emitted by the clip */
  events?: PlanEvent[]
  /** pestle impacts (relative to the step start): the clip's time is phase-locked to them */
  strikes?: number[]
  /** shown in the gallery's timeline */
  label?: string
}
export interface Cycle { index: number; start: number; dur: number; steps: PlannedStep[] }
/** Plans cycle `index` from a seeded stream `r` (and `shared`, a stream common to every NPC of one scene). */
export type Planner = (r: () => number, index: number, shared: () => number) => PlannedStep[]

export const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(r() * list.length))]
export const between = (r: () => number, v: number | readonly [number, number]) => (typeof v === 'number' ? v : v[0] + (v[1] - v[0]) * r())

/** Lays steps end to end from their durations. */
export function sequence(steps: Omit<PlannedStep, 'start'>[]): PlannedStep[] {
  let t = 0
  return steps.map((s) => { const p = { ...s, start: t }; t += s.dur; return p })
}

/** Fills `total` seconds with idle variations (4-9 s each, never the same twice in a row). */
export function idleFill(r: () => number, total: number, variants: readonly string[], label = 'idle'): Omit<PlannedStep, 'start'>[] {
  const out: Omit<PlannedStep, 'start'>[] = []
  let left = total, last = ''
  while (left > 0.01) {
    let clip = pick(r, variants)
    if (clip === last && variants.length > 1) clip = variants[(variants.indexOf(clip) + 1) % variants.length]
    const d = Math.min(left, 4 + 5 * r())
    out.push({ clip, dur: left - d < 2 ? left : d, label })
    left -= out[out.length - 1].dur
    last = clip
  }
  return out
}

export class BehaviourRunner {
  private cycles: Cycle[] = []
  readonly planner: Planner; readonly seed: number; readonly sceneSeed: number
  constructor(planner: Planner, seed: number, sceneSeed = seed) { this.planner = planner; this.seed = seed; this.sceneSeed = sceneSeed }

  /** Cycle k: planned from seeds derived from (seed, k), so it never depends on how the time was reached. */
  cycle(k: number): Cycle {
    const c = this.cycles[k]
    if (c) return c
    // earlier cycles first (iteratively: a long session never recurses deeply)
    for (let j = this.cycles.length; j < k; j++) this.cycle(j)
    const start = k === 0 ? 0 : this.cycles[k - 1].start + this.cycles[k - 1].dur
    const steps = this.planner(rng(Math.floor(hash1(k, this.seed) * 2 ** 32)), k, rng(Math.floor(hash1(k, this.sceneSeed ^ 0x5bd1e995) * 2 ** 32)))
    const dur = steps.reduce((m, s) => Math.max(m, s.start + s.dur), 0)
    const made = { index: k, start, dur: Math.max(dur, 0.1), steps }
    this.cycles[k] = made
    return made
  }

  /** The step playing at time t (seconds since startAt). */
  at(t: number): { cycle: Cycle; step: PlannedStep; index: number; local: number } {
    let k = this.lastK
    if (this.cycle(k).start > t) k = 0
    while (this.cycle(k).start + this.cycle(k).dur <= t) k++
    this.lastK = k
    const c = this.cycle(k)
    const ct = t - c.start
    let i = c.steps.length - 1
    for (let j = 0; j < c.steps.length; j++) if (ct < c.steps[j].start + c.steps[j].dur) { i = j; break }
    const s = c.steps[i]
    return { cycle: c, step: s, index: i, local: ct - s.start }
  }
  private lastK = 0

  /** Runner events with an absolute time in (t0, t1], in order (calls `fn` once per event). */
  eventsBetween(t0: number, t1: number, fn: (e: PlanEvent, at: number) => void) {
    if (t1 <= t0) return
    const { cycle } = this.at(t0)
    for (let k = cycle.index; ; k++) {
      const c = this.cycle(k)
      if (c.start > t1) break
      for (const s of c.steps) for (const e of s.events ?? []) {
        const at = c.start + s.start + e.t
        if (at > t0 && at <= t1) fn(e, at)
      }
    }
  }
}

/** Clip time for a phase-locked strike clip: each impact (at `strikeAt` in a `cycle`-long clip) lands on a strike. */
export function strikePhase(strikes: readonly number[], t: number, strikeAt: number, cycle: number): number {
  if (!strikes.length) return 0
  const first = strikes[0], last = strikes[strikes.length - 1]
  if (t <= first) return Math.max(0, strikeAt - (first - t)) // lifted, then down onto the first strike
  if (t >= last) return Math.min(cycle, strikeAt + (t - last)) // up after the last one, then hold
  let k = 0
  while (k < strikes.length - 2 && strikes[k + 1] <= t) k++
  const u = (t - strikes[k]) / (strikes[k + 1] - strikes[k])
  return (strikeAt + u * cycle) % cycle
}
