import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { WhisperingGarden, type GardenElement } from '../world/places/whisperingGarden/WhisperingGarden';
import { lanternPose } from '../world/places/whisperingGarden/build';
import { REVIEW_ELEMENTS, type ReviewFile, type Verdict } from '../world/places/whisperingGarden/review';
import reviewFile from '../world/config/whisperingGardenReview.json';
import { COLLIDERS, COLLIDERS_ANGITHI, GARDEN, blockedLocal, gardenAnchors, resolveGarden } from '../world/config/whisperingGarden';
import { setLanterns, vegUniforms } from '../world/vegetation/library/material';
import { Avatar } from '../player/Avatar';
import { AVATAR_HEIGHT } from '../player/avatarSize';
import { input, useKeyboard } from '../player/input';
import { setGlowForLight } from '../materials';

/**
 * Developer-only preview of the Whispering Garden (/?venue=garden on the dev server; the production build drops it).
 * The garden stands at the origin in its own frame (+z = the valley and the square). Walk with W/A/S/D or the arrows.
 *   &time=dusk|twilight|night|evening   &q=high|low   &shot=<name>   &eye=1 (eye-level camera)   &stats=1
 */
const params = new URLSearchParams(window.location.search);
type Time = 'dusk' | 'twilight' | 'night' | 'evening';
const QUALITY = params.get('q') === 'low' ? 'low' : 'high';
const SHOT = params.get('shot');
const EYE = params.get('eye') === '1';
// garden.angithi: the PROPOSED brazier, on by default here so it can be compared (&angithi=0 or the button)
const ANGITHI = params.get('angithi') !== '0';

/** Review cameras (garden local frame). */
export const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; fov: number }> = {
  entrance: { pos: [-1.55, 1.6, 3.7], look: [-1.0, 0.85, -3.6], fov: 58 },
  'cones-eye': { pos: [-1.55, 1.6, -2.75], look: [-0.55, 0.12, -1.35], fov: 40 },
  'cones-1m': { pos: [-1.2, 0.55, -2.1], look: [-0.55, 0.1, -1.35], fov: 45 },
  corner: { pos: [-0.2, 1.5, -4.75], look: [-0.55, 0.62, -1.75], fov: 60 },
  pergola: { pos: [0.55, 1.55, -3.55], look: [-1.25, 1.05, -6.1], fov: 52 },
  seated: { pos: [-1.05, 1.18, -5.75], look: [0.3, 0.85, -1.5], fov: 58 },
  cones: { pos: [-1.3, 0.95, -2.95], look: [-0.48, 0.28, -1.7], fov: 44 },
  chair: { pos: [1.15, 1.25, -2.95], look: [0.3, 0.85, -1.62], fov: 44 },
  overview: { pos: [3.5, 5.2, 9.5], look: [-0.2, 0.4, -4.2], fov: 50 },
  far: { pos: [4, 4, 46], look: [0, 1, -3], fov: 35 },
  top: { pos: [0, 15, -3.3], look: [0, 0, -3.4], fov: 60 },
};

const TIMES: Record<Time, { sun: [number, number, number]; sky: boolean; dir: { color: string; intensity: number }; hemi: [string, string, number]; fog: string; fogNear: number; glow: number; light: 'dusk' | 'twilight' | 'night'; bg: string; stars: boolean }> = {
  dusk: { sun: [-60, 7, 80], sky: true, dir: { color: '#ffb877', intensity: 2.3 }, hemi: ['#b4c2e2', '#8a8296', 0.95], fog: '#d4b2a6', fogNear: 25, glow: 0.45, light: 'dusk', bg: '#caa7a6', stars: false },
  twilight: { sun: [-60, -2, 80], sky: true, dir: { color: '#a8b4d8', intensity: 0.6 }, hemi: ['#9ca6c8', '#6e6a78', 1.15], fog: '#646a86', fogNear: 20, glow: 0.85, light: 'twilight', bg: '#4a5276', stars: false },
  evening: { sun: [-60, -6, 80], sky: true, dir: { color: '#98a4c8', intensity: 0.42 }, hemi: ['#8a92b0', '#5e5a66', 0.95], fog: '#4a4e64', fogNear: 16, glow: 1.0, light: 'twilight', bg: '#363d5c', stars: false },
  night: { sun: [0, -30, 0], sky: false, dir: { color: '#aab6dc', intensity: 0.32 }, hemi: ['#4e5878', '#3a3844', 0.75], fog: '#161a28', fogNear: 14, glow: 1.25, light: 'night', bg: '#0b1020', stars: true },
};

