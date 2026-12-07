import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { Avatar } from '../player/Avatar';
import { input, useKeyboard } from '../player/input';
import { createTownMaterial, initLibraryTextures, libraryMaterialsReady, setGlowForLight } from '../materials';
import { Shop } from '../world/buildings/shops/Shop';
import { setShopLight, shopAtlasInfo } from '../world/buildings/shops/materials';
import { buildShop } from '../world/buildings/shops/build';
import { triangles } from '../world/buildings/shops/kit';
import { instTriangles, peekGoodsBatch } from '../world/buildings/shops/goodsBatch';
import { bakeAtlasPNG } from '../world/buildings/shops/signs';
import { SHOPS, SHOP_STATES, blockedWorld, pullCamera, shopLightSource, toWorld, type Placement, type ShopState } from '../world/config/shops';
import { LightDirector } from '../world/town/lightDirector';

/**
 * Developer-only preview of the six entrance shops (/?venue=shops on the dev server; the production build drops it).
 * The shops stand along a gently curving test street, three on each side, staggered. Walk with W/A/S/D or the arrows.
 * URL: &time=dusk|twilight|night|evening   &q=high|low   &state=open|opening_soon|link_out (all shops)   &shot=<name>
 */
const params = new URLSearchParams(window.location.search);
type Time = 'dusk' | 'twilight' | 'night' | 'evening';
const TIME = (params.get('time') ?? 'twilight') as Time;
const QUALITY = params.get('q') === 'low' ? 'low' : 'high';
const SHOT = params.get('shot');
const ALL_STATE = params.get('state') as ShopState | null;

/* ---------- the test street: an arc of radius 70 m; shops at arc length s, on side -1 (left) or +1 (right) ---------- */
const R = 70, HALF = 3.6;
const SLOTS: { id: string; s: number; side: -1 | 1 }[] = [
  { id: 'pashmina', s: 0, side: -1 }, { id: 'kashmiri-crafts', s: 4, side: 1 }, { id: 'kahwa', s: 5.6, side: -1 },
  { id: 'woollens', s: 9.8, side: 1 }, { id: 'everlasting-garden', s: 11.0, side: -1 }, { id: 'popup', s: 15.2, side: 1 },
];
/** Street centreline point and heading at arc length s (pure). */
export function streetAt(s: number): { x: number; z: number; dir: number } {
  const a = s / R;
  return { x: R * Math.sin(a), z: R * (1 - Math.cos(a)), dir: a };
}
/** A shop's placement: its front faces the street centreline. */
export function placementFor(id: string, s: number, side: -1 | 1): Placement {
  const p = streetAt(s), shop = SHOPS.find((x) => x.id === id)!;
  const back = HALF + 2.0 + shop.footprint.depth / 2;   // the counter face is 2 m from the street edge (a snowy apron)
  const nx = -Math.sin(p.dir) * side, nz = Math.cos(p.dir) * side;   // left normal for side -1... sign handled by side
  const x = p.x - nx * back, z = p.z - nz * back;
  // the shop's local +z must point from the shop to the street: rotY such that (sin r, cos r) = (nx, nz)
  return { x, z, rotY: Math.atan2(nx, nz) };
}
const PLACEMENTS = SLOTS.map((sl) => ({ ...sl, at: placementFor(sl.id, sl.s, sl.side) }));

const TIMES: Record<Time, { sun: [number, number, number]; sky: boolean; dir: [string, number]; hemi: [string, string, number]; fog: [string, number, number]; glow: 'dusk' | 'twilight' | 'night'; bg?: string }> = {
  dusk: { sun: [-60, 7, -40], sky: true, dir: ['#ffc08a', 0.9], hemi: ['#c4c8dc', '#4a4258', 0.85], fog: ['#b9b2c2', 25, 140], glow: 'dusk' },
  twilight: { sun: [-60, -2, -40], sky: false, dir: ['#9fb0e0', 0.5], hemi: ['#8a9ccc', '#40384f', 0.95], fog: ['#6d7896', 18, 110], glow: 'twilight', bg: 'twilight' },
  evening: { sun: [-60, -4, -40], sky: false, dir: ['#8fa2d8', 0.4], hemi: ['#7586ba', '#352e44', 0.8], fog: ['#56607f', 16, 100], glow: 'twilight', bg: 'evening' },
  night: { sun: [0, -30, 0], sky: false, dir: ['#9fb4e8', 0.25], hemi: ['#3c4a7a', '#151220', 0.45], fog: ['#1c2338', 14, 90], glow: 'night', bg: 'night' },
};

