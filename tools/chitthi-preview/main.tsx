// Preview of The Letter House — Chitthi Ghar on its layout-D site, with the town's evening light.
//   npx vite --config tools/chitthi-preview/vite.config.ts      then open http://localhost:5198/
// ?shot=<name> fixes the camera on one of the review views (src/world/config/chitthiGhar.ts SHOTS); &test=1 stills the
// fire and the snow so screenshots repeat. Keys: C cut-away, W walk / orbit; in walk mode WASD or arrows, drag to look.
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { ChitthiGhar } from '../../src/world/buildings/chitthiGhar/ChitthiGhar';
import { chitthiView } from '../../src/world/buildings/chitthiGhar/view';
import { COLLIDERS, ROT_Y, SHOTS, TREE, toLocal, toWorld } from '../../src/world/config/chitthiGhar';
import { Mountains } from '../../src/world/terrain/Mountains';
import { ChristmasTree } from '../../src/world/landmarks/ChristmasTree';
import { Falling } from '../../src/world/weather/Falling';
import { Avatar } from '../../src/player/Avatar';
import FINAL from '../../docs/layout/final_layout.json';
import { HX } from '../../src/world/config/chitthiGhar';

// Light: 'town' is the app's present lighting; 'dusk' and 'twilight' are the planned winter-evening presets of the
// Material Playground (src/playground/Playground.tsx, LIGHTS), copied here so the town code stays untouched.
const LIGHTS = {
  dusk: { sun: '#ffb066', sunIntensity: 2.2, sunPos: [-14, 6, -9], sky: '#ffcf9e', ground: '#3a2f4a', hemi: 0.9, background: '#caa7a6' },
  twilight: { sun: '#8ea4ff', sunIntensity: 0.55, sunPos: [-14, 3, -12], sky: '#5b6fae', ground: '#1b1a2c', hemi: 0.75, background: '#2e3a68' },
  day: { sun: '#fff6e8', sunIntensity: 3.2, sunPos: [10, 18, 8], sky: '#cfe3ff', ground: '#6b6a5e', hemi: 1.1, background: '#a9c4e0' },
} as const;


const q = new URLSearchParams(location.search);
const SHOT = q.get('shot');
const LIGHT = (q.get('light') ?? 'town') as 'town' | keyof typeof LIGHTS;
const AVATARS = q.get('avatar') === '1' || /^(scale|walk)/.test(SHOT ?? '');
const TEST = q.get('test') === '1';
const NOHOUSE = q.get('nohouse') === '1';   // stats: the placeholder surroundings alone
const NOENV = q.get('noenv') === '1';       // stats: the house alone
if (TEST) chitthiView.animate = false;
if (q.get('cutaway') === '1' || SHOT === 'cutaway') chitthiView.cutaway = true;
if (SHOT) document.body.classList.add('clean');

const world = (p: [number, number, number]): [number, number, number] => { const w = toWorld(p[0], p[2]); return [w.x, p[1], w.z]; };

/** Flat stand-ins for the square (layout D) and the end of the artisan street, so the house has its setting. */
/** Flat stand-ins from the approved final layout: the square, the artisan street and the welcome garden (placeholders only). */
function Setting() {
  const { square, street, garden } = useMemo(() => {
    const sq = new THREE.Shape((FINAL.square.outline as number[][]).map(([x, z]) => new THREE.Vector2(x, -z)));
    const path = (FINAL.paths as { name?: string; points?: number[][] }[]).find((p) => p.name === 'Artisan street')!.points!;
    const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0.02, z)));
    const g = (FINAL.areas as { name: string; centre: number[]; rx: number; rz: number }[]).find((a) => a.name === 'Welcome garden')!;
    return {
      square: new THREE.ShapeGeometry(sq, 4).rotateX(-Math.PI / 2),
      street: new THREE.TubeGeometry(curve, 160, 2, 6).scale(1, 0.01, 1),
      garden: { geo: new THREE.CircleGeometry(1, 40).scale(g.rx, g.rz, 1).rotateX(-Math.PI / 2), x: g.centre[0], z: g.centre[1] },
    };
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#f3f6fc" roughness={0.85} emissive="#3c4459" emissiveIntensity={0.75} />
      </mesh>
      <mesh geometry={square} position={[0, 0.005, 0]}><meshStandardMaterial color="#b9b0a4" roughness={0.95} /></mesh>
      <mesh geometry={street}><meshStandardMaterial color="#b4aa9c" roughness={0.95} /></mesh>
      <mesh geometry={garden.geo} position={[garden.x, 0.008, garden.z]}><meshStandardMaterial color="#c9d6c0" roughness={1} /></mesh>
      <ChristmasTree position={[TREE.x, 0, TREE.z]} />
    </group>
  );
}