export const stats = { fps: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0, points: 0, ready: false, pointLights: 0 };
(window as unknown as { __garden: typeof stats }).__garden = stats;
// walkthrough / shot driver
const walker = { x: -2.2, z: 2.2, heading: Math.PI * 0.95 };
(window as unknown as { __gardenDrive: (x: number, z: number, h: number) => void }).__gardenDrive = (x, z, h) => { walker.x = x; walker.z = z; walker.heading = h; };

/** A 1.7 m person (the town's placeholder avatar), standing or seated on an anchor. */
function Figure({ x, y = 0, z, facing, seated }: { x: number; y?: number; z: number; facing: number; seated?: boolean }) {
  const legL = useRef<THREE.Group>(null!), legR = useRef<THREE.Group>(null!);
  useEffect(() => { if (seated) { legL.current.rotation.x = -0.98; legR.current.rotation.x = -0.9; } }, [seated]);
  const s = 1.7 / AVATAR_HEIGHT, hip = 0.85 * (AVATAR_HEIGHT / 2.08) * s;
  return (
    <group position={[x, seated ? y + 0.07 - hip : 0, z]} rotation={[0, facing, 0]} scale={s}>
      <Avatar legL={legL} legR={legR} />
    </group>
  );
}

function Walker({ shot }: { shot: string | null }) {
  const body = useRef<THREE.Group>(null!), legL = useRef<THREE.Group>(null!), legR = useRef<THREE.Group>(null!);
  const walk = useRef(0);
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    // in a review shot the walker steps aside, a 1.7 m figure arriving by the sign
    if (shot) { body.current.position.set(-4.4, 0, 1.0); body.current.rotation.y = 2.5; body.current.visible = true; return; }
    walker.heading += Math.max(-1, Math.min(1, input.turn + input.joyTurn)) * 2.0 * dt;
    const fwd = Math.max(-1, Math.min(1, input.forward + input.joyForward)), speed = (input.run ? 3.8 : 1.6) * fwd;
    const nx = walker.x + Math.sin(walker.heading) * speed * dt, nz = walker.z + Math.cos(walker.heading) * speed * dt;
    const free = (x: number, z: number) => !blockedLocal(x, z, 0.3, ANGITHI ? COLLIDERS_ANGITHI : COLLIDERS) && Math.abs(x) < 30 && Math.abs(z + 3) < 30;
    if (free(nx, nz)) { walker.x = nx; walker.z = nz; } else if (free(nx, walker.z)) walker.x = nx; else if (free(walker.x, nz)) walker.z = nz;
    body.current.position.set(walker.x, 0, walker.z);
    body.current.rotation.y = walker.heading;
    body.current.visible = !EYE;
    walk.current += Math.abs(fwd) > 0.05 ? dt * 7 : 0;
    const swing = Math.abs(fwd) > 0.05 ? Math.sin(walk.current) * 0.45 : 0;
    legL.current.rotation.x = swing; legR.current.rotation.x = -swing;
    if (shot) return;
    const fx = Math.sin(walker.heading), fz = Math.cos(walker.heading);
    if (EYE) { camera.position.set(walker.x, 1.6, walker.z); camera.lookAt(walker.x + fx, 1.45, walker.z + fz); return; }
    camera.position.lerp(target.set(walker.x - fx * 2.6, 1.85, walker.z - fz * 2.6), 1 - Math.pow(0.003, dt));
    camera.lookAt(walker.x + fx * 2, 1.2, walker.z + fz * 2);
  });
  return <group ref={body} scale={1.7 / AVATAR_HEIGHT}><Avatar legL={legL} legR={legR} /></group>;
}

function ShotCamera({ shot }: { shot: string | null }) {
  const { camera } = useThree();
  useEffect(() => {
    if (!shot || !SHOTS[shot]) return;
    const s = SHOTS[shot];
    camera.position.set(...s.pos);
    (camera as THREE.PerspectiveCamera).fov = s.fov;
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    camera.lookAt(...s.look);
  }, [camera, shot]);
  return null;
}

/** Advances the vegetation library's shared clock (its wind sway), as the town's clock will. */
function VegClock() {
  useFrame((_, dt) => { vegUniforms.uTime.value += Math.min(dt, 0.1); });
  return null;
}

