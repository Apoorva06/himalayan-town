// Preview of the pagoda temple on its own (not yet placed in the town), in a deodar clearing with the town's evening light.
//   npx vite --config tools/temple-preview/vite.config.ts      then open http://localhost:5211/
// ?shot=<name> fixes the camera on a review view (src/world/config/temple.ts SHOTS); &test=1 stills the lamp and the snow;
// &light=dusk|twilight|day; &avatar=1 shows people for scale. Keys: M walk / orbit; in walk mode WASD or arrows, drag to look.
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { Temple, templeView } from '../../src/world/buildings/temple/Temple';
import { COLLIDERS, heightAt, PLATFORM, SHOTS, STEPS, TOP_Y } from '../../src/world/config/temple';
import { DEODAR_PARTS, treePartMatrix, type Tree } from '../../src/world/vegetation/treeParts';
import { Mountains } from '../../src/world/terrain/Mountains';
import { Falling } from '../../src/world/weather/Falling';
import { Avatar } from '../../src/player/Avatar';

const LIGHTS = {
  dusk: { sun: '#ffb066', sunIntensity: 2.2, sunPos: [-14, 6, -9], sky: '#ffcf9e', ground: '#3a2f4a', hemi: 0.9, background: '#caa7a6' },
  twilight: { sun: '#8ea4ff', sunIntensity: 0.55, sunPos: [-14, 3, -12], sky: '#5b6fae', ground: '#1b1a2c', hemi: 0.75, background: '#2e3a68' },
  day: { sun: '#fff6e8', sunIntensity: 3.2, sunPos: [10, 18, 8], sky: '#cfe3ff', ground: '#6b6a5e', hemi: 1.1, background: '#a9c4e0' },
} as const;

const q = new URLSearchParams(location.search);
const SHOT = q.get('shot');
const LIGHT = (q.get('light') ?? 'town') as 'town' | keyof typeof LIGHTS;
const AVATARS = q.get('avatar') === '1';
const TEST = q.get('test') === '1';
if (TEST) templeView.animate = false;
if (SHOT) document.body.classList.add('clean');

/** A deodar clearing round the platform (placeholder trees, the town's own deodar), leaving the approach open. */
function Clearing() {
  const meshes = useMemo(() => {
    const rnd = (() => { let s = 11; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    const trees: Tree[] = [];
    for (let i = 0; i < 400 && trees.length < 70; i++) {
      const a = rnd() * Math.PI * 2, r = 15 + rnd() * 28;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 8 && Math.abs(x) < 9) continue;                       // the approach to the steps
      if (x > 8 && x < 16 && z > 0 && z < 18) continue;              // the ramp's foot
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) continue;
      if (Object.values(SHOTS).some((sh) => Math.hypot(sh.pos[0] - x, sh.pos[2] - z) < 6)) continue; // keep the review cameras clear
      trees.push({ x, z, s: 2.0 + rnd() * 1.1 });                    // deodars here are tall: 13–20 m
    }
    const m = new THREE.Matrix4();
    return DEODAR_PARTS.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry(), new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.95 }), trees.length);
      trees.forEach((t, i) => mesh.setMatrixAt(i, treePartMatrix(t, part.y, m)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      return mesh;
    });
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#f3f6fc" roughness={0.85} emissive="#3c4459" emissiveIntensity={0.75} />
      </mesh>
      {/* a trodden path to the steps */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, PLATFORM.maxZ + STEPS.tread * STEPS.count + 10]}>
        <planeGeometry args={[4.2, 20]} />
        <meshStandardMaterial color="#b9b0a4" roughness={0.95} />
      </mesh>
      {meshes.map((mesh, i) => <primitive key={i} object={mesh} />)}
    </group>
  );
}

