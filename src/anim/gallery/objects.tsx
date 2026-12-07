// Animated objects and effects previewed in the gallery (P2-P4 items that are not body clips). Each entry: a small
// scene, its loop duration, a framing preset and event markers. Shader effects run on the town clock (uTime);
// object animations driven by the gallery clock (time.objectTime) follow the scrubber.
import { useMemo, useRef, type ComponentType } from 'react'
import * as THREE from 'three'
import { useAnimTask } from '../ambient'
import { ClothPanel } from '../life/Cloth'
import { Drift } from '../life/Drift'
import { Fire } from '../life/Fire'
import { HangingLanterns } from '../life/Lanterns'
import { HarsingarFall, patchSnowCover, Snowfall, snowUniforms, SwayingDeodar, WindChimes } from '../life/Nature'
import type { AnimTask } from '../scheduler'
import { P34_OBJECTS } from './objectsVenue'

export interface ObjectClock { objectTime: number; objectDuration: number; playing: boolean; speed: number }
export interface ObjectPreview {
  Component: ComponentType<{ time: ObjectClock }>
  duration: number
  frame?: string
  markers?: { t: number; event: string }[]
}

/** Run `fn(t)` every frame with the gallery clock (scrubbable object animation). */
export function useObjectClock(time: ObjectClock, fn: (t: number) => void) {
  const f = useRef(fn)
  f.current = fn
  const task = useMemo<AnimTask>(() => ({ id: 'object-clock', tier: 'frame', priority: 30, update: () => f.current(time.objectTime) }), [time])
  useAnimTask(task)
}

function House({ chimney = false }: { chimney?: boolean }) {
  const roof = useMemo(() => patchSnowCover(new THREE.MeshStandardMaterial({ color: '#4a4e55', roughness: 0.8 })), [])
  const wood = useMemo(() => patchSnowCover(new THREE.MeshStandardMaterial({ color: '#6e4f37', roughness: 0.9 })), [])
  return (
    <group position={[0, 0, -1]}>
      <mesh position={[0, 0.9, 0]} material={wood}><boxGeometry args={[2.2, 1.8, 1.6]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[0, 2.15, s * 0.5]} rotation={[s * 0.55, 0, 0]} material={roof}><boxGeometry args={[2.6, 0.08, 1.3]} /></mesh>)}
      {chimney && <mesh position={[0.6, 2.5, -0.2]} material={wood}><boxGeometry args={[0.3, 0.7, 0.3]} /></mesh>}
    </group>
  )
}

function SnowCoverDemo({ time }: { time: ObjectClock }) {
  useObjectClock(time, (t) => { snowUniforms.uSnowCover.value = Math.min(1, t / time.objectDuration) })
  const ground = useMemo(() => patchSnowCover(new THREE.MeshStandardMaterial({ color: '#6b5a48', roughness: 1 })), [])
  return <group><House /><mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.6]} material={ground}><planeGeometry args={[3, 1.6]} /></mesh>
    {[[-0.8, 0.9], [0.5, 1.0], [1.1, 0.4]].map(([x, z]) => <mesh key={x} position={[x, 0.2, z]} material={ground}><dodecahedronGeometry args={[0.22]} /></mesh>)}</group>
}

export const OBJECT_PREVIEWS: Record<string, ObjectPreview> = {
  'env.snowfall': { duration: 10, frame: 'scene', Component: () => <group><House /><Snowfall quality="high" box={[14, 8, 14]} /></group> },
  'env.snow.cover': { duration: 20, frame: 'scene', Component: SnowCoverDemo },
  'env.tree.sway': { duration: 10, frame: 'scene', Component: () => <SwayingDeodar height={3.2} /> },
  'env.bonfire': { duration: 10, Component: () => <Fire kind="bonfire" position={[0, 0, 0]} quality="high" eventKey="gallery" /> },
  'env.chimney.smoke': { duration: 12, frame: 'scene', Component: () => <group><House chimney /><Drift presetName="chimney.smoke" quality="high" position={[0.6, 2.85, -1.2]} seed={3} /></group> },
  'env.lantern.flame': { duration: 8, frame: 'upper body', Component: () => <group><mesh position={[0, 2.05, 0]}><boxGeometry args={[1.4, 0.06, 0.06]} /><meshStandardMaterial color="#4a3627" /></mesh><HangingLanterns spots={[{ x: -0.45, y: 2.0, z: 0 }, { x: 0.45, y: 2.0, z: 0 }]} /></group> },
  'env.wind.chimes': { duration: 10, frame: 'upper body', Component: () => <group><mesh position={[0, 2.08, 0]}><boxGeometry args={[0.8, 0.05, 0.05]} /><meshStandardMaterial color="#4a3627" /></mesh><WindChimes position={[0, 1.65, 0]} /></group> },
  'env.curtain': { duration: 8, Component: () => <group><mesh position={[0, 1.05, -0.05]}><boxGeometry args={[1.1, 2.1, 0.05]} /><meshStandardMaterial color="#1c140e" /></mesh><ClothPanel width={1.0} height={1.95} color="#8a2f2a" presetName="cloth.curtain" position={[0, 2.02, 0]} /></group> },
  'env.harsingar': { duration: 14, frame: 'scene', Component: () => <group><mesh position={[0, 1.4, 0]}><cylinderGeometry args={[0.08, 0.13, 2.8, 7]} /><meshStandardMaterial color="#5a4632" /></mesh><mesh position={[0, 3.0, 0]}><sphereGeometry args={[1.3, 10, 8]} /><meshStandardMaterial color="#3d5a34" roughness={0.9} flatShading /></mesh><HarsingarFall quality="high" crown={1.2} height={2.6} /></group> },
  ...P34_OBJECTS,
}

