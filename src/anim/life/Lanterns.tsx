// Hanging lanterns: one InstancedMesh for the metal frames and one for the glowing glass, so N lanterns = 2 draw calls.
// Sway and flame flicker run in the vertex shader (patchAmbient); no CPU per frame and no lights. A real point light near
// a lantern cluster flickers through useLightFlicker() (intensity only; the light is never added, removed or hidden).
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { flicker, preset, useAnimTask } from '../ambient'
import type { AnimTask, Vec3 } from '../scheduler'
import { patchAmbient } from '../shaders'

export interface LanternSpot { x: number; y: number; z: number; rotY?: number }

/** Lantern body in local space: the hook at the origin, hanging down -y (so the shader's rotation is a pendulum). */
function lanternGeometry() {
  const frame: THREE.BufferGeometry[] = []
  frame.push(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 4).translate(0, -0.11, 0)) // chain
  frame.push(new THREE.TorusGeometry(0.02, 0.004, 4, 8).translate(0, -0.23, 0))
  frame.push(new THREE.ConeGeometry(0.11, 0.08, 6).translate(0, -0.29, 0)) // cap
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    frame.push(new THREE.BoxGeometry(0.012, 0.22, 0.012).translate(Math.cos(a) * 0.085, -0.44, Math.sin(a) * 0.085))
  }
  frame.push(new THREE.CylinderGeometry(0.1, 0.09, 0.035, 6).translate(0, -0.565, 0)) // base
  const glass = new THREE.CylinderGeometry(0.078, 0.078, 0.2, 6, 1, true).translate(0, -0.44, 0)
  const flame = new THREE.SphereGeometry(0.025, 8, 6).scale(1, 1.8, 1).translate(0, -0.47, 0)
  const strip = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n }
  return { frame: mergeGeometries(frame.map(strip))!, glow: mergeGeometries([strip(glass), strip(flame)])! }
}

export function HangingLanterns({ spots, presetName = 'lantern.hanging' }: { spots: LanternSpot[]; presetName?: string }) {
  const frameRef = useRef<THREE.InstancedMesh>(null)
  const glowRef = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(lanternGeometry, [])
  const mats = useMemo(() => {
    const sway = preset(presetName, 'sway')
    const flick = preset('lamp.flame', 'flicker')
    return {
      frame: patchAmbient(new THREE.MeshStandardMaterial({ color: '#3a3128', roughness: 0.55, metalness: 0.6 }), { sway }),
      glow: patchAmbient(new THREE.MeshStandardMaterial({
        color: '#ffcf8a', emissive: '#ff9a3c', emissiveIntensity: 2.2, roughness: 0.3, transparent: true, opacity: 0.9,
      }), { sway, flicker: flick }),
    }
  }, [presetName])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1)
    spots.forEach((s, i) => {
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromEuler(e.set(0, s.rotY ?? 0, 0)), one)
      frameRef.current?.setMatrixAt(i, m)
      glowRef.current?.setMatrixAt(i, m)
    })
    for (const r of [frameRef, glowRef]) if (r.current) { r.current.instanceMatrix.needsUpdate = true; r.current.computeBoundingSphere() }
  }, [spots])
  return (
    <group>
      <instancedMesh ref={frameRef} args={[geo.frame, mats.frame, spots.length]} frustumCulled />
      <instancedMesh ref={glowRef} args={[geo.glow, mats.glow, spots.length]} frustumCulled />
    </group>
  )
}

/**
 * Flicker an existing light's intensity around `base` (CPU, distance tier: 30 Hz near, frozen far). Changes intensity
 * only; `base` can change (time of day) through the ref. `scale` 0 dims it without removing it.
 */
export function useLightFlicker(light: RefObject<THREE.PointLight | null>, base: RefObject<number>, pos: Vec3, presetName = 'fire.light', seed = 1) {
  const task = useMemo<AnimTask>(() => {
    const def = preset(presetName, 'flicker')
    return {
      id: `light-flicker-${presetName}-${seed}`, tier: 'distance', priority: 10, pos,
      update: (_dt, t) => { if (light.current) light.current.intensity = (base.current ?? 1) * flicker(t, seed, def) },
    }
  }, [light, base, pos, presetName, seed])
  useAnimTask(task)
}