/** The town's placeholder avatar (1.75 m adult): on the steps, at the door, on the veranda path, on the ramp. */
function ScaleAvatars() {
  const spots: [number, number, number][] = [[1.2, 12.2, Math.PI], [-0.6, 5.0, Math.PI], [4.4, -1.5, 0], [10.8, 7.0, 0]];
  const refs = useRef(spots.map(() => [{ current: null }, { current: null }] as unknown as [React.RefObject<THREE.Group>, React.RefObject<THREE.Group>]));
  return (
    <>
      {spots.map(([x, z, ry], i) => (
        <group key={i} position={[x, heightAt(x, z), z]} rotation={[0, ry, 0]}><Avatar legL={refs.current[i][0]} legR={refs.current[i][1]} /></group>
      ))}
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
    cam.position.set(...s.pos);
    cam.fov = s.fov ?? 50; cam.aspect = size.width / size.height; cam.near = 0.05; cam.updateProjectionMatrix();
    cam.lookAt(new THREE.Vector3(...s.look));
  }, [camera, name, size]);
  return null;
}

/** First-person walk with the temple's collision and ground heights (steps, platform, ramp). */
function Walk() {
  const { camera, gl } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const look = useRef({ yaw: 0, pitch: 0.08, drag: false, x: 0, y: 0 });
  const pos = useRef({ x: 0, z: 24 });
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
  const eye = useRef(1.6);
  useFrame((_, dt) => {
    const k = keys.current, l = look.current;
    const f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0), side = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0);
    const speed = (k.shift ? 3.5 : 1.6) * Math.min(dt, 0.1);
    const fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw);
    const blocked = (x: number, z: number) => COLLIDERS.some(([a, b, c, d]) => x > a - 0.3 && x < b + 0.3 && z > c - 0.3 && z < d + 0.3);
    const nx = pos.current.x + (fx * f - fz * side) * speed, nz = pos.current.z + (fz * f + fx * side) * speed;
    if (!blocked(nx, pos.current.z)) pos.current.x = nx;
    if (!blocked(pos.current.x, nz)) pos.current.z = nz;
    eye.current += (heightAt(pos.current.x, pos.current.z) + 1.6 - eye.current) * Math.min(1, dt * 10); // ease over the steps
    camera.position.set(pos.current.x, eye.current, pos.current.z);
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
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'm') setMode((m) => (m === 'orbit' ? 'walk' : 'orbit')); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <>
      <Canvas camera={{ position: [18, 6, 24], fov: 50, far: 900, near: 0.05 }} dpr={[1, 2]}>
        <Lights />
        {AVATARS && <ScaleAvatars />}
        <Clearing />
        <Temple />
        <Mountains />
        {!TEST && <Falling count={1500} color="#ffffff" size={0.12} speed={1.1} area={[-30, 30, -30, 30]} />}
        <Stats />
        {SHOT ? <ShotCamera name={SHOT} /> : mode === 'walk' ? <Walk /> : <OrbitControls target={[0, TOP_Y * 0.35, 0]} maxPolarAngle={Math.PI / 2 - 0.02} />}
      </Canvas>
      <div className="panel" style={{ top: 8, left: 8 }}>
        <b>Pagoda temple</b> · preview (not yet placed in the town) · {TOP_Y.toFixed(1)} m to the finial
        <div>
          <button onClick={() => setMode(mode === 'orbit' ? 'walk' : 'orbit')}>{mode === 'orbit' ? 'Walk (M)' : 'Orbit (M)'}</button>
          <button onClick={() => { location.search = AVATARS ? '' : '?avatar=1'; }}>{AVATARS ? 'Hide people' : 'Show people'}</button>
          {(['dusk', 'twilight', 'day'] as const).map((l) => <button key={l} onClick={() => { location.search = `?light=${l}`; }}>{l}</button>)}
        </div>
        <div>{Object.keys(SHOTS).map((s) => <button key={s} onClick={() => { location.search = `?shot=${s}&avatar=1`; }}>{s}</button>)}</div>
        {mode === 'walk' && <div>WASD / arrows to walk, Shift to hurry, drag to look</div>}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
