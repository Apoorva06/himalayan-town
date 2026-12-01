/**
 * Snow settings (pure), kept separate from material looks.
 * A town-wide setting applies to every house; a house may override any part of it.
 * Later the town's weather state can own the global value; houses keep their overrides.
 */
import config from '../../world/config/materials/snow.json';
import { sanitiseParams, type MaterialKind, type NumberParam } from './schema';

export interface SnowSettings { coverage: number; thickness: number; distribution: number; softness: number; ledges: number }
export type SnowOverride = Partial<SnowSettings>;

const n = (key: keyof SnowSettings, label: string, def: number, min = 0, max = 1, step = 0.01): NumberParam =>
  ({ key, label, group: 'Snow', type: 'number', min, max, step, default: def });

/** Snow is described with the same parameter schema as materials, so the same panel code and sanitiser serve it. */
export const SNOW_KIND: MaterialKind = {
  id: 'snow',
  label: 'Snow',
  params: [
    n('coverage', 'Coverage', config.defaults.coverage),
    n('thickness', 'Thickness', config.defaults.thickness),
    n('distribution', 'Favour upward faces', config.defaults.distribution),
    n('softness', 'Edge softness', config.defaults.softness, 0.02, 1),
    n('ledges', 'Snow on ledges', config.defaults.ledges),
  ],
};

export const SNOW_DEFAULTS: SnowSettings = { ...config.defaults };
export const SNOW_PICKS: Record<'none' | 'light' | 'moderate' | 'heavy', number> = config.picks;

export function sanitiseSnow(raw: unknown, base: SnowSettings = SNOW_DEFAULTS): SnowSettings {
  return sanitiseParams(SNOW_KIND, raw, { ...base }) as unknown as SnowSettings;
}

/** Only the known, valid keys of an override survive. */
export function sanitiseOverride(raw: unknown): SnowOverride {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const full = sanitiseSnow(raw);
  const out: SnowOverride = {};
  for (const p of SNOW_KIND.params) {
    const key = p.key as keyof SnowSettings;
    if (Object.hasOwn(raw, key)) out[key] = full[key];
  }
  return out;
}

/** What one house shows: the town setting with that house's override on top. */
export function resolveSnow(town: SnowSettings, override: SnowOverride = {}): SnowSettings {
  return { ...town, ...override };
}

export function withPick(snow: SnowSettings, pick: keyof typeof SNOW_PICKS): SnowSettings {
  return { ...snow, coverage: SNOW_PICKS[pick] };
}
