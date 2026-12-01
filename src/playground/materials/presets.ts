/**
 * Material presets: a named set of values for every slot, plus an optional default snow setting.
 * Pure functions plus a storage wrapper that takes any Storage-like object (localStorage in the browser, a Map in tests).
 */
import { defaults, sanitiseParams, type ParamValues, type Registry } from './schema';
import type { Slot } from './kinds';
import { sanitiseSnow, type SnowSettings } from './snow';

export const PRESET_FORMAT = 'himalayan-town/material-presets';
export const PRESET_VERSION = 1;
export const MAX_IMPORT_BYTES = 512 * 1024;
export const MAX_PRESETS = 100;
const MAX_NAME = 60;

export type SlotValues = Record<string, ParamValues>;
export interface Preset { name: string; slots: SlotValues; snow?: SnowSettings }
export interface PresetFile { format: typeof PRESET_FORMAT; version: number; presets: Preset[] }

/** Each slot's kind defaults (the schema's own starting values). */
export function slotDefaults(registry: Registry, slots: Slot[]): SlotValues {
  const out: SlotValues = {};
  for (const slot of slots) {
    const kind = registry.get(slot.kind);
    if (!kind) throw new Error(`slot ${slot.id}: unknown kind ${slot.kind}`);
    out[slot.id] = defaults(kind);
  }
  return out;
}

/** Printable, trimmed, at most 60 characters; empty becomes "Untitled". */
export function cleanName(raw: unknown): string {
  const printable = typeof raw === 'string' ? [...raw].filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127).join('') : '';
  const text = printable.trim().slice(0, MAX_NAME);
  return text || 'Untitled';
}

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Rebuilds a preset from untrusted data: unknown slots/keys are dropped, missing ones take `base`.
 * Files saved before 1 Dec 2026 kept snow on the slate; that value becomes the preset's snow coverage.
 */
export function sanitisePreset(raw: unknown, registry: Registry, slots: Slot[], base: SlotValues = slotDefaults(registry, slots)): Preset {
  const source = isObject(raw) ? raw : {};
  const rawSlots = isObject(source.slots) ? source.slots : {};
  const out: SlotValues = {};
  for (const slot of slots) {
    const kind = registry.get(slot.kind)!;
    out[slot.id] = Object.hasOwn(rawSlots, slot.id) ? sanitiseParams(kind, rawSlots[slot.id], base[slot.id]) : { ...base[slot.id] };
  }
  const preset: Preset = { name: cleanName(source.name), slots: out };
  const legacy = isObject(rawSlots.slate) && typeof rawSlots.slate.snow === 'number' ? rawSlots.slate.snow : undefined;
  if (isObject(source.snow)) preset.snow = sanitiseSnow(source.snow);
  else if (legacy !== undefined) preset.snow = sanitiseSnow({ coverage: legacy });
  return preset;
}

export type ImportResult = { ok: true; presets: Preset[] } | { ok: false; error: string };

/** Parses an exported file (or a single bare preset). Never throws. */
export function parsePresetFile(text: string, registry: Registry, slots: Slot[], base?: SlotValues): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: `file is larger than ${MAX_IMPORT_BYTES / 1024} KB` };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not valid JSON' };
  }
  if (!isObject(data)) return { ok: false, error: 'expected a JSON object' };
  let list: unknown[];
  if (data.format === PRESET_FORMAT) {
    if (typeof data.version !== 'number' || data.version > PRESET_VERSION) {
      return { ok: false, error: `unsupported version ${String(data.version)}` };
    }
    if (!Array.isArray(data.presets)) return { ok: false, error: '"presets" must be a list' };
    list = data.presets;
  } else if ('slots' in data) {
    list = [data];
  } else {
    return { ok: false, error: 'not a material preset file' };
  }
  if (!list.length) return { ok: false, error: 'no presets in file' };
  return { ok: true, presets: list.slice(0, MAX_PRESETS).map((p) => sanitisePreset(p, registry, slots, base)) };
}

export function toPresetFile(presets: Preset[]): string {
  const file: PresetFile = { format: PRESET_FORMAT, version: PRESET_VERSION, presets };
  return JSON.stringify(file, null, 2);
}

/** Adds or replaces (by name) a preset; newest first. */
export function upsertPreset(list: Preset[], preset: Preset): Preset[] {
  return [preset, ...list.filter((p) => p.name !== preset.name)].slice(0, MAX_PRESETS);
}

/** Adds presets that are missing by name at the end, never replacing what the user already has. */
export function addMissing(list: Preset[], extra: Preset[]): Preset[] {
  const names = new Set(list.map((p) => p.name));
  return [...list, ...extra.filter((p) => !names.has(p.name))].slice(0, MAX_PRESETS);
}

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
export const STORAGE_KEY = 'himalayan-town.playground.presets.v1';

/** Saved presets, or [] when storage is unavailable or holds something unreadable. */
export function loadPresets(storage: StorageLike | undefined, registry: Registry, slots: Slot[], base?: SlotValues): Preset[] {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return [];
    const result = parsePresetFile(text, registry, slots, base);
    return result.ok ? result.presets : [];
  } catch {
    return [];
  }
}

export function storePresets(storage: StorageLike | undefined, presets: Preset[]): boolean {
  try {
    storage?.setItem(STORAGE_KEY, toPresetFile(presets));
    return !!storage;
  } catch {
    return false;
  }
}
