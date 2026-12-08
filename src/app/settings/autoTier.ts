import type { Quality } from './sanitise';

/**
 * Device-capability auto-tiering (device-optimisation pass, 8 Dec 2026; docs/stabilisation/PERF_BUDGET.md). Picks a
 * starting Picture quality from what the device can actually do, not from its type: a strong phone can land on Medium
 * or High, a weak or old laptop can land on Low, the same as a weak phone would. Chooses only among the tiers that
 * already exist in the app (low/medium/high) -- see PERF_BUDGET.md for why a distinct "phone" tier value isn't wired
 * through the codebase yet.
 *
 * Runs once, only on a visitor's first-ever visit (store.ts: no saved settings at all). After that the chosen tier is
 * just `quality` like any other setting -- the person can always override it in Settings, and their choice is never
 * revisited. Never raises or lowers an existing choice.
 *
 * Two signals, cheapest first:
 *  1. The GPU's name (WEBGL_debug_renderer_info): a software renderer (SwiftShader, llvmpipe, "Basic Render Driver" --
 *     no real GPU driver) is always the floor; skip the benchmark, it would only confirm the same thing slower.
 *  2. A short synthetic render benchmark: a few hundred instanced, lit boxes on an off-screen canvas sized to the
 *     real canvas's pixel count (devicePixelRatio included, since that's what the GPU actually has to shade), timed
 *     over a short, fixed number of frames. Average frame time picks the tier (cutoffs below).
 * Both are bounded (a hard timeout on the benchmark) and fail safe to the app's existing default (medium) if anything
 * throws or WebGL isn't available at all.
 */
export interface TierDetection {
  tier: Quality;
  reason: string;
  renderer?: string;
  benchMs?: number;
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|software rasterizer|microsoft basic render|basic render driver|lavapipe/i;

/** Cutoffs (ms per frame of the synthetic benchmark scene). Initial values, not calibrated against real device
 * samples yet -- re-tune from field measurements once available; documented here and in PERF_BUDGET.md so the next
 * person doesn't have to re-derive them. A capable desktop/laptop GPU renders this scene in well under 1 ms; these
 * leave generous headroom before concluding a device is actually struggling. */
const CUTOFF_LOW_MS = 2.5; // slower than this: floor at 'low' (today's weakest tier)
const CUTOFF_MEDIUM_MS = 1.2; // slower than this (but faster than CUTOFF_LOW_MS): 'medium'
// faster than CUTOFF_MEDIUM_MS: 'high'
const BENCH_TIMEOUT_MS = 800;
const BENCH_FRAMES = 20;
const BENCH_BOXES = 300;

function rendererString(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  } catch { return ''; }
}

/** A few hundred lit, instanced boxes rendered BENCH_FRAMES times on an off-screen canvas (never attached to the
 * page), at roughly the real canvas's pixel count. Returns average ms/frame, or null if anything goes wrong. */
async function benchmarkMs(pixelWidth: number, pixelHeight: number): Promise<number | null> {
  try {
    const THREE = await import('three');
    const canvas = document.createElement('canvas');
    const w = Math.max(1, Math.round(pixelWidth)), h = Math.max(1, Math.round(pixelHeight));
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    camera.position.set(0, 2, 9);
    const geo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const mat = new THREE.MeshStandardMaterial({ color: '#9a9a88', roughness: 0.6 });
    const mesh = new THREE.InstancedMesh(geo, mat, BENCH_BOXES);
    const m = new THREE.Matrix4();
    for (let i = 0; i < BENCH_BOXES; i++) {
      m.makeTranslation((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 14);
      mesh.setMatrixAt(i, m);
    }
    scene.add(mesh);
    scene.add(new THREE.HemisphereLight('#ffffff', '#223344', 1));
    const dir = new THREE.DirectionalLight('#ffffff', 1.2); dir.position.set(3, 6, 2); scene.add(dir);
    // one warm-up render (shader compile) not counted, then a short timed run. Per frame, every instance's matrix is
    // recomputed (not just one rotation increment): a weak or throttled CPU shows up here too, the way the real town's
    // frame cost is never purely the GPU's (matrix updates, culling, scene-graph work all run on the main thread).
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
    const t0 = performance.now();
    for (let f = 0; f < BENCH_FRAMES; f++) {
      for (let i = 0; i < BENCH_BOXES; i++) {
        const a = f * 0.05 + i;
        m.makeRotationY(Math.sin(a) * Math.PI);
        m.setPosition(Math.cos(a * 0.7) * 7, Math.sin(a * 0.9) * 3.5, Math.sin(a * 0.5) * 7);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    }
    const ms = (performance.now() - t0) / BENCH_FRAMES;
    renderer.dispose();
    geo.dispose();
    mat.dispose();
    return Number.isFinite(ms) ? ms : null;
  } catch { return null; }
}

/** The detection itself; call once, before the real canvas and its quality-dependent settings are first read. */
export async function detectTier(width = window.innerWidth, height = window.innerHeight): Promise<TierDetection> {
  const renderer = rendererString();
  if (SOFTWARE_RENDERER.test(renderer)) return { tier: 'low', reason: 'software renderer (no GPU driver)', renderer };
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const bench = benchmarkMs(width * dpr, height * dpr);
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), BENCH_TIMEOUT_MS));
  const ms = await Promise.race([bench, timeout]);
  if (ms == null) return { tier: 'medium', reason: 'benchmark unavailable or timed out, kept the app default', renderer };
  const tier: Quality = ms > CUTOFF_LOW_MS ? 'low' : ms > CUTOFF_MEDIUM_MS ? 'medium' : 'high';
  return { tier, reason: `benchmark ${ms.toFixed(2)} ms/frame (cutoffs: low > ${CUTOFF_LOW_MS}, medium > ${CUTOFF_MEDIUM_MS})`, renderer, benchMs: ms };
}
