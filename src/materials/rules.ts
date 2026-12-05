/**
 * Quality rules of the shared material library (pure: no three.js). The catalogue tests and the gallery both use these.
 *
 * Colour: a material's albedo = the colour map's measured mean (linear RGB) x tint x brightness. Its OKLCH chroma C must sit
 * in the band for its kind, and its relative saturation C / L under the kind's cap: this is what keeps woods and plasters from
 * turning the oversaturated orange-brown that reads as "cheap 3D" under warm dusk light. Metals are judged by their reflectance
 * colour (F0), which is naturally more saturated for brass and copper.
 */
import type { BandException, Kind, MapRole, MaterialDef, Override, SetUse, TextureSetDef, TextureStats, EmissiveDef, VenueDef } from './types';

/** Colour maps hold sRGB-encoded colour; normal and ORM maps hold data and must never be colour-converted. */
export const COLOUR_SPACE: Record<MapRole, 'srgb' | 'linear'> = { color: 'srgb', normal: 'linear', orm: 'linear' };

/** Largest texture size per use; nothing in the library may exceed 1024 (no 2K or 4K in the browser). */
export const RESOLUTION_BUDGET: Record<SetUse, number> = { large: 1024, decor: 512, small: 256 };
export const MAX_RESOLUTION = 1024;

export interface Band { c: [number, number]; s: number; y: [number, number] }
/**
 * Chroma (OKLCH C) and luminance (linear Y) bands per kind; s = the cap on C / L. Documented in docs/materials/CATALOGUE.md.
 * Reference points: the venues' honey and walnut tints before ML1 measured C 0.079-0.083, s 0.17-0.20 (too orange).
 */
export const CHROMA_BANDS: Record<Kind, Band> = {
  wood: { c: [0.015, 0.068], s: 0.16, y: [0.015, 0.3] },
  stone: { c: [0, 0.04], s: 0.08, y: [0.03, 0.35] },
  slate: { c: [0, 0.04], s: 0.08, y: [0.02, 0.3] },
  plaster: { c: [0.005, 0.06], s: 0.13, y: [0.05, 0.8] },
  leather: { c: [0.03, 0.085], s: 0.2, y: [0.02, 0.25] },
  paper: { c: [0.02, 0.06], s: 0.07, y: [0.4, 0.85] },
  ceramic: { c: [0, 0.08], s: 0.14, y: [0.05, 0.85] },
  wax: { c: [0.005, 0.05], s: 0.06, y: [0.4, 0.85] },
  metal: { c: [0.04, 0.12], s: 0.17, y: [0.15, 0.95] },
  'metal-dark': { c: [0, 0.03], s: 0.08, y: [0.01, 0.2] },
  glass: { c: [0, 0.03], s: 0.04, y: [0.3, 1] },
  // dyed textiles are legitimately colourful (Kullu, Kashmiri): a wider cap, still under the poster-colour range (C > 0.2)
  textile: { c: [0, 0.17], s: 0.4, y: [0.01, 0.85] },
};

/** How far a venue may move a library material (ratios to the library value; tint is checked through the band). */
export const OVERRIDE_LIMITS = { brightness: [0.7, 1.4], roughness: [0.6, 1.6], normalScale: [0.5, 1.5], tileMetres: [0.5, 2.0] } as const;

/** When tileMetres differs from the scan's real size by more than this factor, the material must say why (scaleNote). */
export const SCALE_NOTE_FACTOR = 2;

const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z][a-z0-9-]*$/;

export function srgbToLinear(hex: string): [number, number, number] {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [number, number, number];
}

