// AmbientAnimator: the data format for small ambient motions, and the pure maths behind each kind.
// Presets live in src/world/config/anim/ambient.json; components and shaders take a preset name.
// The GLSL in shaders.ts mirrors swayAngles() and flicker(); the CPU versions drive light intensities and tests.
import { useEffect } from 'react'
import presetsJson from '../world/config/anim/ambient.json'
import { noise1 } from './random'
import type { AnimTask } from './scheduler'
import { townScheduler } from './town'

export interface SwayDef { kind: 'sway'; amplitudeDeg: number; period: number; windResponse: number }
export interface FlutterDef { kind: 'flutter'; amplitude: number; frequency: number; ripple: number; windResponse: number; pin: 'top' | 'left' }
export interface BobDef { kind: 'bob'; amplitude: number; period: number }
export interface FlickerDef { kind: 'flicker'; depth: number; speed: number; base: number }
export interface PuffDef { kind: 'puff'; minGap: number; maxGap: number; particles: number; spread: number; life: number }
export interface DriftDef {
  kind: 'drift'; count: number; life: number; rise: number; spread: number; grow: number; size: number
  color: string; opacity: number; curl: number; windResponse: number; blending: 'add' | 'normal'
}
export type AmbientDef = SwayDef | FlutterDef | BobDef | FlickerDef | PuffDef | DriftDef
export type AmbientKind = AmbientDef['kind']

const KEYS: Record<AmbientKind, string[]> = {
  sway: ['amplitudeDeg', 'period', 'windResponse'],
  flutter: ['amplitude', 'frequency', 'ripple', 'windResponse', 'pin'],
  bob: ['amplitude', 'period'],
  flicker: ['depth', 'speed', 'base'],
  puff: ['minGap', 'maxGap', 'particles', 'spread', 'life'],
  drift: ['count', 'life', 'rise', 'spread', 'grow', 'size', 'color', 'opacity', 'curl', 'windResponse', 'blending'],
}

/** Problems in a presets object (empty = valid). Used by the unit tests and at load in development. */
export function validatePresets(p: unknown): string[] {
  const errs: string[] = []
  if (typeof p !== 'object' || p === null) return ['presets: not an object']
  for (const [name, def] of Object.entries(p as Record<string, unknown>)) {
    if (name.startsWith('$')) continue
    const d = def as Record<string, unknown>
    if (!d || typeof d !== 'object' || !(String(d.kind) in KEYS)) { errs.push(`${name}: unknown kind`); continue }
    for (const k of KEYS[d.kind as AmbientKind]) if (d[k] === undefined) errs.push(`${name}: missing ${k}`)
    for (const [k, v] of Object.entries(d)) if (typeof v === 'number' && k !== 'grow' && (!Number.isFinite(v) || v < 0)) errs.push(`${name}.${k}: must be >= 0`)
  }
  return errs
}

export const PRESETS = presetsJson as unknown as Record<string, AmbientDef>
export function preset<K extends AmbientKind>(name: string, kind: K): Extract<AmbientDef, { kind: K }> {
  const d = PRESETS[name]
  if (!d || d.kind !== kind) throw new Error(`anim preset ${name} is not a ${kind}`)
  return d as Extract<AmbientDef, { kind: K }>
}

/**
 * Hanging sway as two small angles (radians) about x and z: a slow pendulum at its own period plus the wind push,
 * with phase so neighbours never move in step. out = [aroundX, aroundZ].
 */
export function swayAngles(t: number, phase: number, def: SwayDef, wind: number, dirX: number, dirZ: number, out: [number, number]) {
  const a = (def.amplitudeDeg * Math.PI) / 180
  const w = 2 * Math.PI / def.period
  const s1 = Math.sin(t * w + phase) + 0.35 * Math.sin(t * w * 2.3 + phase * 1.7)
  const s2 = Math.cos(t * w * 0.83 + phase * 1.3)
  const push = wind * def.windResponse
  // wind leans the lantern downwind and makes it swing more; rotation about z moves it along x
  out[0] = a * (0.5 * s2 + push * 0.6 * dirZ * (0.6 + 0.4 * s1))
  out[1] = -a * (s1 * (0.6 + push) + push * 0.8 * dirX)
  return out
}

/** Flame or lamp flicker multiplier around `base`: smooth noise with a rare deeper dip. Never below 0.5. */
export function flicker(t: number, seed: number, def: FlickerDef): number {
  // breathing, not blinking (stabilisation, 7 Dec 2026): two slow noises (no fast component) and a smooth, gentle dip
  // (it used to switch the depth in one step, which pulsed whole rooms lit by these lights)
  const n = 0.7 * noise1(t * def.speed, seed) + 0.3 * noise1(t * def.speed * 2.3, seed + 3)
  const g = noise1(t * 0.23, seed + 17), dip = 1 - 0.3 * Math.min(1, Math.max(0, (g - 0.82) / 0.15))
  return Math.max(0.7, def.base + def.depth * (n - 0.5) * 2 * dip)
}

export function bob(t: number, phase: number, def: BobDef): number {
  return def.amplitude * Math.sin((2 * Math.PI * t) / def.period + phase)
}

/** Register a scheduler task for the lifetime of a component. The task object must be stable (useMemo). */
export function useAnimTask(task: AnimTask | null) {
  useEffect(() => (task ? townScheduler.add(task) : undefined), [task])
}
