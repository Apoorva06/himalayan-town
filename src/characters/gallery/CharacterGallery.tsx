// Character Gallery (developer only: /?anim=characters on the dev server; absent from production builds).
// Every dressed look, every clip on any look, every NPC routine (with its seeded timeline and event markers), and the
// rigged player-avatar option walking at a chosen speed. Orbit camera, play / pause / speed, scrub, Approve / Replace /
// Reject per item (saved with the animation gallery's marks: src/anim/review.json, keys 'char:*').
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import { townBus } from '../../events/bus'
import { AnimHub } from '../../anim/AnimHub'
import { useAnimTask } from '../../anim/ambient'
import type { AnimTask } from '../../anim/scheduler'
import { HAND_KEYED } from '../../anim/library/clips'
import { makeProp } from '../../anim/library/props'
import { loadReview, saveReview, type ReviewFile, type Verdict } from '../../anim/playground/review'
import { playPlaceholder } from '../../anim/gallery/sound'
import { CHARACTER_CLIPS } from '../clips'
import { LOOKS, LOOK_BY_ID } from '../looks'
import type { Person } from '../dress'
import { usePerson } from '../usePerson'
import { NPC_CONFIG, type NpcDef } from '../npc/config'
import type { NpcRuntime } from '../npc/npc'
import { NpcView } from '../npc/NpcView'
import type { Cycle } from '../npc/runner'
import { PlayerRig, playerRigState } from '../player/PlayerRig'

type Kind = 'look' | 'clip' | 'routine' | 'player'
interface Item { kind: Kind; id: string; title: string; group: string; note?: string }

const CLIP_IDS = ['idle', 'idle.b', 'walk', 'run', 'sit.down', 'sit.idle', 'stand.up', ...HAND_KEYED.map((c) => c.id), ...CHARACTER_CLIPS.map((c) => c.id)]
const SOCIAL = new Set(['idle', 'idle.b', 'breath', 'walk', 'run', 'turn.look', 'wave.hello', 'wave.goodbye', 'namaste', 'clap', 'laugh', 'talk.gesture', 'listen.nod', 'point', 'sit.down', 'sit.idle', 'stand.up', 'sit.sofa', 'sit.cross'])
const ITEMS: Item[] = [
  ...LOOKS.map((l) => ({ kind: 'look' as Kind, id: l.id, title: l.title, group: `Characters · ${l.group}`, note: `${l.status}: ${l.note}` })),
  ...NPC_CONFIG.npcs.map((n) => ({ kind: 'routine' as Kind, id: `npc:${n.id}`, title: `${n.id} (${n.routine})`, group: 'NPC routines', note: NPC_CONFIG.routines[n.routine]?.note })),
  { kind: 'routine', id: 'npc:mt_chai_maker:demo', title: 'chai cycle (short waits)', group: 'NPC routines', note: 'the chai cycle with waits cut to 8% for review' },
  { kind: 'player', id: 'player', title: 'Rigged player avatar (option)', group: 'Player avatar', note: 'speed-driven idle / walk / run blend, feet planted; walk 1.3 m/s' },
  ...CLIP_IDS.filter((c) => SOCIAL.has(c)).map((c) => ({ kind: 'clip' as Kind, id: c, title: c, group: 'Clips · locomotion and social' })),
  ...CLIP_IDS.filter((c) => !SOCIAL.has(c)).map((c) => ({ kind: 'clip' as Kind, id: c, title: c, group: 'Clips · work and venues' })),
]

/** Shared between panel and scene (mutated, never per-frame React state). */
const live = { t: 0, playing: true, speed: 1, runtime: null as NpcRuntime | null, person: null as Person | null, playerSpeed: 1.3 }

function LookView({ look, clip }: { look: string; clip: string }) {
  const p = usePerson(look, `gallery-${look}`)
  useEffect(() => { live.person = p; p.character.model.position.set(0, 0, 0); p.character.model.rotation.set(0, 0, 0); p.character.model.visible = true }, [p])
  useEffect(() => { p.character.play(clip, { loop: true, fade: 0.25 }) }, [p, clip])
  const task = useMemo<AnimTask>(() => ({ id: 'cg-look', tier: 'frame', priority: 25, update: (dt) => { const k = live.playing ? live.speed : 0; p.character.update(dt * k); p.after(dt * k, live.t) } }), [p])
  useAnimTask(task)
  return <primitive object={p.character.model} />
}

