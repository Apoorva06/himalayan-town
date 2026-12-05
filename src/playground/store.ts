/** Playground state (zustand). Materials subscribe to it directly, outside React, so edits never re-render the scene. */
import { create } from 'zustand';
import { registry, SLOTS } from './materials/kinds';
import { DEFAULT_HOUSE, HOUSES, USER_PRESETS } from './materials/houses';
import {
  addMissing, cleanName, loadPresets, parsePresetFile, storePresets, toPresetFile, upsertPreset, type Preset, type SlotValues,
} from './materials/presets';
import { resetParam, sanitiseValue, type ParamValue } from './materials/schema';
import { SNOW_KIND, SNOW_PICKS, sanitiseSnow, type SnowOverride, type SnowSettings } from './materials/snow';
import { DEFAULT_MODEL, HOUSE_MODELS, type HouseModel } from './assets';
import { EXTRA_PARAMS, parseExtrasFile, sanitiseExtra, sanitiseExtras, toExtrasFile, type CafeExtras } from './materials/cafeExtras';
import { DEFAULT_EXTRAS } from '../world/buildings/internationalCafe/materials';

export type SetId = 'A' | 'B';
export type View = 'A' | 'B' | 'split';
export type Light = 'dusk' | 'twilight' | 'night' | 'day';
export type Layout = 'one' | 'street';
/** What the playground shows: the Kath-Kuni house kit, or the International café. */
export type Subject = 'house' | 'cafe';
export type LodMode = 'auto' | '0' | '1' | '2';
export type Assets = 'original' | 'compressed' | 'draco-jpeg' | 'meshopt-jpeg' | 'meshopt-etc1s' | 'meshopt-etc1s-all' | 'meshopt-uastc';
/** Who the snow panel edits: the whole town, or one house (index into INSTANCES). */
export type SnowTarget = 'town' | 0 | 1 | 2;

/** Houses shown: seed 0 is the look exactly as approved; other seeds add small natural variation. */
export const INSTANCES = [{ x: 0, seed: 0 }, { x: -13, seed: 1 }, { x: 13, seed: 2 }];

const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
})();

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const ASSET_MODES: Assets[] = ['original', 'compressed', 'draco-jpeg', 'meshopt-jpeg', 'meshopt-etc1s', 'meshopt-etc1s-all', 'meshopt-uastc'];
/** ?assets=compressed etc. opens the page with that variant (used for clean load-time measurements). */
const initialAssets = (() => {
  const v = new URLSearchParams(window.location.search).get('assets') as Assets | null;
  return v && ASSET_MODES.includes(v) ? v : 'original';
})();

/** ?type=cottage_a etc. opens the page with that house type. */
const initialModel = (() => {
  const v = new URLSearchParams(window.location.search).get('type');
  return v && v in HOUSE_MODELS ? (v as HouseModel) : DEFAULT_MODEL;
})();

const CAFE_KEY = 'himalayan-town.playground.cafe.v2'; // v2: the v5 visual pass (2 Dec 2026) changed the defaults
const initialSubject: Subject = new URLSearchParams(window.location.search).get('subject') === 'cafe' ? 'cafe' : 'house';
const initialExtras = (() => {
  try { const text = storage?.getItem(CAFE_KEY); return text ? sanitiseExtras(JSON.parse(text)) : { ...DEFAULT_EXTRAS }; } catch { return { ...DEFAULT_EXTRAS }; }
})();

