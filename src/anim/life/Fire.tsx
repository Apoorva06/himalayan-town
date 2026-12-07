// Fires: the bonfire (deodar clearing) and the angithi (a brazier of glowing coals). Flames are crossed shader quads,
// embers and smoke are drift particles, the coals glow through emissive flicker. The fire's point light is passed in
// and only its intensity flickers. 'fire.stoke' on the bus flares the flames and embers for a few seconds.
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import type { Quality } from '../../app/settings/sanitise'
import { preset, useAnimTask } from '../ambient'
import type { AnimTask } from '../scheduler'
import { flameMaterial, patchAmbient } from '../shaders'
import { Drift } from './Drift'
import { useLightFlicker } from './Lanterns'

function Flames({ size, seed, boost }: { size: [number, number]; seed: number; boost: { value: number } }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(size[0], size[1], 1, 6).translate(0, size[1] / 2, 0), [size])
  const mats = useMemo(() => [0, 1, 2].map((i) => {
    const m = flameMaterial(seed + i * 1.7)
    m.uniforms.uInt = boost
    return m
  }), [seed, boost])
  return <group>{mats.map((m, i) => <mesh key={i} geometry={geo} material={m} rotation={[0, (i * Math.PI) / 3, 0]} />)}</group>
}

export function Fire({ kind, position, quality, light, lightBase, eventKey }: {
  kind: 'bonfire' | 'angithi'; position: [number, number, number]; quality: Quality
  light?: RefObject<THREE.PointLight | null>; lightBase?: RefObject<number>
  /** fire.stoke events whose data.key matches flare this fire */
  eventKey?: string
}) {
  const big = kind === 'bonfire'
  const [px, py, pz] = position
  const pos = useMemo(() => ({ x: px, y: py, z: pz }), [px, py, pz])
  const boost = useMemo(() => ({ value: 1 }), [])
  const smokeBoost = useMemo(() => ({ value: 0 }), [])
  const flare = useRef(0)
  const base = useRef(1)
  const noLight = useRef<THREE.PointLight | null>(null)
  useLightFlicker(light ?? noLight, lightBase ?? base, pos, big ? 'fire.light' : 'angithi.light', big ? 3 : 5)
  useEffect(() => townBus.on('fire.stoke', (e) => {
    if (!eventKey || (e.data as { key?: string } | undefined)?.key === eventKey) flare.current = 1
  }), [eventKey])
  // the flare decays over ~3 s; 30 Hz is plenty and nothing runs while it is zero
  const task = useMemo<AnimTask>(() => ({
    id: `fire-flare-${kind}`, tier: 30, priority: 15,
    update: (dt) => {
      if (flare.current <= 0) return
      flare.current = Math.max(0, flare.current - dt / 3)
      const k = flare.current * flare.current
      boost.value = 1 + 0.6 * k
      smokeBoost.value = 1.5 * k
    },
  }), [kind, boost, smokeBoost])
  useAnimTask(task)

  const coals = useMemo(() => patchAmbient(new THREE.MeshStandardMaterial({
    color: '#2a1a12', emissive: '#ff5a1a', emissiveIntensity: big ? 0.8 : 0.9, roughness: 0.9,
  }), { flicker: preset(big ? 'fire.light' : 'angithi.light', 'flicker') }), [big])

  return (
    <group position={position}>
      {big ? (
        <group>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, 0.12, 0]} rotation={[0.25, (i * Math.PI * 2) / 5 + 0.3, Math.PI / 2 - 0.5]} castShadow>
              <cylinderGeometry args={[0.07, 0.09, 1.1, 7]} />
              <meshStandardMaterial color="#4a3526" roughness={1} />
            </mesh>
          ))}
          <mesh position={[0, 0.03, 0]} material={coals}><cylinderGeometry args={[0.42, 0.5, 0.08, 10]} /></mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[Math.cos(i * 0.7) * 0.75, 0.06, Math.sin(i * 0.7) * 0.75]}>
              <dodecahedronGeometry args={[0.13 + (i % 3) * 0.02]} />
              <meshStandardMaterial color="#6f6a64" roughness={1} />
            </mesh>
          ))}
          <group position={[0, 0.05, 0]}><Flames size={[0.9, 1.35]} seed={2.3} boost={boost} /></group>
          <Drift presetName="fire.embers" quality={quality} position={[0, 0.4, 0]} seed={3} boost={smokeBoost} />
          <Drift presetName="fire.smoke" quality={quality} position={[0, 1.4, 0]} seed={4} boost={smokeBoost} />
        </group>
      ) : (
        <group>
          {/* angithi: a hammered iron brazier on three legs */}
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.26, 0.16, 0.2, 14, 1, true]} /><meshStandardMaterial color="#2e2824" metalness={0.5} roughness={0.7} side={THREE.DoubleSide} /></mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[Math.cos(i * 2.09) * 0.14, 0.1, Math.sin(i * 2.09) * 0.14]}><cylinderGeometry args={[0.015, 0.02, 0.22, 5]} /><meshStandardMaterial color="#2e2824" /></mesh>
          ))}
          <mesh position={[0, 0.36, 0]} scale={[1, 0.3, 1]} material={coals}><sphereGeometry args={[0.22, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
          <group position={[0, 0.38, 0]} scale={0.5}><Flames size={[0.4, 0.45]} seed={7.1} boost={boost} /></group>
          <Drift presetName="angithi.embers" quality={quality} position={[0, 0.45, 0]} seed={6} boost={smokeBoost} />
        </group>
      )}
    </group>
  )
}
