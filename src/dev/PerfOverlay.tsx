import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Town-wide developer performance overlay (hidden by default; F8 toggles it, or open the town with ?perf=1).
 *
 * PerfCollector sits inside the Canvas and reads the real renderer every frame; PerfPanel draws the numbers in the page.
 * Every value comes from the running renderer or the browser. Estimates are labelled "est."; anything that cannot be measured
 * says so instead of showing a number (for example draw calls of 0 while frames are being drawn means the counter is not
 * readable, not that nothing is drawn).
 */
export interface PerfSnapshot {
  fps: number; avgFps: number; low1Fps: number; frameMs: number; worstMs: number; spikes: number; frames: number;
  calls: number | null; triangles: number | null; geometries: number; textures: number; programs: number;
  textureMB: number; lights: number; shadowLights: number; venues: { name: string; visible: boolean }[];
  assets: { files: number; transferredMB: number; seconds: number }; gpu: string; size: string;
  /** camera position, for the walkthrough's jump check */
  camera: [number, number, number];
}
export const perf: { on: boolean; snapshot: PerfSnapshot | null; reset: () => void } = { on: false, snapshot: null, reset: () => {} };

/** Root group names of the venues (each venue's component names its root group). */
const VENUES = /^(international-cafe|the-mountain-table|chitthi-ghar|kashmiri-hall|stage-main|stage-community)$/;
const WINDOW_S = 30;        // averages and the 1% low over the last 30 s
const SPIKE_MS = 50;        // a frame longer than this is a visible stutter
const SCAN_EVERY_S = 1;
const NO_TRANSMISSION = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('test') && new URLSearchParams(window.location.search).get('notransmission') === '1';     // lights, venues and texture memory are scanned once a second

function textureBytes(t: THREE.Texture): number {
  const mips = (t as THREE.CompressedTexture).mipmaps as unknown as { data?: ArrayBufferView }[] | undefined;
  if (Array.isArray(mips) && mips.length && mips[0]?.data) return mips.reduce((s, m) => s + (m.data?.byteLength ?? 0), 0);
  const img = t.image as { width?: number; height?: number } | undefined;
  return img?.width && img?.height ? img.width * img.height * 4 * (t.generateMipmaps ? 4 / 3 : 1) : 0;
}