interface State {
  sets: Record<SetId, SlotValues>;
  subject: Subject;
  cafeExtras: CafeExtras;
  /** Hide the café's roof and ceiling, to see inside. */
  cafeHideRoof: boolean;
  /** What "reset" returns to: the last house look loaded (Heritage House when the page opens). */
  base: SlotValues;
  look: string;
  editing: SetId;
  view: View;
  light: Light;
  layout: Layout;
  lod: LodMode;
  assets: Assets;
  /** Which house type is shown (V03b.10). */
  model: HouseModel;
  snowTown: SnowSettings;
  snowOverrides: SnowOverride[];
  snowTarget: SnowTarget;
  presets: Preset[];
  /** Bumped whenever values change from outside the panel (reset, preset, A/B switch) so the panel re-syncs. */
  sync: number;
  message: string;
  setParam(slot: string, key: string, value: ParamValue): void;
  resetParam(slot: string, key: string): void;
  resetSlot(slot: string): void;
  resetAll(): void;
  copy(from: SetId, to: SetId): void;
  setEditing(id: SetId): void;
  set<K extends 'view' | 'light' | 'layout' | 'lod' | 'assets' | 'model' | 'subject' | 'cafeHideRoof'>(key: K, value: State[K]): void;
  setCafeExtra(key: keyof CafeExtras, value: string | number): void;
  resetCafeExtras(): void;
  exportCafeExtras(): string;
  importCafeExtras(text: string): void;
  loadLook(id: string): void;
  savePreset(name: string): void;
  loadPreset(name: string): void;
  deletePreset(name: string): void;
  importPresets(text: string): void;
  exportText(): string;
  snowValues(): SnowSettings;
  setSnowTarget(target: SnowTarget): void;
  setSnow(key: keyof SnowSettings, value: number): void;
  snowPick(pick: keyof typeof SNOW_PICKS): void;
  clearSnowOverride(): void;
}

