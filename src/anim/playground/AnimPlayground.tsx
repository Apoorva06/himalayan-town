// Animation playground (developer only: /?anim=1 on the dev server; absent from production builds).
// A small snowy corner of the town with every ambient animation, wind and quality controls, an event panel, live
// stats and Approve / Replace / Reject per animation. URL options: &tier=low|medium|high &tod=0..1 &avatar=1 &off=1 (all off)
import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { Quality } from '../../app/settings/sanitise'
import { makeEventId, townBus, type TownEvent } from '../../events/bus'
import { AnimHub } from '../AnimHub'
import { ClothPanel, PrayerFlags, type FlagLine } from '../life/Cloth'
import { Birds } from '../life/Birds'
import { Drift } from '../life/Drift'
import { Fire } from '../life/Fire'
import { HangingLanterns, useLightFlicker, type LanternSpot } from '../life/Lanterns'
import { SnowPuffs } from '../life/SnowPuffs'
import type { PuffSource } from '../life/snow'
import type { Perch } from '../life/flock'
import { standInAdapter, type MithuAdapter, type StandInRig } from '../mithu/adapters'
import { MithuAnimator } from '../mithu/MithuAnimator'
import { MithuStandIn } from '../mithu/MithuStandIn'
import { townScheduler, townWind } from '../town'
import { loadReview, saveReview, type ReviewFile, type Verdict } from './review'
import type { AvatarControl } from '../avatar/AvatarTest'

const AvatarTest = lazy(() => import('../avatar/AvatarTest').then((m) => ({ default: m.AvatarTest })))

const ANIMS = [
  ['lanterns', 'Lanterns: sway + flame flicker'],
  ['cloth', 'Cloth: prayer flags, banner, curtain, shawl'],
  ['snow', 'Snow puffs: branches and roof edge'],
  ['fire', 'Fire: bonfire + angithi, embers, light flicker'],
  ['smoke', 'Incense smoke, samovar and chai steam'],
  ['birds', 'Birds lifting off the roof at dusk'],
  ['mithu', 'Mithu idle (blink, tilt, preen, hop, tail flick)'],
  ['mithuPick', 'Mithu pick-a-card sequence (stub)'],
  ['avatar', 'Avatar test: CC0 character idle / walk / run / sit'],
] as const
type AnimId = (typeof ANIMS)[number][0]

const params = new URLSearchParams(window.location.search)
const live = {
  tod: Math.min(1, Math.max(0, Number(params.get('tod') ?? 0.35))),
  fps: 0, frames: 0, calls: 0, tris: 0, lights: 0,
}

// ---- scene data (metres) --------------------------------------------------------------------------------------------
const LANTERNS: LanternSpot[] = [
  { x: -6.3, y: 2.95, z: -1.05 }, { x: -5.2, y: 2.95, z: -1.05 }, { x: -4.1, y: 2.95, z: -1.05 },
  { x: -2.75, y: 2.3, z: 1.6 }, { x: 4.3, y: 2.6, z: -0.5, rotY: 0.6 },
]
const FLAGS: FlagLine = { from: [-3.1, 4.3, -2.6], to: [4.3, 3.2, -0.7], sag: 0.45, count: 22, seed: 3 }
const FLAGS2: FlagLine = { from: [-7, 3.9, -2.7], to: [-3.2, 4.2, -2.7], sag: 0.25, count: 12, seed: 9 }
const PERCH: Perch = { x: -5, y: 4.3, z: -2.6, alongX: 1, alongZ: 0, length: 3.2 }
const PUFFS: PuffSource[] = [
  { x: -5, y: 3.15, z: -0.95, kind: 'roof', extent: 3.6, alongX: 1, alongZ: 0, outX: 0, outZ: 1 },
  { x: 5.3, y: 3.0, z: -1.6, kind: 'branch', extent: 0.8, alongX: 0.7, alongZ: 0.7 },
  { x: 4.7, y: 2.0, z: -1.2, kind: 'branch', extent: 0.9, alongX: 1, alongZ: 0 },
  { x: 5.6, y: 4.1, z: -2.0, kind: 'branch', extent: 0.6, alongX: 0, alongZ: 1 },
]
const MITHU_PERCH = { x: 1.7, y: 1.12, z: 3.2 }
const MITHU_CHEST = { x: -0.32, y: -0.3, z: 0.12 }

