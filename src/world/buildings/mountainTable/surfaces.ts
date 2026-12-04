import * as THREE from 'three';
import { SURFACE_MAPPERS, type Surface } from '../../../playground/materials/builders';
import { HOUSES } from '../../../playground/materials/houses';
import { SLOTS } from '../../../playground/materials/kinds';

/**
 * Surface values for The Mountain Table's textured materials (pure; used by the materials and by the geometry's UVs).
 * Outside follows the user's approved Heritage House look; inside is cleaner and warmer.
 *
 * Measured 2 Dec 2026 on the Dell (Iris Xe): the playground's surface shader, which adds noise-based weathering per pixel,
 * held the interior at 3-14 fps because floor, ceiling and walls fill the screen. Standard materials with the same
 * textures, tints and roughness ran at 50+ fps, so the café uses those; variation comes from per-piece tone and texture
 * offsets instead.
 */
const HERITAGE = HOUSES.find((h) => h.id === 'heritage-house')!;
const kindOf = (slot: string) => SLOTS.find((s) => s.id === slot)!.kind;
const look = (slot: string, change: Partial<Surface> = {}): Surface => ({ ...SURFACE_MAPPERS[kindOf(slot)](HERITAGE.slots[slot]), ...change });
const honey = (change: Partial<Surface>): Surface => ({ ...look('carved'), texture: 'timber-honey', color: '#caa77f', saturation: 0.85, brightness: 0.85,
  tileMetres: 1.6, roughness: 0.75, polish: 0.25, depth: 1.2, ...change });

export const SURFACES: Record<string, Surface> = {
  stone: look('stone'),
  timber: look('timber', { tileMetres: 2.6 }),
  carved: look('carved', { tileMetres: 1.6 }),
  slate: look('slate', { tileMetres: 2.2 }),
  stoneI: look('stone', { brightness: 1.05 }),
  timberI: look('timber', { tileMetres: 2.6, brightness: 0.62, saturation: 1.1 }),
  floor: honey({ color: '#b8916a', brightness: 0.72, roughness: 1, polish: 0 }),
  wood: honey({ roughness: 0.85, polish: 0.1 }),
  walnut: { ...honey({ roughness: 0.85, polish: 0.1 }), texture: 'carved-wood', color: '#b58a66', brightness: 0.95, saturation: 0.9, tileMetres: 1.2 },
  ceiling: honey({ texture: 'timber-weathered', color: '#c4a888', brightness: 0.62, saturation: 0.9, tileMetres: 2.4, polish: 0, roughness: 1 }),
};

/** Wood grain in these textures runs along the image's height, so wood pieces have their texture turned to run along their length. */
const WOOD = new Set(['timber', 'carved', 'timberI', 'floor', 'wood', 'walnut', 'ceiling']);

/** How each textured material's UVs (in metres) are scaled and turned. */
export const UV: Record<string, { scale: number; swap: boolean }> = Object.fromEntries(
  Object.entries(SURFACES).map(([k, s]) => [k, { scale: 1 / Math.max(0.05, s.tileMetres), swap: WOOD.has(k) }]));

/** The material colour for a surface: tint x brightness, with its saturation. */
export function surfaceColour(s: Surface): THREE.Color {
  const c = new THREE.Color(s.color).multiplyScalar(s.brightness);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, Math.min(1, hsl.s * s.saturation), hsl.l);
}
