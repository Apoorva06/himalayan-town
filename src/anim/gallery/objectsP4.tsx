// P4 venue objects: Mithu's full set (stand-in), the wishing-tree previews (the ritual branch owns the real
// choreography; these are options to choose from), the temple bell, diya and incense. Scrubbable where it matters.
import { useCallback, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import { preset } from '../ambient'
import { ClothPanel } from '../life/Cloth'
import { Drift } from '../life/Drift'
import { standInAdapter, type MithuAdapter, type StandInRig } from '../mithu/adapters'
import { MithuAnimator } from '../mithu/MithuAnimator'
import { MithuStandIn } from '../mithu/MithuStandIn'
import { flameMaterial, patchAmbient } from '../shaders'
import { townScheduler } from '../town'
import type { ObjectClock, ObjectPreview } from './objects'
import { useObjectClock } from './objects'

const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }
const PERCH = { x: 0, y: 1.12, z: 0 }
const CHEST = { x: -0.32, y: -0.3, z: 0.12 }

function MithuScene({ pick, time }: { pick: boolean; time: ObjectClock }) {
  const [adapter, setAdapter] = useState<MithuAdapter | null>(null)
  const onRig = useCallback((rig: StandInRig) => setAdapter(standInAdapter(rig)), [])
  const prev = useRef(0)
  useObjectClock(time, (t) => {
    // start the pick-a-card sequence once per loop, as the server would (one id, a shared start time)
    if (pick && prev.current > t) townBus.emit('mithu.pick.start', { eventId: `gallery-pick-${Math.round(townScheduler.time * 10)}`, startAt: townScheduler.time, origin: 'local' })
    prev.current = t
  })
  return (
    <group>
      <mesh position={[0, 0.55, 0]}><cylinderGeometry args={[0.025, 0.04, 1.1, 8]} /><meshStandardMaterial color="#5a3d28" roughness={0.7} /></mesh>
      <mesh position={[0, 1.11, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, 0.36, 8]} /><meshStandardMaterial color="#6b4a30" /></mesh>
      <group position={[CHEST.x, 0.8, CHEST.z]}>
        <mesh position={[0, -0.4, 0]}><cylinderGeometry args={[0.03, 0.03, 0.8, 6]} /><meshStandardMaterial color="#4a3426" /></mesh>
        <mesh position={[0, 0.02, 0]}><boxGeometry args={[0.3, 0.08, 0.2]} /><meshStandardMaterial color="#7a4a2a" /></mesh>
        {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[-0.1 + i * 0.033, 0.075, 0]}><boxGeometry args={[0.006, 0.06, 0.12]} /><meshStandardMaterial color="#efe2c4" /></mesh>)}
      </group>
      <group position={[PERCH.x, PERCH.y, PERCH.z]}><MithuStandIn onRig={onRig} /></group>
      <MithuAnimator adapter={adapter} perch={PERCH} chest={CHEST} visitorYaw={0.5} />
    </group>
  )
}

