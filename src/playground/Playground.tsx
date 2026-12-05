/**
 * Developer-only Material Playground: the approved V02 Kath-Kuni house and the V03b house types (selector, or ?type=cottage_a) with live, schema-driven materials,
 * per-house variation and snow, all three detail levels, lighting previews and compression comparison.
 * Open with /?playground=1 on the dev server (npm run dev). Not part of production builds.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Leva } from 'leva';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SLOTS } from './materials/kinds';
import { disposeOtherVariants, initTextures, setTextureVariant, textureLoadTimes, textureMemoryBytes, TRANSCODER_PATH } from './materials/textures';
import { LevaCafeControls, LevaLookControls, LevaSlotControls, LevaSnowControls, LevaTypeControls, LevaViewControls } from './gui/levaAdapter';
import { CafeSubject } from './CafeSubject';
import { INSTANCES, usePlayground, type Light } from './store';
import { Rig } from './rig';
import { ASSET_SOURCES, sourceFor, timings, type HouseModel } from './assets';

/** Kept for the build tools' README and checks: the detailed house the playground opens with. */
const HOUSE_URL = ASSET_SOURCES.original.near;

interface LightSetup { label: string; sun: string; sunIntensity: number; sunPos: [number, number, number]; sky: string; ground: string;
  hemi: number; background: string; env: number; glow: number; stars: number }
const LIGHTS: Record<Light, LightSetup> = {
  dusk: { label: 'Golden dusk', sun: '#ffb066', sunIntensity: 2.2, sunPos: [-14, 6, -9], sky: '#ffcf9e', ground: '#3a2f4a', hemi: 0.9, background: '#caa7a6', env: 0.35, glow: 1, stars: 0 },
  twilight: { label: 'Blue twilight', sun: '#8ea4ff', sunIntensity: 0.55, sunPos: [-14, 3, -12], sky: '#5b6fae', ground: '#1b1a2c', hemi: 0.75, background: '#2e3a68', env: 0.18, glow: 1.4, stars: 0.35 },
  night: { label: 'Starry night', sun: '#a9bcff', sunIntensity: 0.28, sunPos: [10, 20, -6], sky: '#22305a', ground: '#07080f', hemi: 0.4, background: '#060a18', env: 0.06, glow: 1.8, stars: 1 },
  day: { label: 'Daylight (developer inspection only)', sun: '#fff6e8', sunIntensity: 3.2, sunPos: [10, 18, 8], sky: '#cfe3ff', ground: '#6b6a5e', hemi: 1.1, background: '#a9c4e0', env: 0.8, glow: 0.5, stars: 0 },
};

/** Live numbers written by the render loop and read by the overlay (kept out of React state). */
const stats = { fps: 0, calls: 0, triangles: 0, frames: 0, since: performance.now() };
let rigRef: Rig | null = null;

function Stars({ amount }: { amount: number }) {
  const geometry = useMemo(() => {
    const points: number[] = [];
    let s = 12345;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1800; i++) {
      const theta = rnd() * Math.PI * 2, y = 0.08 + rnd() * 0.92, r = Math.sqrt(1 - y * y);
      points.push(Math.cos(theta) * r * 240, y * 240, Math.sin(theta) * r * 240);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  }, []);
  if (!amount) return null;
  return (
    <points geometry={geometry}>
      <pointsMaterial color="#ffffff" size={1.6} sizeAttenuation={false} transparent opacity={0.85 * amount} fog={false} />
    </points>
  );
}

