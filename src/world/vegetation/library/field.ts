/**
 * Instanced vegetation (extends the W11.1 forest instancing to the library): one InstancedMesh per item x version x
 * material, so a forest of hundreds of trees costs a few draw calls per tree type. Each frame the plants are sorted into
 * close / medium / far versions by distance (lod.ts) and only the changed buckets are rewritten.
 * Placements are plain data ({ item, x, z, rot, scale }), so the town can feed them from src/world/config later.
 */
import * as THREE from 'three';
import { VEG_CATALOGUE } from './catalogue';
import { assignLods, type Lod } from './lod';
import type { LoadedItem, VegLibrary } from './loader';

export interface Placement { item: string; x: number; y?: number; z: number; rot?: number; scale?: number }
export interface FieldOptions { shadows?: boolean; lodScale?: number; forceLod?: Lod | null }

interface Group { loaded: LoadedItem; matrices: THREE.Matrix4[]; positions: Float32Array; lods: Lod[] | null; meshes: THREE.InstancedMesh[][]; hasFar: boolean;
  thresholds: [number, number] }

export class VegetationField {
  readonly root = new THREE.Group();
  private groups: Group[] = [];
  lodScale: number;
  forceLod: Lod | null;

  constructor(lib: VegLibrary, placements: Placement[], options: FieldOptions = {}) {
    this.root.name = 'vegetation';
    this.lodScale = options.lodScale ?? 1;
    this.forceLod = options.forceLod ?? null;
    const byItem = new Map<string, Placement[]>();
    for (const p of placements) {
      if (!lib.items.has(p.item)) continue;
      byItem.set(p.item, [...(byItem.get(p.item) ?? []), p]);
    }
    for (const [id, list] of byItem) {
      const loaded = lib.items.get(id)!;
      const species = VEG_CATALOGUE.species[loaded.species];
      const matrices = list.map((p) => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y ?? 0, p.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot ?? 0), new THREE.Vector3().setScalar(p.scale ?? 1)));
      const positions = new Float32Array(list.flatMap((p) => [p.x, (p.y ?? 0) + loaded.item.height * 0.4 * (p.scale ?? 1), p.z]));
      const mk = (geometry: THREE.BufferGeometry, material: THREE.Material, lod: number) => {
        const m = new THREE.InstancedMesh(geometry, material, list.length);
        m.name = `${id}_lod${lod}_${material.name}`;
        m.count = 0;
        m.castShadow = lod === 0 && (options.shadows ?? true); // only close plants cast shadows (measured: shadows were the main cost)
        m.receiveShadow = lod < 2;
        this.root.add(m);
        return m;
      };
      const meshes: THREE.InstancedMesh[][] = [
        loaded.lods[0].map((p) => mk(p.geometry, p.material, 0)),
        loaded.lods[1].map((p) => mk(p.geometry, p.material, 1)),
        loaded.billboard ? [mk(loaded.billboard.geometry, loaded.billboard.material, 2)] : [],
      ];
      this.groups.push({ loaded, matrices, positions, lods: null, meshes, hasFar: !!loaded.billboard, thresholds: species.lod });
    }
  }

  setShadows(on: boolean) {
    for (const g of this.groups) g.meshes[0].forEach((m) => { m.castShadow = on; });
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
      const changed = !g.lods || lods.some((l, i) => l !== g.lods![i]);
      g.lods = lods;
      groups.forEach((idx, lod) => {
        totals[lod] += idx.length;
        if (!changed) return;
        for (const mesh of g.meshes[lod]) {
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

  /** Triangles of the plants as currently sorted (one pass, no shadows). */
  triangles(): number {
    let n = 0;
    for (const g of this.groups) for (const lod of [0, 1, 2]) for (const m of g.meshes[lod]) {
      if (!m.visible) continue;
      const idx = m.geometry.index;
      n += ((idx ? idx.count : m.geometry.getAttribute('position').count) / 3) * m.count;
    }
    return n;
  }

  dispose() {
    for (const g of this.groups) g.meshes.flat().forEach((m) => m.dispose());
    this.root.clear();
  }
}
