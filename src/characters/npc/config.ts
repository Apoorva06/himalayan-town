// Typed access to src/world/config/npcs.json, and validation (unit-tested).
import data from '../../world/config/npcs.json'
import { LOOK_BY_ID } from '../looks'
import type { AnchorSpec } from './anchors'
import { BehaviourRunner } from './runner'
import { isHandKeyed, plannerFor, type RoutineDef } from './routines'

export interface NpcDef {
  id: string; look: string; routine: string; seed: number; anchor: AnchorSpec
  /** NPCs of one scene share a programme (performance) */
  scene?: number
  /** the chai station: a cup appears on the counter spot when served */
  station?: 'chai'
  /** draw a low stool (moodha) / a bench under a seated NPC */
  stool?: boolean; bench?: boolean
}
export const NPC_CONFIG = data as unknown as { routines: Record<string, RoutineDef>; npcs: NpcDef[] }

export function runnerFor(def: NpcDef, routine = def.routine): BehaviourRunner {
  return new BehaviourRunner(plannerFor(NPC_CONFIG.routines[routine]), def.seed, def.scene ?? def.seed)
}

/** Problems in the config (empty = valid): unknown looks, routines or clips, duplicate ids. */
export function npcConfigErrors(cfg = NPC_CONFIG, knownClips: (id: string) => boolean = (id) => isHandKeyed(id) || CC0_CLIPS.has(id)): string[] {
  const errs: string[] = []
  const ids = new Set<string>()
  for (const n of cfg.npcs) {
    if (ids.has(n.id)) errs.push(`${n.id}: duplicate id`)
    ids.add(n.id)
    if (!LOOK_BY_ID.has(n.look)) errs.push(`${n.id}: unknown look ${n.look}`)
    if (!cfg.routines[n.routine]) errs.push(`${n.id}: unknown routine ${n.routine}`)
    if (!n.anchor?.venue) errs.push(`${n.id}: no anchor`)
  }
  for (const [id, r] of Object.entries(cfg.routines)) {
    for (const s of r.steps ?? []) for (const c of [s.clip, ...(s.idle ?? [])]) if (c && !knownClips(c)) errs.push(`routine ${id}: unknown clip ${c}`)
    if (r.play && !knownClips(r.play)) errs.push(`routine ${id}: unknown clip ${r.play}`)
  }
  return errs
}

/** Clips that come from the CC0 files (not hand-keyed), plus the derived stand-up. */
export const CC0_CLIPS = new Set(['idle', 'idle.b', 'walk', 'walk.b', 'run', 'run.b', 'sit.down', 'sit.idle', 'stand.up', 'pick.up', 'work'])