function Lighting() {
  const light = usePlayground((s) => s.light);
  const l = LIGHTS[light];
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => { env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  useEffect(() => {
    scene.background = new THREE.Color(l.background);
    scene.environmentIntensity = l.env;
    rigRef?.setGlow(l.glow);
  }, [l, scene]);
  return (
    <>
      <hemisphereLight args={[l.sky, l.ground, l.hemi]} />
      <directionalLight position={l.sunPos} intensity={l.sunIntensity} color={l.sun} castShadow
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={14}
        shadow-camera-bottom={-14} shadow-bias={-0.0004} shadow-normalBias={0.02} />
      <Stars amount={l.stars} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color={light === 'day' ? '#8c8a7c' : '#6f6a72'} roughness={1} />
      </mesh>
    </>
  );
}

async function loadAssets(gl: THREE.WebGLRenderer, assets: keyof typeof ASSET_SOURCES, model: HouseModel) {
  const source = sourceFor(assets, model);
  const ktx2 = new KTX2Loader().setTranscoderPath(TRANSCODER_PATH).detectSupport(gl);
  const loader = new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .setDRACOLoader(new DRACOLoader().setDecoderPath('/node_modules/three/examples/jsm/libs/draco/gltf/'))
    .setKTX2Loader(ktx2);
  const timed = async <T,>(name: string, job: () => Promise<T>) => {
    const t = performance.now();
    const out = await job();
    timings[`${assets}:${model}:${name}`] = performance.now() - t;
    return out;
  };
  const [near, far, weights] = await Promise.all([
    timed('near', () => loader.loadAsync(source.near)),
    timed('far', () => loader.loadAsync(source.far)),
    timed('weights', async () => {
      if (source.weights.endsWith('.ktx2')) return ktx2.loadAsync(source.weights);
      // straight (not premultiplied) alpha: the slate weight lives in alpha
      const bitmap = await new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', imageOrientation: 'none', colorSpaceConversion: 'none' })
        .loadAsync(source.weights);
      return new THREE.Texture(bitmap as unknown as HTMLImageElement);
    }),
  ]);
  weights.flipY = false; // glTF texture convention, like the atlas it matches
  weights.colorSpace = THREE.NoColorSpace;
  weights.needsUpdate = true;
  return { near: near.scene, far: far.scene, weights };
}

function Houses() {
  const { gl, scene: world, camera, size } = useThree();
  const assets = usePlayground((s) => s.assets);
  const model = usePlayground((s) => s.model);
  const [rig, setRig] = useState<Rig | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setTextureVariant(ASSET_SOURCES[assets].textures);
    loadAssets(gl, assets, model).then(({ near, far, weights }) => {
      if (cancelled) return;
      const next = new Rig(near, far, weights, INSTANCES);
      next.model = model;
      disposeOtherVariants();
      setRig(next);
    }).catch((e: Error) => setError(`${ASSET_SOURCES[assets].label} (${model}): ${e.message}`));
    return () => { cancelled = true; };
  }, [gl, assets, model]);

  useEffect(() => {
    if (!rig) return;
    rigRef = rig;
    world.add(rig.root);
    const sync = () => {
      const s = usePlayground.getState();
      rig.apply(s.sets, s.snowTown, s.snowOverrides);
      rig.setVisibleCount(s.layout === 'street' ? INSTANCES.length : 1);
      rig.setLod(s.lod);
      rig.setGlow(LIGHTS[s.light].glow);
    };
    sync();
    const unsubscribe = usePlayground.subscribe((s, prev) => {
      if (s.sets !== prev.sets || s.snowTown !== prev.snowTown || s.snowOverrides !== prev.snowOverrides || s.layout !== prev.layout
        || s.lod !== prev.lod || s.light !== prev.light) sync();
    });
    return () => { unsubscribe(); rig.dispose(); if (rigRef === rig) rigRef = null; };
  }, [rig, world]);

  useEffect(() => { if (error) usePlayground.setState({ message: error }); }, [error]);

  useFrame(() => {
    const { view } = usePlayground.getState();
    gl.info.autoReset = false;
    gl.info.reset();
    if (rig && view === 'split') {
      const half = Math.floor(size.width / 2);
      gl.setScissorTest(true);
      rig.assign('A');
      gl.setScissor(0, 0, half, size.height);
      gl.render(world, camera);
      rig.assign('B');
      gl.setScissor(half, 0, size.width - half, size.height);
      gl.render(world, camera);
      gl.setScissorTest(false);
    } else {
      rig?.assign(view === 'B' ? 'B' : 'A');
      gl.render(world, camera);
    }
    stats.calls = gl.info.render.calls;
    stats.triangles = gl.info.render.triangles;
    stats.frames += 1;
    const now = performance.now();
    if (now - stats.since >= 500) {
      stats.fps = (stats.frames * 1000) / (now - stats.since);
      stats.frames = 0;
      stats.since = now;
    }
  }, 1);
  return null;
}

function Setup() {
  const { gl, camera, controls } = useThree();
  useEffect(() => { initTextures(gl, () => {}); }, [gl]);
  // dev-only page: fixed viewpoints and numbers for automated before/after captures
  useEffect(() => {
    (window as unknown as { __pgStats: () => unknown }).__pgStats = () => ({
      timings, textures: textureMemoryBytes(), textureTimes: textureLoadTimes(), fps: stats.fps, calls: stats.calls,
      triangles: stats.triangles, modelTriangles: rigRef?.modelTriangles, ready: !!rigRef, model: rigRef?.model,
    });
    // e.g. __pgSet({ light: 'night' }): lighting presets for the automated dusk / twilight / night captures
    (window as unknown as { __pgSet: (patch: object) => void }).__pgSet = (patch) => usePlayground.setState(patch);
    (window as unknown as { __pgView: (p: number[], t: number[]) => void }).__pgView = (p, t) => {
      camera.position.set(p[0], p[1], p[2]);
      const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
      c?.target.set(t[0], t[1], t[2]);
      c?.update();
    };
  }, [camera, controls]);
  return null;
}

