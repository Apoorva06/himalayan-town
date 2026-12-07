import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { HouseOfFortune } from '../world/buildings/houseOfFortune/HouseOfFortune';
import { blockedLocal, cameraPose, collideCamera, HOF, wallBoxes } from '../world/config/houseOfFortune';
const WALLS = wallBoxes();
import { Avatar } from '../player/Avatar';
import { input, useKeyboard } from '../player/input';
import { drawSignAtlas, loadSignFonts } from '../world/buildings/houseOfFortune/signs';
import { ATLAS as BOOK_ATLAS, drawSpineAtlas, loadBookFonts } from '../world/props/books/spines';
import { createTownMaterial, initLibraryTextures, setGlowForLight, libraryMaterialsReady } from '../materials';

/**
 * Developer-only preview of the House of Fortune (/?venue=fortune on the dev server; the production build drops it).
 * The venue stands at the origin with its front to +z (its own local frame). Walk with W/A/S/D or the arrows (Shift runs);
 * the camera switches to the venue's indoor camera under the roof. URL options:
 *   &time=dusk|evening|night   &q=high|low   &shot=<name> (fixed review camera)   &cut=on (roof off)   &stats=1
 */
const params = new URLSearchParams(window.location.search);
const TIME = (params.get('time') ?? 'dusk') as 'dusk' | 'evening' | 'night';
const QUALITY = params.get('q') === 'low' ? 'low' : 'high';
const SHOT = params.get('shot');
const CUT = params.get('cut') === 'on' ? 'on' : 'auto';

/** Review cameras (venue local frame): position, target, field of view. The brief §15 shots are 1-8. */
export const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; fov: number; time?: typeof TIME }> = {
  '1-street-approach': { pos: [9.5, 1.7, 13.5], look: [0, 1.9, 1.5], fov: 55 },
  '2-front-elevation': { pos: [0, 2.2, 14.5], look: [0, 2.3, 0], fov: 42 },
  '3-mithu': { pos: [-1.2, 1.45, 4.6], look: [-2.35, 1.0, 3.05], fov: 48 },
  '4-free-tarot': { pos: [1.4, 1.55, 4.5], look: [2.5, 0.85, 3.05], fov: 50 },
  '5-tarot-room': { pos: [-2.75, 1.65, 0.6], look: [-1.5, 0.75, -2.0], fov: 66 },
  '6-astrology-room': { pos: [0.55, 1.65, 0.6], look: [2.1, 0.95, -2.1], fov: 66 },
  '7-golden-dusk': { pos: [-11, 2.4, 12], look: [0, 2.2, 0], fov: 46, time: 'dusk' },
  '8-lantern-evening': { pos: [4.5, 1.7, 9.5], look: [-0.5, 1.7, 1.5], fov: 52, time: 'evening' },
  // the far version (round 3): beyond 28 m the shell, roof, signs and lantern glows replace the close version
  'far-35m': { pos: [8, 2.2, 34], look: [0, 2.4, 0], fov: 28, time: 'evening' },
  'close-27m': { pos: [6.2, 2.2, 26.3], look: [0, 2.4, 0], fov: 36, time: 'evening' },
  // close-ups at about 2 m (round 2)
  'c1-sign-10m': { pos: [0, 1.7, 13.75], look: [0, 3.0, 3.9], fov: 40, time: 'evening' },
  'c2-mithu-perch': { pos: [-0.6, 1.6, 5.0], look: [-1.9, 1.3, 3.15], fov: 45 },
  'c3-pillar-door': { pos: [1.8, 1.7, 5.4], look: [1.2, 1.7, 3.0], fov: 50, time: 'evening' },
  'c4-tarot-table': { pos: [-0.75, 1.5, 0.3], look: [-1.64, 0.7, -1.55], fov: 55 },
  'c5-astro-desk': { pos: [1.0, 1.55, -0.3], look: [1.75, 0.8, -2.0], fov: 55 },
  // sign close-ups (round 5): every plaque and sign, square on
  'p-plaque-tarot': { pos: [-2.3, 2.0, 3.0], look: [-2.3, 2.36, 1.39], fov: 30, time: 'evening' },
  'p-plaque-astro': { pos: [2.3, 2.0, 3.0], look: [2.3, 2.36, 1.39], fov: 30, time: 'evening' },
  'p-serving': { pos: [0, 1.75, 2.7], look: [0, 1.75, 1.29], fov: 30, time: 'evening' },
  'p-main': { pos: [0, 2.9, 8.5], look: [0, 3.5, 3.95], fov: 30, time: 'evening' },
  'p-blade': { pos: [3.82, 1.85, 5.6], look: [3.82, 1.97, 3.55], fov: 28, time: 'evening' },
  'p-blade-back': { pos: [3.82, 1.85, 1.6], look: [3.82, 1.97, 3.55], fov: 28, time: 'evening' },
  'p-mithu-sign': { pos: [-2.36, 1.3, 4.0], look: [-2.36, 1.27, 2.93], fov: 32, time: 'evening' },
  'p-card-sign': { pos: [2.62, 1.3, 4.0], look: [2.62, 1.14, 2.9], fov: 32, time: 'evening' },
  'c9-figurine': { pos: [2.25, 1.22, -2.4], look: [3.01, 1.06, -2.53], fov: 40 },
  // wayfinding (round 6): the veranda as a visitor sees it on arrival, and the view through each door
  'v-entrance': { pos: [0, 1.7, 5.8], look: [0, 1.6, 1.4], fov: 64 },
  'v-door-tarot': { pos: [-2.3, 1.65, 3.3], look: [-2.1, 1.15, -1.6], fov: 58 },
  'v-door-astro': { pos: [2.3, 1.65, 3.3], look: [2.1, 1.15, -1.6], fov: 58 },
  'c8-roof': { pos: [-5.5, 4.6, 7.5], look: [0, 3.6, 0.8], fov: 45 },
  'c7-mithu-sign': { pos: [-2.1, 1.45, 3.95], look: [-2.36, 1.2, 2.93], fov: 42, time: 'evening' },
  'c6-free-card': { pos: [2.0, 1.45, 4.6], look: [2.45, 0.8, 3.1], fov: 42 },
  'top': { pos: [0, 15, 9], look: [0, 0, 0], fov: 45 },
  'from-left': { pos: [-12, 1.7, 9], look: [0, 1.9, 1.5], fov: 50 },
};

