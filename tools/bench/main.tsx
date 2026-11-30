/** House benchmark page. Not part of the town app: built only by tools/bench/run.mjs. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Town } from '../../src/world/Town';
import { ClassicForest } from './ClassicForest';
import { frameStats, houseLayout, median, overviewCamera, pickLevel, walkCamera, type Level, type Pose, type Spot } from './logic';

const q = new URLSearchParams(window.location.search);
const number = (key: string, fallback: number) => (q.has(key) ? Number(q.get(key)) : fallback);
const CONFIG = {
  n: number('n', 10),
  mode: q.get('mode') ?? 'lod', // lod (THREE.LOD) | inst (instanced) | all0 (no switching) | force
  town: q.get('town') === '1',
  view: q.get('view'), // null = benchmark | overview | walk | compare
  level: number('level', 0) as Level,
  distance: number('distance', 25),
  tint: q.get('tint') === '1',
  classicTrees: q.get('trees') === 'classic', // the forest as it was before instancing
  inspect: q.get('inspect') === '1', // extra fill light, only for comparing detail
  thresholds: [number('d1', 25), number('d2', 55)] as [number, number],
  hysteresis: number('h', 0.08),
  warm: number('warm', 3),
  walk: number('walk', 12),
  overview: number('overview', 8),
};
const TINTS = ['#7dff8a', '#ffe14d', '#ff6b6b'];

type Part = { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial };

async function loadLevels(): Promise<Part[][]> {
  const loader = new GLTFLoader();
  const [near, far] = await Promise.all([loader.loadAsync('/house_2f_a_lod0.glb'), loader.loadAsync('/house_2f_a_far.glb')]);
  near.scene.updateMatrixWorld(true);
  far.scene.updateMatrixWorld(true);
  const parts = (root: THREE.Object3D | undefined) => {
    if (!root) throw new Error('level missing from GLB');
    const out: Part[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) out.push({ geometry: mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), material: mesh.material as THREE.MeshStandardMaterial });
    });
    return out;
  };
  const levels = [parts(near.scene), parts(far.scene.getObjectByName('LOD1')), parts(far.scene.getObjectByName('LOD2'))];
  for (const part of [...levels[1], ...levels[2]]) {
    if (part.material.map) part.material.map.anisotropy = 4;
    part.material.alphaToCoverage = true; // keeps thin railing lattice from flickering
  }
  if (CONFIG.tint) {
    return levels.map((list, i) => list.map((p) => {
      const material = p.material.clone();
      material.color.multiply(new THREE.Color(TINTS[i]));
      return { geometry: p.geometry, material };
    }));
  }
  return levels;
}

/** The houses plus a per-frame update, for each way of drawing them. */
function createVillage(levels: Part[][], spots: Spot[]) {
  const root = new THREE.Group();
  const current: Level[] = spots.map(() => 0);
  const group = (parts: Part[]) => {
    const g = new THREE.Group();
    for (const p of parts) g.add(new THREE.Mesh(p.geometry, p.material));
    return g;
  };

  if (CONFIG.mode === 'lod') {
    const lods = spots.map((s) => {
      const lod = new THREE.LOD();
      levels.forEach((parts, i) => lod.addLevel(group(parts), i ? CONFIG.thresholds[i - 1] : 0, i ? CONFIG.hysteresis : 0));
      lod.position.set(s.x, 0, s.z);
      lod.rotation.y = s.r;
      root.add(lod);
      return lod;
    });
    return { root, update: () => {}, counts: () => lods.reduce((c, l) => { c[l.getCurrentLevel()]++; return c; }, [0, 0, 0]) };
  }

  if (CONFIG.mode === 'all0' || CONFIG.mode === 'force') {
    const level = CONFIG.mode === 'all0' ? 0 : CONFIG.level;
    for (const s of spots) {
      const house = group(levels[level]);
      house.position.set(s.x, 0, s.z);
      house.rotation.y = s.r;
      root.add(house);
    }
    return { root, update: () => {}, counts: () => [0, 1, 2].map((i) => (i === level ? spots.length : 0)) };
  }

  // instanced: one draw call per level and material, with our own switching and off-screen culling
  const meshes = levels.map((parts) => parts.map((p) => {
    const mesh = new THREE.InstancedMesh(p.geometry, p.material, Math.max(spots.length, 1));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    root.add(mesh);
    return mesh;
  }));
  const matrices = spots.map((s) => new THREE.Matrix4().makeRotationY(s.r).setPosition(s.x, 0, s.z));
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const origin = new THREE.Vector3();
  const counts = [0, 0, 0];
  return {
    root,
    counts: () => {
      const all = [0, 0, 0];
      for (const level of current) all[level]++;
      return all;
    },
    update: (camera: THREE.Camera) => {
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      counts.fill(0);
      spots.forEach((s, i) => {
        current[i] = pickLevel(camera.position.distanceTo(origin.set(s.x, 0, s.z)), current[i], CONFIG.thresholds, CONFIG.hysteresis);
        sphere.center.set(s.x, 4, s.z);
        if (!frustum.intersectsSphere(sphere)) return;
        const level = current[i];
        for (const mesh of meshes[level]) mesh.setMatrixAt(counts[level], matrices[i]);
        counts[level]++;
      });
      meshes.forEach((list, level) => list.forEach((mesh) => {
        mesh.count = counts[level];
        mesh.visible = counts[level] > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }));
    },
  };
}

