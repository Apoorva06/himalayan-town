/**
 * Vegetation playground (developer-only): review the shared Himalayan vegetation library item by item, at human scale.
 * Open /?vegetation=1 on the dev server. Options: &round=1|2|3 &view=lineup|single|grove|stream|floor &item=<id>
 * &light=dusk|lantern|twilight|night|day &snow=0..1 &lod=auto|0|1|2 &wind=1 &profile=high|low &a2c=1 &eye=1 &fog=<density>.
 * window.__veg exposes state, stats, overdraw and camera control for the headless review script (tools/vegetation/review.mjs).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { button, folder, Leva, useControls } from 'leva';
import * as THREE from 'three';
import { create } from 'zustand';
import { initLibraryTextures, libraryTextureStats } from '../../materials';
import { Avatar } from '../../player/Avatar';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { findItem, itemsOfRound, roundsOf, statusOf, VEG_CATALOGUE, VEG_SETTINGS } from '../../world/vegetation/library/catalogue';
import { VegetationField, type Placement } from '../../world/vegetation/library/field';
import { loadVegetation, type VegLibrary } from '../../world/vegetation/library/loader';
import { overdrawStats, type Lod } from '../../world/vegetation/library/lod';
import { setLanterns, vegUniforms } from '../../world/vegetation/library/material';
import { floor, grove, lineup, stream } from './scenes';

type Light = 'dusk' | 'lantern' | 'twilight' | 'night' | 'day';
type View = 'lineup' | 'single' | 'grove' | 'stream' | 'floor';
type Profile = 'high' | 'low';
const LIGHT_LIST: Light[] = ['dusk', 'lantern', 'twilight', 'night', 'day'];
const VIEWS: View[] = ['lineup', 'single', 'grove', 'stream', 'floor'];

interface LightSetup { env: number; label: string; sun: string; sunI: number; sunPos: [number, number, number]; sky: string; ground: string; hemi: number; bg: string; fog: string;
  stars: number; lanterns: number; groundCol: string }
const LIGHTS: Record<Light, LightSetup> = {
  dusk: { env: 0.35, label: 'Golden dusk', sun: '#ffbe80', sunI: 1.7, sunPos: [-40, 12, -30], sky: '#d9c6d8', ground: '#4a4660', hemi: 1.1, bg: '#c4b0bc', fog: '#c2b0bd', stars: 0, lanterns: 0.35, groundCol: '#dfe3ee' },
  lantern: { env: 0.1, label: 'Lantern-lit evening', sun: '#7f8fd0', sunI: 0.32, sunPos: [-30, 18, -20], sky: '#41507f', ground: '#14131f', hemi: 0.55, bg: '#1f2748', fog: '#2a3152', stars: 0.5, lanterns: 1.7, groundCol: '#b9bfd0' },
  twilight: { env: 0.18, label: 'Blue twilight', sun: '#8ea4ff', sunI: 0.55, sunPos: [-30, 6, -24], sky: '#5b6fae', ground: '#1b1a2c', hemi: 0.75, bg: '#2e3a68', fog: '#39457a', stars: 0.35, lanterns: 0.9, groundCol: '#c3c9dc' },
  night: { env: 0.07, label: 'Starry night', sun: '#a9bcff', sunI: 0.3, sunPos: [20, 40, -12], sky: '#22305a', ground: '#07080f', hemi: 0.4, bg: '#060a18', fog: '#0c1426', stars: 1, lanterns: 1.3, groundCol: '#aab2c8' },
  day: { env: 0.8, label: 'Daylight (inspection only)', sun: '#fff6e8', sunI: 3.0, sunPos: [20, 40, 16], sky: '#cfe3ff', ground: '#6b6a5e', hemi: 1.1, bg: '#a9c4e0', fog: '#b8cde0', stars: 0, lanterns: 0, groundCol: '#e8edf2' },
};

const params = new URLSearchParams(window.location.search);
const pick = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
  const v = params.get(key);
  return v && (options as readonly string[]).includes(v) ? (v as T) : fallback;
};
const ROUNDS = roundsOf();
const initialRound = Math.max(1, Math.min(ROUNDS[ROUNDS.length - 1] ?? 1, Number(params.get('round') ?? 1) || 1));

interface VegState {
  round: number; view: View; item: string; light: Light; snow: number; lod: 'auto' | '0' | '1' | '2'; wind: boolean; profile: Profile;
  a2c: boolean; shadows: boolean; fog: number; eye: boolean; overdraw: boolean; figure: boolean; message: string;
}
const firstItem = (round: number) => itemsOfRound(round)[0] ?? '';
export const useVeg = create<VegState>()(() => ({
  round: initialRound,
  view: pick<View>('view', VIEWS, initialRound === 1 ? 'lineup' : 'lineup'),
  item: params.get('item') && findItem(params.get('item')!) ? params.get('item')! : firstItem(initialRound),
  light: pick<Light>('light', LIGHT_LIST, 'dusk'),
  snow: params.has('snow') ? Math.max(0, Math.min(1, Number(params.get('snow')))) : VEG_SETTINGS.snow.default,
  lod: pick('lod', ['auto', '0', '1', '2'] as const, 'auto'),
  wind: params.get('wind') === '1' ? true : VEG_SETTINGS.wind.enabled,
  profile: pick<Profile>('profile', ['high', 'low'], 'high'),
  a2c: params.get('a2c') === '1',
  shadows: params.get('profile') !== 'low',
  fog: params.has('fog') ? Number(params.get('fog')) : 0.012,
  eye: params.get('eye') === '1',
  overdraw: false,
  figure: true,
  message: '',
}));

/** What the current view shows. */
function placementsFor(s: VegState): Placement[] {
  if (s.view === 'grove') return grove();
  if (s.view === 'stream') return stream();
  if (s.view === 'floor') return floor();
  if (s.view === 'single') return [{ item: s.item, x: 0, z: 0 }];
  const sp = findItem(s.item)?.species;
  const items = sp ? sp.items : [];
  return lineup(items.map((i) => ({ id: i.id, radius: i.radius })));
}