/** A minimal stage for routines: counter for standing work, chair + table for seated work. */
function Stage({ pose, station, counter = true }: { pose: string; station?: string; counter?: boolean }) {
  const g = useMemo(() => {
    const grp = new THREE.Group()
    const wood = new THREE.MeshStandardMaterial({ color: '#7a5636', roughness: 0.8 })
    if (pose === 'stand' && counter) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.92, 0.5), wood); c.position.set(0, 0.46, 0.62); grp.add(c)
      if (station === 'chai') {
        const mortar = makeProp('diya'); mortar.scale.setScalar(2.2); mortar.position.set(0.06, 0.92, 0.5); grp.add(mortar)
        const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.09, 18), new THREE.MeshStandardMaterial({ color: '#555b60', metalness: 0.7, roughness: 0.4 })); pan.position.set(-0.4, 0.965, 0.55); grp.add(pan)
      }
    } else if (pose === 'chair') {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.46, 0.45), wood); s.position.set(0, 0.23, -0.05); grp.add(s)
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.6), wood); t.position.set(0, 0.74, 0.62); grp.add(t)
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), wood); leg.position.set(0, 0.36, 0.62); grp.add(leg)
    }
    grp.traverse((o) => { o.castShadow = true; o.receiveShadow = true })
    return grp
  }, [pose, station])
  return <primitive object={g} />
}

function Env() {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene)
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const rt = pm.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = rt.texture; scene.environmentIntensity = 0.5
    return () => { scene.environment = null; rt.dispose(); pm.dispose() }
  }, [gl, scene])
  return null
}

const FRAMES: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  full: { pos: [1.7, 1.35, 3.4], target: [0, 0.85, 0] },
  upper: { pos: [0.85, 1.5, 1.7], target: [0, 1.2, 0] },
  face: { pos: [0.3, 1.5, 0.85], target: [0, 1.4, 0] },
  work: { pos: [1.3, 1.6, 1.9], target: [0, 0.95, 0.3] },
  seated: { pos: [1.5, 1.2, 2.3], target: [0, 0.75, 0.1] },
  back: { pos: [-1.2, 1.5, -2.4], target: [0, 1.0, 0] },
}
function CameraRig({ frame, controls }: { frame: string; controls: React.RefObject<OrbitImpl | null> }) {
  const camera = useThree((s) => s.camera)
  useEffect(() => { const f = FRAMES[frame] ?? FRAMES.full; camera.position.set(...f.pos); controls.current?.target.set(...f.target); controls.current?.update() }, [frame, camera, controls])
  return null
}

function Clock() {
  const task = useMemo<AnimTask>(() => ({ id: 'cg-clock', tier: 'frame', priority: 0, update: (dt) => { if (live.playing) live.t += dt * live.speed } }), [])
  useAnimTask(task)
  return null
}

