// Animation Preview Gallery (developer only: /?anim=gallery on the dev server; absent from production builds).
// Every library clip and animated object grouped by priority, with status; an orbit camera with framing presets;
// play / pause / restart / loop / speed / a scrubber with the clip's event markers; three bodies (two CC0 test
// characters on the shared skeleton, and the current town avatar, which has no skeleton yet); hand props; placeholder
// sounds for event markers; Approve / Replace / Reject per item. &bench=N&tier=low|high runs the avatar benchmark.
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import { townBus } from '../../events/bus'
import { AnimHub } from '../AnimHub'
import { useAnimTask } from '../ambient'
import type { Character } from '../library/character'
import { useCharacter } from '../library/loader'
import { HAND_KEYED_BY_ID } from '../library/clips'
import manifestJson from '../library/manifest.json'
import { Avatar } from '../../player/Avatar'
import type { AnimTask } from '../scheduler'
import { loadReview, saveReview, type ReviewFile, type Verdict } from '../playground/review'
import { OBJECT_PREVIEWS } from './objects'
import { playPlaceholder } from './sound'
import womanUrl from '../playground/assets/quaternius-woman-test.glb?url'
import manUrl from '../playground/assets/quaternius-man-test.glb?url'

const Bench = lazy(() => import('./Bench'))

export interface ManifestEntry {
  id: string; section: string; group: string; title: string; kind: 'clip' | 'object'
  source: string; status: string; quality: string; mixamo?: string
}
export const MANIFEST = manifestJson as unknown as { clips: ManifestEntry[]; sources: Record<string, { licence: string; author?: string; url?: string }> }
const SECTIONS: [string, string][] = [['P1', 'Human avatar'], ['P2', 'Environment'], ['P3', 'Café and kitchen'], ['P4', 'Venue sets']]
const BODIES = { woman: womanUrl, man: manUrl } as const
type BodyId = keyof typeof BODIES | 'town'

/** What the panel and the scene share (mutated, never per-frame React state). */
const live = { character: null as Character | null, playing: true, speed: 1, loop: true, objectTime: 0, objectDuration: 8, seatGap: 0 }

const FRAMES: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  // targets sit low so the subject stays above the transport panel
  'full body': { pos: [1.8, 1.3, 3.6], target: [0, 0.45, 0] },
  'upper body': { pos: [0.9, 1.45, 1.8], target: [0, 1.0, 0] },
  hands: { pos: [0.55, 1.2, 1.0], target: [0, 0.85, 0.15] },
  face: { pos: [0.3, 1.55, 0.8], target: [0, 1.4, 0] },
  seated: { pos: [1.6, 1.0, 2.6], target: [0, 0.15, 0] },
  object: { pos: [1.8, 1.5, 2.8], target: [0, 0.3, 0] },
  scene: { pos: [4.2, 2.6, 6.2], target: [0, 1.1, -0.6] },
  perch: { pos: [0.7, 1.35, 1.0], target: [-0.12, 1.0, 0] },
  high: { pos: [0.9, 2.1, 1.7], target: [0, 1.75, 0] },
}

function CharacterView({ body, clip, onReady }: { body: keyof typeof BODIES; clip: string; onReady: (c: Character) => void }) {
  const ch = useCharacter(BODIES[body], `gallery-${body}`)
  useEffect(() => { live.character = ch; onReady(ch); return () => { if (live.character === ch) live.character = null } }, [ch, onReady])
  useEffect(() => { ch.play(clip, { loop: live.loop, fade: 0.25 }) }, [ch, clip])
  const task = useMemo<AnimTask>(() => ({ id: `gallery-${body}`, tier: 'frame', priority: 25, update: (dt) => { if (live.playing) ch.update(dt * live.speed) } }), [ch, body])
  useAnimTask(task)
  return <primitive object={ch.model} />
}