function speciesFor(s: VegState): string[] {
  const ids = new Set(placementsFor(s).map((p) => p.item.split('_')[0]));
  return Object.keys(VEG_CATALOGUE.species).filter((sid) => ids.has(sid));
}

const sceneKey = (s: VegState) => JSON.stringify([s.view, s.item, speciesFor(s).join(',')]);
const stats = { key: '', fps: 0, calls: 0, triangles: 0, frames: 0, since: performance.now(), lods: [0, 0, 0], vegTriangles: 0, bakeMs: 0, ready: false, loadMs: 0, gpu: { geometry: 0, textures: 0, billboards: 0 }, downloadBytes: 0 };
let libRef: VegLibrary | null = null;
let fieldRef: VegetationField | null = null;

function Stars({ amount }: { amount: number }) {
  const geometry = useMemo(() => {
    const pts: number[] = [];
    let s = 4242;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2000; i++) {
      const th = rnd() * Math.PI * 2, y = 0.1 + rnd() * 0.9, r = Math.sqrt(1 - y * y);
      pts.push(Math.cos(th) * r * 400, y * 400, Math.sin(th) * r * 400);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  if (!amount) return null;
  return <points geometry={geometry}><pointsMaterial color="#ffffff" size={1.5} sizeAttenuation={false} transparent opacity={0.85 * amount} fog={false} /></points>;
}

/** Lanterns: emissive glass + flame (the library's lamp-flame standard) on posts and hung on branches; their light on the
 * plants is the shared fake glow (material.ts), on the snow a soft additive pool. No dynamic lights. */
const LANTERN_SPOTS: Record<View, [number, number, number][]> = {
  lineup: [[-3, 2.2, 3], [3, 2.2, 3]], single: [[-2, 2.0, 2.5], [2.4, 1.6, -1.5]], grove: [[-4, 2.2, 2], [5, 2.6, -2], [0, 1.9, -9], [-9, 3.2, -10]],
  stream: [[-6, 2.2, -1], [6, 2.2, -1], [8, 2.0, 8], [-20, 2.4, 8]], floor: [[-2, 1.6, 1], [3, 1.8, -3]],
};

function Lanterns({ view, intensity }: { view: View; intensity: number }) {
  const spots = LANTERN_SPOTS[view];
  useEffect(() => { setLanterns(spots.map(([x, y, z]) => ({ x, y, z, intensity }))); }, [spots, intensity]);
  const pool = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,170,90,0.55)');
    grad.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  if (intensity <= 0.4) return null;
  return (
    <>
      {spots.map(([x, y, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, y / 2, 0]}><cylinderGeometry args={[0.035, 0.05, y, 6]} /><meshStandardMaterial color="#2a2420" roughness={0.9} /></mesh>
          <mesh position={[0, y + 0.12, 0]}><boxGeometry args={[0.2, 0.28, 0.2]} /><meshStandardMaterial color="#ffe2a8" emissive="#ffb347" emissiveIntensity={2.4 * intensity / 1.7} /></mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}><planeGeometry args={[6, 6]} /><meshBasicMaterial map={pool} transparent depthWrite={false}
            blending={THREE.AdditiveBlending} opacity={Math.min(1, intensity / 1.7)} /></mesh>
        </group>
      ))}
    </>
  );
}

