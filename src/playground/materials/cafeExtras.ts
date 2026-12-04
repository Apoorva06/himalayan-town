/**
 * The International café's look values that are not house material slots: glass, lamps, interior finishes and water.
 * Defaults live in src/world/config/materials/cafe.json. This file is pure: it describes the controls and cleans untrusted values
 * (browser storage, imports), so a bad value can never reach a material.
 */
import { DEFAULT_EXTRAS, type CafeExtras } from '../../world/buildings/internationalCafe/materials';

export type { CafeExtras };
export interface ExtraDef { key: keyof CafeExtras; label: string; group: string; type: 'number' | 'color'; min?: number; max?: number; step?: number }

export const EXTRA_PARAMS: ExtraDef[] = [
  { key: 'glassGlow', label: 'Glass glow', group: 'Glass and light', type: 'number', min: 0, max: 4, step: 0.05 },
  { key: 'glassOpacity', label: 'Glass opacity', group: 'Glass and light', type: 'number', min: 0.1, max: 0.95, step: 0.01 },
  { key: 'glassColor', label: 'Glass colour', group: 'Glass and light', type: 'color' },
  { key: 'lampGlow', label: 'Lamp and lantern glow', group: 'Glass and light', type: 'number', min: 0, max: 5, step: 0.05 },
  { key: 'lightSpill', label: 'Warm light on walls and snow (baked)', group: 'Glass and light', type: 'number', min: 0, max: 1, step: 0.01 },
  { key: 'windowGlow', label: 'Upper windows glow', group: 'Glass and light', type: 'number', min: 0, max: 3, step: 0.05 },
  { key: 'stoneColor', label: 'Stone colour', group: 'Stone', type: 'color' },
  { key: 'stoneBrightness', label: 'Stone brightness', group: 'Stone', type: 'number', min: 0.4, max: 2, step: 0.01 },
  { key: 'stoneScale', label: 'Stone texture scale (m per tile)', group: 'Stone', type: 'number', min: 0.4, max: 4, step: 0.05 },
  { key: 'plasterTint', label: 'Wall plaster colour', group: 'Interior', type: 'color' },
  { key: 'plasterBrightness', label: 'Wall plaster brightness', group: 'Interior', type: 'number', min: 0.3, max: 1.6, step: 0.01 },
  { key: 'floorTint', label: 'Floor colour', group: 'Interior', type: 'color' },
  { key: 'floorBrightness', label: 'Floor brightness', group: 'Interior', type: 'number', min: 0.3, max: 1.6, step: 0.01 },
  { key: 'furnitureTint', label: 'Furniture colour', group: 'Interior', type: 'color' },
  { key: 'furnitureBrightness', label: 'Furniture brightness', group: 'Interior', type: 'number', min: 0.3, max: 1.6, step: 0.01 },
  { key: 'ceilingTint', label: 'Ceiling boards colour', group: 'Interior', type: 'color' },
  { key: 'ceilingBrightness', label: 'Ceiling boards brightness', group: 'Interior', type: 'number', min: 0.3, max: 1.6, step: 0.01 },
  { key: 'roomLightColor', label: 'Room light colour', group: 'Interior light', type: 'color' },
  { key: 'roomLightIntensity', label: 'Room light strength', group: 'Interior light', type: 'number', min: 0, max: 30, step: 0.5 },
  { key: 'fireLightColor', label: 'Bukhari fire colour', group: 'Interior light', type: 'color' },
  { key: 'fireLightIntensity', label: 'Bukhari fire strength', group: 'Interior light', type: 'number', min: 0, max: 30, step: 0.5 },
  { key: 'bakedLight', label: 'Baked lamp and fire light', group: 'Interior light', type: 'number', min: 0, max: 20, step: 0.1 },
  { key: 'skyIndoor', label: 'Town sky light indoors', group: 'Interior light', type: 'number', min: 0, max: 1, step: 0.01 },
  { key: 'deckTint', label: 'Balcony deck colour', group: 'Balcony', type: 'color' },
  { key: 'deckBrightness', label: 'Balcony deck brightness', group: 'Balcony', type: 'number', min: 0.3, max: 1.6, step: 0.01 },
  { key: 'waterColor', label: 'Water colour', group: 'Stream', type: 'color' },
  { key: 'waterOpacity', label: 'Water opacity', group: 'Stream', type: 'number', min: 0.3, max: 1, step: 0.01 },
  { key: 'waterRoughness', label: 'Water roughness', group: 'Stream', type: 'number', min: 0, max: 1, step: 0.01 },
  { key: 'waterFlow', label: 'Water flow speed', group: 'Stream', type: 'number', min: 0, max: 0.6, step: 0.01 },
];

const COLOUR = /^#[0-9a-f]{6}$/i;

/** One value, clamped to its range, or the fallback. */
export function sanitiseExtra(def: ExtraDef, value: unknown, fallback: string | number): string | number {
  if (def.type === 'color') return typeof value === 'string' && COLOUR.test(value) ? value.toLowerCase() : fallback;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(def.max!, Math.max(def.min!, n)) : fallback;
}

/** Rebuilds a full set from untrusted data: unknown keys are dropped and bad values fall back to `base`. */
export function sanitiseExtras(raw: unknown, base: CafeExtras = DEFAULT_EXTRAS): CafeExtras {
  const source = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Record<string, string | number> = { ...base };
  for (const def of EXTRA_PARAMS) if (Object.hasOwn(source, def.key)) out[def.key] = sanitiseExtra(def, source[def.key], base[def.key]);
  return out as unknown as CafeExtras;
}

export const EXTRAS_FORMAT = 'himalayan-town/cafe-extras';
export const toExtrasFile = (extras: CafeExtras) => JSON.stringify({ format: EXTRAS_FORMAT, version: 1, extras }, null, 2);

/** Reads an exported file (or a bare set of values). Never throws. */
export function parseExtrasFile(text: string, base: CafeExtras = DEFAULT_EXTRAS): { ok: true; extras: CafeExtras } | { ok: false; error: string } {
  if (text.length > 64 * 1024) return { ok: false, error: 'file is larger than 64 KB' };
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'not valid JSON' }; }
  if (data === null || typeof data !== 'object') return { ok: false, error: 'expected a JSON object' };
  const record = data as Record<string, unknown>;
  if (record.format === EXTRAS_FORMAT) return { ok: true, extras: sanitiseExtras(record.extras, base) };
  if ('glassGlow' in record || 'waterColor' in record) return { ok: true, extras: sanitiseExtras(record, base) };
  return { ok: false, error: 'not a café look file' };
}
