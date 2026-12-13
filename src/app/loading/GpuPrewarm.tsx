import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { warmupHold } from './compileForFrame';
import { useSettings } from '../settings/store';
import { input, playerMotion } from '../../player/input';

/**
 * Send the town's pictures and shapes to the graphics card ahead of first sight (stutter fix, 13 Dec 2026).
 *
 * Why: three.js uploads a texture or a mesh's vertex buffers to the GPU only in the first frame that draws it. Walking
 * round a corner then sends dozens at once (measured: one frame by the Mountain Table sent 110 textures, 26 MB, and froze
 * for 0.8 s); hidden interiors do the same the moment a door is passed.
 *
 * What it does, once the town has been shown and has settled (see `settled`): a few each frame, nearest first, within a
 * small time budget, it uploads every texture of every material in the scene (renderer.initTexture) and every geometry's
 * buffers. The buffers go up by drawing a stand-in that shares the geometry (an instanced mesh with zero instances, so the
 * GPU draws nothing) into a 1x1 off-screen target; this includes hidden interiors. Nothing on screen changes: the same
 * textures and buffers are used later by the real draws, only sent earlier. ?prewarm=0 turns it off (before/after
 * measurements).
 */
const OFF = new URLSearchParams(window.location.search).get('prewarm') === '0';
const BUDGET_MS = 3; // per frame, textures and geometry together (always at least one item)
const RESCAN_MS = 4000; // look for newly loaded parts this often once the queue is empty

export const gpuPrewarmStats = { textures: 0, textureMB: 0, geometries: 0, geometryMB: 0, draws: 0, ms: 0, worstMs: 0, frames: 0, started: 0, idleAt: 0 };

type Item = { kind: 'tex'; tex: THREE.Texture; d: number } | { kind: 'geo'; geo: THREE.BufferGeometry; inst: THREE.InstancedMesh | null; d: number }
  | { kind: 'draw'; mesh: THREE.Mesh; d: number };

const LAYER = 30; // the off-screen first draw's own layer (the town's cameras see layer 0 only; 31 is the town's hidden-compile layer)
const defaultObjectHook = THREE.Object3D.prototype.onBeforeRender, defaultMaterialHook = THREE.Material.prototype.onBeforeRender;
/** One object per kind of shader program: the material(s) and what of the object changes the program. */
const drawKey = (o: THREE.Mesh) => {
  const m = Array.isArray(o.material) ? o.material.map((x) => x.uuid).join(',') : o.material.uuid;
  const c = o.geometry.attributes.color as THREE.BufferAttribute | undefined;
  return `${m}|${(o as THREE.InstancedMesh).isInstancedMesh ? 'i' : ''}${(o as THREE.InstancedMesh).instanceColor ? 'c' : ''}${(o as THREE.SkinnedMesh).isSkinnedMesh ? 's' : ''}${(o as unknown as THREE.Points).isPoints ? 'p' : ''}${(o as unknown as THREE.Line).isLine ? 'l' : ''}${c?.itemSize === 4 ? '4' : ''}${o.morphTargetInfluences ? 'm' : ''}`;
};

/** Textures a material samples (its maps and any texture uniforms), leaving out environment maps (prepared by the
 * renderer's own environment pass) and render-target textures. */
function texturesOf(m: THREE.Material, out: Set<THREE.Texture>): void {
  const add = (t: unknown) => {
    const x = t as THREE.Texture | null;
    if (!x || !x.isTexture || (x as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) return;
    if ((x as THREE.DepthTexture).isDepthTexture || x.mapping !== THREE.UVMapping) return;
    out.add(x);
  };
  for (const key of Object.keys(m)) { if (key !== 'envMap') add((m as unknown as Record<string, unknown>)[key]); }
  const uniforms = (m as THREE.ShaderMaterial).uniforms;
  if (uniforms) for (const u of Object.values(uniforms)) { const v = u?.value; if (Array.isArray(v)) v.forEach(add); else add(v); }
}

const textureBytes = (t: THREE.Texture) => {
  const img = t.image as { width?: number; height?: number } | undefined;
  return img?.width && img?.height ? img.width * img.height * 4 * ((t as THREE.CompressedTexture).isCompressedTexture ? 0.25 : 1.33) : 0;
};
const geometryBytes = (g: THREE.BufferGeometry) => {
  let b = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) b += (a as THREE.BufferAttribute).array?.byteLength ?? 0;
  return b;
};

/** Has the town been shown and settled? (The stream's 3 s frame-rate probe after the reveal is never disturbed.) */
export type Settled = () => boolean;

