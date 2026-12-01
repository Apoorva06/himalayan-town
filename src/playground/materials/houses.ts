/**
 * The reusable house looks (src/world/config/materials/houses.json), made by the user in the playground,
 * and the user's other saved presets (user-presets.json). Pure: parsed with the same sanitiser as imports.
 */
import housesFile from '../../world/config/materials/houses.json';
import userFile from '../../world/config/materials/user-presets.json';
import { registry, SLOTS } from './kinds';
import { sanitisePreset, slotDefaults, type Preset } from './presets';
import { sanitiseSnow } from './snow';

export interface HouseLook extends Preset { id: string; description: string; snow: NonNullable<Preset['snow']> }

export const HOUSES: HouseLook[] = housesFile.houses.map((h) => ({
  ...sanitisePreset({ name: h.name, slots: h.materials }, registry, SLOTS),
  id: h.id,
  description: h.description,
  snow: sanitiseSnow(h.snow),
}));

export const DEFAULT_HOUSE: HouseLook = HOUSES.find((h) => h.id === housesFile.default) ?? HOUSES[0];

/** The user's other saved presets; any missing from browser storage are added back on load. */
export const USER_PRESETS: Preset[] = userFile.presets.map((p) =>
  sanitisePreset(p, registry, SLOTS, slotDefaults(registry, SLOTS)));
