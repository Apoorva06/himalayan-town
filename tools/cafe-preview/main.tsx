// The International café's new interior, "the travellers' sitting room", on its own (prototype, 4 Dec 2026).
//   npx vite --config tools/cafe-preview/vite.config.ts      then open http://localhost:5230/
// ?view=entrance|lounge|social|window|piano|counter fixes the camera on a review view (src/world/config/cafeSalon.ts);
// &clean=1 hides the panels (for screenshots); &test=1 stills the fire. Free look: drag to turn, scroll to move.
// Walk (the default without ?view): W A S D or the arrow keys walk at eye height, drag to look, Shift to walk faster.
// Preview only: no collision, and the town's own camera and movement are not used or changed.
// The town's own evening light, sky, fog and ground are used, so the room looks as it will in the town.
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { salonView } from '../../src/world/buildings/internationalCafe/salon/Salon';
// the town's own café component, which now draws the sitting room inside (so this page and the town cannot drift apart)
import { InternationalCafe } from '../../src/world/buildings/internationalCafe/InternationalCafe';
import { local } from '../../src/world/buildings/internationalCafe/salon/build';
import { SALON_VIEWS } from '../../src/world/config/cafeSalon';
import { IC } from '../../src/world/config/internationalCafe';
import { Ground } from '../../src/world/terrain/Ground';
import { Mountains } from '../../src/world/terrain/Mountains';

const q = new URLSearchParams(location.search);
const START = (q.get('view') ?? 'entrance') as keyof typeof SALON_VIEWS;
const WALK_START = !q.has('view');
if (q.get('test') === '1') salonView.animate = false;
if (q.get('clean') === '1') document.body.classList.add('clean');
const BUILD = (import.meta.env.VITE_BUILD_ID as string | undefined) ?? 'working tree (no build id)';
export const VENUE_VERSION = 'International café · sitting room r2 (town component)';

const world = (u: number, y: number, v: number) => { const p = local(u, v); return new THREE.Vector3(IC.centre.x + p.x, y, IC.centre.z + p.z); };

/** Puts the camera on a fixed view (or leaves it free for orbiting round that view's target). */
function Views({ view, free }: { view: keyof typeof SALON_VIEWS; free: boolean }) {
  const { camera } = useThree();
  const v = SALON_VIEWS[view];
  const target = useMemo(() => world(v.at[0], v.at[1], v.at[2]), [v]);
  useEffect(() => {
    camera.position.copy(world(v.eye[0], v.eye[1], v.eye[2]));
    (camera as THREE.PerspectiveCamera).fov = v.fov;
    (camera as THREE.PerspectiveCamera).near = 0.05;
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    camera.lookAt(target);
  }, [camera, v, target]);
  return free ? <OrbitControls target={target} enableDamping={false} /> : null;
}

