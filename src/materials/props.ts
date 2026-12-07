/**
 * Town rules for library props (GLB models from public/assets/models/props), applied once after loading: the one place where
 * per-town material rules live, so every venue gets the same, cheap result.
 *
 *   const gltf = await loader.loadAsync(url);
 *   prepareLibraryProp(gltf.scene, { litGlass: true });   // e.g. a lantern that is lit
 *
 * Rule 1 (4 Dec 2026): no transmission. A MeshPhysicalMaterial with transmission makes three.js render the whole scene a
 * second time into a transmission buffer (measured in the town: 565 -> 1,063 draw calls, 426k -> 823k triangles, roughly
 * double frame time and multi-second shader-compile stalls from one kerosene lantern). Such materials become an equivalent
 * transparent MeshStandardMaterial: same colour and maps, opacity from the transmission, no depth write, and a little warm
 * emissive when the glass belongs to a lit lamp. The asset audit (tools/audit/check_assets.py) rejects new transmissive GLBs.
 */
import * as THREE from 'three';
import { getEmissive } from './catalogue';

export interface PrepareOptions {
  /** The prop is a lit lamp or lantern: its glass picks up a faint warm glow (the library's lamp-flame colour). */
  litGlass?: boolean;
  /** Override the opacity given to former transmissive glass (default from its transmission: 1 - 0.85 x transmission, at least 0.15). */
  glassOpacity?: number;
}

export interface PrepareReport {
  /** Names of the materials that had transmission and were replaced. */
  replacedTransmission: string[];
}

type Physical = THREE.MeshPhysicalMaterial;

const isTransmissive = (m: THREE.Material): m is Physical => (m as Physical).isMeshPhysicalMaterial === true && ((m as Physical).transmission ?? 0) > 0;

/** The transparent standard material that stands in for a transmissive one (pure apart from three.js objects). */
export function transparentGlassFor(src: Physical, options: PrepareOptions = {}): THREE.MeshStandardMaterial {
  const opacity = options.glassOpacity ?? Math.max(0.15, 1 - 0.85 * src.transmission);
  const glass = new THREE.MeshStandardMaterial({
    name: `${src.name || 'glass'}_town`,
    color: src.color.clone(),
    map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, aoMap: src.aoMap,
    roughness: src.roughness, metalness: src.metalness,
    transparent: true, opacity, depthWrite: false, side: src.side,
    envMapIntensity: src.envMapIntensity,
    emissive: src.emissive.clone(), emissiveMap: src.emissiveMap, emissiveIntensity: src.emissiveIntensity,
  });
  glass.normalScale.copy(src.normalScale);
  if (options.litGlass) {
    const flame = getEmissive('lamp-flame');
    glass.emissive.set(flame.emissive);
    glass.emissiveIntensity = 0.25;
  }
  glass.userData.library = { replaced: 'KHR_materials_transmission', from: src.name };
  return glass;
}

/** Applies the town rules to a loaded prop in place. Shared source materials map to one shared replacement. */
export function prepareLibraryProp(root: THREE.Object3D, options: PrepareOptions = {}): PrepareReport {
  const replacements = new Map<THREE.Material, THREE.Material>();
  const report: PrepareReport = { replacedTransmission: [] };
  const swap = (m: THREE.Material): THREE.Material => {
    if (!isTransmissive(m)) return m;
    let r = replacements.get(m);
    if (!r) {
      r = transparentGlassFor(m, options);
      replacements.set(m, r);
      report.replacedTransmission.push(m.name || '(unnamed)');
      m.dispose();
    }
    return r;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return report;
}