const TIMES = {
  dusk: { sun: [-40, 9, 90] as const, sky: true, dir: { color: '#ffb066', intensity: 1.7 }, hemi: { sky: '#ffcf9e', ground: '#3a2f4a', intensity: 0.75 }, fog: '#caa7a6', glow: 'dusk' as const },
  evening: { sun: [-40, -3, 90] as const, sky: true, dir: { color: '#8aa0d8', intensity: 0.35 }, hemi: { sky: '#6a7ab0', ground: '#2a2235', intensity: 0.45 }, fog: '#4a5070', glow: 'twilight' as const },
  night: { sun: [0, -30, 0] as const, sky: false, dir: { color: '#9fb4e8', intensity: 0.22 }, hemi: { sky: '#2c3a66', ground: '#120f1a', intensity: 0.25 }, fog: '#121828', glow: 'night' as const },
};

export const stats = { fps: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0, ready: false };
(window as unknown as { __hof: typeof stats }).__hof = stats;

// in a review shot the walker stands aside as a 1.7 m scale figure
// used by tools/fortune/bake_signs.mjs: paints the sign atlas with the fonts loaded and returns it as a PNG data URL
(window as unknown as { __hofBakeSigns: () => Promise<string> }).__hofBakeSigns = async () => {
  await loadSignFonts();
  const c = document.createElement('canvas'); c.width = c.height = 2048; drawSignAtlas(c);
  return c.toDataURL('image/png');
};
// used by tools/books/bake_spines.mjs: the shared book spine atlas as a PNG data URL
(window as unknown as { __booksBake: () => Promise<string> }).__booksBake = async () => {
  await loadBookFonts();
  const c = document.createElement('canvas'); c.width = BOOK_ATLAS.width; c.height = BOOK_ATLAS.height; drawSpineAtlas(c);
  return c.toDataURL('image/png');
};
// walkthrough driver (tools/fortune/walkthrough.mjs): place the walker directly; the venue camera follows as in play
(window as unknown as { __hofDrive: (x: number, z: number, h: number) => void }).__hofDrive = (x, z, h) => { walker.x = x; walker.z = z; walker.heading = h; };
const walker = SHOT ? { x: 3.7, z: 5.3, heading: Math.PI * 1.2 } : { x: 0, z: 6.5, heading: Math.PI };

