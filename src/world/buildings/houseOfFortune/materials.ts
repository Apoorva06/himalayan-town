/**
 * The House of Fortune's surfaces, all from the shared material library (src/materials). Local key -> library id and a
 * small override within the library's limits. Burgundy, indigo and forest green appear only in textiles (brief §4).
 * Every material uses vertex colours: the kit bakes warm lantern pools and darker corners into them.
 */
import * as THREE from 'three';
import { createEmissiveMaterial, createTownMaterial, type TownMaterial } from '../../../materials';
import { MATERIAL_MAP } from './materialMap';

/** Snow on the roof and sills: the building's own until the town-wide snow system takes over (ownSnow = false). */
function snowMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ name: 'hof_snow', color: '#eef2f8', roughness: 0.85, emissive: '#1a2230', emissiveIntensity: 0.15, vertexColors: true });
}

/**
 * Lantern glass: plain transparency plus a warm emissive (no transmission, so no extra render pass of the scene).
 */
function lanternGlass(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ name: 'hof_lantern_glass', color: '#ffe2b0', emissive: '#ffb860', emissiveIntensity: 0.9, roughness: 0.15,
    transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
}

export function createVenueMaterials(): Record<string, THREE.Material> {
  const out: Record<string, THREE.Material> = {};
  for (const [key, m] of Object.entries(MATERIAL_MAP)) {
    const mat: TownMaterial = createTownMaterial(m.library, { override: m.override, vertexColors: true, side: key === 'cloth' || key === 'curtain' ? THREE.DoubleSide : THREE.FrontSide });
    out[key] = mat;
  }
  out.snow = snowMaterial();
  // small deodars in the planters: the library has no foliage yet, so a plain needle green (own work)
  out.evergreen = new THREE.MeshStandardMaterial({ name: 'hof_deodar_needles', color: '#2f4a32', roughness: 0.95, vertexColors: true, flatShading: true });
  out.glass = lanternGlass();
  const flame = createEmissiveMaterial('candle-flame', { vertexColors: true });
  out.flame = flame;
  return out;
}

/** Window panes: warm glow seen from outside, cool snow light seen from inside. */
export function paneMaterials() {
  return {
    warm: createEmissiveMaterial('window-glow'),
    cool: new THREE.MeshBasicMaterial({ name: 'hof_snow_window', color: '#8ea3c4', transparent: true, opacity: 0.55, depthWrite: false }),
  };
}