export const usePlayground = create<State>()((set, get) => {
  const update = (fn: (values: SlotValues) => SlotValues, message = '', external = true) => {
    const { sets, editing, sync } = get();
    set({ sets: { ...sets, [editing]: fn(sets[editing]) }, sync: external ? sync + 1 : sync, message });
  };
  const persist = (presets: Preset[], message: string) => {
    const saved = storePresets(storage, presets);
    set({ presets, message: saved ? message : `${message} (browser storage unavailable: not kept after reload)` });
  };
  return {
    sets: { A: clone(DEFAULT_HOUSE.slots), B: clone(DEFAULT_HOUSE.slots) },
    subject: initialSubject,
    cafeExtras: initialExtras,
    cafeHideRoof: false,
    base: clone(DEFAULT_HOUSE.slots),
    look: DEFAULT_HOUSE.id,
    editing: 'A',
    view: 'A',
    light: 'dusk',
    layout: 'one',
    lod: 'auto',
    assets: initialAssets,
    model: initialModel,
    snowTown: { ...DEFAULT_HOUSE.snow },
    snowOverrides: INSTANCES.map(() => ({})),
    snowTarget: 'town',
    presets: addMissing(loadPresets(storage, registry, SLOTS, DEFAULT_HOUSE.slots), USER_PRESETS),
    sync: 0,
    message: '',
    setParam(slot, key, value) {
      const def = registry.get(SLOTS.find((s) => s.id === slot)?.kind ?? '')?.params.find((p) => p.key === key);
      if (!def) return;
      const current = get().sets[get().editing][slot][key];
      const clean = sanitiseValue(def, value, current);
      if (clean === current) return;
      update((v) => ({ ...v, [slot]: { ...v[slot], [key]: clean } }), '', false);
    },
    resetParam(slot, key) {
      update((v) => ({ ...v, [slot]: resetParam(v[slot], get().base[slot], key) }));
    },
    resetSlot(slot) {
      update((v) => ({ ...v, [slot]: { ...get().base[slot] } }), `${slot} reset`);
    },
    resetAll() {
      update(() => clone(get().base), `set ${get().editing} reset to ${HOUSES.find((h) => h.id === get().look)?.name ?? 'the loaded look'}`);
    },
    copy(from, to) {
      const { sets, sync } = get();
      set({ sets: { ...sets, [to]: clone(sets[from]) }, sync: sync + 1, message: `copied ${from} to ${to}` });
    },
    setEditing(id) {
      if (id !== get().editing) set({ editing: id, sync: get().sync + 1, view: get().view === 'split' ? 'split' : id });
    },
    set: (key, value) => set({ [key]: value } as Partial<State>),
    loadLook(id) {
      const look = HOUSES.find((h) => h.id === id);
      if (!look) return;
      set({ base: clone(look.slots), look: id, snowTown: { ...look.snow } });
      update(() => clone(look.slots), `loaded ${look.name} into set ${get().editing} (with its snow)`);
    },
    savePreset(name) {
      const preset: Preset = { name: cleanName(name), slots: clone(get().sets[get().editing]), snow: { ...get().snowTown } };
      persist(upsertPreset(get().presets, preset), `saved "${preset.name}"`);
    },
    loadPreset(name) {
      const preset = get().presets.find((p) => p.name === name);
      if (!preset) return;
      if (preset.snow) set({ snowTown: { ...preset.snow } });
      update(() => clone(preset.slots), `loaded "${name}" into set ${get().editing}`);
    },
    deletePreset(name) {
      persist(get().presets.filter((p) => p.name !== name), `deleted "${name}"`);
    },
    importPresets(text) {
      const result = parsePresetFile(text, registry, SLOTS, get().base);
      if (!result.ok) {
        set({ message: `import failed: ${result.error}` });
        return;
      }
      persist(result.presets.reduceRight(upsertPreset, get().presets), `imported ${result.presets.length} preset(s)`);
    },
    exportText: () => toPresetFile(get().presets.length ? get().presets
      : [{ name: 'Current', slots: get().sets[get().editing], snow: get().snowTown }]),
    setCafeExtra(key, value) {
      const def = EXTRA_PARAMS.find((p) => p.key === key);
      if (!def) return;
      const current = get().cafeExtras[key];
      const clean = sanitiseExtra(def, value, current);
      if (clean === current) return;
      const cafeExtras = { ...get().cafeExtras, [key]: clean } as CafeExtras;
      set({ cafeExtras });
      try { storage?.setItem(CAFE_KEY, JSON.stringify(cafeExtras)); } catch { /* storage unavailable: the change lasts until reload */ }
    },
    resetCafeExtras() {
      set({ cafeExtras: { ...DEFAULT_EXTRAS }, sync: get().sync + 1, message: 'café finishes reset to their defaults' });
      try { storage?.setItem(CAFE_KEY, JSON.stringify(DEFAULT_EXTRAS)); } catch { /* ignore */ }
    },
    exportCafeExtras: () => toExtrasFile(get().cafeExtras),
    importCafeExtras(text) {
      const result = parseExtrasFile(text);
      if (!result.ok) { set({ message: `import failed: ${result.error}` }); return; }
      set({ cafeExtras: result.extras, sync: get().sync + 1, message: 'imported café finishes' });
      try { storage?.setItem(CAFE_KEY, JSON.stringify(result.extras)); } catch { /* ignore */ }
    },
    snowValues() {
      const { snowTarget, snowTown, snowOverrides } = get();
      return snowTarget === 'town' ? snowTown : { ...snowTown, ...snowOverrides[snowTarget] };
    },
    setSnowTarget(target) {
      set({ snowTarget: target, sync: get().sync + 1 });
    },
    setSnow(key, value) {
      const def = SNOW_KIND.params.find((p) => p.key === key);
      if (!def) return;
      const clean = Number(sanitiseValue(def, value, get().snowValues()[key]));
      const { snowTarget, snowOverrides, snowTown } = get();
      if (snowTarget === 'town') set({ snowTown: sanitiseSnow({ ...snowTown, [key]: clean }) });
      else set({ snowOverrides: snowOverrides.map((o, i) => (i === snowTarget ? { ...o, [key]: clean } : o)) });
    },
    snowPick(pick) {
      get().setSnow('coverage', SNOW_PICKS[pick]);
      set({ sync: get().sync + 1, message: `snow: ${pick}` });
    },
    clearSnowOverride() {
      const { snowTarget, snowOverrides } = get();
      if (snowTarget === 'town') return;
      set({ snowOverrides: snowOverrides.map((o, i) => (i === snowTarget ? {} : o)), sync: get().sync + 1,
        message: `house ${snowTarget + 1} follows the town snow again` });
    },
  };
});

// dev-only page: lets the browser console and automated checks inspect the state
(window as unknown as { __playground: typeof usePlayground }).__playground = usePlayground;