function sceneMemory(scene: THREE.Scene) {
  const geometries = new Set<THREE.BufferGeometry>();
  const textures = new Map<unknown, THREE.Texture>();
  let instanceBytes = 0;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const instanced = o as THREE.InstancedMesh;
    if (instanced.isInstancedMesh) instanceBytes += instanced.instanceMatrix.array.byteLength;
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of materials) {
      for (const value of Object.values(m)) {
        const texture = value as THREE.Texture;
        if (texture?.isTexture && texture.image) textures.set(texture.source, texture);
      }
    }
  });
  let geometryBytes = instanceBytes;
  for (const g of geometries) {
    for (const a of Object.values(g.attributes)) geometryBytes += (a as THREE.BufferAttribute).array.byteLength;
    geometryBytes += g.index?.array.byteLength ?? 0;
  }
  let textureBytes = 0;
  for (const t of textures.values()) {
    const image = t.image as { width?: number; height?: number };
    textureBytes += ((image.width ?? 0) * (image.height ?? 0) * 4 * 4) / 3; // RGBA8 with smaller copies (mipmaps)
  }
  return { geometryBytes, textureBytes, textureCount: textures.size };
}

declare global {
  interface Window { __bench?: unknown; __done?: boolean }
}

type Sample = { frameMs: number[]; renderMs: number[]; calls: number[]; triangles: number[]; levels: number[][] };
const emptySample = (): Sample => ({ frameMs: [], renderMs: [], calls: [], triangles: [], levels: [] });