/** OKLCH lightness, chroma and hue (degrees) of a linear RGB colour (Björn Ottosson's OKLab). */
export function oklch([r, g, b]: [number, number, number]): { l: number; c: number; h: number } {
  const lms = [
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
  ].map(Math.cbrt);
  const L = 0.2104542553 * lms[0] + 0.793617785 * lms[1] - 0.0040720468 * lms[2];
  const A = 1.9779984951 * lms[0] - 2.428592205 * lms[1] + 0.4505937099 * lms[2];
  const B = 0.0259040371 * lms[0] + 0.7827717662 * lms[1] - 0.808675766 * lms[2];
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

export const luminance = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Final mean albedo (linear) of a material: colour-map mean x tint x brightness (white when it has no colour map). */
export function meanAlbedo(m: Pick<MaterialDef, 'maps' | 'tint' | 'brightness'>, stats: Record<string, TextureStats>): [number, number, number] {
  const base = m.maps.color ? stats[m.maps.color]?.meanLinear : [1, 1, 1];
  if (!base) return [NaN, NaN, NaN];
  const t = srgbToLinear(m.tint);
  return [0, 1, 2].map((i) => base[i] * t[i] * m.brightness) as [number, number, number];
}

export interface ColourReport { y: number; l: number; c: number; s: number; h: number; band: Band; ok: boolean }
export function colourReport(m: Pick<MaterialDef, 'maps' | 'tint' | 'brightness' | 'kind'>, stats: Record<string, TextureStats>): ColourReport {
  const albedo = meanAlbedo(m, stats);
  const { l, c, h } = oklch(albedo);
  const y = luminance(albedo);
  const band = CHROMA_BANDS[m.kind];
  const s = l > 0 ? c / l : 0;
  const ok = c >= band.c[0] - 1e-9 && c <= band.c[1] + 1e-9 && s <= band.s + 1e-9 && y >= band.y[0] && y <= band.y[1];
  return { y, l, c, s, h, band, ok };
}

/** A library material with a venue's override applied (pure). */
export function applyOverride(m: MaterialDef, o: Override = {}): MaterialDef {
  return { ...m, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) };
}

/** The named exception that covers this material with this tint, if any. */
export function bandException(m: Pick<MaterialDef, 'id' | 'tint'>, exceptions: BandException[] = []): BandException | undefined {
  return exceptions.find((e) => e.material === m.id && e.tint.toLowerCase() === m.tint.toLowerCase());
}

/** In band, or within a named exception's own limit. */
export function colourAllowed(m: Pick<MaterialDef, 'id' | 'maps' | 'tint' | 'brightness' | 'kind'>, stats: Record<string, TextureStats>, exceptions: BandException[] = []): boolean {
  const r = colourReport(m, stats);
  if (r.ok) return true;
  const e = bandException(m, exceptions);
  return !!e && r.c <= e.limit.c + 1e-9 && r.s <= e.limit.s + 1e-9 && r.y >= r.band.y[0];
}

/** Problems with one override against its library material (empty = fine). */
export function checkOverride(m: MaterialDef, o: Override, stats: Record<string, TextureStats>, exceptions: BandException[] = []): string[] {
  const errors: string[] = [];
  for (const key of ['brightness', 'roughness', 'normalScale', 'tileMetres'] as const) {
    const v = o[key];
    if (v === undefined) continue;
    const [lo, hi] = OVERRIDE_LIMITS[key];
    const ratio = v / m[key];
    if (!(ratio >= lo - 1e-9 && ratio <= hi + 1e-9)) errors.push(`${key} ${v} is x${ratio.toFixed(2)} of ${m[key]} (allowed x${lo}-x${hi})`);
  }
  if (o.tint !== undefined && !HEX.test(o.tint)) errors.push(`tint "${o.tint}" must be #rrggbb`);
  const report = colourReport(applyOverride(m, o), stats);
  if (!colourAllowed(applyOverride(m, o), stats, exceptions)) errors.push(`colour out of band: C ${report.c.toFixed(3)} s ${report.s.toFixed(2)} Y ${report.y.toFixed(3)}`);
  return errors;
}

export interface Catalogue {
  sets: Record<string, TextureSetDef>;
  materials: MaterialDef[];
  emissive: EmissiveDef[];
  venues: Record<string, VenueDef>;
  stats: Record<string, TextureStats>;
  /** Named colours approved outside or at the edge of their band. */
  exceptions?: BandException[];
}

