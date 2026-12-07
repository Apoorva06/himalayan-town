// The generative café crowd: instead of one looped murmur recording (whose shape the ear learns within a minute or two),
// many short voice fragments are played at random from a few spots around the tables, each with its own gap, gain,
// pitch (±3 %) and a small random offset (so its pan differs every time). Pure and deterministic for a given seed.
import { NoRepeatPool, rng, uniform } from './random'
import type { Vec2 } from './types'

/** One fragment in the crowd's pool: a catalogue sound, one of its variants, and its length. */
export interface CrowdClip { sound: string; variant: number; dur: number }

export interface CrowdDef {
  id: string
  zone: string
  /** Where people sit and talk (world). 2-4 spots; each is one "table" of talk. */
  spots: Vec2[]
  /** Fragment pool (flattened catalogue variants). */
  clips: CrowdClip[]
  /** How busy the room is, read at scheduling time: 0 = empty (silent), 0.5 = lightly occupied, 1 = busy. */
  density: () => number
  gainDb?: number
  refDistance?: number
  rolloffFactor?: number
  seed?: number
}

/** `clip` null = a rest (nothing plays; the timeline only moves on, so a silent room never blocks the generator). */
export interface CrowdEvent { t: number; clip: CrowdClip | null; spot: number; pos: Vec2; gainDb: number; rate: number }

/** The silence between two fragments at one table (s), for a density: busy rooms overlap, light rooms leave pauses. */
export function crowdGap(density: number, r: () => number): number {
  const d = Math.min(1, Math.max(0, density))
  const lo = 2.2 - 3.0 * d, hi = 9 - 6.5 * d // busy: -0.8..2.5 s (a little overlap), light: 0.7..5.8 s
  return uniform(r, lo, hi)
}

export const crowdPool = (n: number, seed: number) => new NoRepeatPool(n, seed ^ 0x5bd1e995, Math.floor(n * 0.6))

/** Fragments for one crowd, in time order. Every spot runs its own conversation; fragments never repeat within the
 *  last ~60 % of the pool, whichever table they come from. Density 0 yields nothing until it rises again (re-checked
 *  every 2 s). Times start at `start` (the audio clock). */
export function* crowdTimeline(def: Pick<CrowdDef, 'spots' | 'clips' | 'density' | 'seed'>, start = 0, keep?: NoRepeatPool): Generator<CrowdEvent> {
  const seed = def.seed ?? 1
  const r = rng(seed)
  // `keep`: the pool survives timeline restarts (soundscape rebuilt, tab shown again), so its memory is never lost
  const pool = keep ?? crowdPool(def.clips.length, seed)
  const next = def.spots.map(() => start + uniform(r, 0, 3))
  for (;;) {
    let s = 0
    for (let i = 1; i < next.length; i++) if (next[i] < next[s]) s = i
    const t = next[s]
    const d = def.density()
    if (d <= 0.01) { next[s] = t + 2; yield { t, clip: null, spot: s, pos: def.spots[s], gainDb: 0, rate: 1 }; continue }
    // fewer tables talk when the room is light: spots beyond the first skip a turn with probability 1 - density
    if (s > 0 && r() > d + 0.25) { next[s] = t + crowdGap(d, r) + 2; yield { t, clip: null, spot: s, pos: def.spots[s], gainDb: 0, rate: 1 }; continue }
    const clip = def.clips[pool.next()]
    const rate = uniform(r, 0.97, 1.03)
    const a = r() * Math.PI * 2, rad = uniform(r, 0.3, 1.1) // a different chair each time: the pan moves
    const p = def.spots[s]
    yield { t, clip, spot: s, pos: { x: p.x + Math.cos(a) * rad, z: p.z + Math.sin(a) * rad }, gainDb: uniform(r, -4, 1) + (d < 0.75 ? -2 : 0), rate }
    next[s] = t + clip.dur / rate + crowdGap(d, r)
  }
}