function Walker() {
  const body = useRef<THREE.Group>(null!), legL = useRef<THREE.Group>(null!), legR = useRef<THREE.Group>(null!);
  const walk = useRef(0);
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []), look = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => { if (SHOT) return; camera.position.set(0, 4, 13.5); }, [camera]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    walker.heading += Math.max(-1, Math.min(1, input.turn + input.joyTurn)) * 2.2 * dt;
    const fwd = Math.max(-1, Math.min(1, input.forward + input.joyForward)), speed = (input.run ? 4.5 : 2.4) * fwd;
    const nx = walker.x + Math.sin(walker.heading) * speed * dt, nz = walker.z + Math.cos(walker.heading) * speed * dt;
    const free = (x: number, z: number) => !blockedLocal(x, z) && Math.abs(x) < 25 && Math.abs(z) < 25;
    if (free(nx, nz)) { walker.x = nx; walker.z = nz; } else if (free(nx, walker.z)) walker.x = nx; else if (free(walker.x, nz)) walker.z = nz;
    body.current.position.set(walker.x, HOF.heights.floor, walker.z);
    body.current.rotation.y = walker.heading;
    walk.current += Math.abs(fwd) > 0.05 ? dt * 8 : 0;
    const swing = Math.abs(fwd) > 0.05 ? Math.sin(walk.current) * 0.5 : 0;
    legL.current.rotation.x = swing; legR.current.rotation.x = -swing;
    if (SHOT) return;
    const pose = cameraPose(walker.x, walker.z, walker.heading);
    camera.position.lerp(target.set(...pose.pos), 1 - Math.pow(0.002, dt));
    // the smoothed camera, too, never sits inside a wall: pull it in along the line to the walker (venue-local)
    camera.position.set(...collideCamera([walker.x, 1.5, walker.z], [camera.position.x, camera.position.y, camera.position.z]));
    camera.lookAt(look.set(...pose.look));
  });
  // the town avatar is 2.08 m to the top of its cap: scaled to a 1.7 m person for honest proportions
  return <group ref={body} scale={1.7 / 2.08}><Avatar legL={legL} legR={legR} /></group>;
}

function ShotCamera() {
  const { camera } = useThree();
  useEffect(() => {
    if (!SHOT || !SHOTS[SHOT]) return;
    const s = SHOTS[SHOT];
    camera.position.set(...s.pos);
    (camera as THREE.PerspectiveCamera).fov = s.fov;
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    camera.lookAt(...s.look);
  }, [camera]);
  return null;
}

/** Per-frame watch of everything that could flicker: roof/ceiling visibility, the close/far swap, the room light. */
export const watch = { frames: 0, roofToggles: 0, ceilingToggles: 0, swapToggles: 0, lightJumps: 0, cameraInWall: 0 };
(window as unknown as { __hofWatch: typeof watch }).__hofWatch = watch;
function Watch() {
  const { scene, camera } = useThree();
  const last = useRef({ roof: true, ceiling: true, close: true, light: new THREE.Vector3(), intensity: -1 });
  useFrame(() => {
    const roof = scene.getObjectByName('roof'), ceiling = scene.getObjectByName('ceiling'), close = scene.getObjectByName('close');
    const light = scene.getObjectByName('room-light') as THREE.PointLight | undefined;
    const l = last.current;
    watch.frames++;
    if (roof && roof.visible !== l.roof) { watch.roofToggles++; l.roof = roof.visible; }
    if (ceiling && ceiling.visible !== l.ceiling) { watch.ceilingToggles++; l.ceiling = ceiling.visible; }
    if (close && close.visible !== l.close) { watch.swapToggles++; l.close = close.visible; }
    if (light) {
      // a jump: the light moved while it was still (partly) lit
      if (!light.position.equals(l.light) && light.intensity > 0.05 && l.intensity > 0.05) watch.lightJumps++;
      l.light.copy(light.position); l.intensity = light.intensity;
    }
    if (blockedLocal(camera.position.x, camera.position.z, 0.02, WALLS) && camera.position.y < HOF.heights.wall) {
      // the camera centre inside a wall or furniture box below the wall top (a near-plane clip through geometry)
      const inOpening = HOF.doors.some((d) => camera.position.x > d.x0 && camera.position.x < d.x1 && camera.position.y < d.height);
      if (!inOpening) watch.cameraInWall++;
    }
  });
  return null;
}