/* ---------- review: per-shop state, Approve / Replace / Reject ---------- */
type Verdict = 'approve' | 'replace' | 'reject' | '';
interface Review { state: ShopState; verdict: Verdict; note: string }
const KEY = 'shops-review-v1';
function loadReview(): Record<string, Review> {
  let saved: Record<string, Review> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* private window: defaults */ }
  return Object.fromEntries(SHOPS.map((s) => [s.id, { state: ALL_STATE ?? saved[s.id]?.state ?? s.state, verdict: saved[s.id]?.verdict ?? '', note: saved[s.id]?.note ?? '' }]));
}
async function saveReview(r: Record<string, Review>): Promise<string> {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* ignore */ }
  try {
    const res = await fetch('/__shops/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ savedAt: new Date().toISOString(), shops: r }) });
    return res.ok ? 'saved to docs/shops/review.json' : `saved locally (server: ${res.status})`;
  } catch { return 'saved locally'; }
}

/* ---------- stats and hooks for the tools ---------- */
export const stats = { fps: 0, calls: 0, triangles: 0, textures: 0, programs: 0, pointLights: 0, ready: false, atlas: 'pending', goods: { kinds: 0, calls: 0, instances: 0 } };
const W = window as unknown as Record<string, unknown>;
W.__shops = stats;
W.__shopsBake = bakeAtlasPNG;
/** Triangle counts per shop and state (close = shell + interior + snow + goods; far = far + farSnow). */
W.__shopsBudget = () => SHOPS.flatMap((s) => SHOP_STATES.map((st) => {
  const b = buildShop(s.id, st);
  const close = new Map([...b.parts].filter(([g]) => g !== 'far' && g !== 'farSnow'));
  const far = new Map([...b.parts].filter(([g]) => g === 'far' || g === 'farSnow'));
  return { id: s.id, state: st, close: Math.round(triangles(close) + instTriangles(b.goods)), far: Math.round(triangles(far)) };
}));

const walker = { x: 0, z: 0, heading: 0 };
{ const p = streetAt(-3); walker.x = p.x; walker.z = p.z; walker.heading = Math.PI / 2 - p.dir; }

