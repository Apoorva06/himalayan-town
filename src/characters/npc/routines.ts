// Routine planners: turn a routine's data (src/world/config/npcs.json) into a Planner for the runner.
//   kind 'steps'        a loop of steps, each a clip with a duration range, optional repeats / chance, or an idle fill
//   kind 'chai'         the Mountain Table chai cycle, timed by the seeded chai-cycle scheduler (TECHNICAL_SPEC §6.2)
//   kind 'performance'  a hall programme shared by musicians and audience (same scene seed = same pieces)
// Pure (no three.js).
import { HAND_KEYED_BY_ID } from '../../anim/library/clips'
import { CHARACTER_CLIPS } from '../clips'
import { between, idleFill, sequence, type PlannedStep, type Planner } from './runner'
import { chaiBout, chaiGap } from './chai'

const DUR = new Map<string, number>([...[...HAND_KEYED_BY_ID.values()].map((c) => [c.id, c.duration] as const), ...CHARACTER_CLIPS.map((c) => [c.id, c.duration] as const)])
/** A clip's own length (one-shot steps default to it); CC0 loops default to 6 s. */
export const clipDuration = (id: string) => DUR.get(id) ?? 6
export const isHandKeyed = (id: string) => DUR.has(id)

export interface StepDef {
  clip?: string
  /** idle variations to fill the step with (instead of one clip) */
  idle?: string[]
  dur?: number | [number, number]
  repeat?: [number, number]
  chance?: number
  /** the chance decides this many following steps too (sit down, rest, stand up) */
  with?: number
  label?: string
  events?: { t: number; event: string }[]
}
export interface RoutineDef {
  kind: 'steps' | 'chai' | 'performance'
  steps?: StepDef[]
  /** chai: idle variations while waiting, and the 'demo' scale for waits (gallery) */
  idle?: string[]
  waitScale?: number
  /** performance */
  role?: 'musician' | 'audience' | 'lead'
  play?: string
  note?: string
}

function stepsPlanner(def: RoutineDef): Planner {
  return (r) => {
    const out: Omit<PlannedStep, 'start'>[] = []
    const list = def.steps ?? []
    for (let j = 0; j < list.length; j++) {
      const s = list[j]
      if (s.chance !== undefined && r() > s.chance) { j += s.with ?? 0; continue }
      const n = s.repeat ? Math.round(between(r, s.repeat)) : 1
      for (let i = 0; i < n; i++) {
        if (s.idle) { out.push(...idleFill(r, between(r, s.dur ?? [6, 12]), s.idle, s.label ?? 'idle')); continue }
        const clip = s.clip!
        out.push({ clip, dur: s.dur !== undefined ? between(r, s.dur) : clipDuration(clip), label: s.label ?? clip, events: s.events })
      }
    }
    return sequence(out)
  }
}

/**
 * The chai cycle: crush ginger in a bout (strikes from the scheduler), grind, add it to the pan, let it bubble while
 * stirring (10-30 s), pour, serve to the counter spot, then wait (60-300 s, mean 150) with idle variations.
 */
function chaiPlanner(def: RoutineDef): Planner {
  const idle = def.idle ?? ['idle', 'breath', 'turn.look']
  const scale = def.waitScale ?? 1
  return (r) => {
    const bout = chaiBout(r)
    const last = bout.strikes[bout.strikes.length - 1]
    const steps: Omit<PlannedStep, 'start'>[] = [
      { clip: 'idle', dur: 1.2, label: 'reach for the mortar' },
      {
        clip: 'crush.strike', dur: last + 0.45, label: `adrak kutna: ${bout.strikes.length} strikes`, strikes: bout.strikes,
        events: bout.strikes.map((t, i) => ({ t, event: 'chai.strike', data: { i, n: bout.strikes.length, soft: i === bout.strikes.length - 1, gain: bout.gains[i] } })),
      },
    ]
    if (bout.scrape) steps.push({ clip: 'crush.grind', dur: 1.4, label: 'grind', events: [{ t: 0.3, event: 'chai.scrape' }] })
    steps.push(
      { clip: 'ginger.add', dur: 2.6, label: 'ginger into the pan' },
      { clip: 'chai.stir', dur: Math.max(4, (10 + 20 * r()) * Math.min(1, scale * 2)), label: 'chai bubbling' },
      { clip: 'pour.kettle', dur: 4.6, label: 'pour' },
      { clip: 'serve.cups', dur: 4.0, label: 'serve to the counter', events: [{ t: 1.9, event: 'npc.cup.place' }] },
    )
    steps.push(...idleFill(r, chaiGap(r) * scale, idle, 'wait'))
    return sequence(steps)
  }
}

/**
 * A performance programme: a rest (40-90 s) then a piece (70-150 s), from the SHARED stream so every musician and
 * listener of one hall agrees. Musicians play during the piece and bow after it; the audience listens, says "Wah!"
 * now and then (their own stream), and claps at the end after their own small delay.
 */
function performancePlanner(def: RoutineDef): Planner {
  return (r, _k, shared) => {
    const rest = 40 + 50 * shared(), piece = 70 + 80 * shared()
    const steps: Omit<PlannedStep, 'start'>[] = []
    if (def.role === 'musician') {
      steps.push(...idleFill(r, rest, ['sit.idle'], 'tuning, resting'))
      steps.push({ clip: def.play ?? 'santoor.play', dur: piece, label: 'performance' })
      steps.push({ clip: 'sit.idle', dur: 6, label: 'applause' })
    } else {
      steps.push(...idleFill(r, rest, ['sit.idle'], 'murmur'))
      // listening, with one or two "Wah!" moments inside the piece
      let t = 0
      const wahs = 1 + Math.floor(r() * 2)
      for (let i = 0; i < wahs; i++) {
        const gap = (piece - 8) / (wahs + 1) * (0.7 + 0.6 * r())
        steps.push({ clip: 'sit.idle', dur: gap, label: 'listening' })
        steps.push({ clip: 'audience.wah', dur: 2.6, label: 'Wah!' })
        t += gap + 2.6
      }
      steps.push({ clip: 'sit.idle', dur: Math.max(0.5, piece - t), label: 'listening' })
      const delay = 0.2 + 0.9 * r()
      steps.push({ clip: 'sit.idle', dur: delay, label: 'applause' })
      steps.push({
        clip: 'audience.clap', dur: 6 - delay, label: 'applause',
        events: def.role === 'lead' ? [{ t: 0, event: 'performance.applause' }] : undefined,
      })
    }
    return sequence(steps)
  }
}

export function plannerFor(def: RoutineDef): Planner {
  if (def.kind === 'chai') return chaiPlanner(def)
  if (def.kind === 'performance') return performancePlanner(def)
  return stepsPlanner(def)
}
