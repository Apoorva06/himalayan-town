/**
 * The shared stream in the V04 town (W08.1 StreamWorld, laid along layout revision 2): the distant waterfall, the rocky
 * upstream, the spring pool with its reflection spot and ritual space, the café reach (the café's own data), the explorers'
 * bridge and its "For the Curious" sign, the stone steps up to the stargazing terrace, the calm village stretch and the
 * cascade into the forest.
 * - Its lanterns are fake light (glow sprites and ground pools): no real lights, so the town's light count never changes.
 * - Reflections are device-adaptive: a short FPS probe after the town is shown picks the tier (low: baked cube maps;
 *   high: planar mirrors on the pool and the bridge reach); the cube maps are baked again when the light changes.
 * - Its four water loops load only after the first click or key press (browser rule; the town's sound engine comes later).
 * - The town draws its own sky, mountains and flat snow, so the stream's terrain, backdrop and sky are left out; the café's
 *   own trench water and banks are hidden (the stream draws the same reach from the same data).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { StreamWorld } from '../stream/world';
import { StreamAudio } from '../stream/audio';
import { chooseTier, medianFps, type TierResult } from '../stream/quality';
import { STREAM_TOWN } from './streamGround';
import { townVegetationOff } from '../landscape/townVegetation';
import { terrainOn } from '../terrain/terrain';
import { useTown, type Light } from './store';
import { SKIES } from './TownSky';
import { compileForFrame } from '../../app/loading/compileForFrame';

/**
 * What the stream's cheap reflection is baked from: the town's sky gradient for the light (zenith, horizon, the glow toward
 * the sun), not the whole town. Baking the whole town rendered every town material into a cube render target, which
 * compiled a second variant of each shader at once (a 17 s freeze on the laptop's D3D11 driver). The high tier's planar
 * mirrors still reflect the real scene.
 */
const bakeScenes = new Map<Light, THREE.Scene>();
function bakeSky(light: Light): THREE.Scene {
  let s = bakeScenes.get(light);
  if (s) return s;
  const k = SKIES[light];
  const geo = new THREE.SphereGeometry(300, 32, 16);
  const pos = geo.attributes.position, col: number[] = [];
  const zen = new THREE.Color(k.zenith), hor = new THREE.Color(k.horizon), glow = new THREE.Color(k.glow), c = new THREE.Color();
  const sun = new THREE.Vector3(...k.sunPos).normalize(), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    c.copy(hor).lerp(zen, Math.max(0, v.y) ** 0.6);
    c.lerp(glow, Math.max(0, v.dot(sun)) ** 6 * k.glowStrength);
    if (v.y < 0) c.copy(hor).multiplyScalar(0.55);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s = new THREE.Scene();
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  bakeScenes.set(light, s);
  return s;
}

export const streamStats = (window as unknown as { __streamStats?: unknown }).__streamStats = { tier: null as TierResult | null, bakeMs: 0, cafeTrenchHidden: 0, audio: null as StreamAudio['status'] | null, describe: null as unknown };

function deviceInfo(gl: THREE.WebGLRenderer, fps: number) {
  const ctx = gl.getContext();
  const ext = ctx.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER));
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen.width, window.screen.height) < 820;
  const uaMobile = (navigator as unknown as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
  return { renderer, maxTextureSize: gl.capabilities.maxTextureSize, mobile: uaMobile ?? (coarse && small), fps,
    deviceMemoryGb: (navigator as unknown as { deviceMemory?: number }).deviceMemory };
}

/**
 * One StreamWorld per renderer, kept for the page's life: its surface layer patches the shared library materials once, so
 * building it twice (React StrictMode, switching arrangements) would patch them twice and break their shaders.
 */
const BROADLEAF = new Set(['poplar', 'willow', 'wild_cherry']);
let built: { gl: THREE.WebGLRenderer; world: StreamWorld } | null = null;
function streamWorldFor(gl: THREE.WebGLRenderer): StreamWorld {
  if (built?.gl === gl) return built.world;
  const w = new StreamWorld(gl, { config: STREAM_TOWN });
  for (const name of ['terrain', 'mountain_backdrop', 'sky']) w.root.getObjectByName(name)?.removeFromParent();
  // the stream's vegetation stand-ins are deliberately see-through placeholders; in the town they read as stray translucent
  // blocks (a beige "poplar" column by the balcony). Keep the conifers, solid; leave out the broadleaf placeholders (poplar,
  // willow, wild cherry: bare or not in blossom in December) until the vegetation library's trees fill their slots.
  // with the town's library vegetation the slots are filled by its trees (landscape/streamTrees.ts)
  if (!townVegetationOff && terrainOn) w.root.getObjectByName('vegetation_slots')?.removeFromParent();
  w.root.getObjectByName('vegetation_slots')?.children.forEach((tree) => {
    const species = (tree.userData.vegetation_slot as { species?: string } | undefined)?.species ?? '';
    if (BROADLEAF.has(species)) { tree.visible = false; return; }
    tree.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.transparent) { m.transparent = false; m.opacity = 1; m.depthWrite = true; m.needsUpdate = true; }
    });
  });
  built = { gl, world: w };
  return w;
}