function shotCamera(name: string): { pos: [number, number, number]; look: [number, number, number]; fov: number } | null {
  const street = (s: number, side: number, h: number) => { const p = streetAt(s); return [p.x - Math.sin(p.dir) * side, h, p.z + Math.cos(p.dir) * side] as [number, number, number]; };
  const wm = name.match(/^walk([fb])-(\d+)$/);
  if (wm) { const k = Number(wm[2]), s = wm[1] === 'f' ? -14 + k * 6.5 : 38 - k * 6.5, d = wm[1] === 'f' ? 6 : -6; return { pos: street(s, 0.3, 1.65), look: street(s + d, 0, 1.9), fov: 60 }; }
  if (name === 'arrival') return { pos: street(-16, 0.3, 1.65), look: street(34, 0, 5), fov: 55 };
  if (name === 'street') return { pos: street(-9, 0.6, 1.65), look: street(9, -0.4, 2.3), fov: 50 };
  if (name === 'street-back') return { pos: street(24, -0.5, 1.65), look: street(6, 0.3, 2.3), fov: 50 };
  if (name === 'aerial') return { pos: street(-6, 9, 14), look: street(8, 0, 0), fov: 50 };
  const m = name.match(/^(front|window|sign|far|side|approach|loft|table|counter|door|flowers|vase)-(.+)$/);
  if (!m) return null;
  const pl = PLACEMENTS.find((p) => p.id === m[2]);
  if (!pl) return null;
  const at = pl.at, w = (x: number, y: number, z: number) => { const p = toWorld(x, z, at); return [p.x, y, p.z] as [number, number, number]; };
  if (m[1] === 'approach') return { pos: w(-9, 1.65, 11), look: w(0, 2.4, 1.2), fov: 48 };
  if (m[1] === 'loft') return { pos: w(0.3, 3.2, 4.6), look: w(0, 4.2, 1.6), fov: 45 };
  if (m[1] === 'door') { const sh = SHOPS.find((x) => x.id === m[2])!, dx = sh.style.door * (sh.footprint.width / 2 - 0.36 - 0.39); return { pos: w(dx * 0.6, 1.55, 3.6), look: w(dx, 1.35, 1.7), fov: 48 }; }
  if (m[1] === 'vase') { const sh = SHOPS.find((x) => x.id === m[2])!; const vx = (sh.style.door > 0 ? -0.39 : 0.39) + 0.25; return { pos: w(vx + 0.15, 1.45, 2.85), look: w(vx, 1.15, 1.36), fov: 35 }; }
  if (m[1] === 'flowers') return { pos: w(0.6, 1.25, 2.3), look: w(-0.2, 1.15, 1.45), fov: 40 };
  if (m[1] === 'counter') return { pos: w(0.15, 1.5, 2.45), look: w(0, 1.1, -1.3), fov: 62 };
  if (m[1] === 'table') return { pos: w(0.2, 1.55, 2.75), look: w(0, 0.95, 1.5), fov: 50 };
  if (m[1] === 'front') return { pos: w(0, 1.65, 8.5), look: w(0, 2.3, 0.8), fov: 45 };
  if (m[1] === 'window') return { pos: w(0.4, 1.6, 3.6), look: w(0, 1.35, 0.6), fov: 50 };
  if (m[1] === 'sign') return { pos: w(0.9, 1.9, 4.2), look: w(0, 2.95, 1.9), fov: 40 };
  if (m[1] === 'side') { const bx = SHOPS.find((s) => s.id === m[2])!.anchors.blade[0]; return { pos: w(bx + Math.sign(bx) * 6, 1.7, 3.4), look: w(bx, 2.6, 2.5), fov: 40 }; }
  return { pos: w(0, 2.0, 34), look: w(0, 2.6, 0), fov: 30 };
}

function Walker() {
  const body = useRef<THREE.Group>(null!), legL = useRef<THREE.Group>(null!), legR = useRef<THREE.Group>(null!);
  const walk = useRef(0);
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []), look = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    walker.heading += Math.max(-1, Math.min(1, input.turn + input.joyTurn)) * 2.0 * dt;
    const fwd = Math.max(-1, Math.min(1, input.forward + input.joyForward)), speed = (input.run ? 4.5 : 2.2) * fwd;
    const nx = walker.x + Math.sin(walker.heading) * speed * dt, nz = walker.z + Math.cos(walker.heading) * speed * dt;
    const free = (x: number, z: number) => !PLACEMENTS.some((p) => blockedWorld(p.id, x, z, p.at, 0.35, review[p.id]?.state));
    if (free(nx, nz)) { walker.x = nx; walker.z = nz; } else if (free(nx, walker.z)) walker.x = nx; else if (free(walker.x, nz)) walker.z = nz;
    body.current.position.set(walker.x, 0, walker.z);
    body.current.rotation.y = walker.heading;
    walk.current += Math.abs(fwd) > 0.05 ? dt * 8 : 0;
    const swing = Math.abs(fwd) > 0.05 ? Math.sin(walk.current) * 0.5 : 0;
    legL.current.rotation.x = swing; legR.current.rotation.x = -swing;
    if (SHOT) return;
    target.set(walker.x - Math.sin(walker.heading) * 4.2, 2.3, walker.z - Math.cos(walker.heading) * 4.2);
    camera.position.lerp(target, 1 - Math.pow(0.004, dt));
    // never inside a shop or under its hood / awning / lantern: pull in along the line to the walker's head
    camera.position.set(...pullCamera([walker.x, 1.7, walker.z], [camera.position.x, camera.position.y, camera.position.z], PLACEMENTS));
    camera.lookAt(look.set(walker.x + Math.sin(walker.heading) * 2, 1.6, walker.z + Math.cos(walker.heading) * 2));
  });
  return <group ref={body} scale={1.7 / 2.08}><Avatar legL={legL} legR={legR} /></group>;
}
let review: Record<string, Review> = loadReview();

