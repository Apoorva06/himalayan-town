/**
 * Stream playground (W08.1), developer only: /?stream=1 on the dev server. Not part of production builds (main.tsx gates it
 * behind import.meta.env.DEV, and it is lazy-loaded).
 *
 * Fly through each section, walk at eye level beside a 1.7 m person, switch light moods, snow, ice, reflection tier and
 * sound, and look at the waterfall from the square. URL options for captures:
 *   &view=bridge&look=evening&tier=high&snow=0.25&ice=1&ui=0
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Leva, button, useControls } from 'leva';
import * as THREE from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import { libraryMaterialsReady } from '../../materials';
import { StreamWorld } from '../../world/stream/world';
import { StreamAudio } from '../../world/stream/audio';
import { LOOKS, type LookId } from '../../world/stream/looks';
import { chooseTier, medianFps, type TierChoice, type TierResult } from '../../world/stream/quality';
import { nearLength, sampleAtU } from '../../world/stream/spline';
import { VIEWS, type ViewId } from './views';

const params = new URLSearchParams(window.location.search);
const num = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);

type Mode = 'orbit' | 'walk' | 'eye' | 'fly';

/** Live numbers (outside React): written by the render loop, read by the overlay and the capture script. */
const live = {
  fps: 0, calls: 0, triangles: 0, frames: 0, since: performance.now(), frameMs: [] as number[],
  tier: null as TierResult | null, bakeMs: 0, compileMs: 0, ready: false, mode: 'orbit' as Mode, view: '' as string,
  gains: [] as number[],
};

let world: StreamWorld | null = null;
let audio: StreamAudio | null = null;