/** Walking round the room at eye height (preview only): keys move, dragging turns the head. */
function Walk({ view }: { view: keyof typeof SALON_VIEWS }) {
  const { camera, gl } = useThree();
  const keys = useRef(new Set<string>());
  const look = useRef({ yaw: 0, pitch: 0 });
  useEffect(() => {
    const v = SALON_VIEWS[view];
    camera.position.copy(world(v.eye[0], 1.6, v.eye[2]));
    const d = world(v.at[0], v.at[1], v.at[2]).sub(camera.position);
    look.current = { yaw: Math.atan2(-d.x, -d.z), pitch: 0 };
  }, [camera, view]);
  useEffect(() => {
    const el = gl.domElement;
    let drag: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      // like a first-person game: drag right to turn right, drag up to look up
      look.current.yaw -= (e.clientX - drag.x) * 0.004;
      look.current.pitch = Math.max(-1.2, Math.min(1.2, look.current.pitch - (e.clientY - drag.y) * 0.004));
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => { drag = null; };
    const kd = (e: KeyboardEvent) => { keys.current.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
    };
  }, [gl]);
  useFrame((_, dt) => {
    const k = keys.current, has = (...n: string[]) => n.some((x) => k.has(x));
    const fwd = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
    const side = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
    const { yaw, pitch } = look.current;
    if (fwd || side) {
      const speed = (k.has('shift') ? 3 : 1.4) * Math.min(dt, 0.05) / Math.hypot(fwd, side);
      camera.position.x += (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) * speed;
      camera.position.z += (-Math.cos(yaw) * fwd - Math.sin(yaw) * side) * speed;
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  });
  return null;
}

/** Live cost of the frame (for the panel and the measuring script): draw calls, triangles, textures, programs, frame times. */
function Stats({ onStats }: { onStats: (s: Record<string, number>) => void }) {
  const { gl } = useThree();
  const times = useRef<number[]>([]);
  const last = useRef(0);
  useFrame(() => {
    const now = performance.now();
    if (last.current) times.current.push(now - last.current);
    last.current = now;
    if (times.current.length > 600) times.current.shift();
  });
  const { scene } = useThree();
  useEffect(() => {
    // triangles per object (instances counted), largest first: to find what is expensive
    (window as unknown as { __salonTris?: () => [string, number][] }).__salonTris = () => {
      const by = new Map<string, number>();
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        const tris = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * ((m as THREE.InstancedMesh).count ?? 1);
        const key = m.name || `${m.parent?.name || m.parent?.parent?.name || '?'}/${(m.material as THREE.Material).name || '?'}`;
        by.set(key, (by.get(key) ?? 0) + tris);
      });
      return [...by].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, Math.round(v)]);
    };
  }, [scene]);
  useEffect(() => {
    const read = () => {
      const t = [...times.current].sort((a, b) => a - b), n = t.length;
      const pct = (p: number) => (n ? t[Math.min(n - 1, Math.floor(n * p))] : 0);
      const s = { calls: gl.info.render.calls, triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? 0, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), worst: n ? t[n - 1] : 0, frames: n };
      (window as unknown as { __salonStats?: typeof s }).__salonStats = s;
      onStats(s);
    };
    const id = setInterval(read, 500);
    return () => clearInterval(id);
  }, [gl, onStats]);
  return null;
}

function App() {
  const [view, setView] = useState<keyof typeof SALON_VIEWS>(START in SALON_VIEWS ? START : 'entrance');
  const [free, setFree] = useState(false);
  const [walk, setWalk] = useState(WALK_START);
  const [stats, setStats] = useState<Record<string, number>>({});
  useEffect(() => { (window as unknown as { __setView?: (v: string) => void }).__setView = (v) => setView(v as keyof typeof SALON_VIEWS); }, []);
  return (
    <>
      <Canvas camera={{ fov: 62, near: 0.05, far: 900 }} gl={{ antialias: true }} dpr={[1, 1.5]}>
        <Sky sunPosition={[-120, 6, -60]} turbidity={9} rayleigh={3.5} mieCoefficient={0.01} mieDirectionalG={0.9} />
        <fog attach="fog" args={['#caa7a6', 60, 260]} />
        <hemisphereLight args={['#ffcf9e', '#3a2f4a', 0.75]} />
        <directionalLight position={[-60, 25, -30]} intensity={1.3} color="#ffb066" />
        <ambientLight intensity={0.15} />
        <Ground />
        <Mountains />
        <InternationalCafe />
        {walk ? <Walk view={view} /> : <Views view={view} free={free} />}
        <Stats onStats={setStats} />
      </Canvas>
      <div className="panel" style={{ top: 8, left: 8 }}>
        <b>International café · the travellers' sitting room (prototype)</b><br />
        {Object.entries(SALON_VIEWS).map(([k, v]) => <button key={k} className={k === view ? 'on' : ''} onClick={() => { setWalk(false); setView(k as keyof typeof SALON_VIEWS); }}>{v.label}</button>)}
        <button className={free && !walk ? 'on' : ''} onClick={() => { setWalk(false); setFree(!free); }}>Free look</button>
        <button className={walk ? 'on' : ''} onClick={() => setWalk(!walk)}>Walk</button>
        {walk && <div style={{ marginTop: 4 }}>W A S D or arrow keys to walk · drag to look · Shift to go faster</div>}
      </div>
      <div className="panel" style={{ top: 8, right: 8, font: '11px ui-monospace, monospace', lineHeight: 1.5 }}>
        draw calls {stats.calls} · triangles {Math.round((stats.triangles ?? 0) / 1000)}k<br />
        textures {stats.textures} · geometries {stats.geometries} · programs {stats.programs}<br />
        frame p50 {stats.p50?.toFixed(1)} · p95 {stats.p95?.toFixed(1)} · worst {stats.worst?.toFixed(0)} ms
      </div>
      <div className="badge">{VENUE_VERSION} · {BUILD} · {import.meta.env.DEV ? 'dev server' : 'production build'}</div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
