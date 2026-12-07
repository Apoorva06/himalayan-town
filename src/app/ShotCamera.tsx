import { useFrame } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { SHOT } from './testMode'
import { cafeView } from '../world/buildings/mountainTable/view'
import { icView } from '../world/buildings/internationalCafe/view'

/** Test-only fixed camera for review screenshots (?test=1&shot=...). */
export function ShotCamera() {
  useFrame(({ camera }) => {
    if (!SHOT) return
    const c = camera as PerspectiveCamera
    c.position.set(...SHOT.pos)
    if (SHOT.fov && c.fov !== SHOT.fov) { c.fov = SHOT.fov; c.updateProjectionMatrix() }
    c.lookAt(...SHOT.look)
    cafeView.hideRoof = !!SHOT.hide && !SHOT.ic
    icView.hideRoof = !!SHOT.hide && !!SHOT.ic
  })
  return null
}