function House() {
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6e4f37', roughness: 0.9 }), [])
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d877d', roughness: 1 }), [])
  const snow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8eef4', roughness: 0.95 }), [])
  return (
    <group position={[-5, 0, -2.6]}>
      <mesh position={[0, 1.4, 0]} material={stone} castShadow receiveShadow><boxGeometry args={[4, 2.8, 2.6]} /></mesh>
      {[0.5, 1.2, 1.9, 2.6].map((y) => <mesh key={y} position={[0, y, 0]} material={wood}><boxGeometry args={[4.06, 0.14, 2.66]} /></mesh>)}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, 3.55, s * 0.85]} rotation={[s * 0.62, 0, 0]} material={wood} castShadow><boxGeometry args={[4.8, 0.12, 2.4]} /></mesh>
          <mesh position={[0, 3.64, s * 0.86]} rotation={[s * 0.62, 0, 0]} material={snow}><boxGeometry args={[4.7, 0.08, 2.3]} /></mesh>
        </group>
      ))}
      {/* doorway with a curtain, a shawl on the gallery rail */}
      <mesh position={[0.7, 1.0, 1.31]}><boxGeometry args={[0.95, 2.0, 0.02]} /><meshStandardMaterial color="#1c140e" /></mesh>
      <ClothSlot id="cloth"><ClothPanel width={0.9} height={1.85} color="#8a2f2a" presetName="cloth.curtain" position={[0.7, 1.97, 1.34]} /></ClothSlot>
      <mesh position={[-1.0, 1.55, 1.42]} material={wood}><boxGeometry args={[1.4, 0.05, 0.05]} /></mesh>
      <ClothSlot id="cloth"><ClothPanel width={0.55} height={0.9} color="#c9a64a" presetName="cloth.shawl" position={[-1.15, 1.57, 1.45]} /></ClothSlot>
    </group>
  )
}

function Deodar() {
  const leaf = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2c4a36', roughness: 0.9, flatShading: true }), [])
  const snow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6edf3', roughness: 1, flatShading: true }), [])
  return (
    <group position={[5.2, 0, -1.8]}>
      <mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.12, 0.2, 1.6, 7]} /><meshStandardMaterial color="#4a3627" /></mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} position={[0, 1.4 + i * 0.75, 0]} rotation={[0, i * 0.9, 0]}>
          <mesh material={leaf} castShadow><coneGeometry args={[1.7 - i * 0.3, 1.2, 9]} /></mesh>
          <mesh material={snow} position={[0, 0.12, 0]} scale={[0.82, 0.55, 0.82]}><coneGeometry args={[1.7 - i * 0.3, 1.2, 9]} /></mesh>
        </group>
      ))}
    </group>
  )
}

function Samovar() {
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b08540', metalness: 0.85, roughness: 0.35 }), [])
  const body = useMemo(() => new THREE.LatheGeometry([[0.0, 0], [0.12, 0], [0.13, 0.05], [0.1, 0.1], [0.16, 0.2], [0.17, 0.35], [0.12, 0.45], [0.05, 0.5], [0.04, 0.56], [0.0, 0.57]].map(([r, h]) => new THREE.Vector2(r, h)), 20), [])
  return (
    <group position={[-3.2, 0, 1.8]}>
      <mesh position={[0, 0.37, 0]}><boxGeometry args={[1.1, 0.06, 0.6]} /><meshStandardMaterial color="#5a4030" roughness={0.8} /></mesh>
      {[[-0.48, -0.25], [0.48, -0.25], [-0.48, 0.25], [0.48, 0.25]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.17, z]}><boxGeometry args={[0.05, 0.34, 0.05]} /><meshStandardMaterial color="#4a3426" /></mesh>)}
      <mesh geometry={body} material={brass} position={[-0.2, 0.4, 0]} />
      {[0.2, 0.36].map((x) => <mesh key={x} position={[x, 0.44, 0.05]}><cylinderGeometry args={[0.035, 0.03, 0.08, 12]} /><meshStandardMaterial color="#d8cfc0" roughness={0.4} /></mesh>)}
      <MotionSlot id="smoke">
        <Drift presetName="steam.samovar" quality={useQuality()} position={[-0.2, 0.98, 0]} seed={8} />
        <Drift presetName="steam.chai" quality={useQuality()} position={[0.2, 0.49, 0.05]} seed={9} />
        <Drift presetName="steam.chai" quality={useQuality()} position={[0.36, 0.49, 0.05]} seed={10} />
      </MotionSlot>
    </group>
  )
}

