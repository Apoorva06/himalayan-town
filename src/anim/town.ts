// Town-wide animation singletons: the scheduler, the wind and the shared uniforms every animated shader reads.
// One uTime for the whole town, updated once per frame by AnimHub.
import * as THREE from 'three'
import { Scheduler } from './scheduler'
import { TownWind } from './wind'

export const animUniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.3 },
  uGust: { value: 0 },
  uWindDir: { value: new THREE.Vector2(1, 0) },
  /** distance where shader animation has faded to still (quality tier) */
  uAnimFar: { value: 120 },
  /** 0 = animation off (reduced motion), 1 = on */
  uAnimOn: { value: 1 },
}
export type AnimUniforms = typeof animUniforms

export const townScheduler = new Scheduler()
export const townWind = new TownWind()