/** The town's own placeholder avatar (1.75 m adult) for checking scale: at the door, by the desk, in the writing corner. */
function ScaleAvatars() {
  const refs = [useRef<THREE.Group>(null!), useRef<THREE.Group>(null!), useRef<THREE.Group>(null!), useRef<THREE.Group>(null!), useRef<THREE.Group>(null!), useRef<THREE.Group>(null!), useRef<THREE.Group>(null!), useRef<THREE.Group>(null!)];
  const spots: [number, number, number][] = [[-HX - 0.7, 0.2, -Math.PI / 2], [-3.3, 0.1, -Math.PI / 2], [-0.2, 1.05, 0.3], [-1.6, -0.75, 2.6]];
  return (
    <>
      {spots.map(([x, z, ry], i) => {
        const w = toWorld(x, z);
        return <group key={i} position={[w.x, 0, w.z]} rotation={[0, ROT_Y + ry, 0]}><Avatar legL={refs[i * 2]} legR={refs[i * 2 + 1]} /></group>;
      })}
    </>
  );
}

function Lights() {
  const { scene } = useThree();
  const l = LIGHT === 'town' ? null : LIGHTS[LIGHT];
  useEffect(() => { if (l) scene.background = new THREE.Color(l.background); }, [scene, l]);
  if (!l) return (
    <>
      <Sky sunPosition={[-120, 6, -60]} turbidity={9} rayleigh={3.5} mieCoefficient={0.01} mieDirectionalG={0.9} />
      <fog attach="fog" args={['#caa7a6', 60, 260]} />
      <hemisphereLight args={['#ffcf9e', '#3a2f4a', 0.75]} />
      <directionalLight position={[-60, 25, -30]} intensity={1.3} color="#ffb066" />
      <ambientLight intensity={0.15} />
    </>
  );
  return (
    <>
      <fog attach="fog" args={[l.background, 60, 260]} />
      <hemisphereLight args={[l.sky, l.ground, l.hemi]} />
      <directionalLight position={[l.sunPos[0] * 5, l.sunPos[1] * 5, l.sunPos[2] * 5]} intensity={l.sunIntensity} color={l.sun} />
    </>
  );
}

function ShotCamera({ name }: { name: string }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const s = SHOTS[name];
    if (!s) return;
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(...world(s.pos));
    cam.fov = s.fov ?? 50; cam.aspect = size.width / size.height; cam.near = 0.05; cam.updateProjectionMatrix();
    cam.lookAt(new THREE.Vector3(...world(s.look)));
  }, [camera, name, size]);
  return null;
}

