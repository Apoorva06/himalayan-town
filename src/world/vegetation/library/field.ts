/**
 * Instanced vegetation (extends the W11.1 forest instancing to the library): one InstancedMesh per item x version x
 * material, so a forest of hundreds of trees costs a few draw calls per tree type. Each frame the plants are sorted into
 * close / medium / far versions by distance (lod.ts) and only the changed buckets are rewritten.
 *
 * Shadows (decided 4 Dec 2026): only close plants nearer than `shadowDistance` (25 m) cast real shadows; the rest of the
 * close plants are drawn by a twin mesh that does not cast. The low profile uses soft blob shadows (one draw call).
 * Billboards are baked the first time an item is far away (`onFar`), not up front.
 * Placements are plain data ({ item, x, z, rot, scale }), so the town can feed them from src/world/config later.
 */
import * as THREE from 'three';
import { VEG_CATALOGUE } from './catalogue';
import { assignLods, splitByDistance, type Lod } from './lod';
import type { LoadedItem, VegLibrary } from './loader';

export interface Placement { item: string; x: number; y?: number; z: number; rot?: number; scale?: number }
export interface FieldOptions { shadows?: boolean; lodScale?: number; forceLod?: Lod | null; shadowDistance?: number; blobShadows?: boolean;
  onFar?: (itemId: string) => void }

/** meshes: [0] close + casting, [1] medium, [2] far billboard, [3] close, not casting (beyond the shadow distance). */
interface Group { loaded: LoadedItem; matrices: THREE.Matrix4[]; positions: Float32Array; lods: Lod[] | null; near: boolean[] | null;
  meshes: THREE.InstancedMesh[][]; hasFar: boolean; thresholds: [number, number]; farSeen: boolean }

