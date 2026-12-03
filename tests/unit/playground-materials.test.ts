import { describe, expect, it } from 'vitest';
import {
  createRegistry, defaults, isDefault, resetParam, sanitiseParams, sanitiseValue, validateKind, type MaterialKind,
} from '../../src/playground/materials/schema';
import { KINDS, registry, SLOTS, TEXTURES } from '../../src/playground/materials/kinds';
import {
  cleanName, loadPresets, MAX_IMPORT_BYTES, parsePresetFile, PRESET_FORMAT, sanitisePreset, slotDefaults, STORAGE_KEY,
  storePresets, toPresetFile, upsertPreset,
} from '../../src/playground/materials/presets';
import { fromPanelKey, groupControls, panelKey, toPanelValues } from '../../src/playground/gui/controlSpec';
import library from '../../src/world/config/materials/library.json';
import textureConfig from '../../tools/textures/textures.json';

const WOOD = registry.get('wood')!;

describe('kind schema', () => {
  it('every built-in kind is valid', () => {
    for (const kind of KINDS) expect(validateKind(kind)).toEqual([]);
  });

  it('rejects broken kinds and duplicate registration', () => {
    const bad: MaterialKind = { id: 'glass', label: 'Glass', params: [
      { key: 'ior', label: 'IOR', type: 'number', min: 2, max: 1, step: 0.1, default: 1.5 },
      { key: 'ior', label: 'again', type: 'color', default: 'red' },
    ] };
    expect(validateKind(bad).length).toBeGreaterThanOrEqual(3);
    expect(() => createRegistry([WOOD, WOOD])).toThrow(/already registered/);
  });

  it('a new kind can be registered without touching existing ones', () => {
    const r = createRegistry(KINDS);
    r.register({ id: 'fabric', label: 'Fabric', params: [{ key: 'sheen', label: 'Sheen', type: 'number', min: 0, max: 1, step: 0.01, default: 0.3 }] });
    expect(r.list().map((k) => k.id)).toEqual(['wood', 'stone', 'slate', 'fabric']);
    expect(defaults(r.get('fabric')!)).toEqual({ sheen: 0.3 });
  });

  it('wood exposes every requested control', () => {
    const keys = WOOD.params.map((p) => p.key);
    for (const k of ['texture', 'color', 'brightness', 'saturation', 'grainScale', 'grainAngle', 'roughness', 'polish', 'depth',
      'ageing', 'cracks', 'knots', 'scratches', 'moss', 'moisture', 'fade']) expect(keys).toContain(k);
    expect(TEXTURES.wood.map((t) => t.value)).toEqual(expect.arrayContaining(['timber-weathered', 'timber-dark', 'timber-honey']));
  });

  it('every texture option exists in the downloaded set', () => {
    const ids = textureConfig.sets.map((s) => s.id);
    for (const list of Object.values(TEXTURES)) for (const t of list) expect(ids).toContain(t.value);
  });
});

describe('sanitising values', () => {
  const grain = WOOD.params.find((p) => p.key === 'grainScale')!;
  it('clamps, snaps to step and rejects non-numbers', () => {
    expect(sanitiseValue(grain, 99)).toBe(6);
    expect(sanitiseValue(grain, -5)).toBe(0.25);
    expect(sanitiseValue(grain, 1.234)).toBe(1.25);
    expect(sanitiseValue(grain, '2.5')).toBe(2.5);
    expect(sanitiseValue(grain, 'abc')).toBe(2);
    expect(sanitiseValue(grain, Number.NaN)).toBe(2);
    expect(sanitiseValue(grain, Infinity)).toBe(2);
    expect(sanitiseValue(grain, null)).toBe(2);
  });

  it('colours must be #rrggbb; selects must be an option', () => {
    const colour = WOOD.params.find((p) => p.key === 'color')!;
    const texture = WOOD.params.find((p) => p.key === 'texture')!;
    expect(sanitiseValue(colour, '#ABCDEF')).toBe('#abcdef');
    expect(sanitiseValue(colour, 'url(javascript:alert(1))')).toBe('#ffffff');
    expect(sanitiseValue(texture, '../../etc/passwd')).toBe('timber-weathered');
    expect(sanitiseValue(texture, 'timber-honey')).toBe('timber-honey');
  });

  it('drops unknown keys and fills missing ones', () => {
    const clean = sanitiseParams(WOOD, { cracks: 0.5, evil: 1, __proto__: { polluted: true } });
    expect(clean.cracks).toBe(0.5);
    expect(Object.keys(clean).sort()).toEqual(WOOD.params.map((p) => p.key).sort());
    expect('evil' in clean).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(sanitiseParams(WOOD, 'not an object')).toEqual(defaults(WOOD));
    expect(sanitiseParams(WOOD, [1, 2])).toEqual(defaults(WOOD));
  });
});

