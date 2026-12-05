// The International café's new interior, "the travellers' sitting room", on its own (prototype, 4 Dec 2026).
//   npx vite --config tools/cafe-preview/vite.config.ts      then open http://localhost:5230/
// ?view=entrance|lounge|social|window|piano|counter fixes the camera on a review view (src/world/config/cafeSalon.ts);
// &clean=1 hides the panels (for screenshots); &test=1 stills the fire. Free look: drag to turn, scroll to move.
// The town's own evening light, sky, fog and ground are used, so the room looks as it will in the town.
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { SalonCafe, salonView } from '../../src/world/buildings/internationalCafe/salon/Salon';
import { local } from '../../src/world/buildings/internationalCafe/salon/build';
import { SALON_VIEWS } from '../../src/world/config/cafeSalon';
import { IC } from '../../src/world/config/internationalCafe';
import { Ground } from '../../src/world/terrain/Ground';
import { Mountains } from '../../src/world/terrain/Mountains';

const q = new URLSearchParams(location.search);
const START = (q.get('view') ?? 'entrance') as keyof typeof SALON_VIEWS;
if (q.get('test') === '1') salonView.animate = false;
if (q.get('clean') === '1') document.body.classList.add('clean');
const BUILD = (import.meta.env.VITE_BUILD_ID as string | undefined) ?? 'working tree (no build id)';
export const VENUE_VERSION = 'International café · sitting-room prototype r1';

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
        <SalonCafe />
        <Views view={view} free={free} />
        <Stats onStats={setStats} />
      </Canvas>
      <div className="panel" style={{ top: 8, left: 8 }}>
        <b>International café · the travellers' sitting room (prototype)</b><br />
        {Object.entries(SALON_VIEWS).map(([k, v]) => <button key={k} className={k === view ? 'on' : ''} onClick={() => setView(k as keyof typeof SALON_VIEWS)}>{v.label}</button>)}
        <button className={free ? 'on' : ''} onClick={() => setFree(!free)}>Free look</button>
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