function Stats() {
  const { gl } = useThree();
  const acc = useRef({ t: 0, n: 0 });
  useEffect(() => { libraryMaterialsReady().then(() => setTimeout(() => { stats.ready = true; }, 1500)); }, []);
  useFrame((_, dt) => {
    acc.current.t += dt; acc.current.n += 1;
    const info = gl.info;
    stats.calls = info.render.calls; stats.triangles = info.render.triangles;
    stats.geometries = info.memory.geometries; stats.textures = info.memory.textures; stats.programs = info.programs?.length ?? 0;
    if (acc.current.t > 1) { stats.fps = Math.round(acc.current.n / acc.current.t); acc.current = { t: 0, n: 0 }; }
  });
  return null;
}

/** Context only: snowy ground, a cobbled street 7.5 m in front (as at the naula), the naula's stone basin. */
function Surroundings() {
  const gl = useThree((s) => s.gl);
  useMemo(() => initLibraryTextures(gl), [gl]);
  const ground = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e9edf3', roughness: 0.95 }), []);
  const street = useMemo(() => createTownMaterial('stone-rock'), []);
  const stone = useMemo(() => createTownMaterial('stone-wall'), []);
  const streetGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(60, 4, 1, 1);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 4);
    return g;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} material={ground}><planeGeometry args={[120, 120]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 11.3]} geometry={streetGeo} material={street} />
      <mesh position={[5.5, 0.35, 6.5]} material={stone}><boxGeometry args={[1.6, 0.7, 1.2]} /></mesh>
      {[[-10, -6], [10, -4], [-11, 5], [11, 6]].map(([x, z], i) => (
        <mesh key={i} position={[x, 2.2, z]} material={stone}><boxGeometry args={[5, 4.4, 4.5]} /></mesh>
      ))}
    </group>
  );
}

function Lighting({ time }: { time: typeof TIME }) {
  const t = TIMES[time];
  useEffect(() => { setGlowForLight(t.glow); }, [t]);
  const scene = useThree((s) => s.scene);
  useEffect(() => { scene.background = t.sky ? null : new THREE.Color('#0b1020'); }, [scene, t]);
  return (
    <>
      {t.sky && <Sky sunPosition={t.sun as unknown as [number, number, number]} turbidity={8} rayleigh={time === 'dusk' ? 3 : 1.2} mieCoefficient={0.01} mieDirectionalG={0.9} />}
      <fog attach="fog" args={[t.fog, 40, 160]} />
      <hemisphereLight args={[t.hemi.sky, t.hemi.ground, t.hemi.intensity]} />
      <directionalLight position={[t.sun[0], Math.max(4, t.sun[1]), t.sun[2]]} intensity={t.dir.intensity} color={t.dir.color} />
    </>
  );
}

export default function FortunePreview() {
  useKeyboard();
  const time = (SHOT && SHOTS[SHOT]?.time) || TIME;
  const [hud, setHud] = useState('');
  useEffect(() => {
    const id = window.setInterval(() => setHud(`${stats.fps} fps · ${stats.calls} draw calls · ${(stats.triangles / 1000).toFixed(1)}k triangles · ${stats.textures} textures · ${QUALITY} · ${time}`), 500);
    return () => window.clearInterval(id);
  }, [time]);
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas dpr={QUALITY === 'low' ? 1 : [1, 2]} gl={{ antialias: QUALITY !== 'low', preserveDrawingBuffer: true }} camera={{ position: [0, 4, 13.5], fov: 55, far: 600, near: 0.05 }}>
        <Lighting time={time} />
        <Surroundings />
        <HouseOfFortune position={[0, 0, 0]} rotationY={0} cutaway={CUT} lights={QUALITY !== 'low'} animate={QUALITY !== 'low'} />
        <Walker />
        <ShotCamera />
        <Stats />
        <Watch />
      </Canvas>
      <div style={{ position: 'fixed', top: 12, left: 12, color: '#f3e9d8', fontFamily: 'Georgia, serif', textShadow: '0 1px 4px #000' }}>
        <div style={{ fontSize: 22 }}>The House of Fortune — Kismat Ka Pitara (dev preview)</div>
        <div style={{ fontSize: 13, opacity: 0.85 }}>W/S or ↑/↓ move · A/D or ←/→ turn · Shift run · &time=dusk|evening|night · &q=low · &shot=1-street-approach … 8-lantern-evening</div>
        {params.has('stats') || !SHOT ? <div style={{ fontSize: 13, marginTop: 4, fontFamily: 'monospace' }}>{hud}</div> : null}
      </div>
    </div>
  );
}