export function TownStream({ light }: { light: Light }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const world = useMemo(() => streamWorldFor(gl), [gl]);
  // shown with the town: its shaders compile in the town's one reveal pass. Switched in later (the placement tool's
  // Current -> Suggested): compile them first without blocking, then add it, so the page never freezes on a compile.
  const [ready, setReady] = useState(() => !useTown.getState().revealed);
  useEffect(() => {
    if (ready) return;
    let live = true;
    compileForFrame(gl, world.root, camera, scene).catch(() => {}).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [ready, gl, world, camera, scene]);
  const revealed = useTown((s) => s.revealed);
  // the look follows the town's light; the cube maps are baked again once the town is shown
  useEffect(() => {
    world.setLook(light);
    if (revealed) streamStats.bakeMs = world.bakeEnvironment(bakeSky(light));
  }, [light, revealed, world]);
  // sound: only after a user gesture
  const audio = useRef<StreamAudio | null>(null);
  useEffect(() => {
    const start = () => {
      if (audio.current) return;
      audio.current = new StreamAudio(world.cfg, world.samples);
      void audio.current.start();
      streamStats.audio = audio.current.status;
    };
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => { window.removeEventListener('pointerdown', start); window.removeEventListener('keydown', start); audio.current?.dispose(); audio.current = null; };
  }, [world]);
  const probe = useRef<{ frames: number[]; until: number } | null>(null);
  const frame = useRef(0);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    dt = Math.min(dt, 0.1);
    world.update(dt, state.clock.elapsedTime);
    // the FPS probe (3 s after the town is shown), then the reflection tier
    if (revealed && !streamStats.tier) {
      if (!probe.current) probe.current = { frames: [], until: performance.now() + 3000 };
      probe.current.frames.push(dt * 1000);
      if (performance.now() > probe.current.until) {
        const t = (streamStats.tier = chooseTier(deviceInfo(gl, medianFps(probe.current.frames)), 'auto'));
        if (t.tier === 'high' || t.poolMirrorOnLow) {
          // planar mirrors render the town into a render target: compile that variant of every shader first, without
          // blocking (the compile starts with the render target bound, so the programs match), then switch them on
          const rt = new THREE.WebGLRenderTarget(4, 4);
          gl.setRenderTarget(rt);
          const done = gl.compileAsync(state.scene, state.camera);
          gl.setRenderTarget(null);
          done.catch(() => {}).finally(() => { rt.dispose(); world.setTier(t.tier, t.poolMirrorOnLow); streamStats.describe = world.describe(); });
        } else {
          world.setTier(t.tier, t.poolMirrorOnLow);
          streamStats.describe = world.describe();
        }
      }
    }
    // the café draws its own trench for the same reach: hide its water, banks and wall (below ground), once it is in
    if (!streamStats.cafeTrenchHidden && frame.current++ % 60 === 0) {
      const cafe = state.scene.getObjectByName('venue-international_cafe');
      if (cafe) {
        const box = new THREE.Box3();
        cafe.updateMatrixWorld(true);
        // heights from the café's own floor: on the terrain it stands metres up, and its flat blue water then covered the
        // stream's moving water (11 Dec 2026)
        const floor = cafe.getWorldPosition(new THREE.Vector3()).y;
        cafe.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.geometry) return;
          box.setFromObject(m);
          if (box.max.y - floor < 0.05 && box.min.y - floor < -0.4) { m.visible = false; streamStats.cafeTrenchHidden++; }
        });
      }
    }
    if (audio.current) {
      state.camera.getWorldDirection(dir);
      audio.current.update({ x: state.camera.position.x, z: state.camera.position.z, yaw: Math.atan2(dir.x, -dir.z) }, dt);
    }
  });
  return ready ? <primitive object={world.root} /> : null;
}