/** Inside the Canvas: measures every frame and scans the scene once a second. */
export function PerfCollector() {
  const { gl, scene, camera } = useThree();
  const times = useRef<number[]>([]);
  const last = useRef(0);
  const scanAt = useRef(0);
  const scan = useRef({ textureMB: 0, lights: 0, shadowLights: 0, venues: [] as { name: string; visible: boolean }[] });
  const gpu = useRef('');

  useEffect(() => {
    const ctx = gl.getContext();
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    gpu.current = ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'not reported by the browser';
    perf.reset = () => { times.current = []; };
    // test helper: which part of the town the visible draw calls come from (meshes in view, grouped by their top-level group)
    (window as unknown as { __perfBreakdown?: () => Record<string, { meshes: number; triangles: number }> }).__perfBreakdown = () => {
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const out: Record<string, { meshes: number; triangles: number }> = {};
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const sphere = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
        if (!m.frustumCulled || frustum.intersectsSphere(sphere)) {
          let top: THREE.Object3D = o, name = '';
          while (top.parent && top.parent.type !== 'Scene') { if (!name && VENUES.test(top.name)) name = top.name; top = top.parent; }
          const key = name || top.name || top.type;
          const tris = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * ((m as THREE.InstancedMesh).count ?? 1);
          const e = (out[key] ??= { meshes: 0, triangles: 0 }); e.meshes++; e.triangles += Math.round(tris);
        }
      });
      return out;
    };
    // test helper: materials with transmission (refracting glass). One on screen makes three.js draw every solid object a
    // second time into an extra image each frame. scale=0 switches them off for an A/B measurement (changes nothing saved).
    (window as unknown as { __transmission?: (scale?: number) => string[] }).__transmission = (scale?: number) => {
      const found = new Map<THREE.MeshPhysicalMaterial, string>();
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const x of m ? (Array.isArray(m) ? m : [m]) : []) {
          const p = x as THREE.MeshPhysicalMaterial;
          if (p.isMeshPhysicalMaterial && (p.transmission > 0 || p.userData.wasTransmission)) found.set(p, `${o.name || o.parent?.name || '?'} / ${p.name}`);
        }
      });
      if (scale !== undefined) found.forEach((_, p) => { p.userData.wasTransmission ??= p.transmission; p.transmission = scale === 0 ? 0 : p.userData.wasTransmission; p.needsUpdate = true; });
      return [...found.values()];
    };
    // test helper: every light, with whether the renderer counts it now (visible all the way up). A change in the number of
    // counted lights makes three.js rebuild the shader of every lit material in the town.
    (window as unknown as { __lights?: () => unknown[] }).__lights = () => {
      const out: unknown[] = [], p = new THREE.Vector3();
      scene.traverse((o) => {
        const l = o as THREE.Light;
        if (!l.isLight || (l as THREE.AmbientLight).isAmbientLight) return;
        let on = true, path = '';
        for (let a: THREE.Object3D | null = o; a && a.type !== 'Scene'; a = a.parent) { if (!a.visible) on = false; path = `${a.name || a.type}/${path}`; }
        l.getWorldPosition(p);
        out.push({ type: l.type, path, counted: on, at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] });
      });
      return out;
    };
    // test helper: every mesh in view with where it sits in the scene, to identify unnamed groups (owner, cost, shadows)
    (window as unknown as { __perfMeshes?: () => unknown[] }).__perfMeshes = () => {
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const out: unknown[] = [], p = new THREE.Vector3();
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const sphere = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
        if (m.frustumCulled && !frustum.intersectsSphere(sphere)) return;
        const path: string[] = [];
        for (let a: THREE.Object3D | null = o; a && a.type !== 'Scene'; a = a.parent) path.push(a.name || a.type);
        const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
        m.getWorldPosition(p);
        out.push({ path: path.reverse().join('/'), geo: m.geometry.type, geoId: m.geometry.uuid.slice(0, 8), mat: mats.map((x) => `${x.type}:${x.name || ''}:${x.color?.getHexString?.() ?? ''}`).join(','),
          matId: mats.map((x) => x.uuid.slice(0, 8)).join(','),
          tris: Math.round(((m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3) * ((m as THREE.InstancedMesh).count ?? 1)),
          instances: (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 0, castShadow: m.castShadow, receiveShadow: m.receiveShadow,
          frustumCulled: m.frustumCulled, at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], radius: +sphere.radius.toFixed(2) });
      });
      return out;
    };
    // test helper: the triangles of every mesh under the object called `root`, in that object's own frame, as
    // {"<path>/<material>": [x, y, z, ...]} (for tools/audit/zfight_scan.py --app)
    (window as unknown as { __meshTriangles?: (root: string) => Record<string, number[]> }).__meshTriangles = (root) => {
      const base = scene.getObjectByName(root);
      const out: Record<string, number[]> = {};
      if (!base) return out;
      base.updateWorldMatrix(true, true);
      const toBase = base.matrixWorld.clone().invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
      base.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry?.attributes.position || (m as THREE.InstancedMesh).isInstancedMesh) return;
        const path: string[] = [];
        for (let a: THREE.Object3D | null = o.parent; a && a !== base; a = a.parent) path.push(a.name || a.type);
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
        const key = `${path.reverse().join('/')}/${mat.name || mat.uuid.slice(0, 6)}`;
        m4.multiplyMatrices(toBase, m.matrixWorld);
        const pos = m.geometry.attributes.position, idx = m.geometry.index, list = (out[key] ??= []);
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m4); list.push(+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)); }
      });
      return out;
    };
  }, [gl, scene, camera]);

  useFrame(() => {
    const now = performance.now();
    if (last.current) times.current.push(now - last.current);
    last.current = now;
    const cutoff = WINDOW_S * 1000;
    let total = times.current.reduce((a, b) => a + b, 0);
    while (total > cutoff && times.current.length > 1) total -= times.current.shift()!;
    // measurement only (?test=1&notransmission=1): simulates a town with no transmissive glass, switched off as soon as it
    // appears, so loading stalls can be measured as they will be once every venue strips transmission (4 Dec 2026)
    if (NO_TRANSMISSION) scene.traverse((o) => {
      const p = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (p && !Array.isArray(p) && p.isMeshPhysicalMaterial && p.transmission > 0) { p.transmission = 0; p.transparent = true; p.opacity = Math.min(p.opacity, 0.35); p.depthWrite = false; p.needsUpdate = true; }
    });
    if (!perf.on) return;

    if (now / 1000 - scanAt.current > SCAN_EVERY_S) {
      scanAt.current = now / 1000;
      const textures = new Set<THREE.Texture>();
      let lights = 0, shadowLights = 0;
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const venues: { name: string; visible: boolean }[] = [];
      scene.traverseVisible((o) => {
        const light = o as THREE.Light;
        if (light.isLight && !(light as THREE.AmbientLight).isAmbientLight) { lights++; if (light.castShadow) shadowLights++; }
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const mat of m ? (Array.isArray(m) ? m : [m]) : []) {
          for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) textures.add(v as THREE.Texture);
        }
        // a venue is a named top-level building group (international-cafe, the-mountain-table, chitthi-ghar ...)
        if (VENUES.test(o.name)) {
          const box = new THREE.Box3().setFromObject(o);
          venues.push({ name: o.name, visible: !box.isEmpty() && frustum.intersectsBox(box) });
        }
      });
      let bytes = 0;
      textures.forEach((t) => { bytes += textureBytes(t); });
      scan.current = { textureMB: bytes / 1e6, lights, shadowLights, venues };
    }

    const ms = times.current;
    const n = ms.length;
    const sorted = [...ms].sort((a, b) => a - b);
    const recent = ms.slice(-30);
    const recentAvg = recent.reduce((a, b) => a + b, 0) / Math.max(1, recent.length);
    const worst1 = sorted.slice(Math.floor(n * 0.99)); // the slowest 1% of frames
    const low1 = worst1.length ? 1000 / (worst1.reduce((a, b) => a + b, 0) / worst1.length) : 0;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const assets = resources.filter((r) => r.name.includes('/assets/'));
    const drawn = gl.info.render.frame > 0 && n > 0;
    perf.snapshot = {
      fps: 1000 / recentAvg, avgFps: n ? 1000 / (ms.reduce((a, b) => a + b, 0) / n) : 0, low1Fps: low1,
      frameMs: recentAvg, worstMs: sorted[n - 1] ?? 0, spikes: ms.filter((t) => t > SPIKE_MS).length, frames: n,
      // gl.info is reset when each render starts, so here it still holds the last frame (shadow passes included)
      calls: drawn && gl.info.render.calls > 0 ? gl.info.render.calls : null,
      triangles: drawn && gl.info.render.calls > 0 ? gl.info.render.triangles : null,
      geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0,
      ...scan.current,
      assets: {
        files: assets.length,
        transferredMB: assets.reduce((s, r) => s + (r.transferSize || 0), 0) / 1e6,
        seconds: assets.length ? (Math.max(...assets.map((r) => r.responseEnd)) - Math.min(...assets.map((r) => r.startTime))) / 1000 : 0,
      },
      gpu: gpu.current, size: `${gl.domElement.width}×${gl.domElement.height}`,
      camera: [camera.position.x, camera.position.y, camera.position.z],
    };
  });
  return null;
}