function Runner({ levels, loadMs }: { levels: Part[][]; loadMs: number }) {
  const { gl, scene, camera } = useThree();
  const spots = useMemo(() => (CONFIG.view === 'compare' ? [{ x: 0, z: 0, r: 0 }] : houseLayout(CONFIG.n)), []);
  const village = useMemo(() => createVillage(levels, spots), [levels, spots]);
  const clock = useRef({ start: 0, last: 0, phase: '', finished: false });
  const samples = useRef<Record<string, Sample>>({ walk: emptySample(), overview: emptySample() });
  const renderMs = useRef(0);

  useEffect(() => {
    const original = gl.render;
    gl.render = (s: THREE.Object3D, c: THREE.Camera) => {
      const t = performance.now();
      original.call(gl, s, c);
      renderMs.current = performance.now() - t;
    };
    return () => { gl.render = original; };
  }, [gl]);

  const place = (pose: Pose) => {
    camera.position.set(...pose.position);
    camera.lookAt(...pose.target);
    camera.updateMatrixWorld();
  };

  useFrame(() => {
    const now = performance.now();
    const c = clock.current;
    if (!c.start) c.start = now;
    const t = (now - c.start) / 1000;

    if (CONFIG.view) {
      if (CONFIG.view === 'compare') {
        const flat = Math.sqrt(CONFIG.distance ** 2 - 16);
        place({ position: [flat * 0.55, 4, flat * Math.sqrt(1 - 0.55 ** 2)], target: [0, 3.8, 0] });
      } else if (CONFIG.view === 'walk') place(walkCamera(Number(q.get('at') ?? 4), CONFIG.n));
      else place(overviewCamera(0, CONFIG.n));
      village.update(camera);
      if (t > 3) window.__done = true;
      return;
    }

    const { warm, walk, overview } = CONFIG;
    const phase = t < warm ? 'warm' : t < warm + walk ? 'walk' : t < warm + walk + overview ? 'overview' : 'done';
    // the previous frame is complete now: record it under the phase it was drawn in
    if (c.last && c.phase === phase && (phase === 'walk' || phase === 'overview')) {
      const s = samples.current[phase];
      s.frameMs.push(now - c.last);
      s.renderMs.push(renderMs.current);
      s.calls.push(gl.info.render.calls);
      s.triangles.push(gl.info.render.triangles);
      s.levels.push(village.counts());
    }
    c.last = now;
    c.phase = phase;

    // warm-up shows both viewpoints so every shader and texture is ready before timing
    if (phase === 'warm') place(t < warm / 2 ? overviewCamera(0, CONFIG.n) : walkCamera(0, CONFIG.n));
    else if (phase === 'walk') place(walkCamera(t - warm, CONFIG.n));
    else place(overviewCamera(Math.min(t - warm - walk, overview), CONFIG.n));
    village.update(camera);

    if (phase === 'done' && !c.finished) {
      c.finished = true;
      const summary = Object.fromEntries(Object.entries(samples.current).map(([name, s]) => [name, {
        ...frameStats(s.frameMs),
        medianRenderCallMs: median(s.renderMs),
        drawCallsMedian: median(s.calls),
        drawCallsMax: Math.max(...s.calls),
        trianglesMedian: median(s.triangles),
        trianglesMax: Math.max(...s.triangles),
        averageHousesPerLevel: [0, 1, 2].map((i) => s.levels.reduce((a, l) => a + l[i], 0) / Math.max(s.levels.length, 1)),
      }]));
      const context = gl.getContext();
      const debug = context.getExtension('WEBGL_debug_renderer_info');
      const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
      window.__bench = {
        config: CONFIG,
        gpu: debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
        canvas: [gl.domElement.width, gl.domElement.height],
        modelLoadMs: loadMs,
        phases: summary,
        memory: { ...sceneMemory(scene), rendererGeometries: gl.info.memory.geometries, rendererTextures: gl.info.memory.textures, jsHeapBytes: heap ?? null },
      };
      window.__done = true;
    }
  });

  return <primitive object={village.root} />;
}

function App() {
  const [loaded, setLoaded] = useState<{ levels: Part[][]; loadMs: number } | null>(null);
  useEffect(() => {
    const start = performance.now();
    loadLevels().then((levels) => setLoaded({ levels, loadMs: performance.now() - start }));
  }, []);
  return (
    <Canvas dpr={1} camera={{ position: [45, 32, 70], fov: 50, far: 900 }}>
      {/* the same sky, fog and lights as the town */}
      <Sky sunPosition={[-120, 6, -60]} turbidity={9} rayleigh={3.5} mieCoefficient={0.01} mieDirectionalG={0.9} />
      <fog attach="fog" args={['#caa7a6', 60, 260]} />
      <hemisphereLight args={['#ffcf9e', '#3a2f4a', 0.75]} />
      <directionalLight position={[-60, 25, -30]} intensity={1.3} color="#ffb066" />
      <ambientLight intensity={0.15} />
      {CONFIG.inspect && <directionalLight position={[40, 35, 60]} intensity={2.2} color="#fff1dc" />}
      {CONFIG.town ? <Town forest={CONFIG.classicTrees ? <ClassicForest /> : undefined} /> : (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[500, 500]} />
          <meshStandardMaterial color="#e9e7f0" />
        </mesh>
      )}
      {loaded && <Runner levels={loaded.levels} loadMs={loaded.loadMs} />}
    </Canvas>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