/** Every problem in the catalogue (empty = valid): schema, references, colour spaces, resolution budget, scale notes, bands, venues. */
export function validateCatalogue(cat: Catalogue): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const [id, set] of Object.entries(cat.sets)) {
    if (!ID.test(id)) errors.push(`set ${id}: id must be lower-case words with hyphens`);
    const budget = RESOLUTION_BUDGET[set.use];
    if (!budget) errors.push(`set ${id}: unknown use "${set.use}"`);
    else if (set.size > budget || set.size > MAX_RESOLUTION) errors.push(`set ${id}: ${set.size} px exceeds the ${set.use} budget of ${budget}`);
    if (![256, 512, 1024].includes(set.size)) errors.push(`set ${id}: size must be 256, 512 or 1024`);
    if (!(set.sourceMetres > 0)) errors.push(`set ${id}: sourceMetres must be positive`);
    if (!['CC0-1.0', 'own-work'].includes(set.licence)) errors.push(`set ${id}: licence ${set.licence} not allowed for library textures`);
    if (!set.maps.length || set.maps.some((r) => !(r in COLOUR_SPACE))) errors.push(`set ${id}: maps must be color, normal or orm`);
  }
  for (const m of cat.materials) {
    const where = `material ${m.id}`;
    if (!ID.test(m.id)) errors.push(`${where}: bad id`);
    if (ids.has(m.id)) errors.push(`${where}: duplicate id`);
    ids.add(m.id);
    if (!(m.kind in CHROMA_BANDS)) errors.push(`${where}: unknown kind ${m.kind}`);
    if (!HEX.test(m.tint)) errors.push(`${where}: tint must be #rrggbb`);
    for (const [role, set] of Object.entries(m.maps)) {
      if (!(role in COLOUR_SPACE)) errors.push(`${where}: unknown map role ${role}`);
      else if (!cat.sets[set]) errors.push(`${where}: ${role} names unknown set ${set}`);
      else if (!cat.sets[set].maps.includes(role as MapRole)) errors.push(`${where}: set ${set} has no ${role} map`);
    }
    if (!(m.tileMetres > 0)) errors.push(`${where}: tileMetres must be positive`);
    const scaleSet = cat.sets[m.maps.color ?? m.maps.normal ?? ''];
    if (scaleSet) {
      const metres = m.maps.color ? (m.mapMetres?.color ?? m.fit?.sizeMetres[0] ?? m.tileMetres) : m.tileMetres;
      const factor = Math.max(metres / scaleSet.sourceMetres, scaleSet.sourceMetres / metres);
      if (factor > SCALE_NOTE_FACTOR + 1e-9 && !m.scaleNote) errors.push(`${where}: tileMetres ${metres} is ${factor.toFixed(1)}x the scan's ${scaleSet.sourceMetres} m; add a scaleNote`);
    }
    if (m.roughness < 0 || m.roughness > 1.5) errors.push(`${where}: roughness factor outside 0..1.5`);
    if (m.metalness < 0 || m.metalness > 1) errors.push(`${where}: metalness outside 0..1`);
    if (m.kind.startsWith('metal') !== m.metalness > 0.5) errors.push(`${where}: only metals may be metallic, and metals must be`);
    if (m.kind === 'glass' && !m.glass) errors.push(`${where}: glass needs glass parameters`);
    if ((m.kind === 'textile') !== !!m.textile) errors.push(`${where}: textiles (and only textiles) need a textile block`);
    if (m.textile) {
      const t = m.textile;
      if (!['plain', 'twill', 'pile', 'felt', 'knit'].includes(t.weave)) errors.push(`${where}: unknown weave ${t.weave}`);
      if (!(t.threadMetres > 0 && t.threadMetres < 0.01)) errors.push(`${where}: threadMetres must be a real thread size (0-10 mm)`);
      if (t.sheen < 0 || t.sheen > 1 || t.pile < 0 || t.pile > 1) errors.push(`${where}: sheen and pile are 0..1`);
      for (const [name, hex] of Object.entries(t.palette ?? {})) {
        if (!HEX.test(hex)) errors.push(`${where}: palette ${name} must be #rrggbb`);
        else if (m.maps.color && cat.stats[m.maps.color] && !colourAllowed({ ...m, tint: hex }, cat.stats, cat.exceptions)) errors.push(`${where}: palette ${name} ${hex} is out of the textile band`);
      }
    }
    for (const [role, metres] of Object.entries(m.mapMetres ?? {})) if (!(metres > 0) || !(role in m.maps)) errors.push(`${where}: mapMetres.${role} must be positive and name a map it has`);
    if (m.fit && !(m.fit.sizeMetres[0] > 0 && m.fit.sizeMetres[1] > 0)) errors.push(`${where}: fit.sizeMetres must be positive`);
    if (m.antiTiling && (m.antiTiling.macro < 0 || m.antiTiling.macro > 0.3 || m.antiTiling.detail < 0 || m.antiTiling.detail > 1 || !(m.antiTiling.macroMetres > m.tileMetres)
      || (m.antiTiling.micro ?? 0) < 0 || (m.antiTiling.micro ?? 0) > 1))
      errors.push(`${where}: antiTiling needs macro 0..0.3, detail 0..1, micro 0..1 and macroMetres larger than tileMetres`);
    if (m.antiTiling?.micro && !m.maps.normal) errors.push(`${where}: micro detail needs a normal map`);
    if (m.antiTiling && !m.maps.color) errors.push(`${where}: antiTiling needs a colour map`);
    if (m.maps.color && !cat.stats[m.maps.color]) errors.push(`${where}: no measurement for ${m.maps.color} (run tools/materials/measure.py)`);
    else {
      const r = colourReport(m, cat.stats);
      if (!r.ok) errors.push(`${where}: colour out of the ${m.kind} band: C ${r.c.toFixed(3)} (${r.band.c.join('-')}), s ${r.s.toFixed(2)} (max ${r.band.s}), Y ${r.y.toFixed(3)} (${r.band.y.join('-')})`);
    }
    if (!m.dusk || !m.twilight) errors.push(`${where}: needs dusk and twilight notes`);
  }
  for (const e of cat.exceptions ?? []) {
    const m = cat.materials.find((x) => x.id === e.material);
    if (!m) errors.push(`band exception ${e.name}: unknown material ${e.material}`);
    else if (!e.reason || !e.approved) errors.push(`band exception ${e.name}: needs a reason and an approval date`);
    else if (!colourAllowed({ ...m, tint: e.tint }, cat.stats, cat.exceptions)) errors.push(`band exception ${e.name}: ${e.tint} exceeds even its own limit`);
  }
  const emissiveIds = new Set(cat.emissive.map((e) => e.id));
  for (const e of cat.emissive) {
    if (!HEX.test(e.color) || !HEX.test(e.emissive)) errors.push(`emissive ${e.id}: colours must be #rrggbb`);
    if (!(e.intensity > 0)) errors.push(`emissive ${e.id}: intensity must be positive`);
  }
  for (const [venue, v] of Object.entries(cat.venues)) {
    if (v.materials !== 'all') for (const map of v.materials) {
      const m = cat.materials.find((x) => x.id === map.library);
      if (!m) errors.push(`venue ${venue}: ${map.local} maps to unknown material ${map.library}`);
      else if (map.override) for (const e of checkOverride(m, map.override, cat.stats, cat.exceptions)) errors.push(`venue ${venue}: ${map.local}: ${e}`);
    }
    if (v.emissive !== 'all') for (const e of v.emissive) if (!emissiveIds.has(e.library)) errors.push(`venue ${venue}: ${e.local} maps to unknown emissive ${e.library}`);
  }
  return errors;
}

/** File name of one map of a set at its shipped size. */
export function mapFile(setId: string, role: MapRole, size: number, ext: 'jpg' | 'ktx2'): string {
  const tag = size === 1024 ? '1k' : String(size);
  return `${setId}/${setId}_${role}_${tag}.${ext}`;
}

/** GPU bytes of one set once transcoded (BC7/ASTC 1 byte per pixel, plus a third for mipmaps), per map. */
export function gpuBytes(set: TextureSetDef, bytesPerPixel = 1): number {
  return Math.round(set.size * set.size * bytesPerPixel * (4 / 3)) * set.maps.length;
}