function StatsOverlay() {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const { bytes, count, format } = textureMemoryBytes();
      const tris = rigRef?.modelTriangles ?? [0, 0, 0];
      const s = usePlayground.getState();
      const load = Object.entries(timings).filter(([k]) => k.startsWith(`${s.assets}:${s.model}:`)).map(([k, v]) => `${k.split(':')[2]} ${v.toFixed(0)} ms`).join(', ');
      if (ref.current) {
        ref.current.textContent = `${stats.fps.toFixed(0)} fps · ${stats.calls} draw calls · ${stats.triangles.toLocaleString()} triangles drawn (incl. shadow pass)\n`
          + `${s.model} triangles: detailed ${tris[0].toLocaleString()} · medium ${tris[1].toLocaleString()} · distant ${tris[2].toLocaleString()}\n`
          + `textures: ${count} loaded, ${(bytes / 1048576).toFixed(1)} MB GPU (${format || '-'})\n`
          + `${ASSET_SOURCES[s.assets].label}${load ? ` · load ${load}` : ''}`;
      }
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  return <pre ref={ref} data-testid="pg-stats" style={{ position: 'fixed', left: 12, bottom: 12, margin: 0, padding: '6px 10px', background: '#000a',
    color: '#e8e2d4', font: '12px/1.4 monospace', borderRadius: 6, pointerEvents: 'none' }} />;
}

function Labels() {
  const view = usePlayground((s) => s.view);
  const editing = usePlayground((s) => s.editing);
  const light = usePlayground((s) => s.light);
  const tag = (text: string, style: React.CSSProperties) => (
    <div style={{ position: 'fixed', top: 12, padding: '4px 10px', background: '#000a', color: '#fff', font: '13px sans-serif', borderRadius: 6, ...style }}>{text}</div>
  );
  const lightNote = light === 'day' ? ' · daylight is for inspection only' : '';
  if (view !== 'split') return tag(`Showing set ${view} · editing ${editing}${lightNote}`, { left: 12 });
  return (
    <>
      <div style={{ position: 'fixed', top: 0, bottom: 0, left: '50%', width: 2, background: '#fff8', pointerEvents: 'none' }} />
      {tag(`A${editing === 'A' ? ' (editing)' : ''}${lightNote}`, { left: 12 })}
      {tag(`B${editing === 'B' ? ' (editing)' : ''}`, { left: 'calc(50% + 12px)' })}
    </>
  );
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

function Message() {
  const message = usePlayground((s) => s.message);
  if (!message) return null;
  return <div data-testid="pg-message" style={{ position: 'fixed', left: 12, top: 48, padding: '4px 10px', background: '#000a', color: '#ffd27a',
    font: '13px sans-serif', borderRadius: 6 }}>{message}</div>;
}

export default function Playground() {
  const file = useRef<HTMLInputElement>(null);
  const cafeFile = useRef<HTMLInputElement>(null);
  const subject = usePlayground((s) => s.subject);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    document.title = 'Material Playground · Himalayan Town (dev)';
    fetch(HOUSE_URL, { method: 'HEAD' }).then((r) => setMissing(!r.ok || !(r.headers.get('content-type') ?? '').includes('model/gltf')
      && !(r.headers.get('content-type') ?? '').includes('octet'))).catch(() => setMissing(true));
  }, []);

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas shadows camera={{ position: [11, 5, 15], fov: 45, near: 0.1, far: 600 }} gl={{ antialias: true }}>
        <Setup />
        <Lighting />
        {subject === 'house' && !missing && <Houses />}
        {subject === 'cafe' && <CafeSubject />}
        <OrbitControls makeDefault target={[0, 3, 0]} minDistance={1.5} maxDistance={220} maxPolarAngle={Math.PI * 0.495} />
      </Canvas>
      <Leva titleBar={{ title: 'Material Playground' }} theme={{ sizes: { rootWidth: '380px', controlWidth: '170px' } }} />
      <LevaTypeControls />
      <LevaViewControls onExport={() => download(usePlayground.getState().exportText(), 'material-presets.json')}
        onImport={() => file.current?.click()} />
      <LevaLookControls />
      {subject === 'cafe' && <LevaCafeControls onExport={() => download(usePlayground.getState().exportCafeExtras(), 'cafe-finishes.json')} onImport={() => cafeFile.current?.click()} />}
      <LevaSnowControls />
      {SLOTS.map((slot, i) => <LevaSlotControls key={slot.id} slot={slot} order={i + 2} />)}
      <input ref={file} type="file" accept="application/json,.json" style={{ display: 'none' }} data-testid="pg-import"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) usePlayground.getState().importPresets(await f.text());
        }} />
      <input ref={cafeFile} type="file" accept="application/json,.json" style={{ display: 'none' }} data-testid="pg-import-cafe"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) usePlayground.getState().importCafeExtras(await f.text());
        }} />
      <Labels />
      <Message />
      <StatsOverlay />
      {subject === 'house' && missing && (
        <div style={{ position: 'fixed', inset: '30% 20% auto', padding: 16, background: '#000c', color: '#fff', font: '14px sans-serif', borderRadius: 8 }}>
          House model not found at <code>{HOUSE_URL}</code>. Build it from the project root:<br />
          <code>python tools/blender/run.py tools/blender/build_all.py -- --config tools/blender/buildings.json --out assets-src/models/buildings</code>
        </div>
      )}
    </div>
  );
}
