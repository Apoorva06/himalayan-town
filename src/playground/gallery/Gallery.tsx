/**
 * Material gallery (ML1, developer-only): every shared library material on real surfaces under daylight, golden dusk and
 * blue twilight with lanterns, one at a time or side by side (the same view drawn three times with each light).
 * Open with /?playground=1&gallery=1 on the dev server. Options: &light=dusk|day|twilight, &mode=side, &view=table|m:<id>,
 * &variant=rich (the playground's heavy surface shader on the wood/stone/slate materials, for comparison).
 * window.__mlGallery exposes views, lights, readiness and stats for the headless check (tools/materials/gallery_check.mjs).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CATALOGUE, catalogueErrors, colourReport, initLibraryTextures, libraryMaterialsReady, libraryTextureStats, setGlowForLight, type TownMaterial,
} from '../../materials';
import { registry } from '../materials/kinds';
import { defaults } from '../materials/schema';
import { applySurface, createSurfaceMaterial, SURFACE_MAPPERS } from '../materials/builders';
import { initTextures, setTextureVariant, textureMemoryBytes } from '../materials/textures';
import { buildGallery, type Gallery } from './scene';
import { ALL_LIGHTS, GALLERY_LIGHTS, LIGHT_ORDER, type GalleryLight } from './lights';

type Mode = 'single' | 'side';
type Variant = 'town' | 'rich';
const params = new URLSearchParams(window.location.search);
const pick = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
  const v = params.get(key);
  return v && (options as readonly string[]).includes(v) ? (v as T) : fallback;
};

/** Live state, kept out of React (read every frame). */
const state = {
  light: pick<GalleryLight>('light', ALL_LIGHTS, 'dusk'),
  mode: pick<Mode>('mode', ['single', 'side'], 'single'),
  variant: pick<Variant>('variant', ['town', 'rich'], 'town'),
  fps: 0, calls: 0, triangles: 0, frames: 0, since: performance.now(), ready: false, errors: [] as string[],
};

let gallery: Gallery | null = null;
const richMaterials = new Map<TownMaterial, THREE.Material>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

function useGalleryState() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
  return state;
}

/** The playground's rich surface material for a library material that defines one (dev comparison). */
function richFor(m: TownMaterial): THREE.Material {
  const id = (m.userData.library as { id: string }).id;
  const def = CATALOGUE.materials.find((d) => d.id === id);
  if (!def?.rich) return m;
  let rich = richMaterials.get(m);
  if (!rich) {
    const kind = registry.get(def.rich.kind)!;
    const surface = createSurfaceMaterial(`rich_${id}`);
    applySurface(surface, SURFACE_MAPPERS[kind.id](defaults(kind, def.rich.params)), 3);
    rich = surface;
    richMaterials.set(m, rich);
  }
  return rich;
}

function applyVariant(variant: Variant) {
  if (!gallery) return;
  gallery.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const town = (mesh.userData.town ??= mesh.material) as TownMaterial;
    mesh.material = variant === 'rich' && town.userData?.library ? richFor(town) : town;
  });
}

