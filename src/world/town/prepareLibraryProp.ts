/**
 * Local stand-in for the material library's shared `prepareLibraryProp(gltf)` (being added to src/materials/ by the
 * material-library session; swap this import for that one when it merges).
 *
 * Glass with KHR_materials_transmission makes three.js render the whole scene a second time into a transmission buffer
 * (café session measured 1,063 vs 565 draw calls, about twice the frame time) and adds shader-compile stalls. Every library
 * or venue prop the town loads goes through here: transmissive materials become a transparent MeshStandardMaterial with a
 * little emissive, so glass still reads as lit glass at dusk.
 */
import * as THREE from 'three';

const replaced = new WeakMap<THREE.Material, THREE.Material>();

function standIn(m: THREE.MeshPhysicalMaterial): THREE.Material {
  let out = replaced.get(m);
  if (out) return out;
  const s = new THREE.MeshStandardMaterial({
    name: `${m.name}_noTransmission`, color: m.color, roughness: Math.max(0.05, m.roughness), metalness: 0,
    transparent: true, opacity: Math.min(0.55, 1 - 0.6 * m.transmission), depthWrite: false, side: m.side,
    emissive: new THREE.Color(m.color).multiplyScalar(0.25), emissiveIntensity: 0.4,
    map: m.map, normalMap: m.normalMap, envMapIntensity: 1,
  });
  replaced.set(m, s);
  out = s;
  return out;
}

/** Strips transmission from every material under the object (a GLTF result or any Object3D). Returns how many it changed. */
export function prepareLibraryProp(gltfOrObject: { scene: THREE.Object3D } | THREE.Object3D): number {
  const root = 'isObject3D' in gltfOrObject ? gltfOrObject : gltfOrObject.scene;
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const fix = (m: THREE.Material) => {
      const p = m as THREE.MeshPhysicalMaterial;
      if (p.isMeshPhysicalMaterial && p.transmission > 0) { n++; return standIn(p); }
      return m;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fix) : fix(mesh.material);
  });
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
