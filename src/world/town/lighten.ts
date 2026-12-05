/**
 * Swaps the playground's procedural surface shader (createSurfaceMaterial: wear, cracks, moss and snow noise per pixel) for
 * a stock MeshStandardMaterial with the same textures, tiling, colour and roughness, in a venue the town draws (V04; used
 * for the temple, whose source is not changed). The textures are clones sharing the same GPU copy, carrying the material's
 * world-metre UV transform. Measured in TESTING_BOOK §13 (V04 merge): the swap is applied only where it pays.
 */
import * as THREE from 'three';

const swapped = new WeakMap<THREE.Material, THREE.Material>();

function withMatrix(t: THREE.Texture | null, m: THREE.Matrix3): THREE.Texture | null {
  if (!t) return null;
  const c = t.clone();
  c.matrixAutoUpdate = false;
  c.matrix.copy(m);
  c.needsUpdate = true;
  return c;
}

function light(src: THREE.MeshStandardMaterial): THREE.Material {
  const hit = swapped.get(src);
  if (hit) return hit;
  const u = src.userData.pgUniforms as Record<string, THREE.IUniform>;
  const uv = (u.pgUvMatrix?.value as THREE.Matrix3) ?? new THREE.Matrix3();
  const colour = src.color.clone();
  const hsl = { h: 0, s: 0, l: 0 };
  colour.getHSL(hsl);
  colour.setHSL(hsl.h, Math.min(1, hsl.s * (u.pgSaturation?.value ?? 1)), hsl.l).multiplyScalar(u.pgBrightness?.value ?? 1);
  const m = new THREE.MeshStandardMaterial({
    name: `${src.name}_light`, color: colour, roughness: Math.min(1, src.roughness), metalness: 0, vertexColors: src.vertexColors, side: src.side,
    map: withMatrix(src.map, uv), normalMap: withMatrix(src.normalMap, uv), roughnessMap: withMatrix(src.roughnessMap, uv),
    aoMap: withMatrix(src.aoMap, uv), aoMapIntensity: src.aoMapIntensity, envMapIntensity: src.envMapIntensity,
  });
  m.normalScale.copy(src.normalScale);
  swapped.set(src, m);
  return m;
}

/** Replaces every surface-shader material under root; returns how many meshes changed. */
export function lightenSurfaceMaterials(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const swap = (mat: THREE.Material) => (mat.userData.pgUniforms && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial && !mat.name.startsWith('house_far') ? (n++, light(mat as THREE.MeshStandardMaterial)) : mat);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return n;
}