function Lighting() {
  const light = useVeg((s) => s.light);
  const fog = useVeg((s) => s.fog);
  const shadows = useVeg((s) => s.shadows);
  const view = useVeg((s) => s.view);
  const l = LIGHTS[light];
  const { scene, gl } = useThree();
  useEffect(() => { // soft image-based fill, as in the house playground
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => { env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  useEffect(() => {
    scene.environmentIntensity = l.env;
    scene.background = new THREE.Color(l.bg);
    scene.fog = fog > 0 ? new THREE.FogExp2(l.fog, fog) : null;
    vegUniforms.uSunDir.value.set(...l.sunPos).normalize();
    // warm rim and backlight on the needles: the low sun at dusk, the lanterns' amber in the evening, cool and faint at night
    const RIM: Record<Light, [string, number]> = { dusk: ['#ffb070', 0.95], lantern: ['#ffa860', 0.4], twilight: ['#9aa8e0', 0.3], night: ['#a0b0e0', 0.15], day: ['#fff3e0', 0.4] };
    vegUniforms.uSunColor.value.set(RIM[light][0]).multiplyScalar(RIM[light][1]);
    vegUniforms.uLanternColor.value.set('#ffb066');
  }, [l, fog, scene, light]);
  const extent = view === 'grove' || view === 'stream' ? 45 : 22;
  return (
    <>
      <hemisphereLight args={[l.sky, l.ground, l.hemi]} />
      <directionalLight position={l.sunPos} intensity={l.sunI} color={l.sun} castShadow={shadows} shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-extent} shadow-camera-right={extent} shadow-camera-top={extent} shadow-camera-bottom={-extent} shadow-camera-far={200}
        shadow-bias={-0.0005} shadow-normalBias={0.04} />
      <Stars amount={l.stars} />
      <Lanterns view={view} intensity={l.lanterns} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[800, 800]} />
        <meshStandardMaterial color={l.groundCol} roughness={0.95} />
      </mesh>
      {view === 'stream' && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, -6]}>
          <planeGeometry args={[120, 3.2]} />
          <meshStandardMaterial color="#1c2a36" roughness={0.15} metalness={0.2} />
        </mesh>
      )}
    </>
  );
}

function Figure() {
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const show = useVeg((s) => s.figure && !s.eye);
  const view = useVeg((s) => s.view);
  const item = useVeg((s) => s.item);
  if (!show) return null;
  const z = view === 'grove' ? 4 : view === 'stream' ? -2 : view === 'floor' ? -3 : view === 'lineup' ? 1.5 : 3;
  // line-ups: stand beside the first plant, not in front of the row
  const first = view === 'lineup' ? placementsFor({ ...useVeg.getState(), item, view }) : [];
  const x = view === 'floor' ? 3.2 : first.length ? first[0].x - Math.max(1.2, (findItem(first[0].item)?.item.radius ?? 1) * 0.9) : 1.2;
  // the player avatar (2.05 m as modelled) scaled to a 1.7 m person
  return <group position={[x, 0, z]} scale={1.7 / 2.05} rotation-y={-0.4}><Avatar legL={legL} legR={legR} /></group>;
}

