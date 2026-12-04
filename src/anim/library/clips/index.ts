// Every hand-keyed clip, by section. The manifest (../manifest.json) lists them with source, status and notes.
import type { PoseClipDef } from '../compile'
import { HUMAN_CLIPS } from './human'

export const HAND_KEYED: PoseClipDef[] = [...HUMAN_CLIPS]
export const HAND_KEYED_BY_ID = new Map(HAND_KEYED.map((c) => [c.id, c]))