describe('defaults and reset', () => {
  it('overrides apply on top of kind defaults and are themselves sanitised', () => {
    const base = slotDefaults(registry, SLOTS);
    expect(base.timber.texture).toBe('timber-weathered');
    const kind = registry.get('wood')!;
    expect(defaults(kind, { cracks: 7 }).cracks).toBe(1);
  });

  it('resetting one control restores only that control', () => {
    const base = defaults(WOOD);
    const edited = { ...base, cracks: 0.9, moss: 0.8 };
    const once = resetParam(edited, base, 'cracks');
    expect(once.cracks).toBe(base.cracks);
    expect(once.moss).toBe(0.8);
    expect(isDefault(once, base)).toBe(false);
    expect(isDefault(resetParam(once, base, 'moss'), base)).toBe(true);
    expect(resetParam(edited, base, 'unknown')).toBe(edited);
  });
});

describe('presets', () => {
  const base = slotDefaults(registry, SLOTS);

  it('round-trips through export and import', () => {
    const preset = { name: 'Old cedar', slots: { ...base, timber: { ...base.timber, ageing: 0.7 } } };
    const result = parsePresetFile(toPresetFile([preset]), registry, SLOTS);
    expect(result).toEqual({ ok: true, presets: [preset] });
  });

  it('accepts a single bare preset and repairs bad slots', () => {
    const result = parsePresetFile(JSON.stringify({ name: 'x', slots: { stone: { moss: 5 }, timber: 'junk', ghost: {} } }), registry, SLOTS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const p = result.presets[0];
    expect(p.slots.stone.moss).toBe(1);
    expect(p.slots.timber).toEqual(base.timber);
    expect('ghost' in p.slots).toBe(false);
  });

  it('rejects garbage without throwing', () => {
    for (const text of ['', '{', 'null', '[]', '42', '{"format":"other"}', JSON.stringify({ format: PRESET_FORMAT, version: 99, presets: [] }),
      JSON.stringify({ format: PRESET_FORMAT, version: 1, presets: 'no' }), JSON.stringify({ format: PRESET_FORMAT, version: 1, presets: [] }),
      'x'.repeat(MAX_IMPORT_BYTES + 1)]) {
      expect(parsePresetFile(text, registry, SLOTS).ok).toBe(false);
    }
  });

  it('cleans names', () => {
    expect(cleanName('  Dusk\u0000 look\n ')).toBe('Dusk look');
    expect(cleanName('')).toBe('Untitled');
    expect(cleanName(42)).toBe('Untitled');
    expect(cleanName('a'.repeat(100))).toHaveLength(60);
    expect(sanitisePreset(null, registry, SLOTS)).toEqual({ name: 'Untitled', slots: base });
  });

  it('upsert replaces by name, newest first', () => {
    const a = { name: 'a', slots: base };
    const b = { name: 'b', slots: base };
    expect(upsertPreset(upsertPreset([a], b), { ...a }).map((p) => p.name)).toEqual(['a', 'b']);
  });

  it('storage: saves, reloads, and survives broken or missing storage', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    expect(storePresets(storage, [{ name: 'a', slots: base }])).toBe(true);
    expect(loadPresets(storage, registry, SLOTS).map((p) => p.name)).toEqual(['a']);
    map.set(STORAGE_KEY, '{broken');
    expect(loadPresets(storage, registry, SLOTS)).toEqual([]);
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
    expect(loadPresets(throwing, registry, SLOTS)).toEqual([]);
    expect(storePresets(throwing, [])).toBe(false);
    expect(loadPresets(undefined, registry, SLOTS)).toEqual([]);
  });
});

describe('control spec (GUI adapter input)', () => {
  it('groups controls in schema order', () => {
    expect(groupControls(WOOD.params).map((g) => g.name)).toEqual(['Base', 'Grain', 'Surface', 'Wear', 'Weather']);
  });
  it('panel keys round-trip and do not collide between slots', () => {
    expect(fromPanelKey('timber', panelKey('timber', 'cracks'))).toBe('cracks');
    expect(fromPanelKey('carved', panelKey('timber', 'cracks'))).toBeNull();
    expect(Object.keys(toPanelValues('stone', { moss: 1 }))).toEqual(['stone__moss']);
  });
});

describe('shared material library (V03.4, PERF-02)', () => {
  it('has at most 6 shared materials plus WINDOW_GLOW, hay as the approved 7th and produce as the approved 8th (2 Dec 2026)', () => {
    expect(Object.keys(library.shared).filter((k) => k !== 'hay' && k !== 'produce').length).toBeLessThanOrEqual(6);
    // hay (7th) and produce (8th, vertex-coloured farm produce) both approved by the user on 2 Dec 2026
    expect(Object.keys(library.shared).length).toBeLessThanOrEqual(8);
    expect(Object.values(library.emissive).map((m) => m.gltfName)).toEqual(['WINDOW_GLOW']);
  });
  it('every slot edits a library material and every library texture exists in the set', () => {
    const names = Object.values(library.shared).map((m) => m.gltfName);
    for (const slot of SLOTS) expect(names).toContain(slot.gltfName);
    const ids = textureConfig.sets.map((s) => s.id);
    for (const m of Object.values(library.shared)) if (m.texture) expect(ids).toContain(m.texture);
  });
  it('every library material has a positive tile size (the looks choose their own scale)', () => {
    for (const m of Object.values(library.shared)) expect(m.tileMetres).toBeGreaterThan(0);
  });
  it('leaves plaster out of the kit until a building needs it', () => {
    expect(Object.values(library.shared).some((m) => m.texture === 'plaster-clay')).toBe(false);
  });
});
