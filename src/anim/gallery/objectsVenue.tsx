// P3 / P4 object animations: kitchen things (chai pot, kettle, samovar, door), and the venue objects of P4
// (objectsP4.tsx). Object motion follows the gallery clock (scrubbable); bubbling, steam and flames run on uTime.
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import { Drift } from '../life/Drift'
import { animUniforms } from '../town'
import type { ObjectClock, ObjectPreview } from './objects'
import { useObjectClock } from './objects'
import { P4_OBJECTS } from './objectsP4'

const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }
/** 0 -> 1 between a and b, back to 0 between c and d. */
export const window4 = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
const brass = new THREE.MeshStandardMaterial({ color: '#b08540', metalness: 0.85, roughness: 0.35 })
const steel = new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.8, roughness: 0.3 })
const chai = new THREE.MeshStandardMaterial({ color: '#b07a4a', roughness: 0.25 })
const wood = new THREE.MeshStandardMaterial({ color: '#6e4f37', roughness: 0.85 })

/** Fire markers as the gallery clock passes them (objects have no Character to do it). */
export function useObjectMarkers(time: ObjectClock, markers: { t: number; event: string }[], key: string) {
  const prev = useRef(0)
  useObjectClock(time, (t) => {
    for (const m of markers) if ((prev.current < m.t && t >= m.t) || (t < prev.current && m.t <= t)) townBus.emit(m.event, { pos: { x: 0, z: 0 }, origin: 'local', data: { key } })
    prev.current = t
  })
}

// ---- chai bubbling -------------------------------------------------------------------------------------------------
const BUBBLE_FS = `
  float bub = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 c = vec2(sin(fi * 2.3 + floor(uTime * 1.3 + fi) * 1.7), cos(fi * 1.9 + floor(uTime * 1.3 + fi) * 2.1)) * 0.6;
    float ph = fract(uTime * 1.3 + fi * 0.37);
    bub += smoothstep(0.12 * ph, 0.12 * ph - 0.03, length(vUv * 2.0 - 1.0 - c)) * (1.0 - ph);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.66, 0.46), clamp(bub, 0.0, 1.0));`
function bubblingMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#a8703e', roughness: 0.2 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = animUniforms.uTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvUv2 = uv;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vUv2;\n#define vUv vUv2').replace('#include <map_fragment>', `#include <map_fragment>\n${BUBBLE_FS}`)
  }
  m.customProgramCacheKey = () => 'anim-bubbling'
  return m
}
function ChaiPot() {
  const surface = useMemo(bubblingMaterial, [])
  const pot = useMemo(() => new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.17, 0.02], [0.17, 0.18], [0.18, 0.2]].map(([r, h]) => new THREE.Vector2(r, h)), 24), [])
  return (
    <group position={[0, 0.75, 0]}>
      <mesh position={[0, -0.4, 0]}><boxGeometry args={[0.8, 0.7, 0.6]} /><meshStandardMaterial color="#5a4a3e" roughness={0.9} /></mesh>
      <mesh position={[0, -0.04, 0]}><torusGeometry args={[0.13, 0.012, 6, 20]} /><meshStandardMaterial color="#222" emissive="#ff6020" emissiveIntensity={1.2} /></mesh>
      <mesh geometry={pot} material={steel} />
      <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]} material={surface}><circleGeometry args={[0.165, 28]} /></mesh>
      <Drift presetName="chai.bubbling.steam" quality="high" position={[0, 0.2, 0]} seed={5} />
    </group>
  )
}