function Incense() {
  return (
    <group position={[3.6, 0, 1.4]}>
      <mesh position={[0, 0.22, 0]}><dodecahedronGeometry args={[0.24]} /><meshStandardMaterial color="#7d776e" roughness={1} /></mesh>
      <mesh position={[0, 0.5, 0]} rotation={[0, 0, 0.12]}><cylinderGeometry args={[0.003, 0.003, 0.25, 4]} /><meshStandardMaterial color="#6a3b26" /></mesh>
      <mesh position={[-0.015, 0.62, 0]}><sphereGeometry args={[0.005, 6, 4]} /><meshStandardMaterial color="#ff6a2a" emissive="#ff5a1a" emissiveIntensity={3} /></mesh>
      <MotionSlot id="smoke"><Drift presetName="smoke.incense" quality={useQuality()} position={[-0.015, 0.63, 0]} seed={12} /></MotionSlot>
    </group>
  )
}

function Mithu() {
  const [adapter, setAdapter] = useState<MithuAdapter | null>(null)
  const onRig = useCallback((rig: StandInRig) => setAdapter(standInAdapter(rig)), [])
  const on = useOn()
  return (
    <group>
      <group position={[MITHU_PERCH.x, 0, MITHU_PERCH.z]}>
        <mesh position={[0, 0.55, 0]}><cylinderGeometry args={[0.025, 0.04, 1.1, 8]} /><meshStandardMaterial color="#5a3d28" roughness={0.7} /></mesh>
        <mesh position={[0, 1.11, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, 0.36, 8]} /><meshStandardMaterial color="#6b4a30" roughness={0.6} /></mesh>
        {/* card chest */}
        <group position={[MITHU_CHEST.x, 0.8, MITHU_CHEST.z]}>
          <mesh position={[0, -0.4, 0]}><cylinderGeometry args={[0.03, 0.03, 0.8, 6]} /><meshStandardMaterial color="#4a3426" /></mesh>
          <mesh position={[0, 0.02, 0]}><boxGeometry args={[0.3, 0.08, 0.2]} /><meshStandardMaterial color="#7a4a2a" roughness={0.6} /></mesh>
          {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[-0.1 + i * 0.033, 0.075, 0]}><boxGeometry args={[0.006, 0.06, 0.12]} /><meshStandardMaterial color="#efe2c4" /></mesh>)}
        </group>
      </group>
      <group position={[MITHU_PERCH.x, MITHU_PERCH.y, MITHU_PERCH.z]} rotation={[0, 0.5, 0]}>
        <MithuStandIn onRig={onRig} />
      </group>
      {(on.mithu || on.mithuPick) && <MithuAnimator adapter={adapter} perch={MITHU_PERCH} chest={MITHU_CHEST} visitorYaw={0.5} />}
    </group>
  )
}

// ---- quality / toggles shared through a tiny context-free store (no per-frame React state) ----------------------
type Store = { quality: Quality; on: Record<AnimId, boolean>; listeners: Set<() => void> }
const store: Store = {
  quality: (['low', 'medium', 'high'].includes(params.get('tier') ?? '') ? params.get('tier') : 'high') as Quality,
  on: Object.fromEntries(ANIMS.map(([id]) => [id, id === 'avatar' ? params.has('avatar') : !params.has('off')])) as Record<AnimId, boolean>,
  listeners: new Set(),
}
const notify = () => store.listeners.forEach((f) => f())
function useStore() {
  const [, set] = useState(0)
  useEffect(() => { const f = () => set((n) => n + 1); store.listeners.add(f); return () => { store.listeners.delete(f) } }, [])
  return store
}
const useQuality = () => useStore().quality
const useOn = () => useStore().on
function MotionSlot({ id, children }: { id: AnimId; children: React.ReactNode }) { return useOn()[id] ? <>{children}</> : null }
const ClothSlot = MotionSlot

