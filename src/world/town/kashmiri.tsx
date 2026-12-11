/**
 * Kashmiri Courtyard and Mehfil Hall in the town (V04 adapter, contract: docs/kashmiri/INTEGRATION.md). The venue is data:
 * public/assets/venues/kashmiri/venue.glb (meshopt), lightmap.webp and venue.json. This module builds it the way the venue's
 * own viewer does (tools/venue-preview/main.js), keeping the approved look:
 *  - matte materials unlit x the baked lightmap (second UV set); shiny ones (metalness >= 0.5 or roughness <= 0.3) keep a
 *    standard material with the lightmap;
 *  - the window lattice blended, other cut-outs with alpha-to-coverage;
 *  - shared library textures by path, tinted to the venue's palette colour;
 *  - one InstancedMesh per `instances` key; the temporary backdrop deodars (`ownTrees.instances`) and the far ridges
 *    (`far__*`) are left out: the town has its own forest and mountains;
 *  - no real lights: the 94 `lights` become data-only sources of the town's light director (5 real lights in all).
 * Venue coordinates: Blender (x, y, z up) is (x, z, -y) in three.js; nav shapes are Blender ground-plane (x, y) + heights.
 */
import { terrainOn } from '../terrain/terrain';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Circle, OrientedBox } from '../../physics/collision';
import type { Source } from './lightDirector';
import { ktx2Loader, townMap } from './houseAssets';

export const KASHMIRI_ROOT = `${import.meta.env.BASE_URL}assets/venues/kashmiri`;

type NavBox = { name?: string; x0: number; x1: number; y0: number; y1: number; z0?: number; z1?: number };
type NavCircle = { name?: string; x: number; y: number; r: number; z0?: number; z1?: number };
export interface KashmiriInfo {
  nav: { boxes: NavBox[]; circles: NavCircle[]; soft?: NavCircle[]; camera?: (NavBox | NavCircle)[]; surfaces?: unknown[]; targets?: unknown[];
    bounds: { x0: number; x1: number; y0: number; y1: number }; spawn: { x: number; y: number }; doorY: number };
  lights: { p: [number, number, number]; color: [number, number, number]; power: number }[];
  lightmap?: { file: string; scale: number };
  textures?: Record<string, { set: string; tile: number }>;
  instances?: Record<string, number[][]>;
  ownTrees?: { instances: string[] };
  shiny?: string[];
}

/**
 * Where the venue sits in the town: the contract places the entrance arch (venue (0, -5.55) in Blender, three.js z = +5.55)
 * at the layout's arch (-31, -21.5). The layout's spot for the hall is its centre (-31, -39.8), 18.3 m north of the arch, so
 * the venue's native pose is the point 18.3 m north of its arch: three.js (0, 5.55 - 18.3).
 */
export const KASHMIRI_NATIVE = { x: 0, z: 5.55 - 18.3, rotationY: 0 };
const OVERHEAD_CAMERA_ONLY = true;

/** nav shapes (Blender ground plane) as oriented boxes / circles in the venue's three.js frame (pure). */
export function navToColliders(nav: KashmiriInfo['nav']): { boxes: OrientedBox[]; circles: Circle[] } {
  const box = (b: NavBox, cameraOnly = false): OrientedBox => ({
    x: (b.x0 + b.x1) / 2, z: -(b.y0 + b.y1) / 2, hw: (b.x1 - b.x0) / 2, hd: (b.y1 - b.y0) / 2, rot: 0,
    bottom: b.z0 ?? 0, top: b.z1 ?? 3, cameraOnly,
  });
  const circleBox = (c: NavCircle, cameraOnly = false): OrientedBox =>
    ({ x: c.x, z: -c.y, hw: c.r, hd: c.r, rot: 0, rounded: true, bottom: c.z0 ?? 0, top: c.z1 ?? 3, cameraOnly });
  const boxes = [
    ...nav.boxes.map((b) => box(b)),
    // columns and trunks as rounded boxes, so the camera sees them too (the walker test treats them as round)
    ...nav.circles.map((c) => circleBox(c, OVERHEAD_CAMERA_ONLY)),
    ...(nav.camera ?? []).map((o) => ('r' in o ? circleBox(o, true) : box(o, true))),
  ];
  // walkers: circles that reach the ground (hanging lanterns start overhead and are skipped by the walker test anyway)
  const circles = nav.circles.filter((c) => (c.z0 ?? 0) < 1.8).map((c) => ({ x: c.x, z: -c.y, r: c.r }));
  return { boxes, circles };
}

/** The venue's lamps as light-director sources in its own three.js frame (the viewer's own power scale, pure). */
export function lampSources(lights: KashmiriInfo['lights']): Source[] {
  return lights.map((l) => ({ x: l.p[0], y: l.p[1], z: l.p[2], color: new THREE.Color(l.color[0], l.color[1], l.color[2]), intensity: l.power * 0.06, distance: 9, decay: 1.7 }));
}

