/**
 * Loads the V03b house models for the town (V04): compressed GLBs (meshopt geometry, KTX2 textures) with self-hosted
 * decoders (public/decoders, no CDN). Each model is loaded once and cut into parts (geometry + its matrix inside the model),
 * which the house batches draw with instancing. Results are cached; a failed model resolves to null (greybox fallback).
 */
import * as THREE from 'three';
import { sharedKtx2Loader } from '../../materials/ktx2';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { HouseModel } from './layout';
import { CATALOGUE } from '../../materials/catalogue';
import { libraryMap } from '../../materials/textureCache';

export const DECODER_PATH = `${import.meta.env.BASE_URL}decoders/basis/`;
export const MODEL_ROOT = `${import.meta.env.BASE_URL}assets/models/houses`;

export interface Part { name: string; material: string; source: THREE.Material; geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }
export interface HouseAsset {
  model: HouseModel;
  near: Part[];
  /** LOD1 and LOD2 (one mesh each, baked atlas) */
  far: [Part, Part];
  atlas: THREE.MeshStandardMaterial;
  weights: THREE.Texture;
  /** named anchors inside the model (SMOKE_01, LANTERN_01, SIGN_ANCHOR, DOOR_01, ...) */
  anchors: Record<string, THREE.Vector3>;
  /** footprint of the detailed model (x and z extent), for colliders and the greybox */
  bounds: THREE.Box3;
  triangles: [number, number, number];
  bytes: number;
}

let ktx2: KTX2Loader | null = null;
let loader: GLTFLoader | null = null;
const cache = new Map<HouseModel, Promise<HouseAsset | null>>();
export const loadTimes: Record<string, number> = {};

/** Must be called once with the renderer (KTX2 picks the GPU's compressed format). */
export function initHouseLoaders(renderer: THREE.WebGLRenderer): void {
  if (loader) return;
  ktx2 = sharedKtx2Loader(renderer);
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
}

export function ktx2Loader(): KTX2Loader {
  if (!ktx2) throw new Error('initHouseLoaders() first');
  return ktx2;
}

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

function partsOf(root: THREE.Object3D): Part[] {
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    parts.push({ name: mesh.name, material: (mesh.material as THREE.Material).name, source: mesh.material as THREE.Material, geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() });
  });
  return parts;
}

/** The far versions carry the world-metre UVs and grain direction in uv1/uv2; the repaint shader reads them by name. */
function prepareFar(g: THREE.BufferGeometry): void {
  if (g.attributes.uv1 && !g.attributes.pgWorldUv) {
    g.setAttribute('pgWorldUv', g.attributes.uv1);
    g.setAttribute('pgGrain', g.attributes.uv2);
    g.deleteAttribute('uv1');
    g.deleteAttribute('uv2');
  }
}

async function bytesOf(url: string): Promise<number> {
  const entry = performance.getEntriesByName(new URL(url, location.href).href)[0] as PerformanceResourceTiming | undefined;
  return entry?.encodedBodySize || entry?.transferSize || 0;
}

async function load(model: HouseModel): Promise<HouseAsset | null> {
  if (!loader || !ktx2) throw new Error('initHouseLoaders() first');
  const started = performance.now();
  const urls = { near: `${MODEL_ROOT}/${model}_lod0.glb`, far: `${MODEL_ROOT}/${model}_far.glb`, weights: `${MODEL_ROOT}/${model}_far_weights.ktx2` };
  try {
    const [near, far, weights] = await Promise.all([loader.loadAsync(urls.near), loader.loadAsync(urls.far), ktx2.loadAsync(urls.weights)]);
    weights.flipY = false;
    weights.colorSpace = THREE.NoColorSpace;
    weights.needsUpdate = true;
    const anchors: Record<string, THREE.Vector3> = {};
    near.scene.updateMatrixWorld(true);
    near.scene.traverse((o) => { if (/^[A-Z]+_\d+$/.test(o.name) || o.name === 'SIGN_ANCHOR' || o.name === 'STAIR_TOP') anchors[o.name] = o.getWorldPosition(new THREE.Vector3()); });
    const nearParts = partsOf(near.scene);
    const farParts = partsOf(far.scene);
    farParts.forEach((p) => prepareFar(p.geometry));
    const pick = (n: string) => farParts.find((p) => p.name.includes(n)) ?? farParts[0];
    const bounds = new THREE.Box3();
    for (const p of nearParts) {
      if (p.material === 'snow') continue;
      p.geometry.computeBoundingBox();
      bounds.union(p.geometry.boundingBox!.clone().applyMatrix4(p.matrix));
    }
    let atlas: THREE.MeshStandardMaterial | null = null;
    far.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) atlas ??= (o as THREE.Mesh).material as THREE.MeshStandardMaterial; });
    const lod1 = pick('LOD1'), lod2 = pick('LOD2');
    const asset: HouseAsset = {
      model, near: nearParts, far: [lod1, lod2], atlas: atlas!, weights, anchors, bounds,
      triangles: [nearParts.reduce((s, p) => s + triangles(p.geometry), 0), triangles(lod1.geometry), triangles(lod2.geometry)],
      bytes: (await Promise.all(Object.values(urls).map(bytesOf))).reduce((a, b) => a + b, 0),
    };
    loadTimes[model] = performance.now() - started;
    return asset;
  } catch (e) {
    console.warn(`house model ${model} failed to load; drawing a greybox instead`, e);
    return null;
  }
}

/** The model, loaded once (null if it failed). */
export function loadHouse(model: HouseModel): Promise<HouseAsset | null> {
  let p = cache.get(model);
  if (!p) { p = load(model); cache.set(model, p); }
  return p;
}

/** Loaded models so far (for the stats overlay). */
export async function loadedHouses(): Promise<HouseAsset[]> {
  return (await Promise.all([...cache.values()])).filter((a): a is HouseAsset => !!a);
}

/* ---------- textures: the library's, plus the kit's own sets (snow, straw) that are not in the library catalogue ---------- */

const kitMaps = new Map<string, Promise<THREE.Texture>>();
const loadedMaps = new Map<string, THREE.Texture>();

/** The map if it has already loaded (so materials built after loading get it at once, with no untextured first compile). */
export function loadedTownMap(set: string, role: 'color' | 'normal' | 'orm'): THREE.Texture | undefined {
  return loadedMaps.get(`${set}:${role}`);
}

/** Loads every map of these sets (resolves when all have arrived; failures are skipped). */
export function preloadTownMaps(sets: string[], roles: ('color' | 'normal' | 'orm')[] = ['color', 'normal', 'orm']): Promise<void> {
  return Promise.all(sets.flatMap((set) => roles.map((role) => townMap(set, role).catch(() => null)))).then(() => undefined);
}

/** A shared map by texture set and role: the library cache when the set is catalogued, else the kit's KTX2 file. */
export function townMap(set: string, role: 'color' | 'normal' | 'orm'): Promise<THREE.Texture> {
  const key = `${set}:${role}`;
  const remember = (t: THREE.Texture) => { loadedMaps.set(key, t); return t; };
  if (CATALOGUE.sets[set]) return libraryMap(set, role).ready.then(remember);
  let p = kitMaps.get(key);
  if (!p) {
    p = ktx2Loader().loadAsync(`${import.meta.env.BASE_URL}assets/textures/${set}/${set}_${role}_1k.ktx2`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = role === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      return remember(t);
    });
    kitMaps.set(key, p);
  }
  return p;
}
