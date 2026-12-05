/**
 * The shared material catalogue (ML1), typed and validated, plus the per-venue load-on-demand lists. Pure: no three.js.
 */
import texturesFile from '../world/config/materials/catalogue/textures.json';
import materialsFile from '../world/config/materials/catalogue/materials.json';
import emissiveFile from '../world/config/materials/catalogue/emissive.json';
import venuesFile from '../world/config/materials/catalogue/venues.json';
import statsFile from '../world/config/materials/catalogue/texture-stats.json';
import textilesFile from '../world/config/materials/catalogue/textiles.json';
import { applyOverride, mapFile, validateCatalogue, type Catalogue } from './rules';
import type { BandException, EmissiveDef, MapRole, MaterialDef, Override, TextureSetDef, TextureStats, VenueDef } from './types';

export const CATALOGUE: Catalogue = {
  sets: texturesFile.sets as Record<string, TextureSetDef>,
  // textiles (phase 2) are library materials too, kept in their own file
  materials: [...(materialsFile.materials as MaterialDef[]), ...(textilesFile.textiles as unknown as MaterialDef[])],
  emissive: emissiveFile.emissive as EmissiveDef[],
  venues: venuesFile.venues as Record<string, VenueDef>,
  stats: statsFile.sets as unknown as Record<string, TextureStats>,
  exceptions: (textilesFile as { bandExceptions?: BandException[] }).bandExceptions ?? [],
};
export const TEXTURE_ROOT = texturesFile.root;
export const GLOW_BY_LIGHT = emissiveFile.byLight as Record<'day' | 'dusk' | 'twilight' | 'night', number>;

export const MATERIAL_IDS = CATALOGUE.materials.map((m) => m.id);
export const EMISSIVE_IDS = CATALOGUE.emissive.map((e) => e.id);

export function getMaterial(id: string): MaterialDef {
  const m = CATALOGUE.materials.find((x) => x.id === id);
  if (!m) throw new Error(`unknown library material "${id}"`);
  return m;
}

export function getEmissive(id: string): EmissiveDef {
  const e = CATALOGUE.emissive.find((x) => x.id === id);
  if (!e) throw new Error(`unknown library emissive "${id}"`);
  return e;
}

/** A library material as a venue uses it: the venue's mapping for `local` (or its first use of `id`) with its override applied. */
export function resolveMaterial(id: string, venue?: string, local?: string, extra: Override = {}): MaterialDef {
  const base = getMaterial(id);
  const v = venue ? CATALOGUE.venues[venue] : undefined;
  const mapping = v && v.materials !== 'all' ? v.materials.find((m) => m.library === id && (local === undefined || m.local === local)) : undefined;
  return applyOverride(applyOverride(base, mapping?.override), extra);
}

/** Library material ids a venue uses (its load-on-demand list). */
export function venueMaterialIds(venue: string): string[] {
  const v = CATALOGUE.venues[venue];
  if (!v) throw new Error(`unknown venue "${venue}"`);
  return v.materials === 'all' ? [...MATERIAL_IDS] : [...new Set(v.materials.map((m) => m.library))];
}

/** Texture maps a set of materials needs, as unique set/role pairs (shared maps are loaded once). */
export function texturesFor(materialIds: string[], includeMacro = true): { set: string; role: MapRole }[] {
  const seen = new Map<string, { set: string; role: MapRole }>();
  let macro = false;
  for (const id of materialIds) {
    const m = getMaterial(id);
    for (const [role, set] of Object.entries(m.maps) as [MapRole, string][]) seen.set(`${set}:${role}`, { set, role });
    if (m.antiTiling) macro = true;
  }
  if (macro && includeMacro) seen.set('macro-variation:orm', { set: 'macro-variation', role: 'orm' });
  return [...seen.values()];
}

/** The files a venue downloads (KTX2), relative to the texture root. */
export function venueTextureFiles(venue: string): string[] {
  return texturesFor(venueMaterialIds(venue)).map(({ set, role }) => mapFile(set, role, CATALOGUE.sets[set].size, 'ktx2'));
}

/** GPU bytes for a venue's textures (1 byte per pixel after transcoding, plus mipmaps). */
export function venueGpuBytes(venue: string, bytesPerPixel = 1): number {
  return texturesFor(venueMaterialIds(venue)).reduce((sum, { set }) => {
    const size = CATALOGUE.sets[set].size;
    return sum + Math.round(size * size * bytesPerPixel * (4 / 3));
  }, 0);
}

export function catalogueErrors(): string[] {
  return validateCatalogue(CATALOGUE);
}