function ShotCam() {
  const { camera } = useThree();
  useEffect(() => {
    const s = SHOT && (STONE_TEST ? stoneShot(SHOT) : shotCamera(SHOT));
    if (!s) return;
    camera.position.set(...s.pos);
    (camera as THREE.PerspectiveCamera).fov = s.fov;
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    camera.lookAt(...s.look);
  }, [camera]);
  return null;
}

/** Stand-in for the square's Christmas tree (16.6 m with its topper) down the street, for the sightline check. */
function ChristmasTree() {
  const p = streetAt(40);
  return (
    <group position={[p.x, 0, p.z]}>
      {[0, 1, 2, 3, 4].map((j) => <mesh key={j} position={[0, 3 + j * 2.6, 0]}><coneGeometry args={[4.2 - j * 0.8, 4.6, 12]} /><meshStandardMaterial color="#2f4a36" emissive="#ffcf8a" emissiveIntensity={0.12} roughness={1} /></mesh>)}
      <mesh position={[0, 16.2, 0]}><sphereGeometry args={[0.4, 12, 8]} /><meshBasicMaterial color="#ffe6b0" /></mesh>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[9, 24]} /><meshBasicMaterial color="#ffd8a0" transparent opacity={0.25} /></mesh>
    </group>
  );
}

/** Snowy ground, the cobbled street ribbon along the arc, a few deodar-dark backdrops and falling snow. */
function Surroundings({ time }: { time: Time }) {
  const gl = useThree((s) => s.gl);
  useMemo(() => initLibraryTextures(gl), [gl]);
  const ground = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f2f5fa', roughness: 0.9 }), []);
  const flakeMap = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }, []);
  const street = useMemo(() => createTownMaterial('stone-rock', { venue: 'shops', local: 'street' }), []);
  const ribbon = useMemo(() => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const s = -14 + (i / n) * 44, p = streetAt(s), nx = -Math.sin(p.dir), nz = Math.cos(p.dir);
      for (const side of [-1, 1]) { pos.push(p.x + nx * side * HALF, 0.01, p.z + nz * side * HALF); uv.push(side * HALF, s); }
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }, []);
  const flakes = useRef<THREE.Points>(null);
  const flakeGeo = useMemo(() => {
    const n = QUALITY === 'low' ? 800 : 2200, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - 0.5) * 50; a[i * 3 + 1] = Math.random() * 14; a[i * 3 + 2] = (Math.random() - 0.5) * 50; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); return g;
  }, []);
  useFrame(({ camera }, dt) => {
    const p = flakes.current;
    if (!p) return;
    p.position.set(camera.position.x, 0, camera.position.z);
    const a = flakeGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * 0.8; if (y < 0) y += 14; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(y + i) * dt * 0.08); }
    a.needsUpdate = true;
  });
  const backdrops = useMemo(() => PLACEMENTS.flatMap((p, i) => [toWorld(-1.5 + (i % 2), -8.5, p.at), toWorld(2.5, -11, p.at)]), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[10, -0.005, 4]} material={ground}><planeGeometry args={[160, 160]} /></mesh>
      <mesh geometry={ribbon} material={street} />
      <ChristmasTree />
      {backdrops.map((b, i) => <group key={i} position={[b.x, 0, b.z]} scale={0.8 + (i % 3) * 0.15}>{[0, 1, 2, 3].map((j) => <mesh key={j} position={[0, 2 + j * 1.9, 0]}><coneGeometry args={[2.6 - j * 0.55, 3.2, 9]} /><meshStandardMaterial color={j % 2 ? '#3f5c48' : '#36503f'} roughness={1} /></mesh>)}</group>)}
      <points ref={flakes} geometry={flakeGeo}><pointsMaterial color={time === 'dusk' ? '#ffffff' : '#dfe6f4'} size={0.06} map={flakeMap} transparent opacity={0.85} depthWrite={false} /></points>
    </group>
  );
}

