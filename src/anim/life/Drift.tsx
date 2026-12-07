// Drifting particles from a preset (embers, smoke, incense, steam). GPU-only: the count follows the quality tier through
// the draw range (no buffers rebuilt), and the point size scale follows the viewport.
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../app/settings/sanitise'
import { preset } from '../ambient'
import { QUALITY_ANIM } from '../scheduler'
import { driftGeometry, driftMaterial } from '../shaders'

export function Drift({ presetName, quality, position, seed = 1, boost }: {
  presetName: string; quality: Quality; position?: [number, number, number]; seed?: number
  /** optional shared {value} for a flare (fire.stoke) */
  boost?: { value: number }
}) {
  const def = preset(presetName, 'drift')
  const geo = useMemo(() => driftGeometry(def.count, def.spread, seed), [def, seed])
  const mat = useMemo(() => {
    const m = driftMaterial(def)
    if (boost) m.uniforms.uBoost = boost
    return m
  }, [def, boost])
  const height = useThree((s) => s.size.height)
  const dpr = useThree((s) => s.viewport.dpr)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 50
    mat.uniforms.uScale.value = (height * dpr) / (2 * Math.tan((fov * Math.PI) / 360))
  }, [height, dpr, camera, mat])
  useEffect(() => { geo.setDrawRange(0, Math.max(1, Math.round(def.count * QUALITY_ANIM[quality].counts))) }, [geo, def, quality])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <points geometry={geo} material={mat} position={position} frustumCulled />
}
