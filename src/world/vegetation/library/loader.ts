/**
 * Loads the shared vegetation library: one meshopt GLB per species (variants x close/medium versions as named nodes),
 * the shared foliage atlas (KTX2) and the bark sets from the shared texture cache. Far versions of trees are billboards
 * baked here, in the browser, from the close version with the current snow (re-baked when the snow amount changes).
 */
import * as THREE from 'three';
import { sharedKtx2Loader } from '../../../materials/ktx2';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { libraryMap } from '../../../materials/textureCache';
import { VEG_CATALOGUE, VEG_SETTINGS, type VegItem } from './catalogue';
import { createVegMaterial, vegUniforms } from './material';

export interface VegPart { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; name: string }
export interface LoadedItem {
  id: string; species: string; item: VegItem; lods: [VegPart[], VegPart[]];
  billboard: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; target: THREE.WebGLRenderTarget } | null;
}
export interface VegLibrary {
  items: Map<string, LoadedItem>; atlas: THREE.Texture; foliage: THREE.MeshStandardMaterial;
  bark: Map<string, THREE.MeshStandardMaterial>; loadMs: number; downloadBytes: number;
  /** (Re)bake billboards: the given items, or by default every billboard already in use (after a snow or quality change). */
  bake(renderer: THREE.WebGLRenderer, px?: number, ids?: string[]): number;
  /** Bake one item's billboard the first time it is needed far away. */
  ensureBaked(renderer: THREE.WebGLRenderer, id: string): void;
  bakedIds(): string[];
  setAlphaToCoverage(on: boolean): void; gpuBytes(): { geometry: number; textures: number; billboards: number };
  dispose(): void;
}


/** Quantised positions (meshopt/KHR_mesh_quantization) with their node transform baked into plain floats. */
function bakeGeometry(mesh: THREE.Mesh, root: THREE.Object3D): THREE.BufferGeometry {
  const g = mesh.geometry.clone();
  const pos = g.getAttribute('position');
  const plain = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { plain[i * 3] = pos.getX(i); plain[i * 3 + 1] = pos.getY(i); plain[i * 3 + 2] = pos.getZ(i); }
  g.setAttribute('position', new THREE.BufferAttribute(plain, 3));
  root.updateMatrixWorld(true);
  g.applyMatrix4(mesh.matrixWorld);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

function attrBytes(g: THREE.BufferGeometry): number {
  let n = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) n += (a as THREE.BufferAttribute).array.byteLength;
  return n;
}