/** The town's 5-light pool, fed with the six shops' declared sources (as V04 will). Fixed light count. */
function LightPool({ states }: { states: Record<string, ShopState> }) {
  const director = useMemo(() => new LightDirector(), []);
  const scene = useThree((s) => s.scene);
  useEffect(() => { director.pool.forEach((l) => scene.add(l)); return () => director.pool.forEach((l) => scene.remove(l)); }, [director, scene]);
  useEffect(() => {
    director.setVirtual('shops', PLACEMENTS.map((p) => {
      const s = shopLightSource(p.id, p.at, 0, states[p.id]);
      return { x: s.x, y: s.y, z: s.z, color: new THREE.Color(s.color), intensity: QUALITY === 'low' ? 0 : s.intensity, distance: s.distance, decay: s.decay };
    }));
  }, [director, states]);
  useFrame(({ camera }, dt) => director.update(camera, dt));
  return null;
}

/** Blue-hour sky: a vertical gradient (deep blue overhead, misty rose-grey at the horizon). */
const SKIES: Record<string, [string, string, string]> = { twilight: ['#26365e', '#5a6a94', '#c9a3a6'], evening: ['#1a2547', '#43507c', '#a07f8c'], night: ['#070b18', '#18203a', '#3a3a52'] };
function skyGradient(name: string): THREE.Texture {
  const [top, mid, low] = SKIES[name];
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!, grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top); grad.addColorStop(0.55, mid); grad.addColorStop(0.82, low); grad.addColorStop(1, low);
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Lighting({ time }: { time: Time }) {
  const t = TIMES[time];
  const scene = useThree((s) => s.scene);
  useEffect(() => { setGlowForLight(t.glow); setShopLight(time); scene.background = t.bg ? skyGradient(t.bg) : null; }, [t, time, scene]);
  return (
    <>
      {t.sky && <Sky sunPosition={t.sun} turbidity={8} rayleigh={time === 'dusk' ? 3 : 1.4} mieCoefficient={0.012} mieDirectionalG={0.88} />}
      <fog attach="fog" args={t.fog} />
      <hemisphereLight args={t.hemi} />
      <directionalLight position={[t.sun[0], Math.max(6, t.sun[1]), t.sun[2]]} intensity={t.dir[1]} color={t.dir[0]} />
    </>
  );
}

function Stats() {
  const { gl, scene } = useThree();
  const acc = useRef({ t: 0, n: 0 });
  useEffect(() => { libraryMaterialsReady().then(() => setTimeout(() => { stats.ready = true; }, 2500)); }, []);
  useFrame((_, dt) => {
    acc.current.t += dt; acc.current.n += 1;
    const info = gl.info;
    stats.calls = info.render.calls; stats.triangles = info.render.triangles; stats.textures = info.memory.textures; stats.programs = info.programs?.length ?? 0;
    stats.atlas = shopAtlasInfo.source;
    stats.goods = peekGoodsBatch(scene)?.stats() ?? stats.goods;
    if (acc.current.t > 1) {
      stats.fps = Math.round(acc.current.n / acc.current.t); acc.current = { t: 0, n: 0 };
      let n = 0; scene.traverse((o) => { if ((o as THREE.PointLight).isPointLight) n++; }); stats.pointLights = n;
    }
  });
  return null;
}

