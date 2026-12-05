/**
 * The hero crochet rose: "rose" by yingxuee (Sketchfab, CC BY 4.0,
 * https://sketchfab.com/3d-models/rose-33e20ae850bb44f5892712c02c78bf93), processed by tools/shops/process_hero_rose.mjs
 * (two levels of detail, meshopt) and tools/shops/make_crochet_textures.mjs (albedo normalised, KTX2).
 * Used for the closest bouquets ('fl-hero') and, smaller, the jewellery ('fl-hero~jewel'); instanced like every good.
 * Until the model has loaded, those kinds draw the camera-facing photo card in their place.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
/** Triangles of the two levels in crochet-rose.glb (printed by tools/shops/process_hero_rose.mjs), for the budget. */
export const HERO_TRIS = { hero: 1026, jewel: 186 };
export const HERO_ROSE = { model: 'models/props/crochet-rose.glb', texture: 'textures/crochet/hero_rose_albedo.ktx2', diameter: 0.09 };

/** Bake the node transform, stand the rose on y = 0 centred, and scale it to the nominal diameter (pure). */
export function normaliseRose(g: THREE.BufferGeometry, world: THREE.Matrix4, diameter = HERO_ROSE.diameter): THREE.BufferGeometry {
  const out = g.clone().applyMatrix4(world);
  out.computeBoundingBox();
  const b = out.boundingBox!, size = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) || 1;
  out.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(diameter / size, diameter / size, diameter / size);
  for (const a of Object.keys(out.attributes)) if (!['position', 'uv'].includes(a)) out.deleteAttribute(a);
  out.computeVertexNormals();   // smooth shading (the simplified mesh's own normals read faceted)
  out.computeBoundingSphere();
  return out;
}

let loading: Promise<{ hero: THREE.BufferGeometry; jewel: THREE.BufferGeometry; map: THREE.Texture }> | null = null;
export function loadHeroRose(gl: THREE.WebGLRenderer) {
  loading ??= (async () => {
    const ktx2 = new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    const [gltf, map] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}assets/${HERO_ROSE.model}`),
      ktx2.loadAsync(`${BASE}assets/${HERO_ROSE.texture}`),
    ]);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    gltf.scene.updateMatrixWorld(true);
    const find = (name: string) => { let m: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.name === name || o.parent?.name === name)) m = o as THREE.Mesh; }); return m as THREE.Mesh | null; };
    const all: THREE.Mesh[] = []; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh); });
    const h = find('hero') ?? all[0], j = find('jewel') ?? all[all.length - 1];
    return { hero: normaliseRose(h.geometry, h.matrixWorld), jewel: normaliseRose(j.geometry, j.matrixWorld), map };
  })();
  return loading;
}