// ---- kettle pour ---------------------------------------------------------------------------------------------------
const POUR = [{ t: 1.6, event: 'pour.start' }, { t: 3.0, event: 'pour.end' }]
function KettlePour({ time }: { time: ObjectClock }) {
  const kettle = useRef<THREE.Group>(null), stream = useRef<THREE.Mesh>(null), fill = useRef<THREE.Mesh>(null)
  useObjectMarkers(time, POUR, 'kettle')
  useObjectClock(time, (t) => {
    const tilt = window4(t, 1.0, 1.6, 3.0, 3.6) * 0.95
    if (kettle.current) kettle.current.rotation.z = tilt
    const flow = window4(t, 1.55, 1.75, 2.9, 3.05)
    if (stream.current) { stream.current.scale.set(1, Math.max(0.001, flow), 1); stream.current.visible = flow > 0.01 }
    if (fill.current) { const f = Math.min(1, Math.max(0, (t - 1.6) / 1.4)); fill.current.scale.y = 0.05 + 0.95 * f; fill.current.position.y = 0.8 + 0.04 * (0.05 + 0.95 * f) }
  })
  return (
    <group>
      <mesh position={[0, 0.39, 0]}><boxGeometry args={[1.2, 0.78, 0.6]} /><meshStandardMaterial color="#5a4030" roughness={0.8} /></mesh>
      <group position={[0.36, 1.12, 0]}>
        <group ref={kettle}>
          <mesh position={[0, 0, 0]} material={steel}><sphereGeometry args={[0.1, 16, 12]} /></mesh>
          <mesh position={[-0.12, 0.03, 0]} rotation={[0, 0, 1.0]} material={steel}><cylinderGeometry args={[0.01, 0.018, 0.12, 8]} /></mesh>
        </group>
      </group>
      <mesh ref={stream} position={[0.2, 0.92, 0]} scale={[1, 0.001, 1]} material={chai}><cylinderGeometry args={[0.005, 0.007, 0.26, 6]} /></mesh>
      <mesh position={[0.2, 0.82, 0]}><cylinderGeometry args={[0.035, 0.028, 0.09, 14, 1, true]} /><meshStandardMaterial color="#e9dcc4" transparent opacity={0.6} side={THREE.DoubleSide} /></mesh>
      <mesh ref={fill} position={[0.2, 0.8, 0]} material={chai}><cylinderGeometry args={[0.031, 0.027, 0.08, 14]} /></mesh>
    </group>
  )
}

// ---- samovar tap ---------------------------------------------------------------------------------------------------
const SAMOVAR = [{ t: 1.8, event: 'pour.start' }, { t: 3.4, event: 'pour.end' }]
function SamovarTap({ time }: { time: ObjectClock }) {
  const tap = useRef<THREE.Mesh>(null), stream = useRef<THREE.Mesh>(null)
  const body = useMemo(() => new THREE.LatheGeometry([[0, 0], [0.12, 0], [0.13, 0.05], [0.1, 0.1], [0.17, 0.22], [0.18, 0.4], [0.12, 0.52], [0.05, 0.58], [0.04, 0.66], [0, 0.67]].map(([r, h]) => new THREE.Vector2(r, h)), 24), [])
  useObjectMarkers(time, SAMOVAR, 'samovar')
  useObjectClock(time, (t) => {
    const open = window4(t, 1.5, 1.8, 3.2, 3.4)
    if (tap.current) tap.current.rotation.y = open * 1.4
    if (stream.current) { stream.current.visible = open > 0.3; stream.current.scale.y = Math.max(0.001, open) }
  })
  return (
    <group position={[0, 0.78, 0]}>
      <mesh position={[0, -0.39, 0]}><boxGeometry args={[0.9, 0.78, 0.6]} /><meshStandardMaterial color="#5a4030" roughness={0.8} /></mesh>
      <mesh geometry={body} material={brass} />
      <mesh position={[0, 0.16, 0.19]} rotation={[Math.PI / 2, 0, 0]} material={brass}><cylinderGeometry args={[0.012, 0.012, 0.08, 8]} /></mesh>
      <mesh ref={tap} position={[0, 0.18, 0.21]} material={brass}><boxGeometry args={[0.07, 0.012, 0.012]} /></mesh>
      <mesh ref={stream} position={[0, 0.1, 0.23]} material={chai}><cylinderGeometry args={[0.004, 0.004, 0.11, 6]} /></mesh>
      <mesh position={[0, 0.04, 0.23]}><cylinderGeometry args={[0.032, 0.027, 0.09, 14, 1, true]} /><meshStandardMaterial color="#e9dcc4" transparent opacity={0.6} side={THREE.DoubleSide} /></mesh>
      <Drift presetName="steam.samovar" quality="high" position={[0, 0.7, 0]} seed={2} />
    </group>
  )
}