const panel: CSSProperties = { position: 'fixed', right: 10, top: 10, width: 330, maxHeight: 'calc(100vh - 20px)', overflowY: 'auto', background: 'rgba(20,18,30,0.82)', color: '#f3e9d8', fontFamily: 'Georgia, serif', fontSize: 13, padding: 10, borderRadius: 8 };
const btn = (on: boolean, colour = '#f28c28'): CSSProperties => ({ padding: '3px 7px', margin: '2px 3px 2px 0', borderRadius: 5, border: '1px solid #8a7a6a', background: on ? colour : 'transparent', color: on ? '#1d1208' : '#f3e9d8', cursor: 'pointer', fontSize: 12 });

/* ---------- stone study (?stonetest=1): four copies of the pashmina shop, side walls to the camera, neutral light ---------- */
const STONE_TEST = params.has('stonetest');
const STONE_X = [-8.1, -2.7, 2.7, 8.1];
const STONE_V = ['A', 'B', 'C', 'D'] as const;
function stoneShot(name: string) {
  if (name === 'stone-street') return { pos: [0, 1.7, 14] as [number, number, number], look: [0, 2.6, 0] as [number, number, number], fov: 52 };
  const i = STONE_V.indexOf(name.replace('stone-', '') as (typeof STONE_V)[number]);
  return i < 0 ? null : { pos: [STONE_X[i] - 0.15, 1.5, 3.6] as [number, number, number], look: [STONE_X[i] - 0.15, 1.35, 2.3] as [number, number, number], fov: 48 };
}
// average colour of the centre of the frame (the wall in a close-up), linear 0..255 sRGB as drawn
W.__stoneMeasure = () => {
  const c = document.querySelector('canvas') as HTMLCanvasElement, t = document.createElement('canvas');
  t.width = c.width; t.height = c.height; const g = t.getContext('2d')!; g.drawImage(c, 0, 0);
  const d = g.getImageData(Math.floor(c.width * 0.3), Math.floor(c.height * 0.3), Math.floor(c.width * 0.4), Math.floor(c.height * 0.4)).data;
  let r = 0, gg = 0, b = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  return [Math.round(r / n), Math.round(gg / n), Math.round(b / n)];
};
function StoneStudy() {
  const scene = useThree((s) => s.scene), aship = params.has('aship');
  useEffect(() => { scene.background = new THREE.Color('#8c9096'); setShopLight(params.get('shoplight') === 'twilight' ? 'twilight' : 'dusk'); }, [scene]);
  return (
    <>
      <hemisphereLight args={['#ffffff', '#9a9a9a', 1.8]} />
      <directionalLight position={[-6, 9, 10]} intensity={2.6} color="#ffffff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}><planeGeometry args={[60, 40]} /><meshStandardMaterial color="#d8dadc" roughness={1} /></mesh>
      {STONE_X.map((x, i) => <Shop key={i} id="pashmina" position={[x, 0, 0]} rotationY={Math.PI / 2} state="open" animate={false} stoneVariant={i === 0 && aship ? undefined : STONE_V[i]} />)}
    </>
  );
}