const row = (label: string, value: string, note?: string) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
    <span style={{ opacity: 0.75 }}>{label}</span><span>{value}{note && <span style={{ opacity: 0.6 }}> {note}</span>}</span>
  </div>
);

/** In the page (outside the Canvas): F8 shows or hides it; ?perf=1 starts with it shown. */
export function PerfPanel() {
  const [on, setOn] = useState(() => new URLSearchParams(window.location.search).has('perf'));
  const [, tick] = useState(0);
  useEffect(() => {
    perf.on = on;
    const key = (e: KeyboardEvent) => { if (e.key === 'F8') { e.preventDefault(); setOn((v) => !v); } };
    window.addEventListener('keydown', key);
    const id = window.setInterval(() => tick((t) => t + 1), 250);
    return () => { window.removeEventListener('keydown', key); window.clearInterval(id); };
  }, [on]);
  useEffect(() => { (window as unknown as { __perfOverlay?: () => PerfSnapshot | null }).__perfOverlay = () => perf.snapshot; }, []);
  const s = perf.snapshot;
  if (!on) return null;
  return (
    <div role="status" aria-label="Performance monitor" style={{
      position: 'fixed', bottom: 16, right: 16, width: 290, padding: '10px 12px', borderRadius: 8, background: 'rgba(12,10,20,0.82)',
      color: '#f3e9d8', font: '12px/1.45 ui-monospace, Consolas, monospace', zIndex: 50, pointerEvents: 'none',
    }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Performance monitor <span style={{ opacity: 0.6, fontWeight: 400 }}>(F8)</span></div>
      {!s ? <div>measuring…</div> : <>
        {row('FPS now', s.fps.toFixed(0))}
        {row(`FPS average (${WINDOW_S} s)`, s.avgFps.toFixed(0))}
        {row('1% low FPS', s.low1Fps.toFixed(0))}
        {row('Frame time', `${s.frameMs.toFixed(1)} ms`)}
        {row(`Spikes >${SPIKE_MS} ms (${WINDOW_S} s)`, `${s.spikes}`, `worst ${s.worstMs.toFixed(0)} ms`)}
        {row('Draw calls', s.calls === null ? 'unavailable' : `${s.calls}`, 'incl. shadows')}
        {row('Triangles', s.triangles === null ? 'unavailable' : s.triangles.toLocaleString())}
        {row('Geometries / textures', `${s.geometries} / ${s.textures}`)}
        {row('Shader programs', `${s.programs}`)}
        {row('Texture memory', `${s.textureMB.toFixed(0)} MB`, 'est.')}
        {row('Lights (shadow)', `${s.lights} (${s.shadowLights})`)}
        {row('Venues in view', s.venues.filter((v) => v.visible).map((v) => v.name).join(', ') || 'none')}
        {row('Venues loaded', `${s.venues.length}`)}
        {row('Assets loaded', `${s.assets.files} files`, `${s.assets.transferredMB.toFixed(1)} MB in ${s.assets.seconds.toFixed(1)} s`)}
        {row('Connected visitors', 'unavailable', '(no multiplayer yet)')}
        <div style={{ opacity: 0.6, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.gpu} · {s.size}</div>
      </>}
    </div>
  );
}