export function GpuPrewarm({ settled }: { settled: Settled }) {
  const { gl, scene, camera } = useThree();
  const kit = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const stage = new THREE.Scene();
    stage.matrixWorldAutoUpdate = false;
    const material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
    const cam = new THREE.OrthographicCamera();
    const view = new THREE.PerspectiveCamera();
    return { target, stage, material, cam, view, ready: null as Promise<unknown> | null, compiled: false };
  }, []);
  const run = useMemo(() => ({ queue: [] as Item[], seenTex: new WeakSet<THREE.Texture>(), seenGeo: new WeakSet<THREE.BufferGeometry>(), seenDraw: new Set<string>(), lastScan: 0, batch: 2 }), []);
  useEffect(() => () => { kit.target.dispose(); kit.material.dispose(); }, [kit]);

  useEffect(() => {
    (window as unknown as { __gpuPrewarm?: typeof gpuPrewarmStats }).__gpuPrewarm = gpuPrewarmStats;
  }, []);

  useFrame(() => {
    if (OFF || warmupHold.size || !settled()) return;
    // only while the visitor stands still or is still on the welcome view: while walking, its own first draws would add
    // to the walk's (what is seen then is sent as before, on first sight)
    if (input.walking && Math.abs(playerMotion.speed) > 0.05) return;
    const props = gl.properties;
    // the stand-in program (one tiny shader), compiled without blocking before the first stand-in is drawn
    if (!kit.compiled) {
      if (!kit.ready) {
        const probe = new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), kit.material, 1);
        probe.count = 0;
        kit.stage.add(probe);
        const prev = gl.getRenderTarget();
        gl.setRenderTarget(kit.target);
        kit.ready = gl.compileAsync(kit.stage, kit.cam).finally(() => { kit.compiled = true; kit.stage.clear(); probe.geometry.dispose(); });
        gl.setRenderTarget(prev);
        gpuPrewarmStats.started = performance.now();
      }
      return;
    }
    const t0 = performance.now();
    if (!run.queue.length) {
      if (t0 - run.lastScan < RESCAN_MS) return;
      run.lastScan = t0;
      scan();
      if (!run.queue.length) { gpuPrewarmStats.idleAt ||= t0; return; }
    }
    let n = 0;
    const geos: Item[] = [], draws: THREE.Mesh[] = [];
    while (run.queue.length && (n === 0 || performance.now() - t0 < BUDGET_MS)) {
      const it = run.queue.pop()!;
      n++;
      if (it.kind === 'tex') {
        if (it.tex.version > 0 && !(props.get(it.tex) as { __webglInit?: boolean }).__webglInit) {
          gl.initTexture(it.tex);
          gpuPrewarmStats.textures++; gpuPrewarmStats.textureMB += textureBytes(it.tex) / 1048576;
        } else if (it.tex.version === 0) run.seenTex.delete(it.tex); // not loaded yet: picked up by a later scan
      } else if (it.kind === 'geo') {
        geos.push(it);
        if (geos.length >= 24) { drawStandIns(geos); geos.length = 0; }
      } else {
        draws.push(it.mesh);
        // a program's first real draw can cost the driver ~100 ms (Direct3D 11): few per batch, fewer after a slow one
        if (draws.length >= run.batch) {
          const t = performance.now();
          firstDraws(draws); draws.length = 0;
          run.batch = performance.now() - t > 30 ? 1 : Math.min(8, run.batch * 2);
        }
      }
    }
    if (geos.length) drawStandIns(geos);
    if (draws.length) firstDraws(draws);
    const ms = performance.now() - t0;
    gpuPrewarmStats.ms += ms; gpuPrewarmStats.frames++; gpuPrewarmStats.worstMs = Math.max(gpuPrewarmStats.worstMs, ms);
  });

  /** Everything in the scene not sent yet, nearest last in the list (popped first). */
  function scan(): void {
    const at = camera.position, p = new THREE.Vector3(), found: Item[] = [];
    const texs = new Set<THREE.Texture>();
    const pick = new Map<string, { mesh: THREE.Mesh; verts: number; d: number }>();
    // phones (Low quality): only what is shown now (the street, the venues' outsides), not hidden interiors: a phone's
    // graphics memory would otherwise hold every interior's pictures at once (measured: about twice the textures)
    const visit = (f: (o: THREE.Object3D) => void) => (useSettings.getState().quality === 'low' ? scene.traverseVisible(f) : scene.traverse(f));
    visit((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.geometry && !mesh.material) return;
      let d = -1;
      const dist = () => (d >= 0 ? d : (d = o.getWorldPosition(p).distanceToSquared(at)));
      const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      for (const m of mats) {
        texs.clear(); texturesOf(m, texs);
        for (const t of texs) if (!run.seenTex.has(t)) { run.seenTex.add(t); found.push({ kind: 'tex', tex: t, d: dist() }); }
      }
      const g = mesh.geometry as THREE.BufferGeometry | undefined;
      // the first draw with each shader program (the driver finishes a program on its first real draw: measured about
      // 100 ms each on the laptop's Direct3D 11): one object per program kind, its smallest, drawn off-screen
      if ((mesh.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) && g?.attributes.position && mats.length && mats.every((m) => m !== kit.material && m.onBeforeRender === defaultMaterialHook) && o.onBeforeRender === defaultObjectHook) {
        const key = drawKey(mesh);
        if (!run.seenDraw.has(key)) {
          const verts = g.index ? g.index.count : g.attributes.position.count, best = pick.get(key);
          if (!best || verts < best.verts) pick.set(key, { mesh, verts, d: dist() });
        }
      }
      if ((mesh.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) && g?.isBufferGeometry && g.attributes.position && !run.seenGeo.has(g)) {
        run.seenGeo.add(g);
        found.push({ kind: 'geo', geo: g, inst: (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null, d: dist() });
      }
    });
    for (const [key, v] of pick) { run.seenDraw.add(key); found.push({ kind: 'draw', mesh: v.mesh, d: v.d + 1 }); } // after its pictures
    run.queue = found.sort((a, b) => b.d - a.d);
  }

  /** Draw zero-instance stand-ins that share each geometry into the 1x1 target: the buffers go up, nothing is drawn. */
  function drawStandIns(items: Item[]): void {
    const stand: THREE.InstancedMesh[] = [];
    for (const it of items) {
      if (it.kind !== 'geo') continue;
      const s = new THREE.InstancedMesh(it.geo, kit.material, 1);
      if (it.inst) s.instanceMatrix = it.inst.instanceMatrix;
      s.count = 0; s.frustumCulled = false;
      stand.push(s); kit.stage.add(s);
      gpuPrewarmStats.geometries++; gpuPrewarmStats.geometryMB += geometryBytes(it.geo) / 1048576;
    }
    const info = gl.info.render, keep = { calls: info.calls, triangles: info.triangles, points: info.points, lines: info.lines };
    const prev = gl.getRenderTarget(), autoClear = gl.autoClear;
    gl.setRenderTarget(kit.target);
    gl.autoClear = false;
    gl.render(kit.stage, kit.cam);
    gl.autoClear = autoClear;
    gl.setRenderTarget(prev);
    Object.assign(info, keep); // the town's own frame counts stay as they were (stats, diagnostics)
    // never dispose a stand-in: InstancedMesh.dispose would free the shared instance buffer of the real mesh
    kit.stage.clear();
  }
  /**
   * Draw these objects once, with their own materials, into the 1x1 target, from the town's camera and under the town's
   * lights at this moment (so the programs are exactly the ones the frame uses, and no other is built). Hidden ones (an
   * interior behind a closed door) are shown just for this draw; nothing reaches the screen and every switch is undone
   * before the frame is drawn.
   */
  function firstDraws(meshes: THREE.Mesh[]): void {
    const lights: THREE.Light[] = [], shown: THREE.Object3D[] = [], culled: THREE.Object3D[] = [], tagged: THREE.Object3D[] = [];
    // exactly the lights the frame uses: lit, and seen by the town's camera (some lights sit on other layers)
    scene.traverseVisible((o) => { if ((o as THREE.Light).isLight && o.layers.test(camera.layers) && !o.layers.isEnabled(LAYER)) { o.layers.enable(LAYER); lights.push(o as THREE.Light); } });
    for (const m of meshes) {
      if (!m.parent) continue; // removed since the scan
      for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) { p.visible = true; shown.push(p); }
      if (m.frustumCulled) { m.frustumCulled = false; culled.push(m); }
      if (!m.layers.isEnabled(LAYER)) { m.layers.enable(LAYER); tagged.push(m); }
    }
    // a hidden group shown here may hold lights: they are not on the layer (only lights lit right now are), so the light
    // count, and with it every program, stays the frame's
    const info = gl.info.render, keep = { calls: info.calls, triangles: info.triangles, points: info.points, lines: info.lines };
    const prev = gl.getRenderTarget(), autoUpdate = scene.matrixWorldAutoUpdate;
    kit.view.copy(camera as THREE.PerspectiveCamera); kit.view.layers.set(LAYER);
    try {
      scene.matrixWorldAutoUpdate = false; // the town's matrices are already up to date for this frame
      gl.setRenderTarget(kit.target);
      gl.render(scene, kit.view);
    } finally {
      scene.matrixWorldAutoUpdate = autoUpdate;
      gl.setRenderTarget(prev);
      Object.assign(info, keep);
      for (const o of tagged) o.layers.disable(LAYER);
      for (const o of culled) o.frustumCulled = true;
      for (const o of shown) o.visible = false;
      for (const l of lights) l.layers.disable(LAYER);
    }
    gpuPrewarmStats.draws += meshes.length;
  }
  return null;
}