// ---- wooden door -----------------------------------------------------------------------------------------------------
const DOOR = [{ t: 0.8, event: 'door.open' }, { t: 5.6, event: 'door.close' }]
function WoodenDoor({ time }: { time: ObjectClock }) {
  const leaf = useRef<THREE.Group>(null)
  useObjectMarkers(time, DOOR, 'door')
  useObjectClock(time, (t) => {
    // a heavy door: slow start, eases open to ~80 degrees, a tiny settle back; closes and stops softly
    const open = ease((t - 0.8) / 1.4) - 0.04 * Math.sin(Math.min(1, Math.max(0, (t - 2.2) / 0.6)) * Math.PI)
    const close = ease((t - 4.4) / 1.2)
    if (leaf.current) leaf.current.rotation.y = -1.4 * Math.max(0, open) * (1 - close)
  })
  return (
    <group>
      <mesh position={[-0.62, 1.1, 0]} material={wood}><boxGeometry args={[0.14, 2.3, 0.2]} /></mesh>
      <mesh position={[0.62, 1.1, 0]} material={wood}><boxGeometry args={[0.14, 2.3, 0.2]} /></mesh>
      <mesh position={[0, 2.3, 0]} material={wood}><boxGeometry args={[1.38, 0.16, 0.22]} /></mesh>
      <group ref={leaf} position={[-0.54, 0, 0]}>
        <mesh position={[0.54, 1.1, 0]} material={wood}><boxGeometry args={[1.06, 2.2, 0.06]} /></mesh>
        {[0.5, 1.1, 1.7].map((y) => <mesh key={y} position={[0.54, y, 0.035]}><boxGeometry args={[1.0, 0.08, 0.02]} /><meshStandardMaterial color="#5a3d28" /></mesh>)}
        <mesh position={[0.95, 1.05, 0.06]}><torusGeometry args={[0.04, 0.008, 6, 14]} /><meshStandardMaterial color="#b08540" metalness={0.8} roughness={0.35} /></mesh>
      </group>
    </group>
  )
}

function DrinksSteam() {
  return (
    <group>
      <mesh position={[0, 0.39, 0]}><boxGeometry args={[1.0, 0.78, 0.6]} /><meshStandardMaterial color="#5a4030" roughness={0.8} /></mesh>
      {[-0.25, 0, 0.25].map((x, i) => (
        <group key={x} position={[x, 0.78, 0]}>
          <mesh position={[0, 0.045, 0]}><cylinderGeometry args={[0.035, 0.028, 0.09, 14]} /><meshStandardMaterial color={i === 1 ? '#3a2418' : '#a4583a'} /></mesh>
          <Drift presetName="steam.chai" quality="high" position={[0, 0.1, 0]} seed={20 + i} />
        </group>
      ))}
    </group>
  )
}

export const P34_OBJECTS: Record<string, ObjectPreview> = {
  'obj.chai.bubbling': { duration: 8, frame: 'hands', Component: ChaiPot },
  'obj.kettle.pour': { duration: 5, frame: 'hands', markers: POUR, Component: KettlePour },
  'obj.samovar.tap': { duration: 5, frame: 'hands', markers: SAMOVAR, Component: SamovarTap },
  'obj.door': { duration: 7, frame: 'full body', markers: DOOR, Component: WoodenDoor },
  'obj.steam.drinks': { duration: 8, frame: 'hands', Component: DrinksSteam },
  ...P4_OBJECTS,
}
