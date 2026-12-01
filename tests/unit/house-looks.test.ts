import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_HOUSE, HOUSES, USER_PRESETS } from '../../src/playground/materials/houses';
import { registry, SLOTS } from '../../src/playground/materials/kinds';
import { parsePresetFile, sanitisePreset, slotDefaults, toPresetFile } from '../../src/playground/materials/presets';
import { resolveSnow, sanitiseOverride, sanitiseSnow, SNOW_DEFAULTS, SNOW_PICKS, withPick } from '../../src/playground/materials/snow';
import { varyColour, varyValues } from '../../src/playground/materials/variation';
import housesFile from '../../src/world/config/materials/houses.json';

type Slots = Record<string, Record<string, unknown>>;
const userText = readFileSync('presets/user-current.json', 'utf8');
const userFile = JSON.parse(userText) as { presets: { name: string; slots: Slots }[] };
const user = (name: string) => userFile.presets.find((p) => p.name === name)!;
/** The user's slots without the old slate snow value (snow now has its own settings). */
const materialsOf = (slots: Slots) => {
  const out = structuredClone(slots);
  delete out.slate.snow;
  return out;
};
const MAPPING = { 'heritage-house': 'heritage_weathered_01', 'warm-welcoming-house': 'warm_honey_01', 'winter-cottage': 'winter_walnut_01' };

describe('the three house looks match presets/user-current.json exactly (1 Dec 2026)', () => {
  for (const [id, source] of Object.entries(MAPPING)) {
    it(`${id} keeps every material value of ${source}`, () => {
      const look = HOUSES.find((h) => h.id === id)!;
      const expected = materialsOf(user(source).slots);
      // both the config file and the values the playground uses (after its sanitiser) match
      expect(housesFile.houses.find((h) => h.id === id)!.materials).toEqual(expected);
      expect(look.slots).toEqual(expected);
    });
    it(`${id} carries the old slate snow over as its default snow`, () => {
      const look = HOUSES.find((h) => h.id === id)!;
      expect(look.snow.coverage).toBe(user(source).slots.slate.snow);
      expect({ ...look.snow, coverage: 0 }).toEqual({ ...SNOW_DEFAULTS, coverage: 0 });
    });
  }

  it('uses the stone texture the user chose', () => {
    for (const h of HOUSES) expect(h.slots.stone.texture).toBe('stone-grey');
  });

  it('opens with Heritage House', () => {
    expect(DEFAULT_HOUSE.id).toBe('heritage-house');
    expect(DEFAULT_HOUSE.name).toBe('Heritage House');
  });

  it('keeps the other saved presets, values unchanged', () => {
    expect(USER_PRESETS.map((p) => p.name)).toEqual(['mylook2', 'My tlook1imber look']);
    for (const p of USER_PRESETS) {
      expect(p.slots).toEqual(materialsOf(user(p.name).slots));
      expect(p.snow?.coverage).toBe(user(p.name).slots.slate.snow);
    }
  });

  it('imports the exported file as-is, moving slate snow into the snow setting', () => {
    const result = parsePresetFile(userText, registry, SLOTS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.presets.map((p) => p.name)).toEqual(userFile.presets.map((p) => p.name));
    for (const p of result.presets) {
      expect(p.slots).toEqual(materialsOf(user(p.name).slots));
      expect(p.snow?.coverage).toBe(user(p.name).slots.slate.snow);
    }
  });

  it('round-trips a look with its snow through export and import', () => {
    const text = toPresetFile([{ name: 'x', slots: DEFAULT_HOUSE.slots, snow: { ...DEFAULT_HOUSE.snow, ledges: 0.4 } }]);
    const result = parsePresetFile(text, registry, SLOTS);
    expect(result.ok && result.presets[0].snow?.ledges).toBe(0.4);
    expect(result.ok && result.presets[0].slots).toEqual(DEFAULT_HOUSE.slots);
  });
});

describe('natural variation (per-house seed)', () => {
  const wood = registry.get('wood')!;
  const timber = DEFAULT_HOUSE.slots.timber;

  it('seed 0 changes nothing: the look is exactly as approved', () => {
    expect(varyValues(wood, timber, 0, 'timber')).toBe(timber);
  });

  it('other seeds stay subtle and deterministic', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const v = varyValues(wood, timber, seed, 'timber');
      expect(varyValues(wood, timber, seed, 'timber')).toEqual(v);
      expect(Math.abs(Number(v.brightness) / Number(timber.brightness) - 1)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(Number(v.ageing) - Number(timber.ageing))).toBeLessThanOrEqual(0.07);
      expect(v.texture).toBe(timber.texture);
      expect(v.grainScale).toBe(timber.grainScale);
    }
  });

  it('colour nudges stay within a few percent', () => {
    let s = 0.5;
    const rnd = () => (s = -s);
    const shifted = varyColour('#c9b6a4', rnd);
    const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
    for (let i = 0; i < 3; i++) expect(Math.abs(channel(shifted, i) - channel('#c9b6a4', i))).toBeLessThanOrEqual(12);
  });

  it('different houses get different looks', () => {
    expect(varyValues(wood, timber, 1, 'timber')).not.toEqual(varyValues(wood, timber, 2, 'timber'));
  });
});

describe('snow settings', () => {
  it('quick picks are ordered none < light < moderate < heavy', () => {
    expect(SNOW_PICKS.none).toBe(0);
    expect(SNOW_PICKS.light).toBeLessThan(SNOW_PICKS.moderate);
    expect(SNOW_PICKS.moderate).toBeLessThan(SNOW_PICKS.heavy);
    expect(withPick(SNOW_DEFAULTS, 'heavy').coverage).toBe(SNOW_PICKS.heavy);
  });

  it('a house override wins over the town setting, key by key', () => {
    const town = { ...SNOW_DEFAULTS, coverage: 0.12 };
    expect(resolveSnow(town, {})).toEqual(town);
    expect(resolveSnow(town, { coverage: 0.45 })).toEqual({ ...town, coverage: 0.45 });
  });

  it('cleans bad snow values and overrides', () => {
    expect(sanitiseSnow({ coverage: 7, thickness: 'x', evil: 1 })).toEqual({ ...SNOW_DEFAULTS, coverage: 1 });
    expect(sanitiseOverride({ coverage: -1, nope: 2 })).toEqual({ coverage: 0 });
    expect(sanitiseOverride('junk')).toEqual({});
  });

  it('old presets without snow keep working; presets with a snow block keep it', () => {
    const plain = sanitisePreset({ name: 'p', slots: slotDefaults(registry, SLOTS) }, registry, SLOTS);
    expect(plain.snow).toBeUndefined();
    const withSnow = sanitisePreset({ name: 'p', slots: {}, snow: { coverage: 0.3 } }, registry, SLOTS);
    expect(withSnow.snow).toEqual({ ...SNOW_DEFAULTS, coverage: 0.3 });
  });
});