function Scene() {
  const { gl, scene, camera, size, controls } = useThree();
  const hemi = useMemo(() => new THREE.HemisphereLight(), []);
  const sun = useMemo(() => {
    const l = new THREE.DirectionalLight();
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    Object.assign(l.shadow.camera, { left: -24, right: 24, top: 14, bottom: -14, near: 0.5, far: 80 });
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    return l;
  }, []);

  useEffect(() => {
    initLibraryTextures(gl);
    initTextures(gl, () => {});
    setTextureVariant('ktx2'); // the rich comparison variant uses the same KTX2 files as the town
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    gallery = buildGallery();
    scene.add(gallery.root, hemi, sun, sun.target);
    sun.target.position.set(18, 0, 0);
    applyVariant(state.variant);
    state.errors = catalogueErrors();
    libraryMaterialsReady().then(() => {
      state.ready = true;
      changed();
    }).catch((e: Error) => { state.errors.push(e.message); changed(); });
    const view = params.get('view');
    if (view) setView(view);
    return () => {
      scene.remove(gallery!.root, hemi, sun, sun.target);
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, hemi, sun]);

  function setView(id: string) {
    const v = gallery?.views.find((x) => x.id === id);
    if (!v) return false;
    camera.position.set(...v.position);
    const c = controls as unknown as { target: THREE.Vector3; update(): void } | null;
    if (c) { c.target.set(...v.target); c.update(); } else camera.lookAt(...v.target);
    return true;
  }

  useEffect(() => {
    (window as unknown as { __mlGallery: unknown }).__mlGallery = {
      views: () => gallery?.views.map((v) => ({ id: v.id, label: v.label })) ?? [],
      setView,
      setLight: (l: GalleryLight) => { state.light = l; changed(); },
      setMode: (m: Mode) => { state.mode = m; changed(); },
      setVariant: (v: Variant) => { state.variant = v; applyVariant(v); changed(); },
      ready: () => state.ready,
      waitReady: () => libraryMaterialsReady(),
      stats: () => ({
        fps: state.fps, calls: state.calls, triangles: state.triangles, library: libraryTextureStats(), playground: textureMemoryBytes(),
        materials: gallery?.materials.size ?? 0, programs: gl.info.programs?.length ?? 0, textures: gl.info.memory.textures, errors: state.errors,
      }),
    };
  });

  const applyLight = (l: GalleryLight) => {
    const p = GALLERY_LIGHTS[l];
    hemi.color.set(p.sky);
    hemi.groundColor.set(p.ground);
    hemi.intensity = p.hemi;
    sun.color.set(p.sun);
    sun.intensity = p.sunIntensity;
    sun.position.set(18 + p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    if ((scene.background as THREE.Color | null)?.isColor) (scene.background as THREE.Color).set(p.background);
    else scene.background = new THREE.Color(p.background);
    scene.environmentIntensity = p.env;
    setGlowForLight(l);
    for (const lamp of gallery?.lamps ?? []) lamp.intensity = (lamp.userData.library as { base: number }).base * p.lamps;
    for (const lantern of gallery?.lanterns ?? []) lantern.intensity = p.lanterns;
  };

  useFrame((_, delta) => {
    gl.info.autoReset = false;
    gl.info.reset();
    const t = performance.now() / 1000;
    for (const [i, f] of (gallery?.fireMeshes ?? []).entries()) f.scale.y = 1 + 0.12 * Math.sin(t * 9 + i * 2) + 0.06 * Math.sin(t * 23 + i);
    const cam = camera as THREE.PerspectiveCamera;
    if (state.mode === 'single') {
      if (cam.aspect !== size.width / size.height) { cam.aspect = size.width / size.height; cam.updateProjectionMatrix(); }
      applyLight(state.light);
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.render(scene, camera);
    } else {
      const w = size.width / 3;
      cam.aspect = w / size.height;
      cam.updateProjectionMatrix();
      gl.setScissorTest(true);
      LIGHT_ORDER.forEach((l, i) => {
        applyLight(l);
        gl.setViewport(i * w, 0, w, size.height);
        gl.setScissor(i * w, 0, w, size.height);
        gl.render(scene, camera);
      });
      gl.setScissorTest(false);
    }
    state.calls = gl.info.render.calls;
    state.triangles = gl.info.render.triangles;
    state.frames += 1;
    const now = performance.now();
    if (now - state.since > 1000) {
      state.fps = (state.frames * 1000) / (now - state.since);
      state.frames = 0;
      state.since = now;
    }
    void delta;
  }, 1);
  return null;
}

function Overlay() {
  const s = useGalleryState();
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const lib = libraryTextureStats();
      const pg = textureMemoryBytes();
      if (ref.current) ref.current.textContent = `${state.fps.toFixed(0)} fps · ${state.calls} draw calls · ${state.triangles.toLocaleString()} triangles (incl. shadow pass)\n`
        + `library textures: ${lib.count} loaded, ${(lib.bytes / 1048576).toFixed(1)} MB GPU`
        + (pg.count ? ` · rich-variant textures ${(pg.bytes / 1048576).toFixed(1)} MB` : '')
        + `\n${state.ready ? 'ready' : 'loading…'}${state.errors.length ? ` · ${state.errors.length} catalogue errors` : ''}`;
    }, 500);
    return () => clearInterval(id);
  }, []);
  const views = gallery?.views ?? [];
  const btn = (active: boolean): CSSProperties => ({ padding: '4px 9px', marginRight: 4, border: '1px solid #c9b48a', borderRadius: 4, cursor: 'pointer',
    background: active ? '#c9b48a' : '#1d1b26', color: active ? '#1d1b26' : '#f2ead8', font: '12px sans-serif' });
  const set = (fn: () => void) => () => { fn(); changed(); };
  return (
    <>
      <div style={{ position: 'fixed', top: 10, left: 10, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', maxWidth: 'calc(100vw - 20px)' }} data-testid="ml-gallery-controls">
        <strong style={{ color: '#f2ead8', font: '600 13px sans-serif', marginRight: 6 }}>Material gallery</strong>
        {ALL_LIGHTS.map((l) => (
          <button key={l} style={btn(s.mode === 'single' && s.light === l)} onClick={set(() => { state.mode = 'single'; state.light = l; })}>{GALLERY_LIGHTS[l].label}</button>
        ))}
        <button style={btn(s.mode === 'side')} onClick={set(() => { state.mode = 'side'; })}>Side by side (3 lights)</button>
        <span style={{ width: 8 }} />
        <button style={btn(s.variant === 'town')} onClick={set(() => { state.variant = 'town'; applyVariant('town'); })}>Town variant</button>
        <button style={btn(s.variant === 'rich')} title="The playground's live surface shader (wood, stone, slate only; heavy)"
          onClick={set(() => { state.variant = 'rich'; applyVariant('rich'); })}>Rich variant</button>
        <select style={{ ...btn(false), maxWidth: 260 }} defaultValue="" onChange={(e) => (window as unknown as { __mlGallery: { setView: (v: string) => void } }).__mlGallery.setView(e.target.value)}>
          <option value="" disabled>Go to…</option>
          {views.map((v) => <option key={v.id} value={v.id}>{v.id.startsWith('m:') || v.id.startsWith('e:') ? `· ${v.label}` : v.label}</option>)}
        </select>
      </div>
      {s.mode === 'side' && LIGHT_ORDER.map((l, i) => (
        <div key={l} style={{ position: 'fixed', top: 44, left: `calc(${(i * 100) / 3}% + 10px)`, color: '#fff', font: '12px sans-serif', background: '#0008', padding: '2px 8px', borderRadius: 4 }}>
          {GALLERY_LIGHTS[l].label}
        </div>
      ))}
      <pre ref={ref} data-testid="ml-gallery-stats" style={{ position: 'fixed', left: 10, bottom: 10, margin: 0, padding: '6px 10px', background: '#000a', color: '#cfe',
        font: '12px monospace', borderRadius: 6, whiteSpace: 'pre-wrap', maxWidth: 'calc(100vw - 40px)' }} />
      <Legend />
    </>
  );
}

/** Measured colour of each material (OKLCH chroma and relative saturation against its band). */
function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'fixed', right: 10, top: 10, maxHeight: '80vh', overflow: 'auto', background: '#000b', color: '#eee', font: '11px sans-serif', borderRadius: 6, padding: 6 }}>
      <button onClick={() => setOpen(!open)} style={{ font: '11px sans-serif' }}>{open ? 'Hide' : 'Colour bands'}</button>
      {open && (
        <table style={{ borderSpacing: '6px 1px' }}>
          <thead><tr><th align="left">material</th><th>C</th><th>s</th><th>Y</th><th /></tr></thead>
          <tbody>
            {CATALOGUE.materials.map((m) => {
              const r = colourReport(m, CATALOGUE.stats);
              return <tr key={m.id}><td>{m.id}</td><td>{r.c.toFixed(3)}</td><td>{r.s.toFixed(2)}</td><td>{r.y.toFixed(3)}</td><td>{r.ok ? 'ok' : 'OUT'}</td></tr>;
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function MaterialGallery() {
  useEffect(() => { document.title = 'Material gallery · Himalayan Town (dev)'; }, []);
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b26' }}>
      <Canvas shadows camera={{ position: [4.2, 1.7, 4.4], fov: 45, near: 0.05, far: 300 }} gl={{ antialias: true }}>
        <Scene />
        <OrbitControls makeDefault target={[0.8, 1.2, 0.8]} minDistance={0.3} maxDistance={60} maxPolarAngle={Math.PI * 0.495} />
      </Canvas>
      <Overlay />
    </div>
  );
}
