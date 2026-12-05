/**
 * Leva binding for the schema-driven controls. Everything Leva-specific lives in this file.
 * Each slot gets one folder with sub-folders per parameter group, a reset button per control and per slot.
 */
import { useEffect, useMemo } from 'react';
import { button, folder, useControls } from 'leva';
import type { MaterialKind, ParamDef, ParamValue, ParamValues } from '../materials/schema';
import { registry, type Slot } from '../materials/kinds';
import { HOUSES } from '../materials/houses';
import { SNOW_KIND, SNOW_PICKS, type SnowSettings } from '../materials/snow';
import { usePlayground, type Assets, type Layout, type LodMode, type Light, type SnowTarget } from '../store';
import { ASSET_SOURCES, HOUSE_MODELS, type HouseModel } from '../assets';
import { groupControls, panelKey, toPanelValues } from './controlSpec';
import { EXTRA_PARAMS } from '../materials/cafeExtras';

type Schema = Record<string, unknown>;
type SetPanel = (v: Record<string, unknown>) => void;
const store = usePlayground.getState;
// light labels live here to avoid importing the scene module
const LIGHT_LABELS: Record<Light, string> = {
  dusk: 'Golden dusk', twilight: 'Blue twilight', night: 'Starry night', day: 'Daylight (developer inspection only)',
};

function ResetLabel({ text, onReset }: { text: string; onReset: () => void }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
      <button
        type="button"
        title={`Reset ${text}`}
        aria-label={`Reset ${text}`}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onReset(); }}
        style={{ border: 'none', background: 'transparent', color: '#8c92a4', cursor: 'pointer', padding: 0, fontSize: 12 }}
      >↺</button>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
    </span>
  );
}

/** One Leva input from one parameter definition. */
function input(p: ParamDef, value: unknown, onChange: (v: ParamValue) => void, onReset: () => void) {
  const common = {
    label: <ResetLabel text={p.label} onReset={onReset} />,
    // only edits made in the panel: values pushed in by code (reset, preset, override cleared) must not echo back
    onChange: (v: unknown, _path: string, ctx: { initial: boolean; fromPanel: boolean }) => { if (!ctx.initial && ctx.fromPanel) onChange(v as ParamValue); },
    transient: false,
  };
  switch (p.type) {
    case 'number': return { ...common, value: value as number, min: p.min, max: p.max, step: p.step };
    case 'color': return { ...common, value: value as string };
    case 'boolean': return { ...common, value: value as boolean };
    case 'select': return { ...common, value: value as string, options: Object.fromEntries(p.options.map((o) => [o.label, o.value])) };
  }
}

function kindSchema(prefix: string, kind: MaterialKind, values: ParamValues, change: (key: string, v: ParamValue) => void,
  reset: (key: string) => void, collapse: (group: string) => boolean): Schema {
  const out: Schema = {};
  for (const group of groupControls(kind.params)) {
    const inner: Schema = {};
    for (const p of group.controls) inner[panelKey(prefix, p.key)] = input(p, values[p.key], (v) => change(p.key, v), () => reset(p.key));
    out[`${prefix} · ${group.name}`] = folder(inner as never, { collapsed: collapse(group.name) });
  }
  return out;
}

/** One slot's folder. Re-syncs the panel when values change from outside (preset, reset, A/B switch). */
export function LevaSlotControls({ slot, order }: { slot: Slot; order: number }) {
  const kind = registry.get(slot.kind)!;
  const sync = usePlayground((s) => s.sync);
  const schema = useMemo(() => {
    const values = store().sets[store().editing][slot.id];
    const out = kindSchema(slot.id, kind, values, (k, v) => store().setParam(slot.id, k, v), (k) => store().resetParam(slot.id, k), (g) => g !== 'Base');
    out[`Reset ${slot.label}`] = button(() => store().resetSlot(slot.id));
    return out;
  }, [kind, slot]);
  const [, setPanel] = useControls(slot.label, () => schema as never, { order, collapsed: true }, [schema]) as unknown as [unknown, SetPanel];
  useEffect(() => {
    if (sync === 0) return;
    const { sets, editing } = store();
    setPanel(toPanelValues(slot.id, sets[editing][slot.id]));
  }, [sync, slot.id, setPanel]);
  return null;
}