function Vegetation() {
  const { gl, scene, camera } = useThree();
  const state = useVeg();
  const speciesKey = speciesFor(state).join(',');
  const [lib, setLib] = useState<VegLibrary | null>(null);
  const keyRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    stats.ready = false;
    const wanted = speciesKey.split(',').filter(Boolean);
    const all = Object.keys(VEG_CATALOGUE.species).filter((s) => VEG_CATALOGUE.species[s].round <= 3 && (wanted.includes(s)));
    loadVegetation(gl, all).then((l) => {
      if (cancelled) { l.dispose(); return; }
      libRef?.dispose();
      libRef = l;
      stats.loadMs = l.loadMs;
      stats.downloadBytes = l.downloadBytes;
      setLib(l);
    }).catch((e: Error) => useVeg.setState({ message: `load failed: ${e.message}` }));
    return () => { cancelled = true; };
  }, [gl, speciesKey]);

  // bake the billboards whenever the library, snow or quality profile changes
  useEffect(() => {
    if (!lib) return;
    vegUniforms.uSnow.value = state.snow;
    const id = window.setTimeout(() => {
      stats.bakeMs = lib.bake(gl, VEG_SETTINGS.profiles[state.profile].impostorPx); // only billboards already in use
      stats.gpu = lib.gpuBytes();
    }, 120);
    return () => window.clearTimeout(id);
  }, [lib, gl, state.snow, state.profile]);

  useEffect(() => { vegUniforms.uTranslucency.value = VEG_SETTINGS.foliage.translucency; vegUniforms.uRim.value = VEG_SETTINGS.foliage.rim; }, []);

  useEffect(() => { lib?.setAlphaToCoverage(state.a2c); }, [lib, state.a2c]);

  const placementKey = JSON.stringify([state.view, state.item, speciesKey]);
  useEffect(() => {
    if (!lib) return;
    keyRef.current = placementKey;
    const prof = VEG_SETTINGS.profiles[state.profile];
    const field = new VegetationField(lib, placementsFor(useVeg.getState()), { shadows: state.shadows, lodScale: prof.lodScale,
      shadowDistance: VEG_SETTINGS.shadows.distance, blobShadows: prof.blobShadows,
      onFar: (id) => { // billboards are baked the first time a plant is far away
        const t = performance.now();
        lib.ensureBaked(gl, id);
        stats.bakeMs += performance.now() - t;
        stats.gpu = lib.gpuBytes();
      } });
    fieldRef = field;
    scene.add(field.root);
    stats.key = placementKey;
    stats.ready = true;
    return () => { scene.remove(field.root); field.dispose(); if (fieldRef === field) fieldRef = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, placementKey, scene]);

  useEffect(() => {
    if (!fieldRef) return;
    fieldRef.setShadows(state.shadows);
    fieldRef.setBlobShadows(VEG_SETTINGS.profiles[state.profile].blobShadows);
    fieldRef.lodScale = VEG_SETTINGS.profiles[state.profile].lodScale;
    fieldRef.forceLod = state.lod === 'auto' ? null : (Number(state.lod) as Lod);
  });

  useEffect(() => {
    vegUniforms.uWind.value = state.wind ? VEG_SETTINGS.wind.strength : 0;
    gl.shadowMap.enabled = state.shadows;
    gl.setPixelRatio(Math.min(window.devicePixelRatio, VEG_SETTINGS.profiles[state.profile].dpr));
  }, [state.wind, state.shadows, state.profile, gl]);

  const overdrawMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1 / 255, 0, 0), blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false }), []);
  const heatMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.022, 0.006), blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false }), []);

  useEffect(() => {
    (window as unknown as { __veg: unknown }).__veg = {
      // ready only when the scene on screen is the one the current state asks for (no stale field during a reload)
      ready: () => stats.ready && !!fieldRef && stats.key === sceneKey(useVeg.getState()),
      state: () => useVeg.getState(),
      set: (patch: Partial<VegState>) => useVeg.setState(patch),
      items: (round: number) => itemsOfRound(round),
      stats: () => ({ ...stats, textures: libraryTextureStats(), programs: gl.info.programs?.length }),
      view: (p: number[], t: number[]) => {
        camera.position.set(p[0], p[1], p[2]);
        const c = controlsRef.current;
        c?.target.set(t[0], t[1], t[2]);
        c?.update();
      },
      /** Fragment layers per pixel of the vegetation alone (every rasterised fragment, before alpha discard). */
      overdraw: () => {
        if (!fieldRef) return null;
        const size = gl.getDrawingBufferSize(new THREE.Vector2());
        const w = Math.floor(size.x / 2), h = Math.floor(size.y / 2);
        const rt = new THREE.WebGLRenderTarget(w, h);
        const only = new THREE.Scene();
        const parent = fieldRef.root.parent;
        only.add(fieldRef.root);
        only.overrideMaterial = overdrawMat;
        gl.setRenderTarget(rt);
        gl.setClearColor('#000000', 0);
        gl.clear();
        gl.render(only, camera);
        const px = new Uint8Array(w * h * 4);
        gl.readRenderTargetPixels(rt, 0, 0, w, h, px);
        gl.setRenderTarget(null);
        parent?.add(fieldRef.root);
        rt.dispose();
        return overdrawStats(px);
      },
      bake: () => (libRef ? libRef.bake(gl, VEG_SETTINGS.profiles[useVeg.getState().profile].impostorPx) : 0),
      lost: () => gl.getContext().isContextLost(),
      /** The 3D view as a PNG data URL, rendered and read back in one task (no compositor screenshot needed). */
      capture: () => {
        if (fieldRef) fieldRef.update(camera.position);
        gl.render(scene, camera);
        return gl.domElement.toDataURL('image/png');
      },
    };
  }, [gl, camera, scene, overdrawMat]);

  useFrame((_, dt) => {
    vegUniforms.uTime.value += Math.min(dt, 0.1);
    vegUniforms.uSnow.value = useVeg.getState().snow;
    if (fieldRef) {
      stats.lods = fieldRef.update(camera.position);
      stats.vegTriangles = fieldRef.triangles();
    }
    gl.info.autoReset = false;
    gl.info.reset();
    const s = useVeg.getState();
    if (s.overdraw && fieldRef) {
      // heat view: every rasterised vegetation fragment adds a little orange; white = many layers
      const parent = fieldRef.root.parent;
      const only = new THREE.Scene();
      only.background = new THREE.Color('#000000');
      only.add(fieldRef.root);
      only.overrideMaterial = heatMat;
      gl.render(only, camera);
      parent?.add(fieldRef.root);
    } else {
      gl.render(scene, camera);
    }
    stats.calls = gl.info.render.calls;
    stats.triangles = gl.info.render.triangles;
    stats.frames++;
    const now = performance.now();
    if (now - stats.since >= 500) { stats.fps = (stats.frames * 1000) / (now - stats.since); stats.frames = 0; stats.since = now; }
  }, 1);
  return null;
}

