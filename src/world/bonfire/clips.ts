/**
 * The bonfire's clip interface: every animation the bonfire needs, by action name. Actions listed in `MIXAMO_READY` play the
 * Mixamo clip packed into the library (`lib`); warming and rubbing hands have no download and stay hand-keyed (their arms
 * are put on the Mixamo seated legs when they play on a seat).
 */
import type { SeatKind } from '../../player/seat';
import type { SeatHeight } from '../../anim/library/clips/fire';

export interface ClipEntry { /** stand-in library clip */ now: string | ((h: SeatHeight) => string); /** library clip once packed from Mixamo (see MIXAMO_READY) */ lib?: string; /** Mixamo file (30 fps) behind it */ mixamo: string; inPlace: boolean; note: string }
export const BONFIRE_CLIPS: Record<string, ClipEntry> = {
  idle: { lib: 'idle', now: 'idle', mixamo: 'idle_breathing.fbx (Breathing Idle)', inPlace: false, note: 'standing at the fire' },
  walk: { lib: 'walk', now: 'walk', mixamo: 'walk.fbx (Walking)', inPlace: true, note: 'approach' },
  run: { lib: 'run', now: 'run', mixamo: 'run.fbx (Jogging)', inPlace: true, note: '' },
  'sit.down': { lib: 'sit.down', now: 'sit.down', mixamo: 'stand_to_sit.fbx (Stand To Sit)', inPlace: false, note: 'onto bench, log or stone' },
  'stand.up': { lib: 'stand.up', now: 'stand.up', mixamo: 'sit_to_stand.fbx (Sit To Stand)', inPlace: false, note: 'today: sit-down reversed' },
  'seat.idle': { lib: 'sit.idle', now: (h) => `fire.idle.${h}`, mixamo: 'sitting_idle.fbx (Sitting Idle) + fire_sitting_breathing.fbx (Sitting, breathing variant)', inPlace: false, note: 'breathing, weight shifts, gazing' },
  'seat.hands': { now: (h) => `fire.hands.${h}`, mixamo: 'fire_warm_hands.fbx (search "Warming Hands" / "Sitting Warming Hands")', inPlace: false, note: 'hands held out to the fire' },
  'seat.rub': { now: (h) => `fire.rub.${h}`, mixamo: 'fire_rub_hands.fbx (search "Rubbing Hands" / "Cold")', inPlace: false, note: 'rubbing hands' },
  'seat.chai': { lib: 'sit.drink', now: (h) => `fire.chai.${h}`, mixamo: 'sitting_drinking.fbx (search "Drinking" while seated; else Drinking)', inPlace: false, note: 'kulhad in the right hand' },
};
/** Mixamo clips present in the library (filled in when they are packed). */
export const MIXAMO_READY = new Set<string>(['idle', 'walk', 'run', 'sit.down', 'stand.up', 'seat.idle', 'seat.chai']);

export const seatHeightOf = (k: SeatKind): SeatHeight => (k === 'stone' ? 'stone' : k === 'log' || k === 'halfLog' ? 'log' : 'bench');

/** The library clip id for an action (and seat height). */
export function clipFor(action: string, h: SeatHeight = 'bench'): string {
  const e = BONFIRE_CLIPS[action];
  if (!e) return action;
  if (MIXAMO_READY.has(action) && e.lib) return e.lib;
  return typeof e.now === 'function' ? e.now(h) : e.now;
}
