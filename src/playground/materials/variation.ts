/**
 * Natural variation between houses that share one look (pure).
 * Seed 0 returns the look unchanged; any other seed nudges timber and stone colour, ageing and
 * carving slightly, so a street of Heritage houses doesn't look stamped out. The nudges are small
 * on purpose (a few percent): they stay inside the same Kath-Kuni look.
 */
import type { MaterialKind, ParamValues } from './schema';
import { sanitiseValue } from './schema';

/** Largest change per parameter (a colour shifts hue in degrees and lightness/saturation in fractions). */
export const RELATIVE: Record<string, number> = { brightness: 0.04, saturation: 0.04 };
export const LIMITS: Record<string, number> = {
  ageing: 0.06, weathering: 0.05, cracks: 0.06, knots: 0.06,
  scratches: 0.05, moss: 0.03, moisture: 0.05, fade: 0.05,
};
export const COLOUR_LIMITS = { hue: 4, saturation: 0.05, lightness: 0.04 };

/** Small, fast, deterministic random numbers in [-1, 1). */
function random(seed: number, salt: string): () => number {
  let h = 2166136261 ^ Math.floor(seed);
  for (const c of salt) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [0, 8, 4].map((n) => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('');
}

export function varyColour(hex: string, rnd: () => number): string {
  const [h, s, l] = hexToHsl(hex);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return hslToHex((h + rnd() * COLOUR_LIMITS.hue + 360) % 360, clamp(s * (1 + rnd() * COLOUR_LIMITS.saturation)),
    clamp(l * (1 + rnd() * COLOUR_LIMITS.lightness)));
}

/** One slot's values with a seed-dependent nudge; seed 0 returns them untouched. */
export function varyValues(kind: MaterialKind, values: ParamValues, seed: number, salt: string): ParamValues {
  if (!seed) return values;
  const rnd = random(seed, salt);
  const out: ParamValues = { ...values };
  for (const p of kind.params) {
    if (p.type === 'color') out[p.key] = varyColour(String(values[p.key]), rnd);
    else if (p.type === 'number' && RELATIVE[p.key] !== undefined) {
      out[p.key] = sanitiseValue(p, Number(values[p.key]) * (1 + rnd() * RELATIVE[p.key]), values[p.key]);
    } else if (p.type === 'number' && LIMITS[p.key] !== undefined) {
      out[p.key] = sanitiseValue(p, Number(values[p.key]) + rnd() * LIMITS[p.key], values[p.key]);
    }
  }
  return out;
}
