/**
 * V04's entry point to the material library's shared `prepareLibraryProp` (src/materials/props.ts). The town keeps its own
 * call shape (a GLTF result or any Object3D, returning how many materials were changed) so NewTown and its stats stay as
 * they were; the transmission rule itself lives only in the library (merge stage 1, 5 Dec 2026).
 */
import * as THREE from 'three';
import { prepareLibraryProp as prepareShared } from '../../materials/props';

/** Strips transmission from every material under the object (a GLTF result or any Object3D). Returns how many material slots it changed. */
export function prepareLibraryProp(gltfOrObject: { scene: THREE.Object3D } | THREE.Object3D): number {
  const root = 'isObject3D' in gltfOrObject ? gltfOrObject : gltfOrObject.scene;
  const n = countTransmission(root); // material slots, as before (the shared report counts distinct materials)
  prepareShared(root);
  return n;
}

/** Whether a scene still has transmissive materials (a check for tests and the stats). */
export function countTransmission(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    for (const m of ([] as THREE.Material[]).concat(mats ?? [])) if ((m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial && (m as THREE.MeshPhysicalMaterial).transmission > 0) n++;
  });
  return n;
}