const controlsRef: { current: { target: THREE.Vector3; update: () => void } | null } = { current: null };

/** Camera presets per view, and the eye-level walk (W A S D / arrows; drag to look around). */
const VIEW_CAMERA: Record<View, { p: [number, number, number]; t: [number, number, number] }> = {
  lineup: { p: [0, 6, 34], t: [0, 7, 0] }, single: { p: [10, 4, 16], t: [0, 4, 0] }, grove: { p: [2, 1.7, 14], t: [0, 6, -12] },
  stream: { p: [0, 3, 22], t: [0, 4, -8] }, floor: { p: [0, 1.6, 7], t: [0, 0.3, -3] },
};

function CameraRig() {
  const { camera, controls } = useThree();
  const view = useVeg((s) => s.view);
  const item = useVeg((s) => s.item);
  const eye = useVeg((s) => s.eye);
  const keys = useRef(new Set<string>());
  useEffect(() => { controlsRef.current = controls as unknown as typeof controlsRef.current; }, [controls]);
  useEffect(() => {
    const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    let { p, t } = VIEW_CAMERA[view];
    if (view === 'single' || view === 'lineup') {
      const it = findItem(item)?.item;
      const items = view === 'lineup' ? findItem(item)?.species.items ?? [] : it ? [it] : [];
      const h = Math.max(4, ...items.map((i) => i.height));
      const placed = placementsFor(useVeg.getState());
      const rmax = Math.max(1, ...items.map((i) => i.radius));
      const wide = placed.length ? Math.max(...placed.map((p) => p.x)) - Math.min(...placed.map((p) => p.x)) + rmax * 1.6 : 8;
      // 45 degree vertical field of view on a 16:9 screen shows about 1.45 x the distance across, 0.83 x up
      const d = Math.max(h * 1.5, wide / 1.35) + 3;
      p = [d * 0.25, Math.min(h * 0.35, 6) + 1.2, d];
      t = [0, h * 0.42, 0];
    }
    if (eye) { p = [p[0] * 0.4, 1.6, Math.min(p[2], 12)]; t = [t[0], 1.8, p[2] - 20]; }
    camera.position.set(...p);
    c?.target.set(...t);
    c?.update();
  }, [view, item, eye, camera, controls]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);
  useFrame((_, dt) => {
    if (!useVeg.getState().eye) return;
    const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!c) return;
    const k = keys.current;
    const fwd = new THREE.Vector3().subVectors(c.target, camera.position).setY(0).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const move = new THREE.Vector3();
    if (k.has('w') || k.has('arrowup')) move.add(fwd);
    if (k.has('s') || k.has('arrowdown')) move.sub(fwd);
    if (k.has('d') || k.has('arrowright')) move.add(right);
    if (k.has('a') || k.has('arrowleft')) move.sub(right);
    if (move.lengthSq()) {
      move.normalize().multiplyScalar(dt * 2.2); // walking pace
      camera.position.add(move);
      c.target.add(move);
    }
    camera.position.y = 1.6;
    c.update();
  });
  return null;
}