function Person({ person }: { person: React.RefObject<THREE.Group | null> }) {
  // a 1.7 m person for scale: boots, trousers, a long wool coat, a red scarf, a head
  const coat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5b4a3e', roughness: 0.95 }), []);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.9 }), []);
  const scarf = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a3323a', roughness: 0.95 }), []);
  const skin = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b98a6c', roughness: 0.8 }), []);
  return (
    <group ref={person} name="person_1_7m">
      <mesh position={[-0.09, 0.42, 0]} material={dark} castShadow><cylinderGeometry args={[0.07, 0.065, 0.84, 8]} /></mesh>
      <mesh position={[0.09, 0.42, 0]} material={dark} castShadow><cylinderGeometry args={[0.07, 0.065, 0.84, 8]} /></mesh>
      <mesh position={[0, 1.05, 0]} material={coat} castShadow><cylinderGeometry args={[0.2, 0.25, 0.75, 12]} /></mesh>
      <mesh position={[0, 1.39, 0]} material={coat} castShadow><sphereGeometry args={[0.2, 12, 8]} /></mesh>
      <mesh position={[0, 1.47, 0]} material={scarf}><torusGeometry args={[0.1, 0.045, 6, 12]} /></mesh>
      <mesh position={[0, 1.6, 0]} material={skin} castShadow><sphereGeometry args={[0.105, 14, 10]} /></mesh>
      <mesh position={[0, 1.67, -0.01]} material={dark}><sphereGeometry args={[0.108, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
    </group>
  );
}

function Stars({ amount }: { amount: number }) {
  const geometry = useMemo(() => {
    const pts: number[] = [];
    let s = 4242;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1600; i++) {
      const th = rnd() * Math.PI * 2, y = 0.1 + rnd() * 0.9, r = Math.sqrt(1 - y * y);
      pts.push(Math.cos(th) * r * 500, y * 500, Math.sin(th) * r * 500);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  if (!amount) return null;
  return <points geometry={geometry}><pointsMaterial color="#ffffff" size={1.5} sizeAttenuation={false} transparent opacity={0.85 * amount} fog={false} /></points>;
}

function Lights({ look }: { look: LookId }) {
  const L = LOOKS[look];
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    scene.fog = new THREE.FogExp2(L.fog.color, L.fog.density);
    scene.background = new THREE.Color(L.fog.color);
  }, [L, scene]);
  useFrame(({ camera }) => {
    // keep the shadow box around what the camera looks at
    const s = sun.current;
    if (!s) return;
    const target = new THREE.Vector3(0, 0, -12).applyQuaternion(camera.quaternion).add(camera.position);
    s.target.position.copy(target);
    s.position.copy(target).add(new THREE.Vector3(...L.sun.dir).multiplyScalar(60));
    s.target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight args={[L.hemi.sky, L.hemi.ground, L.hemi.intensity]} />
      <directionalLight ref={sun} color={L.sun.color} intensity={L.sun.intensity} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} shadow-camera-far={160}
        shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <Stars amount={L.stars} />
    </>
  );
}

const keys = new Set<string>();
window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function Scene({ look, mode, view, snow, ice, moss, tierChoice, person }: {
  look: LookId; mode: Mode; view: ViewId; snow: number; ice: number; moss: number; tierChoice: TierChoice; person: React.RefObject<THREE.Group | null>;
}) {
  const { gl, scene, camera } = useThree();
  const controls = useRef<OrbitImpl>(null);
  const [built, setBuilt] = useState(0);
  const walk = useRef({ x: 38.6, z: -38.6, yaw: Math.PI * 0.6, pitch: -0.25, fly: 2 });
  const probe = useRef<{ until: number; frames: number[] } | null>(null);
  const pose = useRef({ kneel: false, self: false });

  useEffect(() => {
    const w = new StreamWorld(gl, { cafeStandIn: true });
    world = w;
    scene.add(w.root);
    audio = new StreamAudio(w.cfg, w.samples);
    setBuilt((b) => b + 1);
    let cancelled = false;
    // behind the loading screen: textures and rocks, then a non-blocking shader compile, then the one-off cube-map bake
    Promise.all([libraryMaterialsReady(), w.ready]).then(() => w.prepare(scene, camera)).then((t) => {
      if (cancelled) return;
      live.bakeMs = t.bakeMs;
      live.compileMs = t.compileMs;
      // the FPS probe: ~1.5 s of frames with the cheap reflection, then pick the tier
      probe.current = { until: performance.now() + 1500, frames: [] };
    });
    return () => { cancelled = true; scene.remove(w.root); w.dispose(); audio?.dispose(); world = null; };
  }, [gl, scene, camera]);

  useEffect(() => { world?.setLook(look); if (world && live.ready) live.bakeMs = world.bakeEnvironment(scene); }, [look, built, scene]);
  useEffect(() => { world?.setSnow({ coverage: snow }); }, [snow, built]);
  useEffect(() => { world?.setSnow({ moss }); }, [moss, built]);
  useEffect(() => { world?.setIce(ice); }, [ice, built]);
  useEffect(() => {
    if (!world || !live.tier) return;
    const t = chooseTier(lastDevice(gl), tierChoice);
    live.tier = t;
    world.setTier(t.tier, t.poolMirrorOnLow);
  }, [tierChoice, built, gl]);

  // go to a named view
  useEffect(() => {
    const v = VIEWS[view];
    if (!v) return;
    live.view = view;
    camera.position.set(...v.camera);
    controls.current?.target.set(...v.target);
    controls.current?.update();
    camera.lookAt(...v.target);
    if (v.person) { walk.current.x = v.person[0]; walk.current.z = v.person[1]; walk.current.yaw = v.person[2]; }
    pose.current = { kneel: v.pose === 'kneel', self: !!v.selfView };
    if (camera instanceof THREE.PerspectiveCamera) { camera.fov = v.fov ?? 50; camera.updateProjectionMatrix(); }
  }, [view, camera, built]);

  useFrame((state, dt) => {
    const w = world;
    if (!w) return;
    dt = Math.min(dt, 0.1);
    w.update(dt, state.clock.elapsedTime);
    live.mode = mode;

    // the FPS probe, then the automatic tier
    if (probe.current) {
      probe.current.frames.push(dt * 1000);
      if (performance.now() > probe.current.until) {
        const fps = medianFps(probe.current.frames);
        deviceFps = fps;
        live.tier = chooseTier(lastDevice(gl), tierChoice);
        w.setTier(live.tier.tier, live.tier.poolMirrorOnLow);
        probe.current = null;
        live.ready = true;
      }
    }

    // the person: walk with WASD / arrows in walk and eye modes; otherwise stands where the view put them
    const p = walk.current;
    if (mode === 'walk' || mode === 'eye') {
      const turn = (keys.has('arrowleft') || keys.has('q') ? 1 : 0) - (keys.has('arrowright') || keys.has('e') ? 1 : 0);
      p.yaw += turn * dt * 1.8;
      const fwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      const side = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
      const speed = keys.has('shift') ? 3.2 : 1.4;
      const dx = (-Math.sin(p.yaw) * fwd + Math.cos(p.yaw) * side) * speed * dt;
      const dz = (-Math.cos(p.yaw) * fwd - Math.sin(p.yaw) * side) * speed * dt;
      if (!w.blocked(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
      else if (!w.blocked(p.x + dx, p.z)) p.x += dx;
      else if (!w.blocked(p.x, p.z + dz)) p.z += dz;
    }
    const y = w.heightAt(p.x, p.z);
    const body = person.current;
    if (body) {
      body.position.set(p.x, y, p.z);
      const kneel = pose.current.kneel && mode === 'orbit';
      // kneeling at the pool's edge: lower and lean forward over the water
      body.rotation.set(kneel ? -0.5 : 0, p.yaw, 0, 'YXZ');
      body.scale.set(1, kneel ? 0.62 : 1, 1);
      body.visible = mode !== 'fly';
      const self = (pose.current.self && mode === 'orbit') || mode === 'eye';
      body.traverse((o) => o.layers.set(self ? 1 : 0));
    }

    if (mode === 'walk') {
      const back = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)).multiplyScalar(3.4);
      camera.position.lerp(new THREE.Vector3(p.x + back.x, y + 2.1, p.z + back.z), 1 - Math.exp(-dt * 6));
      camera.lookAt(p.x, y + 1.3, p.z);
    } else if (mode === 'eye') {
      camera.position.set(p.x - Math.sin(p.yaw) * 0.02, y + 1.6, p.z - Math.cos(p.yaw) * 0.02);
      camera.lookAt(p.x - Math.sin(p.yaw) * 4, y + 1.6 + Math.tan(p.pitch) * 4, p.z - Math.cos(p.yaw) * 4);
    } else if (mode === 'fly') {
      // fly-through: along the stream from the rocky upstream to the cascade, 3 m/s
      p.fly += dt * 3;
      const total = nearLength(w.samples);
      const start = sampleAtU(w.samples, 2).s;
      const s = start + (p.fly % total);
      const at = w.samples.find((q) => q.s >= s) ?? w.samples[w.samples.length - 1];
      const ahead = w.samples.find((q) => q.s >= s + 9) ?? w.samples[w.samples.length - 1];
      camera.position.lerp(new THREE.Vector3(at.x + at.nx * 1.8, at.level + 2.6, at.z + at.nz * 1.8), 1 - Math.exp(-dt * 3));
      camera.lookAt(ahead.x, ahead.level + 0.4, ahead.z);
    }

    // sound follows the camera (the listener)
    if (audio) {
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      audio.update({ x: camera.position.x, z: camera.position.z, yaw: Math.atan2(dir.x, -dir.z) }, dt);
      live.gains = audio.gains();
    }

    // stats: render ourselves so gl.info counts the whole frame (mirror passes included)
    gl.info.autoReset = false;
    gl.info.reset();
    gl.render(scene, camera);
    live.calls = gl.info.render.calls;
    live.triangles = gl.info.render.triangles;
    live.frames += 1;
    live.frameMs.push(dt * 1000);
    if (live.frameMs.length > 120) live.frameMs.shift();
    const now = performance.now();
    if (now - live.since >= 500) { live.fps = (live.frames * 1000) / (now - live.since); live.frames = 0; live.since = now; }
  }, 1);

  return <OrbitControls ref={controls} enabled={mode === 'orbit'} makeDefault enableDamping={false} maxDistance={400} />;
}

// ------------------------------------------------------------ device detection (DOM side; the decision is pure, quality.ts)

let deviceFps = Infinity;
let deviceCache: { renderer: string; maxTextureSize: number; mobile: boolean; deviceMemoryGb?: number } | null = null;
function lastDevice(gl: THREE.WebGLRenderer) {
  if (!deviceCache) {
    const ctx = gl.getContext();
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER));
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const small = Math.min(window.screen.width, window.screen.height) < 820;
    const uaMobile = (navigator as unknown as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
    const forced = params.get('mobile');
    deviceCache = {
      renderer: params.get('gpu') ?? renderer,
      maxTextureSize: gl.capabilities.maxTextureSize,
      mobile: forced !== null ? forced === '1' : uaMobile ?? (coarse && small),
      deviceMemoryGb: (navigator as unknown as { deviceMemory?: number }).deviceMemory,
    };
  }
  return { ...deviceCache, fps: deviceFps };
}

/** Covers the start-up work (textures, rocks, shader compile, cube-map bake, FPS probe) so it is never seen as a freeze. */
function Loading() {
  const [done, setDone] = useState(false);
  useEffect(() => { const id = setInterval(() => { if (live.ready) { setDone(true); clearInterval(id); } }, 200); return () => clearInterval(id); }, []);
  if (done) return null;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: '#141824', color: '#e8e4dc', font: '15px/1.5 system-ui, sans-serif' }}>
      <div>Preparing the stream… <span style={{ opacity: 0.6 }}>(shaders, reflections, a quick frame-rate check)</span></div>
    </div>
  );
}

