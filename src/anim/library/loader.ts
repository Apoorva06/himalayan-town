// Loads the shared library for a body: the character GLB plus the CC0 clip files (public/assets/animations/), and
// the hand-keyed clips compiled for that body. Clip files are loaded once and shared by every character.
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { Character } from './character'
import { HAND_KEYED } from './clips'

const BASE = import.meta.env.BASE_URL
export const CLIP_FILES = [`${BASE}assets/animations/cc0-base-a.glb`, `${BASE}assets/animations/cc0-base-b.glb`]

/** The first Character built per body: later ones share its compiled clips. */
const FIRST = new Map<string, { c: Character; height: number }>()

/** One Character per call (its own skeleton clone and mixer). `key` separates instances of the same body. */
export function useCharacter(bodyUrl: string, key = 'main', height = 1.62): Character {
  const body = useGLTF(bodyUrl)
  const files = useGLTF(CLIP_FILES)
  return useMemo(() => {
    const model = clone(body.scene)
    const library = files.flatMap((f) => f.animations)
    const first = FIRST.get(bodyUrl)
    const c = new Character(model, { name: `${key}`, library, handKeyed: HAND_KEYED, height, share: first?.height === height ? first.c : undefined })
    if (!first) FIRST.set(bodyUrl, { c, height })
    return c
  }, [body, files, key, height, bodyUrl])
}
