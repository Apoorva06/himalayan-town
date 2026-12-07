// Every hand-keyed clip, by section. The manifest (../manifest.json) lists them with source, status and notes.
import type { PoseClipDef } from '../compile'
import { CAFE_CLIPS } from './cafe'
import { FIRE_CLIPS } from './fire'
import { HUMAN_CLIPS } from './human'
import { VENUE_CLIPS } from './venues'

export const HAND_KEYED: PoseClipDef[] = [...HUMAN_CLIPS, ...CAFE_CLIPS, ...VENUE_CLIPS, ...FIRE_CLIPS]
export const HAND_KEYED_BY_ID = new Map(HAND_KEYED.map((c) => [c.id, c]))