/** Snow: the town-wide setting or one house's override, quick picks, and its own sliders. */
export function LevaSnowControls() {
  const sync = usePlayground((s) => s.sync);
  const schema = useMemo(() => {
    const values = store().snowValues() as unknown as ParamValues;
    const target: Schema = {
      snowTarget: {
        label: 'Applies to', value: 'town', options: { 'Whole town': 'town', 'House 1 (centre)': '0', 'House 2 (left)': '1', 'House 3 (right)': '2' },
        onChange: (v: string, _p: string, ctx: { initial: boolean }) => { if (!ctx.initial) store().setSnowTarget((v === 'town' ? 'town' : Number(v)) as SnowTarget); },
      },
    };
    for (const pick of Object.keys(SNOW_PICKS) as (keyof typeof SNOW_PICKS)[]) {
      target[`${pick[0].toUpperCase()}${pick.slice(1)} (${Math.round(SNOW_PICKS[pick] * 100)}%)`] = button(() => store().snowPick(pick));
    }
    const sliders = kindSchema('snow', SNOW_KIND, values, (k, v) => store().setSnow(k as keyof SnowSettings, Number(v)),
      (k) => store().setSnow(k as keyof SnowSettings, Number(SNOW_KIND.params.find((p) => p.key === k)!.default)), () => false);
    return { ...target, ...sliders, 'Clear house override': button(() => store().clearSnowOverride()) };
  }, []);
  const [, setPanel] = useControls('Snow', () => schema as never, { order: 1, collapsed: true }, [schema]) as unknown as [unknown, SetPanel];
  useEffect(() => {
    if (sync === 0) return;
    setPanel(toPanelValues('snow', store().snowValues() as unknown as ParamValues));
  }, [sync, setPanel]);
  return null;
}

/** The three reusable house looks. */
export function LevaLookControls() {
  const options = Object.fromEntries(HOUSES.map((h) => [h.name, h.id]));
  useControls('House looks', () => ({
    look: { label: 'Look', value: store().look, options },
    'Load look into edited set': button((get) => store().loadLook(String(get('House looks.look')))),
    about: { label: 'About', value: HOUSES.map((h) => `${h.name}: ${h.description}`).join('\n'), editable: false, rows: 4 },
  }), { order: 0 });
  return null;
}

/** The house type picker (V03b.10): the first thing in the panel, in an open folder, so it is always visible. */
export function LevaTypeControls() {
  // its own small folder, ordered first and open: Leva draws inputs outside folders below all folders
  const [, setPanel] = useControls('Choose house', () => ({
    houseType: { label: 'House type', value: store().model as string, options: Object.fromEntries(Object.entries(HOUSE_MODELS).map(([k, v]) => [v, k])),
      onChange: (v: HouseModel, _p: string, ctx: { initial: boolean }) => { if (!ctx.initial && v !== store().model) store().set('model', v); } },
  }), { order: -10, collapsed: false }) as unknown as [unknown, SetPanel];
  // follow changes made outside the panel (?type= is the initial value; scripts and checks change the store)
  const model = usePlayground((s) => s.model);
  useEffect(() => { setPanel({ houseType: model }); }, [model, setPanel]);
  return null;
}

