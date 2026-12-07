/**
 * The bonfire's clip interface: every animation the bonfire needs, by action name. Today each maps to a hand-keyed or CC0
 * clip in the shared animation library; when the user downloads the Mixamo clips (docs/animation/MIXAMO_DOWNLOADS.md,
 * "Bonfire" rows), they are packed into the library under the `mixamo` name and `MIXAMO_READY` lists them: the bonfire
 * then plays them with no other change.
 */
import type { SeatKind } from '../../player/seat';
import type { SeatHeight } from '../../anim/library/clips/fire';

export interface ClipEntry { /** library clip used now */ now: string | ((h: SeatHeight) => string); /** Mixamo file (30 fps, Without Skin) that replaces it */ mixamo: string; inPlace: boolean; note: string }
export const BONFIRE_CLIPS: Record<string, ClipEntry> = {
  idle: { now: 'idle', mixamo: 'idle_breathing.fbx (Breathing Idle)', inPlace: false, note: 'standing at the fire' },
  walk: { now: 'walk', mixamo: 'walk.fbx (Walking)', inPlace: true, note: 'approach' },
  run: { now: 'run', mixamo: 'run.fbx (Jogging)', inPlace: true, note: '' },
  'sit.down': { now: 'sit.down', mixamo: 'stand_to_sit.fbx (Stand To Sit)', inPlace: false, note: 'onto bench, log or stone' },
  'stand.up': { now: 'stand.up', mixamo: 'sit_to_stand.fbx (Sit To Stand)', inPlace: false, note: 'today: sit-down reversed' },
  'seat.idle': { now: (h) => `fire.idle.${h}`, mixamo: 'sitting_idle.fbx (Sitting Idle) + fire_sitting_breathing.fbx (Sitting, breathing variant)', inPlace: false, note: 'breathing, weight shifts, gazing' },
  'seat.hands': { now: (h) => `fire.hands.${h}`, mixamo: 'fire_warm_hands.fbx (search "Warming Hands" / "Sitting Warming Hands")', inPlace: false, note: 'hands held out to the fire' },
  'seat.rub': { now: (h) => `fire.rub.${h}`, mixamo: 'fire_rub_hands.fbx (search "Rubbing Hands" / "Cold")', inPlace: false, note: 'rubbing hands' },
  'seat.chai': { now: (h) => `fire.chai.${h}`, mixamo: 'sitting_drinking.fbx (search "Drinking" while seated; else Drinking)', inPlace: false, note: 'kulhad in the right hand' },
};
/** Mixamo clips present in the library (filled in when they are packed). */
export const MIXAMO_READY = new Set<string>();

export const seatHeightOf = (k: SeatKind): SeatHeight => (k === 'stone' ? 'stone' : k === 'log' || k === 'halfLog' ? 'log' : 'bench');

/** The library clip id for an action (and seat height). */
export function clipFor(action: string, h: SeatHeight = 'bench'): string {
  const e = BONFIRE_CLIPS[action];
  if (!e) return action;
  if (MIXAMO_READY.has(action)) return `mixamo.${action}`;
  return typeof e.now === 'function' ? e.now(h) : e.now;
}