function Lights() {
  const bonfire = useRef<THREE.PointLight>(null), angithi = useRef<THREE.PointLight>(null), lantern = useRef<THREE.PointLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null), dir = useRef<THREE.DirectionalLight>(null)
  const base = { bonfire: useRef(7), angithi: useRef(1.6), lantern: useRef(1.4) }
  const on = useOn()
  const scene = useThree((s) => s.scene)
  useLightFlicker(on.fire ? bonfire : NONE, base.bonfire, { x: 1.5, y: 1, z: -0.5 }, 'fire.light', 3)
  useLightFlicker(on.fire ? angithi : NONE, base.angithi, { x: -1.8, y: 0.6, z: 1.4 }, 'angithi.light', 5)
  useLightFlicker(on.lanterns ? lantern : NONE, base.lantern, { x: -5.2, y: 2.5, z: -0.8 }, 'lamp.flame', 7)
  useFrame(() => {
    // time of day: dusk (0) -> twilight (0.5) -> night (1). Only colours and intensities change; the light set never does.
    const k = live.tod
    const sky = SKY.out.copy(SKY.dusk).lerp(SKY.twilight, Math.min(1, k * 2)).lerp(SKY.night, Math.max(0, k * 2 - 1))
    if (scene.background instanceof THREE.Color) scene.background.copy(sky)
    if (scene.fog) scene.fog.color.copy(sky)
    if (hemi.current) hemi.current.intensity = 0.9 - 0.6 * k
    if (dir.current) { dir.current.intensity = 1.1 - 0.85 * k; dir.current.color.set(k < 0.5 ? '#ffb27a' : '#9fb3d9') }
    if (!on.fire) { if (bonfire.current) bonfire.current.intensity = base.bonfire.current; if (angithi.current) angithi.current.intensity = base.angithi.current }
    if (!on.lanterns && lantern.current) lantern.current.intensity = base.lantern.current
  })
  return (
    <group>
      <hemisphereLight ref={hemi} args={['#9fb0c8', '#d8dde6', 0.6]} />
      <directionalLight ref={dir} position={[-8, 10, 6]} intensity={0.8} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight ref={bonfire} position={[1.5, 1.0, -0.5]} color="#ff9a4a" intensity={7} distance={14} decay={1.6} />
      <pointLight ref={angithi} position={[-1.8, 0.7, 1.4]} color="#ff8a3a" intensity={1.6} distance={5} decay={1.8} />
      <pointLight ref={lantern} position={[-5.2, 2.5, -0.8]} color="#ffb066" intensity={1.4} distance={7} decay={1.8} />
    </group>
  )
}
const SKY = { dusk: new THREE.Color('#b98a74'), twilight: new THREE.Color('#43506e'), night: new THREE.Color('#111a2c'), out: new THREE.Color() }
const NONE = { current: null } as React.RefObject<THREE.PointLight | null>

function Stats() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useFrame(() => { live.frames++; live.calls = gl.info.render.calls; live.tris = gl.info.render.triangles })
  useEffect(() => {
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      live.fps = (live.frames * 1000) / (now - last)
      live.frames = 0; last = now
      let n = 0
      scene.traverse((o) => { if ((o as THREE.Light).isLight) n++ })
      live.lights = n
    }, 1000)
    return () => clearInterval(id)
  }, [scene])
  return null
}

// memo: the panel re-renders twice a second; the scene must not (it would re-create animation tasks)
const Scene = memo(function Scene({ avatarCtl }: { avatarCtl: React.RefObject<AvatarControl> }) {
  const quality = useQuality()
  const on = useOn()
  const tod = useMemo(() => ({ get current() { return live.tod } }), []) as React.RefObject<number>
  return (
    <>
      <AnimHub quality={quality} />
      <Stats />
      <Lights />
      <fog attach="fog" args={['#43506e', 12, 60]} />
      <color attach="background" args={['#43506e']} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshStandardMaterial color="#dfe6ee" roughness={1} /></mesh>
      <House />
      <Deodar />
      <Samovar />
      <Incense />
      <Mithu />
      {/* poles */}
      {[[4.3, -0.7, 3.3], [-2.75, 1.6, 2.5]].map(([x, z, h]) => <mesh key={x} position={[x, h / 2, z]}><cylinderGeometry args={[0.05, 0.07, h, 7]} /><meshStandardMaterial color="#4f3a2a" /></mesh>)}
      {on.lanterns && <HangingLanterns spots={LANTERNS} />}
      {on.cloth && (
        <>
          <PrayerFlags line={FLAGS} />
          <PrayerFlags line={FLAGS2} />
          <ClothPanel width={0.5} height={1.4} color="#7b2a2a" presetName="cloth.banner" position={[4.3, 2.95, -0.62]} rotation={[0, 0.6, 0]} />
          <ClothPanel width={0.9} height={0.22} color="#d6a640" presetName="cloth.pennant" position={[-2.72, 2.4, 1.6]} />
        </>
      )}
      {on.snow && <SnowPuffs sources={PUFFS} quality={quality} />}
      {on.fire && <Fire kind="bonfire" position={[1.5, 0, -0.5]} quality={quality} eventKey="pg" />}
      {on.fire && <Fire kind="angithi" position={[-1.8, 0, 1.4]} quality={quality} eventKey="pg" />}
      {on.birds && <Birds perch={PERCH} quality={quality} timeOfDay={tod} />}
      {on.avatar && <Suspense fallback={null}><AvatarTest control={avatarCtl} centre={[-1.4, 0, 4.6]} radius={1.4} /></Suspense>}
      <OrbitControls target={[0, 1.4, 0]} maxPolarAngle={1.5} />
    </>
  )
})

