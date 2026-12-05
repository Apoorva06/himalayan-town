/**
 * Builds the houses shown in the playground (plain three.js, no React): one THREE.LOD per house with the
 * detailed version and the medium/distant versions, each house with its own materials and snow uniforms.
 * The same structure is what V04 will need in the town: a look + a seed + a snow override per house.
 */
import * as THREE from 'three';
import library from '../world/config/materials/library.json';
import { registry, SLOTS } from './materials/kinds';
import {
  applyFar, applySnow, applySurface, createFarMaterial, createSnowUniforms, createSurfaceMaterial, SURFACE_MAPPERS,
  type SnowUniforms, type Surface,
} from './materials/builders';
import { varyValues } from './materials/variation';
import { resolveSnow, type SnowOverride, type SnowSettings } from './materials/snow';
import type { SlotValues } from './materials/presets';

export type SetId = 'A' | 'B';
export const LOD_DISTANCES = [0, 25, 55];
export const LOD_HYSTERESIS = 0.08;

interface Instance {
  lod: THREE.LOD;
  seed: number;
  snow: SnowUniforms;
  near: { mesh: THREE.Mesh; slot: string | null }[];
  far: THREE.Mesh[];
  snowCaps: THREE.Mesh[];
  slotMaterials: Record<SetId, Record<string, THREE.MeshStandardMaterial>>;
  farMaterials: Record<SetId, THREE.MeshStandardMaterial>;
  glow: THREE.MeshStandardMaterial[];
}

/** Noise seed per slot: seed 0 gives exactly the patterns of the approved look. */
export const slotSeed = (slotIndex: number, houseSeed: number) => slotIndex * 13.7 + houseSeed * 7.31;

export function surfacesFor(values: SlotValues, houseSeed: number): Surface[] {
  return SLOTS.map((slot) => {
    const kind = registry.get(slot.kind)!;
    return SURFACE_MAPPERS[kind.id](varyValues(kind, values[slot.id], houseSeed, slot.id));
  });
}

function prepareFarGeometry(mesh: THREE.Mesh) {
  const g = mesh.geometry;
  if (g.attributes.uv1 && !g.attributes.pgWorldUv) {
    g.setAttribute('pgWorldUv', g.attributes.uv1);
    g.setAttribute('pgGrain', g.attributes.uv2);
    g.deleteAttribute('uv1');
    g.deleteAttribute('uv2');
  }
}

export class Rig {
  readonly root = new THREE.Group();
  readonly instances: Instance[] = [];
  readonly modelTriangles: number[] = [0, 0, 0];
  /** Which house type this rig shows (V03b.10). */
  model = '';

  constructor(near: THREE.Object3D, far: THREE.Object3D, weights: THREE.Texture, places: { x: number; seed: number }[]) {
    for (const place of places) this.instances.push(this.build(near, far, weights, place));
    const count = (o: THREE.Object3D) => {
      let n = 0;
      o.traverse((c) => {
        const g = (c as THREE.Mesh).geometry;
        if ((c as THREE.Mesh).isMesh) n += (g.index ? g.index.count : g.attributes.position.count) / 3;
      });
      return n;
    };
    const first = this.instances[0].lod.levels;
    first.forEach((level, i) => { this.modelTriangles[i] = count(level.object); });
  }