/** First-person walk with the house's collision (a 0.3 m circle against the local-frame boxes). */
function Walk() {
  const { camera, gl } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const look = useRef({ yaw: ROT_Y - Math.PI / 2, pitch: -0.05, drag: false, x: 0, y: 0 });
  const pos = useRef(toWorld(-9, 0));
  useEffect(() => {
    const down = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = true; };
    const up = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = false; };
    const el = gl.domElement;
    const pd = (e: PointerEvent) => { look.current.drag = true; look.current.x = e.clientX; look.current.y = e.clientY; };
    const pu = () => { look.current.drag = false; };
    const pm = (e: PointerEvent) => {
      if (!look.current.drag) return;
      look.current.yaw -= (e.clientX - look.current.x) * 0.004; look.current.pitch = Math.max(-1.2, Math.min(1.2, look.current.pitch - (e.clientY - look.current.y) * 0.004));
      look.current.x = e.clientX; look.current.y = e.clientY;
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    el.addEventListener('pointerdown', pd); window.addEventListener('pointerup', pu); window.addEventListener('pointermove', pm);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointerup', pu); window.removeEventListener('pointermove', pm); };
  }, [gl]);
  // one movement step with collision (a 0.3 m circle against the house's boxes); also used by walk_check.mjs
  const move = (f: number, side: number, seconds: number, run = false) => {
    const l = look.current;
    for (let t = 0; t < seconds; t += 0.05) {
      const speed = (run ? 3.5 : 1.6) * Math.min(0.05, seconds - t);
      const fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw);
      const nx = pos.current.x + (fx * f - fz * side) * speed, nz = pos.current.z + (fz * f + fx * side) * speed;
      const blocked = (x: number, z: number) => { const p = toLocal(x, z); return COLLIDERS.some(([a, b2, c, d]) => p.x > a - 0.3 && p.x < b2 + 0.3 && p.z > c - 0.3 && p.z < d + 0.3); };
      if (!blocked(nx, pos.current.z)) pos.current.x = nx;
      if (!blocked(pos.current.x, nz)) pos.current.z = nz;
    }
  };
  // test hooks: walk, face a direction in the house's own frame, and jump back to the start
  const face = (dx: number, dz: number) => { const o = toWorld(0, 0), w = toWorld(dx, dz); look.current.yaw = Math.atan2(-(w.x - o.x), -(w.z - o.z)); };
  const reset = () => { pos.current = toWorld(-9, 0); face(1, 0); };
  Object.assign(window as object, { __walk: move, __face: face, __reset: reset, __pos: () => toLocal(pos.current.x, pos.current.z) });
  useFrame((_, dt) => {
    const k = keys.current, l = look.current;
    const f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0), side = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0);
    if (f || side) move(f, side, Math.min(dt, 0.25), !!k.shift);
    camera.position.set(pos.current.x, 1.6, pos.current.z);
    camera.rotation.set(l.pitch, l.yaw, 0, 'YXZ');
  });
  return null;
}

function Stats() {
  const { gl, scene, camera } = useThree();
  Object.assign(window as object, { __scene: scene, __camera: camera, __gl: gl });
  useFrame(() => { (window as unknown as { __stats: unknown }).__stats = { calls: gl.info.render.calls, triangles: gl.info.render.triangles, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries }; });
  return null;
}

function App() {
  const [mode, setMode] = useState<'orbit' | 'walk'>(q.get('walk') === '1' ? 'walk' : 'orbit');
  const [cut, setCut] = useState(chitthiView.cutaway);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'c') { chitthiView.cutaway = !chitthiView.cutaway; setCut(chitthiView.cutaway); }
      if (e.key === 'm') setMode((m) => (m === 'orbit' ? 'walk' : 'orbit'));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const target = world([0, 1.2, 0]);
  return (
    <>
      <Canvas camera={{ position: world([-16, 8, -12]), fov: 50, far: 900, near: 0.05 }} dpr={[1, 2]}>
        <Lights />
        {AVATARS && <ScaleAvatars />}
        {!NOENV && <Setting />}
        {!NOHOUSE && <ChitthiGhar y={0} streetY={0} />}
        {!NOENV && <Mountains />}
        {!TEST && !NOENV && <Falling count={1500} color="#ffffff" size={0.12} speed={1.1} area={[-40, 20, -30, 25]} />}
        <Stats />
        {SHOT ? <ShotCamera name={SHOT} /> : mode === 'walk' ? <Walk /> : <OrbitControls target={target} maxPolarAngle={Math.PI / 2 - 0.02} />}
      </Canvas>
      <div className="panel" style={{ top: 8, left: 8 }}>
        <b>The Letter House — Chitthi Ghar</b> · preview on the layout-D site
        <div>
          <button onClick={() => setMode(mode === 'orbit' ? 'walk' : 'orbit')}>{mode === 'orbit' ? 'Walk (M)' : 'Orbit (M)'}</button>
          <button onClick={() => { chitthiView.cutaway = !cut; setCut(!cut); }}>{cut ? 'Roof on (C)' : 'Cut-away (C)'}</button>
          {Object.keys(SHOTS).map((s) => <button key={s} onClick={() => { location.search = `?shot=${s}`; }}>{s}</button>)}
        </div>
        {mode === 'walk' && <div>WASD / arrows to walk, Shift to hurry, drag to look</div>}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