/** A seat under seated clips (chair or floor cushion) placed under the hips: shows alignment (AV-03). */
function Seat({ clip }: { clip: string }) {
  const ref = useRef<THREE.Mesh>(null)
  const floor = clip === 'sit.cross'
  const seated = ['sit.down', 'sit.idle'].includes(clip) || HAND_KEYED_BY_ID.get(clip)?.base === 'sit.idle'
  const task = useMemo<AnimTask>(() => {
    const v = new THREE.Vector3()
    return { id: 'gallery-seat', tier: 10, update: () => {
      const hips = live.character?.model.getObjectByName('Hips')
      if (!hips || !ref.current) return
      hips.getWorldPosition(v)
      // seat top about 11 cm under the hip joint (thigh thickness); a cushion is 8 cm tall
      const top = floor ? 0.08 : Math.max(0.2, v.y - 0.11)
      ref.current.scale.set(1, top, 1); ref.current.position.set(v.x, top / 2, v.z - (floor ? 0 : 0.05))
      live.seatGap = v.y - top
    } }
  }, [floor])
  useAnimTask(seated ? task : null)
  if (!seated) return null
  return <mesh ref={ref} castShadow receiveShadow><boxGeometry args={floor ? [0.6, 1, 0.6] : [0.45, 1, 0.45]} /><meshStandardMaterial color={floor ? '#8a3a2e' : '#6a4a30'} roughness={0.8} /></mesh>
}

function ObjectView({ id }: { id: string }) {
  const P = OBJECT_PREVIEWS[id]
  const task = useMemo<AnimTask>(() => ({ id: 'gallery-object', tier: 'frame', priority: 25, update: (dt) => { if (live.playing) live.objectTime = (live.objectTime + dt * live.speed) % live.objectDuration } }), [])
  useAnimTask(task)
  return P ? <P.Component time={live} /> : null
}

/** A local, generated environment map so metals (brass, steel) read as metal; no download. */
function Env() {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene)
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const rt = pm.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = rt.texture
    scene.environmentIntensity = 0.45
    return () => { scene.environment = null; rt.dispose(); pm.dispose() }
  }, [gl, scene])
  return null
}

function CameraRig({ frame, controls }: { frame: string; controls: React.RefObject<OrbitImpl | null> }) {
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const f = FRAMES[frame] ?? FRAMES['full body']
    camera.position.set(...f.pos)
    controls.current?.target.set(...f.target)
    controls.current?.update()
  }, [frame, camera, controls])
  return null
}

export default function Gallery() {
  const params = new URLSearchParams(window.location.search)
  const bench = Number(params.get('bench') ?? 0)
  if (bench > 0) return <Suspense fallback={null}><Bench count={bench} tier={(params.get('tier') ?? 'high') as 'high' | 'low'} /></Suspense>
  return <GalleryMain />
}

