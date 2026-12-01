/**
 * Material parameter schema and kind registry (pure: no three.js, no DOM).
 *
 * A material *kind* (wood, stone, slate; later glass, fabric, metal, ceramic...) is plain data:
 * an id, a label and a list of parameter definitions. The GUI is generated from these definitions,
 * imported presets are cleaned against them, and a separate builder (builders.ts) turns values into a
 * three.js material. Adding a kind = registering its definition here and a builder there.
 */

export type ParamValue = number | string | boolean;
export type ParamValues = Record<string, ParamValue>;

interface ParamBase {
  key: string;
  label: string;
  /** Heading the control is grouped under in the panel. */
  group?: string;
  hint?: string;
}
export interface NumberParam extends ParamBase { type: 'number'; min: number; max: number; step: number; default: number }
export interface ColorParam extends ParamBase { type: 'color'; default: string }
export interface SelectParam extends ParamBase { type: 'select'; options: { value: string; label: string }[]; default: string }
export interface BooleanParam extends ParamBase { type: 'boolean'; default: boolean }
export type ParamDef = NumberParam | ColorParam | SelectParam | BooleanParam;

export interface MaterialKind {
  id: string;
  label: string;
  params: ParamDef[];
}

const HEX = /^#[0-9a-f]{6}$/i;
const KEY = /^[a-zA-Z][a-zA-Z0-9]*$/;

/** Problems with a kind definition (empty array = valid). */
export function validateKind(kind: MaterialKind): string[] {
  const errors: string[] = [];
  if (!KEY.test(kind.id)) errors.push(`kind id "${kind.id}" must be letters and digits`);
  const seen = new Set<string>();
  for (const p of kind.params) {
    const where = `${kind.id}.${p.key}`;
    if (!KEY.test(p.key)) errors.push(`${where}: key must be letters and digits`);
    if (seen.has(p.key)) errors.push(`${where}: duplicate key`);
    seen.add(p.key);
    if (p.type === 'number') {
      if (!(p.min < p.max) || !(p.step > 0)) errors.push(`${where}: needs min < max and step > 0`);
      if (p.default < p.min || p.default > p.max) errors.push(`${where}: default outside ${p.min}..${p.max}`);
    } else if (p.type === 'color') {
      if (!HEX.test(p.default)) errors.push(`${where}: default must be #rrggbb`);
    } else if (p.type === 'select') {
      if (!p.options.length) errors.push(`${where}: no options`);
      if (!p.options.some((o) => o.value === p.default)) errors.push(`${where}: default is not an option`);
    }
  }
  return errors;
}

export interface Registry {
  register(kind: MaterialKind): void;
  get(id: string): MaterialKind | undefined;
  list(): MaterialKind[];
}

export function createRegistry(kinds: MaterialKind[] = []): Registry {
  const map = new Map<string, MaterialKind>();
  const registry: Registry = {
    register(kind) {
      const errors = validateKind(kind);
      if (map.has(kind.id)) errors.push(`kind "${kind.id}" is already registered`);
      if (errors.length) throw new Error(errors.join('; '));
      map.set(kind.id, kind);
    },
    get: (id) => map.get(id),
    list: () => [...map.values()],
  };
  kinds.forEach((k) => registry.register(k));
  return registry;
}

function roundToStep(value: number, p: NumberParam): number {
  const stepped = p.min + Math.round((value - p.min) / p.step) * p.step;
  return Number(Math.min(p.max, Math.max(p.min, stepped)).toFixed(6));
}

/** A clean value for one parameter, or its default when the input is unusable. */
export function sanitiseValue(p: ParamDef, raw: unknown, fallback: ParamValue = p.default): ParamValue {
  switch (p.type) {
    case 'number': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
      return Number.isFinite(n) ? roundToStep(n, p) : fallback;
    }
    case 'color':
      return typeof raw === 'string' && HEX.test(raw.trim()) ? raw.trim().toLowerCase() : fallback;
    case 'select':
      return typeof raw === 'string' && p.options.some((o) => o.value === raw) ? raw : fallback;
    case 'boolean':
      return typeof raw === 'boolean' ? raw : fallback;
  }
}

/** Default values for a kind, with optional (sanitised) overrides such as a slot's own starting texture. */
export function defaults(kind: MaterialKind, overrides: Record<string, unknown> = {}): ParamValues {
  const out: ParamValues = {};
  for (const p of kind.params) {
    out[p.key] = Object.hasOwn(overrides, p.key) ? sanitiseValue(p, overrides[p.key]) : p.default;
  }
  return out;
}

/** Only known keys survive; each value is clamped/validated; anything missing or broken falls back to the default. */
export function sanitiseParams(kind: MaterialKind, raw: unknown, base: ParamValues = defaults(kind)): ParamValues {
  const source = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: ParamValues = {};
  for (const p of kind.params) {
    out[p.key] = Object.hasOwn(source, p.key) ? sanitiseValue(p, source[p.key], base[p.key]) : base[p.key];
  }
  return out;
}

export function resetParam(values: ParamValues, base: ParamValues, key: string): ParamValues {
  return Object.hasOwn(base, key) ? { ...values, [key]: base[key] } : values;
}

export function isDefault(values: ParamValues, base: ParamValues): boolean {
  return Object.keys(base).every((k) => values[k] === base[k]);
}