// ---- wishing tree ----------------------------------------------------------------------------------------------
const glowMat = (color: string) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
function Branch() {
  return <mesh position={[0, 1.9, 0]} rotation={[0, 0, Math.PI / 2 - 0.15]}><cylinderGeometry args={[0.03, 0.05, 2.2, 7]} /><meshStandardMaterial color="#4a3a2c" roughness={0.9} /></mesh>
}
const WISH_LIGHT = [{ t: 0.4, event: 'wish.tie' }, { t: 2.6, event: 'wish.bloom' }]
function WishLight({ time }: { time: ObjectClock }) {
  const orb = useRef<THREE.Mesh>(null), halo = useRef<THREE.Mesh>(null)
  const core = useMemo(() => glowMat('#ffe2a8'), []), h = useMemo(() => glowMat('#ffb86a'), [])
  useWishMarkers(time, WISH_LIGHT)
  useObjectClock(time, (t) => {
    // the ribbon glows, a small light lifts from the knot, settles on the branch and opens into a soft lamp
    const rise = ease((t - 0.8) / 1.8), bloom = ease((t - 2.6) / 1.2)
    if (orb.current) { orb.current.position.set(0.1, 1.55 + 0.33 * rise, 0.02); orb.current.scale.setScalar(0.02 + 0.03 * bloom + 0.01 * Math.sin(t * 3)) }
    if (halo.current) { halo.current.position.copy(orb.current!.position); halo.current.scale.setScalar(0.04 + 0.07 * bloom); (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.22 * bloom }
    core.opacity = t < 0.6 ? 0 : 0.9
  })
  return <group><Branch /><ClothPanel width={0.04} height={0.36} color="#c23a3a" presetName="cloth.pennant" position={[0.1, 1.9, 0.03]} />
    <mesh ref={orb} material={core}><sphereGeometry args={[1, 14, 10]} /></mesh><mesh ref={halo} material={h}><sphereGeometry args={[1, 14, 10]} /></mesh></group>
}
function WishFlower({ time }: { time: ObjectClock }) {
  const petals = useRef<THREE.Group>(null), glow = useRef<THREE.Mesh>(null)
  const pm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff4e6', emissive: '#ffc98a', emissiveIntensity: 0.6, side: THREE.DoubleSide, roughness: 0.6 }), [])
  const g = useMemo(() => glowMat('#ffcf90'), [])
  useWishMarkers(time, WISH_LIGHT)
  useObjectClock(time, (t) => {
    // a bud forms at the knot and opens petal by petal (lotus-like, slow), then glows faintly
    const open = ease((t - 2.2) / 1.8)
    petals.current?.children.forEach((p, i) => { const d = ease((t - 2.2 - i * 0.12) / 1.6); p.rotation.x = -1.35 + 1.0 * d })
    if (petals.current) petals.current.scale.setScalar(0.4 + 0.6 * ease((t - 0.8) / 1.4))
    pm.emissiveIntensity = 0.3 + 0.9 * open
    if (glow.current) { glow.current.scale.setScalar(0.03 + 0.06 * open); g.opacity = 0.18 * open }
  })
  return (
    <group><Branch /><ClothPanel width={0.04} height={0.36} color="#c23a3a" presetName="cloth.pennant" position={[0.1, 1.9, 0.03]} />
      <group position={[0.1, 1.95, 0.02]}>
        <group ref={petals}>{Array.from({ length: 7 }, (_, i) => (
          <group key={i} rotation={[0, (i / 7) * Math.PI * 2, 0]}><mesh material={pm} position={[0, 0.045, 0.035]} rotation={[-1.35, 0, 0]}><planeGeometry args={[0.05, 0.1]} /></mesh></group>
        ))}</group>
        <mesh ref={glow} material={g}><sphereGeometry args={[1, 12, 8]} /></mesh>
      </group>
    </group>
  )
}
function useWishMarkers(time: ObjectClock, markers: { t: number; event: string }[]) {
  const prev = useRef(0)
  useObjectClock(time, (t) => {
    for (const m of markers) if ((prev.current < m.t && t >= m.t) || (t < prev.current && m.t <= t)) townBus.emit(m.event, { pos: { x: 0, z: 0 }, origin: 'local' })
    prev.current = t
  })
}
function TreeLightUp({ time }: { time: ObjectClock }) {
  const N = 70
  const ref = useRef<THREE.InstancedMesh>(null)
  const heights = useMemo(() => {
    const h: number[] = []
    const m = new THREE.Matrix4()
    for (let i = 0; i < N; i++) {
      const y = 0.8 + 2.6 * (i / N) + Math.sin(i * 7.3) * 0.08, r = 1.25 * (1 - (y - 0.6) / 3.2)
      const a = i * 2.39996
      m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r)
      h.push(y)
      ref.current?.setMatrixAt(i, m)
    }
    return h
  }, [])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd28a' }), [])
  const colors = useMemo(() => new Float32Array(N * 3), [])
  useObjectClock(time, (t) => {
    const mesh = ref.current
    if (!mesh) return
    if (!mesh.instanceColor) {
      const m = new THREE.Matrix4()
      heights.forEach((y, i) => { const a = i * 2.39996, r = 1.25 * (1 - (y - 0.6) / 3.2); m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r); mesh.setMatrixAt(i, m) })
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3)
    }
    // the light climbs the tree over the loop (closing-ceremony wave): each wish brightens as the wave passes it
    const front = 0.4 + (t / time.objectDuration) * 3.4
    for (let i = 0; i < N; i++) { const k = ease((front - heights[i]) / 0.5) * (0.85 + 0.15 * Math.sin(t * 2 + i)); colors[i * 3] = k; colors[i * 3 + 1] = 0.8 * k; colors[i * 3 + 2] = 0.5 * k }
    mesh.instanceColor.needsUpdate = true
  })
  return (
    <group>
      <mesh position={[0, 2.0, 0]}><coneGeometry args={[1.35, 3.4, 10]} /><meshStandardMaterial color="#26402e" roughness={0.9} flatShading /></mesh>
      <instancedMesh ref={ref} args={[new THREE.SphereGeometry(0.035, 6, 4), mat, N]} />
    </group>
  )
}
const LANTERNS = [0.6, 1.6, 2.6].map((t, i) => ({ t, event: 'lantern.light', i }))
function LanternsLight({ time }: { time: ObjectClock }) {
  const mats = useMemo(() => [0, 1, 2].map(() => patchAmbient(new THREE.MeshStandardMaterial({ color: '#ffe0b0', emissive: '#ff9a3c', emissiveIntensity: 0, transparent: true, opacity: 0.9 }), { flicker: preset('lamp.flame', 'flicker') })), [])
  useWishMarkers(time, LANTERNS)
  useObjectClock(time, (t) => {
    // each lantern: a match flare, then the flame grows to steady over a second (emissive only; no new lights)
    mats.forEach((m, i) => { const s = t - LANTERNS[i].t; m.emissiveIntensity = s < 0 ? 0 : s < 0.15 ? 3.2 : 2.2 * ease(s / 1.0) })
  })
  return (
    <group>
      <mesh position={[0, 2.06, 0]}><boxGeometry args={[2.0, 0.05, 0.05]} /><meshStandardMaterial color="#4a3627" /></mesh>
      {mats.map((m, i) => <mesh key={i} material={m} position={[-0.7 + i * 0.7, 1.8, 0]}><cylinderGeometry args={[0.07, 0.07, 0.18, 6]} /></mesh>)}
    </group>
  )
}
function BridgeSway({ time }: { time: ObjectClock }) {
  const deck = useRef<THREE.Group>(null)
  useObjectClock(time, (t) => {
    // a footbridge over the stream: a few millimetres of give, and a slow roll in the wind
    if (deck.current) { deck.current.position.y = 0.6 + 0.004 * Math.sin(t * 2.1); deck.current.rotation.z = 0.004 * Math.sin(t * 0.9) }
  })
  return (
    <group ref={deck} position={[0, 0.6, 0]}>
      {Array.from({ length: 14 }, (_, i) => <mesh key={i} position={[-1.3 + i * 0.2, 0, 0]}><boxGeometry args={[0.17, 0.04, 0.8]} /><meshStandardMaterial color={i % 3 ? '#6e5038' : '#5e4430'} /></mesh>)}
      {[-0.42, 0.42].map((z) => <mesh key={z} position={[0, 0.45, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, 2.9, 5]} /><meshStandardMaterial color="#b9a27a" /></mesh>)}
    </group>
  )
}