function Stats() {
  const { gl, scene } = useThree();
  const acc = useRef({ t: 0, n: 0 });
  useFrame((_, dt) => {
    acc.current.t += dt; acc.current.n += 1;
    const info = gl.info;
    stats.calls = info.render.calls; stats.triangles = info.render.triangles; stats.points = info.render.points;
    stats.geometries = info.memory.geometries; stats.textures = info.memory.textures; stats.programs = info.programs?.length ?? 0;
    if (acc.current.t > 1) {
      stats.fps = Math.round(acc.current.n / acc.current.t); acc.current = { t: 0, n: 0 };
      let n = 0; scene.traverse((o) => { if ((o as THREE.PointLight).isPointLight) n++; }); stats.pointLights = n;
    }
  });
  return null;
}

/** Context: snowy ground and slopes, a few dark house shapes towards the square, and the square's warm glow far off. */
function Surroundings({ time }: { time: Time }) {
  const ground = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8edf4', roughness: 0.95 }), []);
  const house = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4b4038', roughness: 1 }), []);
  const roof = useMemo(() => new THREE.MeshStandardMaterial({ color: '#dfe6ef', roughness: 0.9 }), []);
  const glowTex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,190,120,1)'); gr.addColorStop(0.4, 'rgba(255,160,90,0.35)'); gr.addColorStop(1, 'rgba(255,140,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  const k = TIMES[time].glow;
  // the square is 34.5 m towards +z (the layout centre is at z -34.5 from the square)
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} material={ground} receiveShadow><planeGeometry args={[160, 160]} /></mesh>
      {[[-11, 26, 5, 0.3], [9, 28, 6, -0.2], [-4, 46, 7, 0.1], [14, 44, 5, 0.4], [-16, 40, 6, -0.3]].map(([x, z, w, r], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, r, 0]}>
          <mesh material={house} position={[0, 2.4, 0]}><boxGeometry args={[w, 4.8, 4.5]} /></mesh>
          <mesh material={roof} position={[0, 5.3, 0]} rotation={[0, 0, Math.PI / 4]} scale={[1, 1, 1]}><boxGeometry args={[w * 0.72, w * 0.72, 4.9]} /></mesh>
          <mesh position={[w * 0.2, 2.2, 2.26]}><planeGeometry args={[0.7, 0.9]} /><meshBasicMaterial color="#ffb870" toneMapped={false} transparent opacity={0.35 + 0.5 * Math.min(1, k)} /></mesh>
        </group>
      ))}
      <sprite position={[1.6, 3.5, 34.5]} scale={[26, 12, 1]}><spriteMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.12 + 0.3 * Math.min(1, k)} fog={false} /></sprite>
      {/* a slope rising behind the garden, under the forest */}
      <mesh position={[0, -6, -40]} rotation={[0.35, 0, 0]} material={ground}><boxGeometry args={[160, 12, 50]} /></mesh>
    </group>
  );
}

function Lighting({ time }: { time: Time }) {
  const t = TIMES[time];
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    setGlowForLight(t.light);
    scene.background = t.sky ? null : new THREE.Color(t.bg);
    vegUniforms.uSunColor.value.set(t.dir.color);
    vegUniforms.uSnow.value = 0.7; // a little more snow resting on the tiers than the library default (0.55)
    vegUniforms.uWind.value = 0.35; // gentle branch sway (the library's shared wind; the town will own this)
    // lanterns tint nearby foliage (the vegetation shader's fake lantern term, no real light)
    const g = resolveGarden();
    setLanterns(g.lanterns.slice(0, 4).map((l) => { const p = lanternPose(l); return { x: p.x, y: p.y + 0.15, z: p.z, intensity: 0.6 * t.glow * l.glow }; }));
  }, [t, scene]);
  return (
    <>
      {t.sky && <Sky sunPosition={t.sun} turbidity={8} rayleigh={time === 'dusk' ? 3 : 1.4} mieCoefficient={0.012} mieDirectionalG={0.9} />}
      {t.stars && <Stars radius={150} depth={40} count={2500} factor={3} fade speed={0} />}
      <fog attach="fog" args={[t.fog, t.fogNear, 110]} />
      <hemisphereLight args={[t.hemi[0], t.hemi[1], t.hemi[2]]} />
      <directionalLight position={[t.sun[0] * 0.3, Math.max(6, t.sun[1] * 3), t.sun[2] * 0.3]} intensity={t.dir.intensity} color={t.dir.color}
        castShadow={QUALITY === 'high'} shadow-mapSize={[2048, 2048]} shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-bias={-0.0004} />
    </>
  );
}