function Panel() {
  const s = useVeg();
  const roundItems = itemsOfRound(s.round);
  const label = (id: string) => `${id} · ${statusOf(id)}`;
  const options = Object.fromEntries(roundItems.map((id) => [label(id), id]));
  useControls(() => ({
    Review: folder({
      round: { value: s.round, options: Object.fromEntries(ROUNDS.map((r) => [`Round ${r}`, r])), onChange: (v: number) => {
        if (v !== useVeg.getState().round) useVeg.setState({ round: v, item: firstItem(v), view: 'lineup' });
      }, transient: false },
      item: { value: s.item, options, onChange: (v: string) => useVeg.setState({ item: v }), transient: false },
      view: { value: s.view, options: VIEWS, onChange: (v: View) => useVeg.setState({ view: v }), transient: false },
      eyeLevel: { label: 'Eye level (WASD)', value: s.eye, onChange: (v: boolean) => useVeg.setState({ eye: v }) },
      figure: { label: '1.7 m figure', value: s.figure, onChange: (v: boolean) => useVeg.setState({ figure: v }) },
    }),
    Look: folder({
      light: { value: s.light, options: Object.fromEntries(LIGHT_LIST.map((l) => [LIGHTS[l].label, l])), onChange: (v: Light) => useVeg.setState({ light: v }) },
      snow: { value: s.snow, min: 0, max: 1, step: 0.01, onChange: (v: number) => useVeg.setState({ snow: v }) },
      fog: { label: 'mist', value: s.fog, min: 0, max: 0.05, step: 0.001, onChange: (v: number) => useVeg.setState({ fog: v }) },
      wind: { value: s.wind, onChange: (v: boolean) => useVeg.setState({ wind: v }) },
    }),
    Performance: folder({
      lod: { label: 'LOD', value: s.lod, options: ['auto', '0', '1', '2'], onChange: (v: VegState['lod']) => useVeg.setState({ lod: v }) },
      profile: { value: s.profile, options: { 'High (laptop)': 'high', 'Low (mobile stand-in)': 'low' }, onChange: (v: Profile) => useVeg.setState({ profile: v, shadows: v === 'high' }) },
      shadows: { value: s.shadows, onChange: (v: boolean) => useVeg.setState({ shadows: v }) },
      a2c: { label: 'alpha-to-coverage', value: s.a2c, onChange: (v: boolean) => useVeg.setState({ a2c: v }) },
      overdraw: { label: 'overdraw heat view', value: s.overdraw, onChange: (v: boolean) => useVeg.setState({ overdraw: v }) },
      'measure overdraw': button(() => {
        const r = (window as unknown as { __veg: { overdraw: () => ReturnType<typeof overdrawStats> | null } }).__veg.overdraw();
        if (r) useVeg.setState({ message: `overdraw: ${r.meanCovered.toFixed(2)} layers per covered pixel (max ${r.max}), ${(r.covered * 100).toFixed(0)} % of screen covered` });
      }),
    }),
  }), [s.round, roundItems.join()]);
  return null;
}