// ---- panel -------------------------------------------------------------------------------------------------------
let seq = 0
const fire = (name: string, extra: Partial<TownEvent> = {}) => townBus.emit(name, { pos: { x: 0, z: 0 }, origin: 'remote', eventId: makeEventId('pg', ++seq), ...extra })

export default function AnimPlayground() {
  const s = useStore()
  const avatarCtl = useRef<AvatarControl>({ speed: 1.2, sit: false })
  const [, tick] = useState(0)
  const [log, setLog] = useState<string[]>([])
  const [review, setReview] = useState<ReviewFile>({ animations: {} })
  useEffect(() => { loadReview().then(setReview) }, [])
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id) }, [])
  useEffect(() => townBus.on('*', (e) => setLog((l) => [`${townScheduler.time.toFixed(1)}s ${e.name}${e.eventId ? ` [${e.eventId}]` : ''}`, ...l].slice(0, 9))), [])
  const stats = {
    fps: Math.round(live.fps), drawCalls: live.calls, triangles: live.tris, lights: live.lights,
    animCpuMs: +townScheduler.stats.cpuMsAvg.toFixed(3), tasks: townScheduler.stats.tasks, frozen: townScheduler.stats.frozen,
    bus: townBus.stats, quality: s.quality, time: +townScheduler.time.toFixed(2), paused: townScheduler.paused,
  }
  ;(window as unknown as { __animStats: unknown }).__animStats = stats
  const mark = (id: string, status: Verdict) => {
    const note = review.animations[id]?.note ?? ''
    const next = { animations: { ...review.animations, [id]: { status, note, at: new Date().toISOString() } } }
    setReview(next); saveReview(next)
  }
  const setNote = (id: string, note: string) => {
    const e = review.animations[id] ?? { status: 'pending' as Verdict, note: '', at: '' }
    const next = { animations: { ...review.animations, [id]: { ...e, note, at: new Date().toISOString() } } }
    setReview(next); saveReview(next)
  }
  const btn: React.CSSProperties = { font: 'inherit', fontSize: 11, padding: '2px 6px', margin: 2, borderRadius: 4, border: '1px solid #8899aa', background: '#22303f', color: '#e8eef4', cursor: 'pointer' }
  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, margin: '3px 0' }
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#111a2c' }}>
      <Canvas shadows={{ type: THREE.PCFShadowMap }} camera={{ position: [0.5, 2.4, 9.5], fov: 50 }} dpr={s.quality === 'low' ? 1 : [1, 1.5]}>
        <Scene avatarCtl={avatarCtl} />
      </Canvas>
      <div style={{ position: 'absolute', top: 8, right: 8, width: 330, maxHeight: 'calc(100% - 16px)', overflowY: 'auto', background: 'rgba(12,18,30,0.86)', color: '#e8eef4', font: '12px system-ui, sans-serif', padding: 10, borderRadius: 8 }}>
        <b>Animation playground</b>
        <div style={{ opacity: 0.85, margin: '4px 0' }}>
          {stats.fps} fps · {stats.drawCalls} draw calls · {(stats.triangles / 1000).toFixed(1)}k tris · lights {stats.lights} (fixed)<br />
          anim CPU {stats.animCpuMs} ms/frame · {stats.tasks} tasks ({stats.frozen} frozen) · bus {stats.bus.emitted} sent, {stats.bus.duplicates} duplicates dropped
        </div>
        <div style={row}>Wind <input type="range" min={0} max={1} step={0.01} defaultValue={townWind.cfg.strength} onChange={(e) => { townWind.cfg.strength = +e.target.value }} /></div>
        <div style={row}>Gust <input type="range" min={0} max={1} step={0.01} defaultValue={townWind.cfg.gust} onChange={(e) => { townWind.cfg.gust = +e.target.value }} /></div>
        <div style={row}>Direction <input type="range" min={0} max={360} step={1} defaultValue={townWind.cfg.dirDeg} onChange={(e) => { townWind.cfg.dirDeg = +e.target.value }} /></div>
        <div style={row}>Time <input type="range" min={0} max={1} step={0.01} defaultValue={live.tod} onChange={(e) => { live.tod = +e.target.value }} /> <span>dusk → night</span></div>
        <div style={row}>Quality {(['low', 'medium', 'high'] as Quality[]).map((q) => (
          <button key={q} style={{ ...btn, background: s.quality === q ? '#46627e' : btn.background }} onClick={() => { store.quality = q; notify() }}>{q}</button>
        ))}</div>
        <div style={{ marginTop: 6 }}><b>Events</b> (sent as remote, with ids)</div>
        <div>
          <button style={btn} onClick={() => fire('birds.lift', { origin: 'local', data: { key: 'roof' } })}>birds.lift</button>
          <button style={btn} onClick={() => fire('fire.stoke', { data: { key: 'pg' } })}>fire.stoke</button>
          <button style={btn} onClick={() => fire('mithu.pick.start', { startAt: townScheduler.time })}>mithu.pick.start</button>
          <button style={btn} onClick={() => { const id = makeEventId('pg-dup', ++seq); fire('temple.bell', { eventId: id }); fire('temple.bell', { eventId: id }) }}>same id twice</button>
          <button style={btn} onClick={() => fire('ui.click')}>remote ui.click (blocked)</button>
          <button style={btn} onClick={() => fire('ceremony.glow')}>ceremony.glow (alias)</button>
        </div>
        <div style={{ fontFamily: 'monospace', fontSize: 10, opacity: 0.8, minHeight: 60 }}>{log.map((l, i) => <div key={i}>{l}</div>)}</div>
        {s.on.avatar && (
          <div style={{ marginTop: 6 }}>
            <b>Avatar test</b>
            <div style={row}>Speed <input type="range" min={0} max={4.5} step={0.05} defaultValue={avatarCtl.current.speed} onChange={(e) => { avatarCtl.current.speed = +e.target.value }} />
              <button style={btn} onClick={() => { avatarCtl.current.sit = !avatarCtl.current.sit }}>sit / stand</button></div>
            <AvatarInfo />
          </div>
        )}
        <div style={{ marginTop: 6 }}><b>Animations</b> (toggle · review)</div>
        {ANIMS.map(([id, label]) => {
          const r = review.animations[id]
          return (
            <div key={id} style={{ borderTop: '1px solid #2a3a4c', padding: '4px 0' }}>
              <label style={row}><input type="checkbox" checked={s.on[id]} onChange={(e) => { s.on[id] = e.target.checked; notify() }} />{label}</label>
              <div>
                {(['approved', 'replace', 'rejected'] as Verdict[]).map((v) => (
                  <button key={v} style={{ ...btn, background: r?.status === v ? (v === 'approved' ? '#2f6b3f' : v === 'replace' ? '#7a6020' : '#7a2a2a') : btn.background }} onClick={() => mark(id, v)}>
                    {v === 'approved' ? 'Approve' : v === 'replace' ? 'Replace' : 'Reject'}
                  </button>
                ))}
                <input placeholder="note" defaultValue={r?.note ?? ''} onBlur={(e) => setNote(id, e.target.value)} style={{ width: 120, fontSize: 11, background: '#1a2533', color: '#e8eef4', border: '1px solid #556' }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function AvatarInfo() {
  const [a, setA] = useState<typeof import('../avatar/AvatarTest').avatarStats | null>(null)
  useEffect(() => { void import('../avatar/AvatarTest').then((m) => setA(m.avatarStats)) }, [])
  if (!a) return null
  return <div style={{ fontSize: 11, opacity: 0.85 }}>walk clip {a.walkSpeed.toFixed(2)} m/s · run clip {a.runSpeed.toFixed(2)} m/s · mixer {a.mixerMs.toFixed(3)} ms · {Math.round(a.tris)} tris · {a.state}</div>
}