const LS_KEY = 'whispering-garden-review';
function loadReview(): ReviewFile {
  try { const s = localStorage.getItem(LS_KEY); if (s) return JSON.parse(s) as ReviewFile; } catch { /* storage unavailable */ }
  return reviewFile as ReviewFile;
}

function ReviewPanel({ review, setReview, signVariant, setSignVariant, angithi, setAngithi }: { review: ReviewFile; setReview: (r: ReviewFile) => void; signVariant: string;
  setSignVariant: (v: string) => void; angithi: boolean; setAngithi: (v: boolean) => void }) {
  const [status, setStatus] = useState('');
  const set = (k: GardenElement, verdict: Verdict) => setReview({ ...review, items: { ...review.items, [k]: { ...review.items[k], verdict } } });
  const note = (k: GardenElement, text: string) => setReview({ ...review, items: { ...review.items, [k]: { ...review.items[k], note: text } } });
  const save = async () => {
    const body = { ...review, updated: new Date().toISOString().slice(0, 10) };
    try { localStorage.setItem(LS_KEY, JSON.stringify(body)); } catch { /* storage unavailable */ }
    try {
      const r = await fetch('/__garden/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      setStatus(j.ok ? `Saved to ${j.file}` : `Not saved: ${j.error}`);
    } catch (e) { setStatus(`Not saved: ${(e as Error).message}`); }
  };
  const colour: Record<Verdict, string> = { READY_FOR_REVIEW: '#bbb', approved: '#7fd08a', replace: '#f0c060', rejected: '#f07a6a' };
  return (
    <div style={{ position: 'fixed', right: 12, top: 12, width: 300, background: 'rgba(16,18,30,0.82)', color: '#f3e9d8', padding: 10, borderRadius: 8, fontFamily: 'system-ui, sans-serif', fontSize: 12 }}>
      <div style={{ fontSize: 14, marginBottom: 6 }}>Review (Reject hides it here)</div>
      {REVIEW_ELEMENTS.map((k) => (
        <div key={k} style={{ marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 62, color: colour[review.items[k].verdict] }}>{k}</span>
            {(['approved', 'replace', 'rejected'] as Verdict[]).map((v) => (
              <button key={v} onClick={() => set(k, v)} style={{ fontSize: 11, padding: '2px 5px', background: review.items[k].verdict === v ? colour[v] : '#333', color: review.items[k].verdict === v ? '#111' : '#ddd', border: 0, borderRadius: 3, cursor: 'pointer' }}>
                {v === 'approved' ? 'Approve' : v === 'replace' ? 'Replace' : 'Reject'}
              </button>
            ))}
          </div>
          <input value={review.items[k].note} onChange={(e) => note(k, e.target.value)} placeholder="note" style={{ width: '100%', marginTop: 2, fontSize: 11, background: '#222', color: '#eee', border: '1px solid #444' }} />
        </div>
      ))}
      <div style={{ margin: '6px 0' }}>Angithi (proposed): <button onClick={() => setAngithi(!angithi)} style={{ fontSize: 11, background: angithi ? '#f0c060' : '#333', color: angithi ? '#111' : '#ddd', border: 0, borderRadius: 3 }}>{angithi ? 'on' : 'off'}</button></div>
      <div style={{ margin: '6px 0' }}>Sign: {['kisson', 'phusphusata'].map((v) => (
        <button key={v} onClick={() => setSignVariant(v)} style={{ fontSize: 11, marginLeft: 4, background: signVariant === v ? '#f0c060' : '#333', color: signVariant === v ? '#111' : '#ddd', border: 0, borderRadius: 3 }}>
          {v === 'phusphusata' ? 'फुसफुसाता बाग़' : 'किस्सों का बाग़'}
        </button>
      ))}</div>
      <button onClick={save} style={{ width: '100%', padding: 5, background: '#d7b98a', border: 0, borderRadius: 4, cursor: 'pointer' }}>Save review</button>
      <div style={{ marginTop: 4, opacity: 0.8 }}>{status}</div>
    </div>
  );
}

export default function GardenPreview() {
  useKeyboard();
  const [time, setTime] = useState<Time>((params.get('time') as Time) in TIMES ? (params.get('time') as Time) : 'evening');
  const [shot, setShot] = useState<string | null>(SHOT);
  const [review, setReview] = useState<ReviewFile>(loadReview);
  const [signVariant, setSignVariant] = useState(GARDEN.sign.variant);
  const [angithi, setAngithi] = useState(ANGITHI);
  const [hud, setHud] = useState('');
  const hidden = REVIEW_ELEMENTS.filter((k) => review.items[k].verdict === 'rejected');
  const anchors = useMemo(() => gardenAnchors(undefined, undefined, undefined, { angithi }), [angithi]);
  const onReady = useCallback(() => { setTimeout(() => { stats.ready = true; }, 1200); }, []);
  (window as unknown as { __gardenSet: (t: Time, s: string | null) => void }).__gardenSet = (t, s) => { setTime(t); setShot(s); };
  useEffect(() => {
    const id = window.setInterval(() => setHud(`${stats.fps} fps · ${stats.calls} draw calls · ${(stats.triangles / 1000).toFixed(1)}k triangles · ${stats.textures} textures · point lights ${stats.pointLights} · ${QUALITY} · ${time}`), 500);
    return () => window.clearInterval(id);
  }, [time]);
  const l = anchors.listener_seats;
  const showUi = !params.has('clean');
  return (
    <div style={{ width: '100vw', height: '100vh', background: TIMES[time].bg }}>
      <Canvas shadows={QUALITY === 'high'} dpr={QUALITY === 'low' ? 1 : [1, 2]} gl={{ antialias: QUALITY !== 'low', preserveDrawingBuffer: true }}
        camera={{ position: [-2.2, 1.85, 4.8], fov: 55, far: 400, near: 0.05 }}>
        <Lighting time={time} />
        <Surroundings time={time} />
        <WhisperingGarden glow={TIMES[time].glow} hidden={hidden} signVariant={signVariant} quality={QUALITY} onReady={onReady} angithi={angithi} />
        <VegClock />
        {/* 1.7 m figures: the storyteller seated, three listeners seated, two standing at the edge */}
        {shot !== 'chair' && shot !== 'corner' && !shot?.startsWith('cones') && <Figure x={anchors.storyteller_seat.x} y={anchors.storyteller_seat.y} z={anchors.storyteller_seat.z} facing={anchors.storyteller_seat.facing} seated />}
        {shot !== 'pergola' && shot !== 'cones' && [l[1], l[5], l[9]].filter(Boolean).map((a, i) => <Figure key={i} x={a.x} y={a.y} z={a.z} facing={a.facing} seated />)}
        {anchors.angithi_seats.map((a, i) => i === 0 && shot !== 'corner' && <Figure key={`ag${i}`} x={a.x} y={a.y} z={a.z} facing={a.facing} seated />)}
        <Figure x={-4.9} z={-1.2} facing={2.1} />
        <Figure x={4.6} z={-1.9} facing={-2.0} />
        <Walker shot={shot} />
        <ShotCamera shot={shot} />
        <Stats />
      </Canvas>
      {showUi && (
        <>
          <div style={{ position: 'fixed', top: 12, left: 12, color: '#f3e9d8', fontFamily: 'Georgia, serif', textShadow: '0 1px 4px #000' }}>
            <div style={{ fontSize: 22 }}>The Whispering Garden · किस्सों का बाग़ (dev preview)</div>
            <div style={{ fontSize: 13, opacity: 0.85 }}>W/S or ↑/↓ walk · A/D or ←/→ turn · Shift run · &eye=1 eye level · &q=low · &shot=entrance|corner|pergola|seated|cones|chair|overview|far</div>
            <div style={{ marginTop: 6 }}>{(Object.keys(TIMES) as Time[]).map((k) => (
              <button key={k} onClick={() => setTime(k)} style={{ marginRight: 4, background: time === k ? '#d7b98a' : '#333', color: time === k ? '#111' : '#ddd', border: 0, borderRadius: 3, padding: '2px 6px' }}>
                {k === 'dusk' ? 'golden dusk' : k === 'twilight' ? 'blue twilight' : k === 'night' ? 'starry night' : 'lantern-evening'}
              </button>
            ))}{Object.keys(SHOTS).map((k) => (
              <button key={k} onClick={() => setShot(shot === k ? null : k)} style={{ marginRight: 4, background: shot === k ? '#9bc' : '#2a2a3a', color: '#ddd', border: 0, borderRadius: 3, padding: '2px 6px' }}>{k}</button>
            ))}</div>
            <div style={{ fontSize: 12, marginTop: 4, fontFamily: 'monospace' }}>{hud}</div>
          </div>
          <ReviewPanel review={review} setReview={setReview} signVariant={signVariant} setSignVariant={setSignVariant} angithi={angithi} setAngithi={setAngithi} />
        </>
      )}
    </div>
  );
}
