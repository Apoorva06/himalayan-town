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
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { StreamWorld } from '../stream/world';
import { StreamAudio } from '../stream/audio';
import { chooseTier, medianFps, type TierResult } from '../stream/quality';
import { STREAM_TOWN } from './streamGround';
import { useTown, type Light } from './store';

export const streamStats = { tier: null as TierResult | null, bakeMs: 0, cafeTrenchHidden: 0, audio: null as StreamAudio['status'] | null, describe: null as unknown };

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
let built: { gl: THREE.WebGLRenderer; world: StreamWorld } | null = null;
function streamWorldFor(gl: THREE.WebGLRenderer): StreamWorld {
  if (built?.gl === gl) return built.world;
  const w = new StreamWorld(gl, { config: STREAM_TOWN });
  for (const name of ['terrain', 'mountain_backdrop', 'sky']) w.root.getObjectByName(name)?.removeFromParent();
  built = { gl, world: w };
  return w;
}

export function TownStream({ light }: { light: Light }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const world = useMemo(() => streamWorldFor(gl), [gl]);
  const revealed = useTown((s) => s.revealed);
  // the look follows the town's light; the cube maps are baked again once the town is shown
  useEffect(() => {
    world.setLook(light);
    if (revealed) streamStats.bakeMs = world.bakeEnvironment(scene);
  }, [light, revealed, world, scene]);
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
        streamStats.tier = chooseTier(deviceInfo(gl, medianFps(probe.current.frames)), 'auto');
        world.setTier(streamStats.tier.tier, streamStats.tier.poolMirrorOnLow);
        streamStats.describe = world.describe();
      }
    }
    // the café draws its own trench for the same reach: hide its water, banks and wall (below ground), once it is in
    if (!streamStats.cafeTrenchHidden && frame.current++ % 60 === 0) {
      const cafe = state.scene.getObjectByName('venue-international_cafe');
      if (cafe) {
        const box = new THREE.Box3();
        cafe.updateMatrixWorld(true);
        cafe.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.geometry) return;
          box.setFromObject(m);
          if (box.max.y < 0.05 && box.min.y < -0.4) { m.visible = false; streamStats.cafeTrenchHidden++; }
        });
      }
    }
    if (audio.current) {
      state.camera.getWorldDirection(dir);
      audio.current.update({ x: state.camera.position.x, z: state.camera.position.z, yaw: Math.atan2(dir.x, -dir.z) }, dt);
    }
  });
  return <primitive object={world.root} />;
}
