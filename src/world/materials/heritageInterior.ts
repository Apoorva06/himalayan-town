import * as THREE from 'three';
import { applySnow, applySurface, createSnowUniforms, createSurfaceMaterial, SURFACE_MAPPERS, type Surface } from '../../playground/materials/builders';
import { HOUSES } from '../../playground/materials/houses';
import { SLOTS } from '../../playground/materials/kinds';
import { getTextureSet } from '../../playground/materials/textures';

/**
 * Shared heritage-interior materials for Kath-Kuni buildings (first used by The Letter House, 4 Dec 2026). Built only
 * from the town's shared CC0 texture sets (no new files): lime-washed clay plaster, aged interior timber, aged floor
 * boards, honey wood and walnut for furniture, a pale plank ceiling, linen, wool and clear window glass.
 * Use: `{ ...heritageInteriorMaterials() }` gives the kit material names stone, stoneI, timberI, floor, wood, walnut, ceiling.
 */
/**
 * Interior and exterior surfaces from the town's shared CC0 textures (no new texture files): aged, warm, matte wood with
 * more grain variation; inside walls in warm clay plaster between the timber courses (Kath-Kuni houses are usually mud-
 * plastered inside), so the stone is no longer harsh or repetitive; the outside stone a little calmer.
 */
const HERITAGE = HOUSES.find((h) => h.id === 'heritage-house')!;
const surfaceOf = (slot: string, change: Partial<Surface> = {}): Surface => ({ ...SURFACE_MAPPERS[SLOTS.find((x) => x.id === slot)!.kind](HERITAGE.slots[slot]), ...change });
export const INSIDE_WARMTH = { colour: '#161412', intensity: 0.14 };
export function heritageInteriorMaterials(): Record<string, THREE.Material> {
  const snow = createSnowUniforms();
  applySnow(snow, HERITAGE.snow);
  // matte: drop the texture's own roughness map (its low values made the wood look wet) and use a fixed roughness
  const make = (name: string, sf: Surface, seed: number, inside: boolean, matte = inside) => {
    const m = createSurfaceMaterial(name, inside ? undefined : snow);
    applySurface(m, sf, seed);
    m.vertexColors = true;
    if (matte) { m.roughnessMap = null; m.roughness = Math.max(0.86, sf.roughness); m.normalScale.setScalar(Math.min(name === 'plaster_interior' ? 1.2 : 0.8, sf.depth)); m.envMapIntensity = 0.12; } // plaster keeps its trowelled relief
    if (inside) { m.emissive.set(INSIDE_WARMTH.colour); m.emissiveIntensity = INSIDE_WARMTH.intensity; }
    return m;
  };
  const aged = (change: Partial<Surface>): Surface => ({ ...surfaceOf('carved'), texture: 'timber-honey', color: '#c6a684', saturation: 0.78, brightness: 0.98,
    tileMetres: 2.6, angleDeg: 90, roughness: 0.94, polish: 0.03, depth: 1.0, age: 0.35, cracks: 0.25, knots: 0.7, scratches: 0.1, moss: 0, moisture: 0, fade: 0.18, ...change });
  return {
    stone: make('stone_soft', surfaceOf('stone', { depth: 0.55, brightness: 1.06, saturation: 0.9 }), 31, false),
    // lime-washed clay plaster between the timber courses: off-white, so the timber reads as structure and the room is not all orange
    stoneI: make('plaster_interior', { ...surfaceOf('stone'), texture: 'plaster-clay', color: '#f3efe8', brightness: 1.85, saturation: 0.34, tileMetres: 1.7, angleDeg: 0,
      roughness: 1, polish: 0, depth: 1.1, age: 0.22, cracks: 0.1, knots: 0, scratches: 0, moss: 0, moisture: 0, fade: 0.1 }, 32, true),
    timberI: make('timber_interior_aged', surfaceOf('timber', { angleDeg: 90, moss: 0, moisture: 0, brightness: 0.74, saturation: 0.68, roughness: 1, polish: 0, age: 0.5, cracks: 0, scratches: 0 }), 33, true),
    floor: make('floor_aged', aged({ color: '#a98e74', brightness: 0.9, saturation: 0.62, roughness: 0.97, scratches: 0.06, age: 0.4, tileMetres: 3.2 }), 34, true),
    wood: make('wood_aged', aged({ saturation: 0.72, brightness: 1.32, scratches: 0.04 }), 35, true),
    walnut: make('walnut_aged', { ...aged({ brightness: 1.12, saturation: 0.72, scratches: 0.04 }), texture: 'carved-wood', color: '#a8866a', tileMetres: 2.0, depth: 1.1 }, 36, true),
    ceiling: make('ceiling_aged', aged({ texture: 'timber-weathered', color: '#c8baa6', brightness: 1.4, saturation: 0.5, scratches: 0, cracks: 0, knots: 0.4, tileMetres: 3.4 }), 37, true),
  };
}


/** Linen and cotton (curtains, lamp shades, runners): a fine weave, both sides visible, a little light through. */
export function linenMaterial(weave: THREE.Texture): THREE.MeshStandardMaterial {
  weave.repeat.set(20, 20);
  return new THREE.MeshStandardMaterial({ name: 'linen', vertexColors: true, map: weave, roughness: 1, side: THREE.DoubleSide, emissive: '#26241f', emissiveIntensity: 0.2 });
}

/**
 * Wool (blankets, throws, knitted cushions). The shared textures/wool-knit colour map is a dark brown wool, so only its
 * knit relief (normal map) is used and each piece brings its own colour through vertex colours. The shared texture
 * object is not changed (tiling comes from the geometry's UVs).
 */
export function woolMaterial(): THREE.MeshStandardMaterial {
  const knit = getTextureSet('wool-knit');
  return new THREE.MeshStandardMaterial({ name: 'wool', vertexColors: true, normalMap: knit.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, side: THREE.DoubleSide, emissive: INSIDE_WARMTH.colour, emissiveIntensity: 0.18 });
}

/** Clear old window glass: shows the real town behind it (no painted view), a faint cool tint, soft reflections. */
export function windowGlass(base: THREE.MeshStandardMaterial, env: THREE.Texture | null): THREE.MeshStandardMaterial {
  const glass = base.clone();
  glass.color.set('#e6eef8'); glass.emissive.set('#8aa2d6'); glass.emissiveIntensity = 0.05; glass.opacity = 0.14; glass.roughness = 0.06; glass.metalness = 0;
  glass.envMap = env; glass.envMapIntensity = 0.9; glass.depthWrite = false; glass.side = THREE.DoubleSide;
  return glass;
}