function Overlay() {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((t) => t + 1), 500); return () => clearInterval(id); }, []);
  const d = world?.describe();
  const mem = (window as unknown as { __streamMem?: () => number }).__streamMem?.() ?? 0;
  return (
    <div style={{ position: 'absolute', left: 12, bottom: 12, padding: '8px 10px', background: 'rgba(10,12,20,0.72)', color: '#e8e4dc', font: '12px/1.45 system-ui, sans-serif', borderRadius: 6, maxWidth: 520, pointerEvents: 'none' }}>
      <div style={{ fontWeight: 600 }}>Stream playground (W08.1) · dev only</div>
      <div>{live.fps.toFixed(0)} fps · {live.calls} draw calls · {(live.triangles / 1000).toFixed(1)}k triangles · GPU ~{(mem / 1048576).toFixed(1)} MB</div>
      <div>Tier: {live.tier ? `${live.tier.tier} (${live.tier.gpu} GPU)` : 'measuring…'} · mirrors: {d?.sections.filter((s) => s.mirrorOn).map((s) => s.mirror).join(', ') || 'none'} · compile {live.compileMs.toFixed(0)} ms, env bake {live.bakeMs.toFixed(0)} ms</div>
      {live.tier && <div style={{ opacity: 0.75 }}>{live.tier.reasons.join(' · ')}</div>}
      <div style={{ opacity: 0.75 }}>Walk/eye modes: W A S D, Q E to turn, Shift to hurry. Sound starts on your first click.</div>
    </div>
  );
}