function Overlay() {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = useVeg.getState();
      const found = findItem(s.item);
      const tri = found?.item.triangles ?? [0, 0];
      const tex = libraryTextureStats();
      if (ref.current) ref.current.textContent = `${stats.fps.toFixed(0)} fps · ${stats.calls} draw calls · ${stats.triangles.toLocaleString()} triangles drawn (incl. shadows)\n`
        + `plants by version: close ${stats.lods[0]} · medium ${stats.lods[1]} · far ${stats.lods[2]} · vegetation triangles ${Math.round(stats.vegTriangles).toLocaleString()}\n`
        + `${s.item} (${statusOf(s.item)}): ${found?.item.age ?? ''} · ${found?.item.height ?? 0} m · triangles close ${tri[0].toLocaleString()} / medium ${tri[1].toLocaleString()} / far 2\n`
        + `GPU: geometry ${(stats.gpu.geometry / 1048576).toFixed(1)} MB · atlas ${(stats.gpu.textures / 1048576).toFixed(1)} MB · billboards ${(stats.gpu.billboards / 1048576).toFixed(1)} MB · bark ${(tex.bytes / 1048576).toFixed(1)} MB`
        + ` · load ${stats.loadMs.toFixed(0)} ms · bake ${stats.bakeMs.toFixed(0)} ms\n${s.message}`;
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  return <pre ref={ref} data-testid="veg-stats" style={{ position: 'fixed', left: 12, bottom: 12, margin: 0, padding: '6px 10px', background: '#000a', color: '#e8e2d4',
    font: '12px/1.4 monospace', borderRadius: 6, pointerEvents: 'none', whiteSpace: 'pre-wrap', maxWidth: '70vw' }} />;
}

function Setup() {
  const { gl } = useThree();
  useEffect(() => { initLibraryTextures(gl); }, [gl]);
  return null;
}

export default function VegetationPlayground() {
  useEffect(() => { document.title = 'Vegetation Playground · Himalayan Town (dev)'; }, []);
  const s = useVeg();
  const found = findItem(s.item);
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas shadows camera={{ position: [0, 6, 30], fov: 45, near: 0.1, far: 1200 }} gl={{ antialias: true }} dpr={[1, 1.5]}>
        <Setup />
        <Lighting />
        <Vegetation />
        <Figure />
        <CameraRig />
        <OrbitControls makeDefault target={[0, 5, 0]} minDistance={0.05} maxDistance={400} maxPolarAngle={Math.PI * 0.495} />
      </Canvas>
      <Leva hidden={params.get('panel') === '0'} titleBar={{ title: 'Vegetation Playground' }} theme={{ sizes: { rootWidth: '360px', controlWidth: '190px' } }} />
      <Panel />
      <div data-testid="veg-title" style={{ position: 'fixed', left: 12, top: 12, padding: '4px 10px', background: '#000a', color: '#fff', font: '13px sans-serif', borderRadius: 6, maxWidth: '55vw' }}>
        Round {s.round} · {s.view} · {found ? `${found.species.label} (${found.species.latin}) · ${found.item.variant}` : ''} · {LIGHTS[s.light].label}
      </div>
      <Overlay />
    </div>
  );
}