export async function loadKashmiri(renderer?: THREE.WebGLRenderer): Promise<{ scene: THREE.Group; info: KashmiriInfo } | null> {
  const res = await fetch(`${KASHMIRI_ROOT}/venue.json`).catch(() => null);
  if (!res?.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
  const info = await res.json() as KashmiriInfo;
  // the model and its lightmap are fetched together (load time L1, 7 Dec 2026: the lightmap used to start only after the
  // 3.8 MB model had arrived and been parsed, making the hall the last venue in by about 7 s)
  const lightMapUrl = info.lightmap ? THREE.DefaultLoadingManager.resolveURL(`${KASHMIRI_ROOT}/${info.lightmap.file}`) : '';
  const lightMapLoad = !info.lightmap ? Promise.resolve(null)
    : (lightMapUrl.endsWith('.ktx2') ? ktx2Loader() : new THREE.TextureLoader()).loadAsync(lightMapUrl).catch(() => null);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2Loader()).loadAsync(`${KASHMIRI_ROOT}/venue.glb`);
  const root = gltf.scene;
  const anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;

  // the preview's own backdrop: the town has its own mountains and snow
  const drop: THREE.Object3D[] = [];
  // W01 hook: on the terrain the hall's flat snow ground plate (60 x 60 m at its floor) would cover the square; the terrain is the ground
  root.traverse((o) => { if (/^far__/.test(o.name) || (terrainOn && o.name === 'main__snow')) drop.push(o); });
  drop.forEach((o) => o.removeFromParent());

  let lightMap: THREE.Texture | null = null;
  if (info.lightmap) {
    lightMap = await lightMapLoad;
    if (lightMap) { lightMap.flipY = false; lightMap.colorSpace = THREE.SRGBColorSpace; lightMap.channel = 1; }
  }
  const lightMapIntensity = (info.lightmap?.scale ?? 1) * Math.PI;
  const isShiny = (m: THREE.Material | undefined) => {
    const s = m as THREE.MeshStandardMaterial | undefined;
    if (!s || !('metalness' in s)) return false;
    return info.shiny ? info.shiny.includes(s.name.replace(/^web_/, '')) : s.metalness >= 0.5 || s.roughness <= 0.3;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    let m = mesh.material as THREE.MeshStandardMaterial;
    if (lightMap && mesh.geometry.attributes.uv1) {
      if (isShiny(m)) Object.assign(m, { lightMap, lightMapIntensity });
      else mesh.material = m = new THREE.MeshBasicMaterial({ color: m.color, map: m.map, alphaTest: m.alphaTest, lightMap, lightMapIntensity, name: m.name }) as unknown as THREE.MeshStandardMaterial;
    }
    m.side = THREE.DoubleSide;
    if (m.alphaTest > 0) {
      if (/pinjrakari/.test(m.name)) Object.assign(m, { transparent: true, alphaTest: 0.02, depthWrite: true });
      else m.alphaToCoverage = true;
    }
    if ((m.emissiveIntensity ?? 0) > 1) m.emissiveIntensity *= 0.6;
    if (m.map) m.map.anisotropy = anisotropy;
  });

  // shared meshes: one InstancedMesh per key, the backdrop trees left out
  const skip = new Set(info.ownTrees?.instances ?? []);
  const matrix = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  for (const [key, placements] of Object.entries(info.instances ?? {})) {
    const node = root.getObjectByName(`inst__${key}`);
    if (!node) continue;
    if (!skip.has(key)) {
      const parts: THREE.Mesh[] = [];
      node.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
      for (const part of parts) {
        const local = part.matrixWorld.clone(); // dequantisation scale and offset stay under each placement
        const many = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
        many.name = `inst__${key}`;
        placements.forEach((p, i) => many.setMatrixAt(i, matrix.fromArray(p).multiply(local)));
        many.computeBoundingSphere();
        root.add(many);
      }
    }
    node.removeFromParent();
  }

  // shared library textures by path, tinted so their average matches the venue's palette colour
  if (info.textures) {
    const loaded: Record<string, Promise<THREE.Texture>> = {};
    // the town's shared KTX2 copy of each library map; its average colour is read from the JPEG as a plain picture
    const loadSet = (set: string) => (loaded[set] ??= Promise.all([townMap(set, 'color'),
      new THREE.ImageLoader().loadAsync(`${import.meta.env.BASE_URL}assets/textures/${set}/${set}_color_1k.jpg`)]).then(([shared, image]) => {
      const t = shared.clone();
      t.anisotropy = anisotropy;
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const g = c.getContext('2d')!;
      g.drawImage(image, 0, 0, 16, 16);
      const px = g.getImageData(0, 0, 16, 16).data;
      const avg = [0, 0, 0];
      for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) avg[k] += px[i + k] / 255 / 256;
      t.userData.average = new THREE.Color().setRGB(avg[0], avg[1], avg[2], THREE.SRGBColorSpace);
      t.needsUpdate = true;
      return t;
    }));
    const jobs: Promise<unknown>[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshBasicMaterial;
      const entry = info.textures![m.name.replace(/^web_/, '').replace(/\.\d+$/, '')];
      if (!entry || m.userData.textured) return;
      m.userData.textured = true;
      jobs.push(loadSet(entry.set).then((t) => {
        const a = t.userData.average as THREE.Color;
        m.color.setRGB(Math.min(4, m.color.r / a.r), Math.min(4, m.color.g / a.g), Math.min(4, m.color.b / a.b));
        m.map = t;
        m.needsUpdate = true;
      }).catch(() => {}));
    });
    await Promise.all(jobs);
  }
  const group = new THREE.Group();
  group.add(root);
  return { scene: group, info };
}