/** View, comparison and preset controls. */
export function LevaViewControls({ onExport, onImport }: { onExport: () => void; onImport: () => void }) {
  const presets = usePlayground((s) => s.presets);
  const names = presets.map((p) => p.name);
  const [, setPanel] = useControls('View & compare', () => ({
    lighting: { label: 'Lighting', value: store().light, options: Object.fromEntries(Object.entries(LIGHT_LABELS).map(([k, v]) => [v, k])),
      onChange: (v: Light) => store().set('light', v) },
    view: { label: 'Show', value: store().view, options: { 'Set A': 'A', 'Set B': 'B', 'Split A | B': 'split' }, onChange: (v: 'A' | 'B' | 'split') => store().set('view', v) },
    editing: { label: 'Edit set', value: store().editing, options: { A: 'A', B: 'B' }, onChange: (v: 'A' | 'B') => store().setEditing(v) },
    subject: { label: 'Subject', value: store().subject, options: { 'Kath-Kuni house': 'house', 'International café': 'cafe' }, onChange: (v: 'house' | 'cafe') => store().set('subject', v) },
    layout: { label: 'Houses', value: store().layout, options: { 'One house': 'one', 'Street of 3 (seeds 0, 1, 2)': 'street' }, onChange: (v: Layout) => store().set('layout', v) },
    lod: { label: 'Detail level', value: store().lod, options: { 'Auto by distance': 'auto', 'Detailed (LOD0)': '0', 'Medium (LOD1)': '1', 'Distant (LOD2)': '2' },
      onChange: (v: LodMode) => store().set('lod', v) },
    assets: { label: 'Assets', value: store().assets, options: Object.fromEntries(Object.entries(ASSET_SOURCES).map(([k, s]) => [s.label, k])),
      onChange: (v: Assets) => store().set('assets', v) },
    'Copy A → B': button(() => store().copy('A', 'B')),
    'Copy B → A': button(() => store().copy('B', 'A')),
    'Reset all (edited set)': button(() => store().resetAll()),
  }), { order: -2 });
  // keep the "Show" control honest when editing B switches the view
  const view = usePlayground((s) => s.view);
  useEffect(() => { (setPanel as unknown as SetPanel)({ view }); }, [view, setPanel]);

  useControls('Presets', () => ({
    presetName: { label: 'Name', value: 'My timber look' },
    'Save edited set': button((get) => store().savePreset(String(get('Presets.presetName')))),
    saved: { label: 'Saved', value: names[0] ?? '(none yet)', options: names.length ? names : ['(none yet)'] },
    'Load into edited set': button((get) => store().loadPreset(String(get('Presets.saved')))),
    'Delete saved': button((get) => store().deletePreset(String(get('Presets.saved')))),
    'Export JSON': button(onExport),
    'Import JSON': button(onImport),
  }), { order: -1 }, [names.join('\n')]);
  return null;
}

/** The International café's finishes: glass, lamps, interior, balcony and water. Shown when the subject is the café. */
export function LevaCafeControls({ onExport, onImport }: { onExport: () => void; onImport: () => void }) {
  const sync = usePlayground((s) => s.sync);
  const schema = useMemo(() => {
    const values = store().cafeExtras as unknown as Record<string, string | number>;
    const out: Schema = {};
    for (const group of [...new Set(EXTRA_PARAMS.map((p) => p.group))]) {
      const inner: Schema = {};
      for (const p of EXTRA_PARAMS.filter((q) => q.group === group)) {
        const onChange = (v: unknown, _path: string, ctx: { initial: boolean; fromPanel: boolean }) => { if (!ctx.initial && ctx.fromPanel) store().setCafeExtra(p.key, v as string | number); };
        inner[panelKey('cafe', p.key)] = p.type === 'color'
          ? { label: p.label, value: values[p.key] as string, onChange, transient: false }
          : { label: p.label, value: values[p.key] as number, min: p.min, max: p.max, step: p.step, onChange, transient: false };
      }
      out[`Café · ${group}`] = folder(inner as never, { collapsed: group !== 'Glass and light' });
    }
    out['Hide the roof (see inside)'] = { value: store().cafeHideRoof, onChange: (v: boolean) => store().set('cafeHideRoof', v) };
    out['Reset café finishes'] = button(() => store().resetCafeExtras());
    out['Export café finishes (JSON)'] = button(onExport);
    out['Import café finishes (JSON)'] = button(onImport);
    return out;
  }, [onExport, onImport]);
  const [, setPanel] = useControls('International café', () => schema as never, { order: -3, collapsed: false }, [schema]) as unknown as [unknown, SetPanel];
  useEffect(() => {
    if (sync === 0) return;
    setPanel(toPanelValues('cafe', store().cafeExtras as unknown as Record<string, ParamValue>));
  }, [sync, setPanel]);
  return null;
}
