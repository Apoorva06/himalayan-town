// Loads the shared library for a body: the character GLB plus the CC0 clip files (public/assets/animations/), and
// the hand-keyed clips compiled for that body. Clip files are loaded once and shared by every character.
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Character } from './character'
import { HAND_KEYED } from './clips'
import { mixamoSource, type MixamoSource } from './mixamo'

const BASE = import.meta.env.BASE_URL
export const CLIP_FILES = [`${BASE}assets/animations/cc0-base-a.glb`, `${BASE}assets/animations/cc0-base-b.glb`]

export const MIXAMO_FILE = `${BASE}assets/animations/mixamo.glb`
/** Published builds can leave the Mixamo file out (VITE_NO_MIXAMO=1): the stand-in clips are used instead. */
const NO_MIXAMO = !!import.meta.env.VITE_NO_MIXAMO
let mixamo: MixamoSource | null = null

/** The first Character built per body: later ones share its compiled clips. */
const FIRST = new Map<string, { c: Character; height: number }>()

/** One Character per call (its own skeleton clone and mixer). `key` separates instances of the same body. */
export function useCharacter(bodyUrl: string, key = 'main', height = 1.62): Character {
  const body = useGLTF(bodyUrl)
  const files = useGLTF(CLIP_FILES)
  const mx = useGLTF(NO_MIXAMO ? CLIP_FILES[0] : MIXAMO_FILE)
  return useMemo(() => {
    const model = clone(body.scene)
    const library = files.flatMap((f) => f.animations)
    const first = FIRST.get(bodyUrl)
    if (!NO_MIXAMO) mixamo ??= mixamoSource(mx.scene, mx.animations)
    const c = new Character(model, { mixamo: mixamo ?? undefined, female: /woman/i.test(bodyUrl), name: `${key}`, library, handKeyed: HAND_KEYED, height, share: first?.height === height ? first.c : undefined })
    if (!first) FIRST.set(bodyUrl, { c, height })
    return c
  }, [body, files, mx, key, height, bodyUrl])
}
