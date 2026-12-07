/**
 * The House of Fortune's surfaces, all from the shared material library (src/materials). Local key -> library id and a
 * small override within the library's limits. Burgundy, indigo and forest green appear only in textiles (brief §4).
 * Every material uses vertex colours: the kit bakes warm lantern pools and darker corners into them.
 */
import * as THREE from 'three';
import { createEmissiveMaterial, createTownMaterial, type TownMaterial } from '../../../materials';
import { MATERIAL_MAP } from './materialMap';
import { windowLightTexture } from './signs';

/** Snow on the roof and sills: the building's own until the town-wide snow system takes over (ownSnow = false). */
function snowMaterial(): THREE.MeshStandardMaterial {
  // slightly bluish white; the shared snow set's colour and normal maps (textures/snow, CC0) are attached by the component
  return new THREE.MeshStandardMaterial({ name: 'hof_snow', color: '#f1f6ff', roughness: 0.7, metalness: 0, emissive: '#0d1424', emissiveIntensity: 1, vertexColors: true, envMapIntensity: 0.6 });
}

/**
 * Lantern glass: plain transparency plus a warm emissive (no transmission, so no extra render pass of the scene).
 */
function lanternGlass(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ name: 'hof_lantern_glass', color: '#fff0dc', emissive: '#ffd8aa', emissiveIntensity: 0.5, roughness: 0.15,
    transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
}

/**
 * fill = true: the interior set, separate instances (own cache key) with a faint cool-neutral self-light, a fake soft
 * bounce/sky fill so dark corners stay readable without another dynamic light.
 */
export function createVenueMaterials(fill = false): Record<string, THREE.Material> {
  const out: Record<string, THREE.Material> = {};
  for (const [key, m] of Object.entries(MATERIAL_MAP)) {
    const mat: TownMaterial = createTownMaterial(m.library, { venue: fill ? 'house-of-fortune-interior' : 'house-of-fortune', override: m.override, vertexColors: true, side: key === 'cloth' || key === 'curtain' ? THREE.DoubleSide : THREE.FrontSide });
    if (fill) { mat.emissive.set('#2a2f38'); mat.emissiveIntensity = 1; }
    if (key === 'brass') mat.roughness = Math.max(mat.roughness, 0.55);   // aged patina, not a mirror
    out[key] = mat;
  }
  out.snow = snowMaterial();
  // small deodars in the planters: the library has no foliage yet, so a plain needle green (own work)
  out.evergreen = new THREE.MeshStandardMaterial({ name: 'hof_deodar_needles', color: '#2f4a32', roughness: 0.95, vertexColors: true, flatShading: true });
  out.glass = lanternGlass();
  out.ice = new THREE.MeshStandardMaterial({ name: 'hof_icicles', color: '#e6f2ff', roughness: 0.12, transparent: true, opacity: 0.8, emissive: '#101a28', emissiveIntensity: 1, vertexColors: true });
  // the carved parrot emblems are painted (as carved signs in the hills often are): leaf green, a red beak
  out.paintGreen = new THREE.MeshStandardMaterial({ name: 'hof_paint_green', color: '#4f8a3c', roughness: 0.72, vertexColors: true });
  out.paintRed = new THREE.MeshStandardMaterial({ name: 'hof_paint_red', color: '#b0302a', roughness: 0.6, vertexColors: true });
  const flame = createEmissiveMaterial('candle-flame', { vertexColors: true, scale: 0.75 });
  out.flame = flame;
  return out;
}

/** Window panes: warm glow seen from outside, cool snow light seen from inside. */
export function paneMaterials() {
  return {
    warm: new THREE.MeshBasicMaterial({ name: 'hof_window_light', map: windowLightTexture(), color: '#e8cfb0' }),
    cool: new THREE.MeshBasicMaterial({ name: 'hof_snow_window', color: '#8ea3c4', transparent: true, opacity: 0.55, depthWrite: false }),
  };
}