export default function ShopsPreview() {
  useKeyboard();
  const [time, setTime] = useState<Time>(TIME);
  const [rev, setRev] = useState(review);
  const [msg, setMsg] = useState('');
  const [hud, setHud] = useState('');
  useEffect(() => { review = rev; }, [rev]);
  useEffect(() => {
    const id = window.setInterval(() => setHud(`${stats.fps} fps · ${stats.calls} calls · ${(stats.triangles / 1000).toFixed(1)}k tris · ${stats.pointLights} point lights · goods ${stats.goods.calls} calls/${stats.goods.instances} · atlas ${stats.atlas} · ${QUALITY}`), 500);
    return () => window.clearInterval(id);
  }, []);
  const states = useMemo(() => Object.fromEntries(Object.entries(rev).map(([k, v]) => [k, v.state])) as Record<string, ShopState>, [rev]);
  const update = (id: string, patch: Partial<Review>) => {
    const next = { ...rev, [id]: { ...rev[id], ...patch } };
    setRev(next);
    if (patch.verdict !== undefined || patch.note !== undefined || patch.state !== undefined) saveReview(next).then(setMsg);
  };
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas dpr={QUALITY === 'low' ? 1 : [1, 2]} gl={{ antialias: QUALITY !== 'low', preserveDrawingBuffer: true }} camera={{ position: [0, 3, 10], fov: 50, far: 500, near: 0.05 }}>
        {STONE_TEST ? <StoneStudy /> : <>
        <Lighting time={time} />
        <Surroundings time={time} />
        <LightPool states={states} />
        {PLACEMENTS.map((p) => <Shop key={p.id} id={p.id} position={[p.at.x, 0, p.at.z]} rotationY={p.at.rotY} state={states[p.id]} animate={QUALITY !== 'low'} />)}
        <Walker />
        </>}
        <ShotCam />
        <Stats />
      </Canvas>
      {STONE_TEST && <div style={{ position: 'fixed', left: 0, right: 0, bottom: 10, display: 'flex', justifyContent: 'space-around', color: '#111', fontFamily: 'Georgia, serif', fontSize: 15, textShadow: '0 0 4px #fff' }}><span>A previous</span><span>B grey masonry</span><span>C dry-stacked</span><span>D dry-stacked, greyer</span></div>}
      {!SHOT && !STONE_TEST && (
        <>
          <div style={{ position: 'fixed', top: 12, left: 12, color: '#f3e9d8', fontFamily: 'Georgia, serif', textShadow: '0 1px 4px #000' }}>
            <div style={{ fontSize: 22 }}>The artisan street — six entrance shops (dev preview)</div>
            <div style={{ fontSize: 13, opacity: 0.85 }}>W/S or ↑/↓ move · A/D or ←/→ turn · Shift run</div>
            <div style={{ fontSize: 13, marginTop: 4, fontFamily: 'monospace' }}>{hud}</div>
            <div style={{ marginTop: 6 }}>{(['dusk', 'twilight', 'night', 'evening'] as Time[]).map((t) => <button key={t} style={btn(time === t)} onClick={() => setTime(t)}>{t === 'evening' ? 'lantern evening' : t}</button>)}</div>
          </div>
          <div style={panel}>
            <div style={{ fontSize: 15, marginBottom: 6 }}>Review (saved in this browser and to docs/shops/review.json)</div>
            {SHOPS.map((s) => (
              <div key={s.id} style={{ borderTop: '1px solid #4a4058', padding: '6px 0' }}>
                <div style={{ fontSize: 14 }}>{s.name.en} <span style={{ opacity: 0.8 }}>· {s.name.hi}</span></div>
                <div>{SHOP_STATES.map((st) => <button key={st} style={btn(rev[s.id].state === st, '#ffd27a')} onClick={() => update(s.id, { state: st })}>{st}</button>)}</div>
                <div>
                  <button style={btn(rev[s.id].verdict === 'approve', '#8fd18f')} onClick={() => update(s.id, { verdict: 'approve' })}>Approve</button>
                  <button style={btn(rev[s.id].verdict === 'replace', '#ffd27a')} onClick={() => update(s.id, { verdict: 'replace' })}>Replace</button>
                  <button style={btn(rev[s.id].verdict === 'reject', '#e88080')} onClick={() => update(s.id, { verdict: 'reject' })}>Reject</button>
                </div>
                <input aria-label={`note for ${s.name.en}`} placeholder="note" defaultValue={rev[s.id].note} onBlur={(e) => update(s.id, { note: e.target.value })} style={{ width: '95%', marginTop: 3, background: '#2a2638', color: '#f3e9d8', border: '1px solid #5a5068' }} />
              </div>
            ))}
            <div style={{ marginTop: 6, opacity: 0.8 }}>{msg}</div>
          </div>
        </>
      )}
    </div>
  );
}
