// React hook: one dressed person per call (own skeleton and mixer), sharing body, clips, geometry and material.
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { CLIP_FILES } from '../anim/library/loader'
import { BODY_URL, makePerson, setLibraryClips, type Person } from './dress'
import { LOOK_BY_ID } from './looks'

export function usePerson(lookId: string, key: string): Person {
  const body = useGLTF(BODY_URL)
  const files = useGLTF(CLIP_FILES)
  return useMemo(() => {
    setLibraryClips(files.flatMap((f) => f.animations))
    const look = LOOK_BY_ID.get(lookId) ?? LOOK_BY_ID.get('visitor_woman')!
    return makePerson(body.scene, look, key)
  }, [body, files, lookId, key])
}