  private build(nearSource: THREE.Object3D, farSource: THREE.Object3D, weights: THREE.Texture, place: { x: number; seed: number }): Instance {
    const snow = createSnowUniforms();
    const near = nearSource.clone(true);
    const farRoot = farSource.clone(true);
    const slotMaterials = {
      A: Object.fromEntries(SLOTS.map((s) => [s.id, createSurfaceMaterial(s.gltfName, snow)])),
      B: Object.fromEntries(SLOTS.map((s) => [s.id, createSurfaceMaterial(s.gltfName, snow)])),
    };
    const fixed = new Map<string, THREE.MeshStandardMaterial>();
    const glow: THREE.MeshStandardMaterial[] = [];
    const nearMeshes: Instance['near'] = [];
    const snowCaps: THREE.Mesh[] = [];
    near.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      const name = (mesh.material as THREE.Material).name;
      const slot = SLOTS.find((s) => s.gltfName === name)?.id ?? null;
      if (name === library.shared.produce.gltfName) {
        // V03b farm produce keeps its own material from the GLB: the produce atlas (own work) times vertex colours,
        // alpha cut-out (alphaTest, no blending, so no sorting problems), both sides drawn for the picture cards
        const m = mesh.material as THREE.MeshStandardMaterial;
        m.vertexColors = !!mesh.geometry.attributes.color;
        m.alphaTest = Math.max(m.alphaTest, 0.5);
        m.transparent = false;
        m.side = THREE.DoubleSide;
        nearMeshes.push({ mesh, slot: null });
        return;
      }
      if (!slot) {
        if (!fixed.has(name)) fixed.set(name, this.fixedMaterial(name, snow, glow));
        mesh.material = fixed.get(name)!;
        if (name === library.shared.snow.gltfName) snowCaps.push(mesh);
      }
      nearMeshes.push({ mesh, slot });
    });
    const farMeshes: THREE.Mesh[] = [];
    farRoot.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        prepareFarGeometry(mesh);
        mesh.castShadow = mesh.receiveShadow = true;
        farMeshes.push(mesh);
      }
    });
    const source = farMeshes[0].material as THREE.MeshStandardMaterial;
    const farMaterials = { A: createFarMaterial(source, weights, snow), B: createFarMaterial(source, weights, snow) };
    glow.push(farMaterials.A, farMaterials.B);
    const byName = (n: string) => farMeshes.find((m) => m.name.includes(n)) ?? farMeshes[0];
    const lod = new THREE.LOD();
    lod.addLevel(near, LOD_DISTANCES[0], LOD_HYSTERESIS);
    lod.addLevel(byName('LOD1'), LOD_DISTANCES[1], LOD_HYSTERESIS);
    lod.addLevel(byName('LOD2'), LOD_DISTANCES[2], LOD_HYSTERESIS);
    lod.position.x = place.x;
    this.root.add(lod);
    return { lod, seed: place.seed, snow, near: nearMeshes, far: farMeshes, snowCaps, slotMaterials, farMaterials, glow };
  }

  private fixedMaterial(name: string, snow: SnowUniforms, glow: THREE.MeshStandardMaterial[]): THREE.MeshStandardMaterial {
    if (name === library.emissive.glow.gltfName) {
      const g = library.emissive.glow;
      const m = new THREE.MeshStandardMaterial({ name, color: g.color, emissive: g.color, emissiveIntensity: g.emissiveIntensity });
      glow.push(m);
      return m;
    }
    const spec = Object.values(library.shared).find((s) => s.gltfName === name);
    const m = createSurfaceMaterial(name, snow);
    if (spec) {
      applySurface(m, { ...SURFACE_MAPPERS.stone({ texture: spec.texture ?? '', color: spec.tint, brightness: spec.brightness, scale: spec.tileMetres,
        roughness: spec.roughness, depth: spec.normalScale, weathering: 0, moss: 0, moisture: 0 }), texture: spec.texture });
    }
    return m;
  }

  /** Re-applies looks (with each house's variation) and snow. */
  apply(sets: Record<SetId, SlotValues>, town: SnowSettings, overrides: SnowOverride[]): void {
    this.instances.forEach((inst, i) => {
      for (const set of ['A', 'B'] as SetId[]) {
        const surfaces = surfacesFor(sets[set], inst.seed);
        SLOTS.forEach((slot, k) => applySurface(inst.slotMaterials[set][slot.id], surfaces[k], slotSeed(k, inst.seed)));
        applyFar(inst.farMaterials[set], surfaces, SLOTS.map((_, k) => slotSeed(k, inst.seed)));
      }
      const snow = resolveSnow(town, overrides[i]);
      applySnow(inst.snow, snow);
      inst.snowCaps.forEach((m) => { m.visible = snow.coverage > 0; });
    });
  }

  /** Puts set A's or B's materials on every house (used twice per frame in split view). */
  assign(set: SetId): void {
    for (const inst of this.instances) {
      for (const { mesh, slot } of inst.near) if (slot) mesh.material = inst.slotMaterials[set][slot];
      for (const mesh of inst.far) mesh.material = inst.farMaterials[set];
    }
  }

  setVisibleCount(n: number): void {
    this.instances.forEach((inst, i) => { inst.lod.visible = i < n; });
  }

  /** 'auto' switches by distance; otherwise every house shows the given level. */
  setLod(mode: 'auto' | '0' | '1' | '2'): void {
    for (const inst of this.instances) {
      inst.lod.autoUpdate = mode === 'auto';
      if (mode !== 'auto') inst.lod.levels.forEach((level, i) => { level.object.visible = i === Number(mode); });
    }
  }

  setGlow(factor: number): void {
    for (const inst of this.instances) {
      for (const m of inst.glow) {
        m.userData.baseEmissive ??= m.emissiveIntensity;
        m.emissiveIntensity = (m.userData.baseEmissive as number) * factor;
      }
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const inst of this.instances) {
      for (const set of ['A', 'B'] as SetId[]) {
        Object.values(inst.slotMaterials[set]).forEach((m) => m.dispose());
        inst.farMaterials[set].dispose();
      }
    }
  }
}