export async function loadVegetation(renderer: THREE.WebGLRenderer, speciesIds: string[]): Promise<VegLibrary> {
  const t0 = performance.now();
  const base = import.meta.env.BASE_URL;
  const ktx2 = sharedKtx2Loader(renderer);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let downloadBytes = 0;
  const fetchSize = async (url: string) => {
    try { const r = await fetch(url, { method: 'HEAD' }); downloadBytes += Number(r.headers.get('content-length') ?? 0); } catch { /* size is informative only */ }
  };
  const atlasUrl = `${base}assets/${VEG_CATALOGUE.atlas.file}.ktx2`;
  void fetchSize(atlasUrl);
  // load time (12 Dec 2026): the atlas, the bark sets and every species' model are fetched at once. They used to wait for
  // one another (atlas, then its transcode, then the cone bark, then the models), so the trees' models only started
  // downloading seconds later and the town's reveal waited for them. Same files, same materials, same result.
  const atlasP = ktx2.loadAsync(atlasUrl);
  const bark = new Map<string, THREE.MeshStandardMaterial>();
  const barkFor = async (name: string, set: string | null, tint: string) => {
    if (bark.has(name)) return bark.get(name)!;
    const m = createVegMaterial('wood', { color: tint });
    bark.set(name, m);
    if (set) {
      const [color, normal] = await Promise.all([libraryMap(set, 'color').ready, libraryMap(set, 'normal').ready]);
      m.map = color;
      m.normalMap = normal;
      m.normalScale.set(1.2, 1.2);
      m.needsUpdate = true;
    }
    return m;
  };
  // pine cones and chinar seed balls: pine bark, darker and warmer (registered first, as before)
  const coneP = barkFor('cone', 'bark-pine', '#8a6a4e');
  const started = new Map(speciesIds.map((sid) => {
    const sp = VEG_CATALOGUE.species[sid];
    if (!sp) return [sid, null] as const;
    const url = `${base}assets/${sp.file}`;
    void fetchSize(url);
    const all = Promise.all([loader.loadAsync(url), ...Object.entries(sp.materials).map(([n, m]) => barkFor(n, m.set, m.tint))]);
    all.catch(() => {}); // awaited below; this only keeps an early failure from being reported as unhandled
    return [sid, all] as const;
  }));
  const atlas = await atlasP;
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.flipY = false;
  atlas.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const foliage = createVegMaterial('foliage', { map: atlas, alphaTest: VEG_SETTINGS.foliage.alphaTest });
  const cone = await coneP;

  const items = new Map<string, LoadedItem>();
  await Promise.all(speciesIds.map(async (sid) => {
    const sp = VEG_CATALOGUE.species[sid];
    const loading = started.get(sid);
    if (!sp || !loading) return;
    const [gltf] = await loading;
    for (const item of sp.items) {
      const lods = item.nodes.map((nodeName) => {
        const node = gltf.scene.getObjectByName(nodeName);
        const parts: VegPart[] = [];
        node?.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const matName = (mesh.material as THREE.Material).name;
          const material = matName === 'foliage' ? foliage : matName === 'cone' ? cone : bark.get(matName) ?? cone;
          parts.push({ geometry: bakeGeometry(mesh, gltf.scene), material, name: matName });
        });
        return parts;
      }) as [VegPart[], VegPart[]];
      let billboard: LoadedItem['billboard'] = null;
      if (sp.impostor && item.archetype !== 'ground') {
        const w = item.radius * 2.04, h = item.height * 1.02;
        const geometry = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
        const n = geometry.getAttribute('position').count;
        geometry.setAttribute('_veg', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true));
        const target = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
        billboard = { geometry, target, material: createVegMaterial('billboard', { map: target.texture, alphaTest: 0.45 }) };
      }
      items.set(item.id, { id: item.id, species: sid, item, lods, billboard });
    }
  }));

  const baked = new Set<string>();
  let bakePx = VEG_SETTINGS.profiles.high.impostorPx;
  const lib: VegLibrary = {
    items, atlas, foliage, bark, loadMs: performance.now() - t0, downloadBytes,
    bakedIds: () => [...baked],
    ensureBaked(gl, id) {
      if (!baked.has(id)) lib.bake(gl, bakePx, [id]);
    },
    bake(gl, px = bakePx, ids) {
      bakePx = px;
      const todo = new Set(ids ?? baked);
      const t = performance.now();
      const scene = new THREE.Scene();
      scene.add(new THREE.AmbientLight('#ffffff', Math.PI)); // ambient x pi = plain albedo out of the standard material
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
      const saved = { wind: vegUniforms.uWind.value, bake: vegUniforms.uBake.value };
      vegUniforms.uWind.value = 0;
      vegUniforms.uBake.value = 1;
      const prevTarget = gl.getRenderTarget();
      const prevClear = gl.getClearColor(new THREE.Color());
      const prevAlpha = gl.getClearAlpha();
      for (const it of items.values()) {
        if (!it.billboard || !todo.has(it.id)) continue;
        baked.add(it.id);
        const { item } = it;
        const w = item.radius * 2.04, h = item.height * 1.02;
        const height = px, width = Math.max(32, Math.min(px, Math.round(px * w / h)));
        it.billboard.target.setSize(width, height);
        cam.left = -w / 2; cam.right = w / 2; cam.bottom = 0; cam.top = h;
        cam.position.set(0, 0, 50);
        cam.updateProjectionMatrix();
        const meshes = it.lods[0].map((p) => new THREE.Mesh(p.geometry, p.material));
        meshes.forEach((m) => scene.add(m));
        gl.setRenderTarget(it.billboard.target);
        // the clear colour bleeds into the edges of distant mip levels: use the plant's dark foliage tone, alpha 0
        gl.setClearColor(it.species === 'cherry' ? '#4a3038' : it.species === 'silverfir' ? '#121c16' : '#22332d', 0);
        gl.clear();
        gl.render(scene, cam);
        meshes.forEach((m) => scene.remove(m));
      }
      gl.setRenderTarget(prevTarget);
      gl.setClearColor(prevClear, prevAlpha);
      vegUniforms.uWind.value = saved.wind;
      vegUniforms.uBake.value = saved.bake;
      return performance.now() - t;
    },
    setAlphaToCoverage(on) {
      for (const m of [foliage, ...[...items.values()].flatMap((i) => (i.billboard ? [i.billboard.material] : []))]) {
        m.alphaToCoverage = on;
        m.needsUpdate = true;
      }
    },
    gpuBytes() {
      let geometry = 0, billboards = 0;
      const seen = new Set<THREE.BufferGeometry>();
      for (const it of items.values()) {
        for (const part of it.lods.flat()) if (!seen.has(part.geometry)) { seen.add(part.geometry); geometry += attrBytes(part.geometry); }
        if (it.billboard && baked.has(it.id)) billboards += it.billboard.target.width * it.billboard.target.height * 4 * (4 / 3);
      }
      const ct = atlas as THREE.CompressedTexture;
      const atlasBytes = ct.mipmaps?.reduce((s, m) => s + (m as { data: ArrayBufferView }).data.byteLength, 0) ?? 0;
      return { geometry, textures: atlasBytes, billboards };
    },
    dispose() {
      for (const it of items.values()) {
        it.lods.flat().forEach((p) => p.geometry.dispose());
        if (it.billboard) { it.billboard.geometry.dispose(); it.billboard.material.dispose(); it.billboard.target.dispose(); }
      }
      foliage.dispose();
      bark.forEach((m) => m.dispose());
      atlas.dispose();
    },
  };
  return lib;
}