/** Soft round shadow picture (linear falloff, darkest in the middle), made once in code. */
function blobTexture(): THREE.DataTexture {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
    const a = Math.max(0, 1 - d) ** 1.6;
    data.set([0, 0, 0, Math.round(a * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.needsUpdate = true;
  return t;
}

export class VegetationField {
  readonly root = new THREE.Group();
  private groups: Group[] = [];
  private blob: THREE.InstancedMesh | null = null;
  lodScale: number;
  forceLod: Lod | null;
  shadowDistance: number;
  private shadows: boolean;
  private onFar?: (itemId: string) => void;

  constructor(lib: VegLibrary, placements: Placement[], options: FieldOptions = {}) {
    this.root.name = 'vegetation';
    this.lodScale = options.lodScale ?? 1;
    this.forceLod = options.forceLod ?? null;
    this.shadowDistance = options.shadowDistance ?? 25;
    this.shadows = options.shadows ?? true;
    this.onFar = options.onFar;
    const byItem = new Map<string, Placement[]>();
    for (const p of placements) {
      if (!lib.items.has(p.item)) continue;
      byItem.set(p.item, [...(byItem.get(p.item) ?? []), p]);
    }
    const blobs: THREE.Matrix4[] = [];
    for (const [id, list] of byItem) {
      const loaded = lib.items.get(id)!;
      const species = VEG_CATALOGUE.species[loaded.species];
      const matrices = list.map((p) => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y ?? 0, p.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot ?? 0), new THREE.Vector3().setScalar(p.scale ?? 1)));
      const positions = new Float32Array(list.flatMap((p) => [p.x, (p.y ?? 0) + loaded.item.height * 0.4 * (p.scale ?? 1), p.z]));
      const mk = (geometry: THREE.BufferGeometry, material: THREE.Material, lod: number, cast: boolean) => {
        const m = new THREE.InstancedMesh(geometry, material, list.length);
        m.name = `${id}_lod${lod}_${material.name}${cast ? '' : '_noshadow'}`;
        m.count = 0;
        m.visible = false;
        m.castShadow = cast && this.shadows;
        m.userData.casts = cast;
        m.receiveShadow = lod < 2;
        this.root.add(m);
        return m;
      };
      const meshes: THREE.InstancedMesh[][] = [
        loaded.lods[0].map((p) => mk(p.geometry, p.material, 0, true)),
        loaded.lods[1].map((p) => mk(p.geometry, p.material, 1, false)),
        loaded.billboard ? [mk(loaded.billboard.geometry, loaded.billboard.material, 2, false)] : [],
        loaded.lods[0].map((p) => mk(p.geometry, p.material, 0, false)),
      ];
      this.groups.push({ loaded, matrices, positions, lods: null, near: null, meshes, hasFar: !!loaded.billboard, thresholds: species.lod, farSeen: false });
      if (loaded.item.archetype !== 'ground') {
        list.forEach((p) => {
          const r = Math.max(0.4, loaded.item.radius * 1.25 * (p.scale ?? 1));
          blobs.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, (p.y ?? 0) + 0.025, p.z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), new THREE.Vector3(r * 2, r * 2, 1)));
        });
      }
    }
    if (blobs.length) {
      const material = new THREE.MeshBasicMaterial({ map: blobTexture(), color: '#1b2238', transparent: true, opacity: 0.38, depthWrite: false });
      this.blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, blobs.length);
      blobs.forEach((m, i) => this.blob!.setMatrixAt(i, m));
      this.blob.name = 'vegetation_blob_shadows';
      this.blob.renderOrder = -1;
      this.blob.visible = !!options.blobShadows;
      this.blob.computeBoundingSphere();
      this.root.add(this.blob);
    }
  }

  setShadows(on: boolean) {
    this.shadows = on;
    for (const g of this.groups) g.meshes.flat().forEach((m) => { m.castShadow = on && !!m.userData.casts; });
  }

  setBlobShadows(on: boolean) {
    if (this.blob) this.blob.visible = on;
  }

  /** Re-sort plants into versions for this camera position. Returns how many plants use each version. */
  update(camera: THREE.Vector3): [number, number, number] {
    const totals: [number, number, number] = [0, 0, 0];
    for (const g of this.groups) {
      let lods: Lod[], groups: [number[], number[], number[]];
      if (this.forceLod !== null) {
        const f = (this.forceLod === 2 && !g.hasFar ? 1 : this.forceLod) as Lod;
        lods = g.matrices.map(() => f);
        groups = [[], [], []];
        if (f < 3) groups[f as 0 | 1 | 2] = g.matrices.map((_, i) => i);
      } else {
        ({ lods, groups } = assignLods(g.positions, camera, g.thresholds, g.lods, this.lodScale, g.hasFar, g.thresholds[1] * 0.8));
      }
      // close plants: casting within the shadow distance, the twin mesh beyond it
      const { near, far } = splitByDistance(g.positions, groups[0], camera, this.shadowDistance);
      const nearFlags = g.matrices.map(() => false);
      near.forEach((i) => { nearFlags[i] = true; });
      const changed = !g.lods || lods.some((l, i) => l !== g.lods![i]) || nearFlags.some((v, i) => v !== g.near![i]);
      g.lods = lods;
      g.near = nearFlags;
      if (groups[2].length && !g.farSeen) { // bake the billboard the first time it is needed
        g.farSeen = true;
        this.onFar?.(g.loaded.id);
      }
      totals[0] += groups[0].length;
      totals[1] += groups[1].length;
      totals[2] += groups[2].length;
      if (!changed) continue;
      const buckets: number[][] = [near, groups[1], groups[2], far];
      buckets.forEach((idx, b) => {
        for (const mesh of g.meshes[b]) {
          idx.forEach((k, j) => mesh.setMatrixAt(j, g.matrices[k]));
          mesh.count = idx.length;
          mesh.visible = idx.length > 0;
          mesh.instanceMatrix.needsUpdate = true;
          if (idx.length) mesh.computeBoundingSphere();
        }
      });
    }
    return totals;
  }

  /** Item ids whose billboard has been needed so far. */
  farItems(): string[] {
    return this.groups.filter((g) => g.farSeen).map((g) => g.loaded.id);
  }

  /** Triangles of the plants as currently sorted (one pass, no shadows). */
  triangles(): number {
    let n = 0;
    for (const g of this.groups) for (const m of g.meshes.flat()) {
      if (!m.visible) continue;
      const idx = m.geometry.index;
      n += ((idx ? idx.count : m.geometry.getAttribute('position').count) / 3) * m.count;
    }
    return n;
  }

  dispose() {
    for (const g of this.groups) g.meshes.flat().forEach((m) => m.dispose());
    if (this.blob) {
      this.blob.geometry.dispose();
      const mat = this.blob.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
      this.blob.dispose();
    }
    this.root.clear();
  }
}