export default function StreamPlayground() {
  const person = useRef<THREE.Group>(null);
  const initialView = (params.get('view') as ViewId) ?? 'overview';
  const [view, setView] = useState<ViewId>(initialView in VIEWS ? initialView : 'overview');
  const ui = params.get('ui') !== '0';
  const [{ look, mode, snow, ice, moss, tier, sound, volume }, set] = useControls(() => ({
    look: { value: (params.get('look') as LookId) ?? 'dusk', options: Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [v.label, k])) as Record<string, LookId>, label: 'Light' },
    mode: { value: (params.get('mode') as Mode) ?? 'orbit', options: { 'Orbit / free': 'orbit', 'Walk (behind the person)': 'walk', 'Eye level (1.6 m)': 'eye', 'Fly-through': 'fly' } as Record<string, Mode>, label: 'Camera' },
    snow: { value: num('snow', 0.25), min: 0, max: 0.6, step: 0.01, label: 'Snow' },
    ice: { value: num('ice', 1), min: 0, max: 1.6, step: 0.05, label: 'Ice at calm edges' },
    moss: { value: num('moss', 0.6), min: 0, max: 1, step: 0.05, label: 'Moss' },
    tier: { value: (params.get('tier') as TierChoice) ?? 'auto', options: { Auto: 'auto', 'Low (cube maps)': 'low', 'High (planar mirrors)': 'high' } as Record<string, TierChoice>, label: 'Reflections' },
    sound: { value: false, label: 'Sound' },
    volume: { value: 0.8, min: 0, max: 1, step: 0.05, label: 'Volume' },
  }));
  useControls('Views', () => Object.fromEntries(Object.entries(VIEWS).map(([id, v]) => [v.label, button(() => setView(id as ViewId))])));

  useEffect(() => {
    if (!sound) { audio?.setEnabled(false); return; }
    void audio?.start();
    audio?.setEnabled(true);
  }, [sound]);
  useEffect(() => { audio?.setVolume(volume); }, [volume]);

  // the capture script's handle
  useEffect(() => {
    const api = {
      setView: (v: ViewId) => setView(v),
      set: (patch: Record<string, unknown>) => set(patch as never),
      stats: () => ({ fps: live.fps, calls: live.calls, triangles: live.triangles, tier: live.tier, bakeMs: live.bakeMs, compileMs: live.compileMs, ready: live.ready, view: live.view,
        frameMs: [...live.frameMs], world: world?.describe(), gains: live.gains, audio: audio?.status }),
      ready: () => live.ready,
    };
    (window as unknown as { __stream: typeof api }).__stream = api;
  }, [set]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#111' }} onPointerDown={() => { if (sound) void audio?.start(); }}>
      <Leva hidden={!ui} collapsed={false} titleBar={{ title: 'Stream playground' }} />
      <Canvas shadows camera={{ position: [40, 8, -10], fov: 50, near: 0.05, far: 1400 }} gl={{ antialias: true, powerPreference: 'high-performance' }}
        dpr={[1, Math.min(2, window.devicePixelRatio)]} onCreated={({ gl }) => {
          (window as unknown as { __streamMem: () => number }).__streamMem = () => estimateGpu(gl);
        }}>
        <Lights look={look} />
        <Scene look={look} mode={mode} view={view} snow={snow} ice={ice} moss={moss} tierChoice={tier} person={person} />
        <Person person={person} />
      </Canvas>
      {ui && <Overlay />}
      <Loading />
    </div>
  );
}