function GalleryMain() {
  const [sel, setSel] = useState<ManifestEntry>(MANIFEST.clips[0])
  const [body, setBody] = useState<BodyId>('woman')
  const [frame, setFrame] = useState('full body')
  const [review, setReview] = useState<ReviewFile>({ animations: {} })
  const [, tick] = useState(0)
  const [log, setLog] = useState<string[]>([])
  const [character, setCharacter] = useState<Character | null>(null)
  const [sound, setSound] = useState(true)
  const controls = useRef<OrbitImpl | null>(null)
  const scrubbing = useRef(false)
  useEffect(() => { loadReview().then(setReview) }, [])
  // automation hook for scripted checks (tools/anim/gallery_shots.mjs)
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__gallery = {
      select: (id: string) => { const e = MANIFEST.clips.find((c) => c.id === id); if (e) setSel(e) },
      body: (b: BodyId) => setBody(b), frame: (f: string) => setFrame(f),
      scrub: (t: number) => { live.playing = false; if (live.character) live.character.scrub(t); live.objectTime = t },
      play: () => { live.playing = true },
      info: () => ({ clip: live.character?.focus?.getClip().name, t: live.character?.focus?.time, feet: live.character?.footSpeeds, mixerMs: live.character?.mixerMs }),
    }
  }, [])
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(i) }, [])
  useEffect(() => townBus.on('*', (e) => {
    setLog((l) => [`${e.name}${e.eventId ? '' : ''}`, ...l].slice(0, 6))
    if (sound) playPlaceholder(e.name)
  }), [sound])
  useEffect(() => {
    if (sel.kind === 'object') { setFrame(OBJECT_PREVIEWS[sel.id]?.frame ?? 'object'); live.objectTime = 0; live.objectDuration = OBJECT_PREVIEWS[sel.id]?.duration ?? 8 }
    else if (sel.id.startsWith('sit') || HAND_KEYED_BY_ID.get(sel.id)?.base === 'sit.idle') setFrame('seated')
    else setFrame((f) => (f === 'seated' || f === 'object' ? 'full body' : f))
  }, [sel])

  const focus = live.character?.focus
  const isObject = sel.kind === 'object'
  const duration = isObject ? live.objectDuration : focus?.getClip().duration ?? 1
  const time = isObject ? live.objectTime : ((focus?.time ?? 0) % duration + duration) % duration
  const markers = isObject ? OBJECT_PREVIEWS[sel.id]?.markers ?? [] : (((focus?.getClip().userData ?? {}) as { markers?: { t: number; event: string }[] }).markers ?? [])
  const status = (id: string) => review.animations[id]?.status
  const mark = (id: string, v: Verdict) => { const next = { animations: { ...review.animations, [id]: { status: v, note: review.animations[id]?.note ?? '', at: new Date().toISOString() } } }; setReview(next); saveReview(next) }
  const note = (id: string, n: string) => { const e = review.animations[id] ?? { status: 'pending' as Verdict, note: '', at: '' }; const next = { animations: { ...review.animations, [id]: { ...e, note: n, at: new Date().toISOString() } } }; setReview(next); saveReview(next) }
  const restart = () => { if (isObject) live.objectTime = 0; else character?.play(sel.id, { loop: live.loop, fade: 0.1 }) }

  const btn: React.CSSProperties = { font: 'inherit', fontSize: 11, padding: '2px 7px', margin: 2, borderRadius: 4, border: '1px solid #7a8a9a', background: '#22303f', color: '#e8eef4', cursor: 'pointer' }
  const on = (b: boolean): React.CSSProperties => ({ ...btn, background: b ? '#46627e' : btn.background })
  const dot = (s?: string, st?: string) => ({ display: 'inline-block', width: 8, height: 8, borderRadius: 4, marginRight: 6, background: s === 'approved' ? '#4caf6a' : s === 'rejected' ? '#c0503c' : s === 'replace' ? '#d0a030' : st === 'needs-mocap' || st === 'needs-mixamo' ? '#8a6ad0' : st === 'draft' ? '#7a8a9a' : '#3d7ab8' })

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', background: '#141c28', color: '#e8eef4', font: '12px system-ui, sans-serif' }}>
      <div style={{ width: 300, overflowY: 'auto', padding: 8, borderRight: '1px solid #2a3a4c' }}>
        <b>Animation library</b>
        <div style={{ opacity: 0.7, fontSize: 11, margin: '2px 0 6px' }}>● blue ready for review · grey draft · purple needs Mixamo / mocap · green / amber / red your marks</div>
        {SECTIONS.map(([sec, title]) => (
          <div key={sec}>
            <div style={{ marginTop: 8, fontWeight: 600 }}>{sec} · {title}</div>
            {MANIFEST.clips.filter((c) => c.section === sec).map((c) => (
              <div key={c.id} onClick={() => setSel(c)} style={{ padding: '2px 4px', cursor: 'pointer', borderRadius: 3, background: sel.id === c.id ? '#2a3d52' : 'transparent' }}>
                <span style={dot(status(c.id), c.status)} />{c.title} <span style={{ opacity: 0.5 }}>{c.group}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, position: 'relative' }}>
        <Canvas shadows={{ type: THREE.PCFShadowMap }} camera={{ position: [1.6, 1.4, 3.2], fov: 40 }} dpr={[1, 1.5]}>
          <AnimHub quality="high" />
          <Env />
          <color attach="background" args={['#3c4860']} />
          <fog attach="fog" args={['#3c4860', 8, 30]} />
          <hemisphereLight args={['#c8d4e8', '#5a5048', 0.9]} />
          <directionalLight position={[3, 5, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
          <pointLight position={[-1.5, 1.2, 1.2]} color="#ffb066" intensity={3} distance={6} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[4, 48]} /><meshStandardMaterial color="#d9dfe6" roughness={1} /></mesh>
          {!isObject && body !== 'town' && <Suspense fallback={null}><CharacterView body={body} clip={sel.id} onReady={setCharacter} /><Seat clip={sel.id} /></Suspense>}
          {!isObject && body === 'town' && <group><Avatar legL={{ current: null } as never} legR={{ current: null } as never} /></group>}
          {isObject && <ObjectView id={sel.id} />}
          <OrbitControls ref={controls} makeDefault />
          <CameraRig frame={frame} controls={controls} />
        </Canvas>
        <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, background: 'rgba(12,18,30,0.85)', borderRadius: 8, padding: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button style={btn} onClick={() => { live.playing = !live.playing }}>{live.playing ? 'Pause' : 'Play'}</button>
            <button style={btn} onClick={restart}>Restart</button>
            <button style={on(live.loop)} onClick={() => { live.loop = !live.loop; restart() }}>Loop</button>
            Speed <input type="range" min={0.1} max={2} step={0.05} defaultValue={1} onChange={(e) => { live.speed = +e.target.value }} style={{ width: 90 }} />
            <span style={{ fontFamily: 'monospace' }}>{time.toFixed(2)} / {duration.toFixed(2)} s</span>
            <span style={{ marginLeft: 12 }}>Body</span>
            {(['woman', 'man', 'town'] as BodyId[]).map((b) => <button key={b} style={on(body === b)} onClick={() => setBody(b)}>{b === 'woman' ? 'CC0 woman' : b === 'man' ? 'CC0 man' : 'town avatar'}</button>)}
            <span style={{ marginLeft: 12 }}>View</span>
            {Object.keys(FRAMES).map((f) => <button key={f} style={on(frame === f)} onClick={() => setFrame(f)}>{f}</button>)}
            <button style={on(sound)} onClick={() => setSound(!sound)}>Sound</button>
          </div>
          <div style={{ position: 'relative', margin: '6px 0 2px' }}>
            <input type="range" min={0} max={duration} step={0.01} value={time} style={{ width: '100%' }}
              onPointerDown={() => { scrubbing.current = true; live.playing = false }} onPointerUp={() => { scrubbing.current = false }}
              onChange={(e) => { const t = +e.target.value; if (isObject) live.objectTime = t; else character?.scrub(t) }} />
            {markers.map((m, i) => <div key={i} title={m.event} style={{ position: 'absolute', top: -4, left: `calc(${(m.t / duration) * 100}% - 1px)`, width: 2, height: 10, background: '#ffb066' }} />)}
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <b>{sel.title}</b> <span style={{ opacity: 0.6 }}>({sel.id} · {sel.source} · {MANIFEST.sources[sel.source]?.licence ?? sel.source} · {sel.status})</span><br />
              <span style={{ opacity: 0.85 }}>{sel.quality}{sel.mixamo ? ` · Mixamo: ${sel.mixamo}` : ''}</span><br />
              {body === 'town' && !isObject && <span style={{ color: '#ffb066' }}>The town avatar has no skeleton: it needs a rigged body on the shared skeleton (see AVATAR_ANIMATION_PLAN). </span>}
              {markers.length > 0 && <span style={{ opacity: 0.7 }}>markers: {[...new Set(markers.map((m) => m.event))].join(', ')} · sounds are soft placeholders</span>}
              {character && !isObject && <span style={{ opacity: 0.6 }}> · mixer {character.mixerMs.toFixed(3)} ms · compiled so far {character.compileMs.toFixed(0)} ms · walk {character.footSpeeds.walk?.toFixed(2)} m/s, run {character.footSpeeds.run?.toFixed(2)} m/s</span>}
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: 10, opacity: 0.75, width: 160 }}>{log.map((l, i) => <div key={i}>{l}</div>)}</div>
            <div>
              {(['approved', 'replace', 'rejected'] as Verdict[]).map((v) => (
                <button key={v} style={{ ...btn, background: status(sel.id) === v ? (v === 'approved' ? '#2f6b3f' : v === 'replace' ? '#7a6020' : '#7a2a2a') : btn.background }} onClick={() => mark(sel.id, v)}>{v === 'approved' ? 'Approve' : v === 'replace' ? 'Replace' : 'Reject'}</button>
              ))}
              <br /><input key={sel.id} placeholder="note" defaultValue={review.animations[sel.id]?.note ?? ''} onBlur={(e) => note(sel.id, e.target.value)} style={{ width: 220, fontSize: 11, background: '#1a2533', color: '#e8eef4', border: '1px solid #556' }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
