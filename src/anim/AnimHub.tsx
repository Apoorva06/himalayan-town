// The one useFrame of the animation system. Mount once inside the Canvas (town or playground).
// Each frame: wind -> shared uniforms -> scheduler tasks. Pauses while the tab is hidden (the clock stops, so nothing
// jumps or piles up on return). Holds no React state per frame.
import { useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Quality } from '../app/settings/sanitise'
import { QUALITY_ANIM } from './scheduler'
import { animUniforms, townScheduler, townWind } from './town'
import { shareWindWith, type U } from './wind'

export interface AnimHubProps {
  quality: Quality
  reducedMotion?: boolean
  /** the vegetation library's shared uniforms (trees branch: vegUniforms); its wind then follows the town wind */
  vegUniforms?: { uWind: U<number>; uTime: U<number> }
  /** scale from town wind strength to the vegetation's uWind */
  vegWindScale?: number
}

export function AnimHub({ quality, reducedMotion = false, vegUniforms, vegWindScale = 1 }: AnimHubProps) {
  useEffect(() => {
    townScheduler.quality = quality
    animUniforms.uAnimFar.value = QUALITY_ANIM[quality].far
  }, [quality])
  useEffect(() => { animUniforms.uAnimOn.value = reducedMotion ? 0 : 1 }, [reducedMotion])
  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVis = () => { townScheduler.paused = document.hidden }
    onVis()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // negative priority: runs before other frame callbacks and never takes over rendering
  useFrame((state, dt) => {
    if (townScheduler.paused) return
    const t = townScheduler.time + Math.min(dt, townScheduler.maxDt)
    townWind.update(t)
    animUniforms.uTime.value = t
    animUniforms.uWind.value = townWind.strength
    animUniforms.uGust.value = townWind.gust
    animUniforms.uWindDir.value.set(townWind.dirX, townWind.dirZ)
    if (vegUniforms) shareWindWith(vegUniforms, townWind, t, vegWindScale)
    townScheduler.tick(dt, state.camera.position)
  }, -10)
  return null
}