/** GPU memory estimate: geometry buffers and textures three.js holds, plus the stream's render targets. */
function estimateGpu(gl: THREE.WebGLRenderer): number {
  let bytes = world?.gpuExtraBytes() ?? 0;
  const seenGeo = new Set<THREE.BufferGeometry>(), seenTex = new Set<THREE.Texture>();
  world?.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !seenGeo.has(m.geometry)) {
      seenGeo.add(m.geometry);
      for (const a of Object.values(m.geometry.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
      if (m.geometry.index) bytes += m.geometry.index.array.byteLength;
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) bytes += (m as unknown as THREE.InstancedMesh).instanceMatrix.array.byteLength;
    }
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) for (const v of Object.values(mat)) {
      const t = v as THREE.Texture;
      if (t && t.isTexture && !seenTex.has(t) && t.image) {
        seenTex.add(t);
        const img = t.image as { width?: number; height?: number };
        // compressed (KTX2/ETC1S -> ~1 byte/px on GPU after transcoding to BC/ETC) vs RGBA8 4 bytes/px, plus mips
        const bpp = (t as THREE.CompressedTexture).isCompressedTexture ? 1 : 4;
        bytes += (img.width ?? 0) * (img.height ?? 0) * bpp * 1.33;
      }
    }
  });
  void gl;
  return bytes;
}
