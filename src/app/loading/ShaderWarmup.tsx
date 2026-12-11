import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { compileForFrame, warmupHold } from './compileForFrame';

/**
 * Town-wide shader warm-up (shared loading strategy, 4 Dec 2026; docs/perf/LOADING_STALLS.md).
 *
 * Why: three.js turns each kind of material into a GPU "shader program" the first time an object using it is drawn. On the
 * Dell (Chrome, Direct3D 11) building one takes 50-500 ms and blocks the frame, so the first look at a venue froze the town
 * for 1-13 s (profiled: shader compilation was the largest single cause of the stalls; texture uploads, model parsing and the
 * network were small by comparison).
 *
 * What it does: after the first frame, it asks the renderer to prepare the shaders of everything in the town that is already
 * loaded but not yet drawn, with renderer.compileAsync on the whole scene. That uses the browser's
 * KHR_parallel_shader_compile extension: the driver compiles on its own threads while the town keeps animating, so the cost
 * moves off the frame instead of onto the town entry. Parts that load later (a venue's model arriving) are picked up by the
 * same check, which runs every 1.5 s and costs a scene walk when nothing is new.
 *
 * Limit: shaders for three.js's transmission pass (refracting glass) cannot be prepared ahead; the town strips transmission
 * from every asset instead (shared library rule, 4 Dec 2026).
 *
 * It never hides, delays or changes anything that is drawn. ?warmup=0 turns it off (for before/after measurements).
 */
export function ShaderWarmup() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('warmup') === '0') return;
    let stopped = false, timer = 0;
    const seen = new WeakSet<THREE.Material>();
    const materialsOf = (root: THREE.Object3D) => {
      const out: THREE.Material[] = [];
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (m) for (const x of Array.isArray(m) ? m : [m]) out.push(x);
      });
      return out;
    };
    const stats = { passes: 0, groups: 0, ms: 0, parallel: gl.extensions.has('KHR_parallel_shader_compile') };
    (window as unknown as { __shaderWarmup?: typeof stats }).__shaderWarmup = stats;
    // test helper: the cache keys of the shader programs in use (to check that warmed programs are the ones drawn)
    (window as unknown as { __programKeys?: () => string[] }).__programKeys = () =>
      (gl.info.programs ?? []).map((p) => (p as unknown as { cacheKey: string }).cacheKey);
    // diagnostic (scripts/diag/program-census.mjs): every program with its material name, to find duplicates
    (window as unknown as { __programs?: () => { name: string; key: string; used: number }[] }).__programs = () =>
      (gl.info.programs ?? []).map((p) => { const q = p as unknown as { name: string; cacheKey: string; usedTimes: number }; return { name: q.name, key: q.cacheKey, used: q.usedTimes }; });

    async function pass() {
      if (warmupHold.size) return; // the scene is not in its final state yet (the town loading hidden): see warmupHold
      // only when something new has loaded: materials not prepared yet
      const fresh = materialsOf(scene).filter((m) => !seen.has(m));
      if (!fresh.length) return;
      // The whole scene at once, not part by part: three.js's compile(part, camera, scene) counts the part's own lights twice
      // (a venue's two lamps became four), so its shaders were built for the wrong number of lights and thrown away when the
      // venue was first drawn (measured 4 Dec 2026). Materials already prepared cost only a cache look-up here.
      const t = performance.now();
      await compileForFrame(gl, scene, camera);
      stats.ms += performance.now() - t; stats.groups += 1;
      for (const m of fresh) seen.add(m);
      stats.passes++;
    }
    const tick = async () => {
      if (stopped) return;
      try { await pass(); } catch { /* a part disposed while compiling: picked up again next pass */ }
      if (!stopped) timer = window.setTimeout(tick, 1500);
    };
    // start after the first frames, so the entry view is not delayed
    timer = window.setTimeout(tick, 500);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [gl, scene, camera]);
  return null;
}
