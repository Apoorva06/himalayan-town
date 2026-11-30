import type { SoundZone } from './types';

/** Stubs: audio is built in A01-A06. Music allowances follow TECHNICAL_SPEC 6.1. */
const zone = (id: string, musicAllowance: number, quiet = false, priority = 1): SoundZone => ({ id, beds: [], musicAllowance, priority, quiet });

export const SOUND_ZONES: SoundZone[] = [
  zone('square', 1),
  zone('lanes', 0.5, false, 0),
  zone('fire_main', 0.15),
  zone('cafe', 0.2, false, 2),
  zone('hall', 0.1, false, 2),
  zone('quiet', 0, true, 3),
];