export default function CharacterGallery() {
  const params = new URLSearchParams(window.location.search)
  const [sel, setSel] = useState<Item>(() => ITEMS.find((i) => i.id === params.get('item')) ?? ITEMS[0])
  const [look, setLook] = useState('himachali_man')
  const [frame, setFrame] = useState('full')
  const [review, setReview] = useState<ReviewFile>({ animations: {} })
  const [log, setLog] = useState<string[]>([])
  const [sound, setSound] = useState(false)
  const [, tick] = useState(0)
  const controls = useRef<OrbitImpl | null>(null)
  useEffect(() => { loadReview().then(setReview) }, [])
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 120); return () => clearInterval(i) }, [])
  useEffect(() => townBus.on('*', (e) => { setLog((l) => [`${live.t.toFixed(2)} s  ${e.name}`, ...l].slice(0, 8)); if (sound) playPlaceholder(e.name) }), [sound])
  useEffect(() => { live.t = 0; live.runtime?.resetClock() }, [sel])

  const npc: NpcDef | undefined = sel.kind === 'routine' ? NPC_CONFIG.npcs.find((n) => n.id === sel.id.split(':')[1]) : undefined
  const routine = sel.id.endsWith(':demo') ? 'chai_cycle_demo' : undefined
  useEffect(() => {
    if (sel.kind === 'look') setLook(sel.id)
    if (npc) setFrame(npc.anchor.pose === 'chair' ? 'seated' : npc.station ? 'work' : 'full')
  }, [sel, npc])
  const at = useMemo(() => npc ? { frame: 'gallery', x: 0, y: npc.anchor.pose === 'chair' ? 0.46 : npc.anchor.pose === 'hover' ? 0.35 : 0, z: 0, floor: 0, yawDeg: 0, pose: npc.anchor.pose ?? 'stand' } : null, [npc])
  const clock = useCallback(() => live.t, [])
  const speed = useCallback(() => (live.playing ? live.speed : 0), [])
  const onRuntime = useCallback((r: NpcRuntime | null) => { live.runtime = r }, [])

  // automation hook for scripted screenshots (tools/characters/shots.mjs)
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__chars = {
      select: (id: string, lookId?: string) => { const i = ITEMS.find((x) => x.id === id); if (i) setSel(i); if (lookId) setLook(lookId) },
      frame: (f: string) => setFrame(f),
      seek: (t: number) => { live.t = t; live.runtime?.resetClock() },
      pause: (p: boolean) => { live.playing = !p },
      info: () => ({ unit: live.person?.character.unit, t: live.t, step: live.runtime?.current?.label ?? live.runtime?.current?.clip, events: live.runtime?.events, mixerMs: live.person?.character.mixerMs ?? live.runtime?.person.character.mixerMs }),
    }
  }, [])

  const key = (i: Item) => `char:${i.kind}:${i.id}`
  const status = (i: Item) => review.animations[key(i)]?.status
  const mark = (v: Verdict) => { const k = key(sel); const next = { animations: { ...review.animations, [k]: { status: v, note: review.animations[k]?.note ?? '', at: new Date().toISOString() } } }; setReview(next); saveReview(next) }
  const note = (n: string) => { const k = key(sel); const e = review.animations[k] ?? { status: 'pending' as Verdict, note: '', at: '' }; const next = { animations: { ...review.animations, [k]: { ...e, note: n } } }; setReview(next); saveReview(next) }

  // the routine's timeline: the current cycle's steps and events
  const rt = live.runtime
  let cycle: Cycle | null = null
  if (rt && sel.kind === 'routine') cycle = rt.runner.at(live.t).cycle
  const btn: React.CSSProperties = { font: 'inherit', fontSize: 11, padding: '2px 7px', margin: 2, borderRadius: 4, border: '1px solid #7a8a9a', background: '#22303f', color: '#e8eef4', cursor: 'pointer' }
  const on = (b: boolean): React.CSSProperties => ({ ...btn, background: b ? '#46627e' : btn.background })
  const dotC = (s?: string) => (s === 'approved' ? '#4caf6a' : s === 'rejected' ? '#c0503c' : s === 'replace' ? '#e0a040' : '#56708a')
  const groups = [...new Set(ITEMS.map((i) => i.group))]
  const lookObj = LOOK_BY_ID.get(sel.kind === 'look' ? sel.id : look)

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', background: '#141c28', color: '#e8eef4', font: '12px system-ui, sans-serif' }}>
      <div style={{ width: 290, overflowY: 'auto', padding: 8, borderRight: '1px solid #2a3a4c' }}>
        <b>Character gallery</b>
        <div style={{ opacity: 0.7, fontSize: 11, margin: '2px 0 6px' }}>Phase 2 people on the shared skeleton. Dots: your marks (green / amber / red).</div>
        {groups.map((g) => (
          <div key={g}>
            <div style={{ marginTop: 8, fontWeight: 600 }}>{g}</div>
            {ITEMS.filter((i) => i.group === g).map((i) => (
              <div key={i.kind + i.id} onClick={() => setSel(i)} style={{ padding: '2px 4px', cursor: 'pointer', borderRadius: 3, background: sel === i ? '#2a3d52' : 'transparent' }}>
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, marginRight: 6, background: dotC(status(i)) }} />{i.title}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, position: 'relative' }}>
        <Canvas shadows={{ type: THREE.PCFShadowMap }} camera={{ position: [1.7, 1.35, 3.4], fov: 40 }} dpr={[1, 1.5]}>
          <AnimHub quality="high" />
          <Clock />
          <Env />
          <color attach="background" args={['#2e3850']} />
          <fog attach="fog" args={['#2e3850', 9, 30]} />
          <hemisphereLight args={['#c8d4e8', '#5a5048', 0.8]} />
          <directionalLight position={[3, 5, 4]} intensity={1.7} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
          <directionalLight position={[-3, 2, -2]} intensity={0.5} color="#ffc890" />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[4, 48]} /><meshStandardMaterial color="#cfd4d8" roughness={1} /></mesh>
          <Suspense fallback={null}>
            {sel.kind === 'look' && <LookView look={sel.id} clip="breath" />}
            {sel.kind === 'clip' && <LookView look={look} clip={sel.id} />}
            {sel.kind === 'routine' && npc && at && <><NpcView key={sel.id + (routine ?? '')} def={npc} at={at} clock={clock} speed={speed} routine={routine} tier="frame" onRuntime={onRuntime} /><Stage pose={at.pose} station={npc.station} counter={!npc.bench} /></>}
            {sel.kind === 'player' && <PlayerRig look={look} speed={() => (live.playing ? live.playerSpeed : 0)} />}
          </Suspense>
          <OrbitControls ref={controls} makeDefault />
          <CameraRig frame={frame} controls={controls} />
        </Canvas>
        <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, background: '#1c2633e8', borderRadius: 6, padding: 8 }}>
          <div>
            <button style={btn} onClick={() => { live.playing = !live.playing }}>{live.playing ? 'Pause' : 'Play'}</button>
            <button style={btn} onClick={() => { live.t = 0; live.runtime?.resetClock() }}>Restart</button>
            Speed <input type="range" min={0.1} max={4} step={0.05} defaultValue={1} onChange={(e) => { live.speed = +e.target.value }} /> {live.speed.toFixed(2)}×
            &nbsp; t = {live.t.toFixed(1)} s
            {(sel.kind === 'clip' || sel.kind === 'player') && <> &nbsp;Look <select value={look} onChange={(e) => setLook(e.target.value)}>{LOOKS.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></>}
            {sel.kind === 'player' && <> &nbsp;Speed m/s <input type="range" min={0} max={3.5} step={0.1} defaultValue={1.3} onChange={(e) => { live.playerSpeed = +e.target.value }} /> {live.playerSpeed.toFixed(1)} · {playerRigState.state}</>}
            &nbsp; View {Object.keys(FRAMES).map((f) => <button key={f} style={on(frame === f)} onClick={() => setFrame(f)}>{f}</button>)}
            <button style={on(sound)} onClick={() => setSound((s) => !s)}>Sound</button>
          </div>
          {cycle && (
            <div style={{ position: 'relative', height: 34, margin: '6px 0', background: '#0f1620', borderRadius: 3, cursor: 'pointer' }}
              onClick={(e) => { const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); live.t = cycle!.start + ((e.clientX - r.left) / r.width) * cycle!.dur; live.runtime?.resetClock() }}>
              {cycle.steps.map((s, i) => (
                <div key={i} title={`${s.label ?? s.clip} (${s.dur.toFixed(1)} s)`} style={{ position: 'absolute', top: 0, height: 20, left: `${(s.start / cycle!.dur) * 100}%`, width: `${(s.dur / cycle!.dur) * 100}%`, background: i % 2 ? '#2d4a66' : '#36597a', overflow: 'hidden', fontSize: 9, whiteSpace: 'nowrap', borderRight: '1px solid #0f1620' }}>{s.label ?? s.clip}</div>
              ))}
              {cycle.steps.flatMap((s) => (s.events ?? []).map((e, j) => <div key={`${s.start}-${j}`} title={e.event} style={{ position: 'absolute', top: 21, height: 12, width: 2, left: `${((s.start + e.t) / cycle!.dur) * 100}%`, background: e.event.includes('strike') ? '#ffb066' : '#9fe0a0' }} />))}
              <div style={{ position: 'absolute', top: 0, bottom: 0, width: 2, background: '#fff', left: `${((live.t - cycle.start) / cycle.dur) * 100}%` }} />
            </div>
          )}
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <b>{sel.title}</b> <span style={{ opacity: 0.6 }}>{sel.kind}</span>
              {rt?.current && <> · now: <b>{rt.current.label ?? rt.current.clip}</b> · cycle {cycle?.index} ({cycle?.dur.toFixed(0)} s) · events {rt.events}</>}
              <div style={{ opacity: 0.8 }}>{sel.note ?? ''}</div>
              {lookObj?.status === 'design to be approved' && <div style={{ color: '#ffb066' }}>Design to be approved: a stand-in, not a final character design.</div>}
            </div>
            <div style={{ width: 230 }}>
              {(['approved', 'replace', 'rejected'] as Verdict[]).map((v) => <button key={v} style={on(status(sel) === v)} onClick={() => mark(v)}>{v === 'approved' ? 'Approve' : v === 'replace' ? 'Replace' : 'Reject'}</button>)}
              <input key={key(sel)} placeholder="note" defaultValue={review.animations[key(sel)]?.note ?? ''} onBlur={(e) => note(e.target.value)} style={{ width: '100%', background: '#0f1620', color: '#e8eef4', border: '1px solid #2a3a4c' }} />
              <div style={{ fontSize: 10, opacity: 0.75, marginTop: 4, whiteSpace: 'pre' }}>{log.join('\n')}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