// ---- temple ------------------------------------------------------------------------------------------------------
const BELL = [{ t: 0.5, event: 'temple.bell' }]
function TempleBell({ time }: { time: ObjectClock }) {
  const bell = useRef<THREE.Group>(null), clapper = useRef<THREE.Group>(null)
  const body = useMemo(() => new THREE.LatheGeometry([[0.0, 0], [0.04, 0], [0.06, -0.04], [0.08, -0.14], [0.13, -0.24], [0.14, -0.27], [0.12, -0.27]].map(([r, h]) => new THREE.Vector2(r, h)), 24), [])
  useWishMarkers(time, BELL)
  useObjectClock(time, (t) => {
    // struck at 0.5 s: a decaying pendulum swing (period 0.9 s) with the clapper lagging a little
    const s = Math.max(0, t - 0.5)
    const a = t < 0.5 ? 0 : 0.22 * Math.exp(-s / 2.2) * Math.sin((2 * Math.PI * s) / 0.9)
    if (bell.current) bell.current.rotation.x = a
    if (clapper.current) clapper.current.rotation.x = t < 0.5 ? 0 : 0.3 * Math.exp(-s / 1.6) * Math.sin((2 * Math.PI * (s - 0.08)) / 0.85)
  })
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b08540', metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }), [])
  return (
    <group position={[0, 2.15, 0]}>
      <mesh position={[0, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.03, 0.03, 1.0, 8]} /><meshStandardMaterial color="#4a3627" /></mesh>
      <group ref={bell}><mesh geometry={body} material={brass} /><group ref={clapper} position={[0, -0.04, 0]}><mesh position={[0, -0.11, 0]} material={brass}><cylinderGeometry args={[0.006, 0.006, 0.2, 6]} /></mesh><mesh position={[0, -0.21, 0]} material={brass}><sphereGeometry args={[0.02, 8, 6]} /></mesh></group></group>
    </group>
  )
}
function Diya() {
  const flame = useMemo(() => flameMaterial(4.2), [])
  const oil = useMemo(() => patchAmbient(new THREE.MeshStandardMaterial({ color: '#8a5a20', emissive: '#ff9a3c', emissiveIntensity: 0.5 }), { flicker: preset('lamp.flame', 'flicker') }), [])
  return (
    <group position={[0, 0.8, 0]}>
      <mesh position={[0, -0.4, 0]}><cylinderGeometry args={[0.12, 0.16, 0.8, 10]} /><meshStandardMaterial color="#8a857c" roughness={1} /></mesh>
      <mesh position={[0, 0.02, 0]} rotation={[Math.PI, 0, 0]}><sphereGeometry args={[0.05, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#a4583a" side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} material={oil}><circleGeometry args={[0.045, 14]} /></mesh>
      <mesh position={[0.03, 0.025, 0]} material={flame}><planeGeometry args={[0.03, 0.06, 1, 4]} /></mesh>
      <mesh position={[0.03, 0.025, 0]} rotation={[0, Math.PI / 2, 0]} material={flame}><planeGeometry args={[0.03, 0.06, 1, 4]} /></mesh>
    </group>
  )
}

export const P4_OBJECTS: Record<string, ObjectPreview> = {
  'mithu.idle': { duration: 20, frame: 'perch', Component: ({ time }) => <MithuScene pick={false} time={time} /> },
  'mithu.pick': { duration: 8, frame: 'perch', markers: [{ t: 0.15, event: 'fortune.parakeet' }, { t: 2.35, event: 'fortune.pick' }, { t: 5.2, event: 'mithu.pick.end' }], Component: ({ time }) => <MithuScene pick time={time} /> },
  'wish.ribbon.wind': { duration: 8, frame: 'high', Component: () => <group><Branch />{[-0.6, -0.3, 0, 0.3, 0.6].map((x, i) => <ClothPanel key={x} width={0.04} height={0.4 + (i % 2) * 0.1} color={['#c23a3a', '#e8c060', '#d06090', '#c23a3a', '#5a8ac0'][i]} presetName="cloth.prayerFlag" position={[x, 1.9 + x * 0.15, 0.02]} />)}</group> },
  'wish.particles': { duration: 8, frame: 'high', Component: () => <group><Branch /><Drift presetName="wish.sparkle" quality="high" position={[0, 1.5, 0]} seed={7} /></group> },
  'wish.to.light': { duration: 6, frame: 'high', markers: WISH_LIGHT, Component: WishLight },
  'wish.to.flower': { duration: 6, frame: 'high', markers: WISH_LIGHT, Component: WishFlower },
  'tree.lightup': { duration: 12, frame: 'scene', Component: TreeLightUp },
  'lanterns.lighting': { duration: 5, frame: 'high', markers: LANTERNS, Component: LanternsLight },
  'bridge.sway': { duration: 8, frame: 'full body', Component: BridgeSway },
  'temple.bell.swing': { duration: 6, frame: 'high', markers: BELL, Component: TempleBell },
  'temple.diya': { duration: 6, frame: 'hands', Component: Diya },
  'temple.incense': { duration: 8, frame: 'hands', Component: () => <group position={[0, 0.8, 0]}><mesh position={[0, -0.4, 0]}><cylinderGeometry args={[0.1, 0.14, 0.8, 10]} /><meshStandardMaterial color="#8a857c" /></mesh><mesh position={[0, 0.1, 0]} rotation={[0, 0, 0.1]}><cylinderGeometry args={[0.003, 0.003, 0.22, 4]} /><meshStandardMaterial color="#6a3b26" /></mesh><Drift presetName="smoke.incense" quality="high" position={[-0.01, 0.21, 0]} seed={12} /></group> },
}
