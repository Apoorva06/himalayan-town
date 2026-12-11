/**
 * Seats (bonfire brief, 7 Dec 2026): a small shared system any place can use (the bonfires first). Seats have stable ids
 * and an occupancy hook for later multiplayer (who sits where is data; no multiplayer system here).
 *
 * The visitor's sitting is a little state machine, always started by the visitor (a "Sit (E)" prompt, E, or a tap on the
 * seat) and never automatic:
 *   none -> down (about 1.1 s: steps from the approach point onto the seat, turning to face its way) -> seated
 *   seated -> up (any movement input; about 0.9 s back to the approach point) -> none
 * While seated, gestures (hands to the fire, rubbing hands, chai) are switched on and off by key or button.
 * Pure functions plus one module-level state object; per-frame state stays out of React.
 */

export type SeatKind = 'bench' | 'log' | 'halfLog' | 'stone' | 'chair';
export interface Seat {
  id: string; group: string; kind: SeatKind;
  /** where the hips rest (world), the seat top's height above the ground, and the facing (player heading convention) */
  x: number; z: number; height: number; heading: number;
  /** where the visitor stands before sitting */
  approach: { x: number; z: number };
}
export type Gesture = 'hands' | 'rub' | 'chai';
export type Phase = 'none' | 'down' | 'seated' | 'up';

const seats = new Map<string, Seat>();
const occupant = new Map<string, string>();
type OccListener = (seatId: string, who: string | null) => void;
const listeners = new Set<OccListener>();

export function registerSeats(group: string, list: Seat[]): void {
  for (const [id, s] of seats) if (s.group === group) seats.delete(id);
  for (const s of list) seats.set(s.id, { ...s, group });
}
export function unregisterSeats(group: string): void { for (const [id, s] of seats) if (s.group === group) { seats.delete(id); release(id); } }
export const allSeats = (): Seat[] => [...seats.values()];
export const seatById = (id: string): Seat | undefined => seats.get(id);

/** Occupancy hook (multiplayer later): who sits where. */
export function onOccupancy(fn: OccListener): () => void { listeners.add(fn); return () => listeners.delete(fn); }
export const occupantOf = (id: string): string | null => occupant.get(id) ?? null;
export function occupy(id: string, who: string): boolean {
  const cur = occupant.get(id);
  if (cur && cur !== who) return false;
  occupant.set(id, who); listeners.forEach((f) => f(id, who));
  return true;
}
export function release(id: string): void { if (occupant.delete(id)) listeners.forEach((f) => f(id, null)); }

/** The free seat nearest to (x, z) whose approach point is within `reach` metres (pure on the given list). */
export function nearestSeat(list: Seat[], x: number, z: number, reach = 1.1, isFree: (id: string) => boolean = () => true): Seat | null {
  let best: Seat | null = null, bd = reach;
  for (const s of list) {
    const d = Math.min(Math.hypot(s.approach.x - x, s.approach.z - z), Math.hypot(s.x - x, s.z - z) - 0.25);
    if (d < bd && isFree(s.id)) { bd = d; best = s; }
  }
  return best;
}

export const SIT_DOWN_S = 1.4, STAND_UP_S = 1.25;
export const LOCAL_ID = 'local';

export const playerSeat = {
  phase: 'none' as Phase, seat: null as Seat | null, t: 0, gesture: null as Gesture | null,
  from: { x: 0, z: 0, heading: 0 },
  /** a sit asked for by tapping a seat: sit when the walk there arrives (cancelled by any manual input) */
  pending: null as string | null,
};

const ease = (t: number) => t * t * (3 - 2 * t);
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** Ask to sit (the visitor's action). False if the seat is taken or too far. */
export function sit(seat: Seat, at: { x: number; z: number; heading: number }): boolean {
  if (playerSeat.phase !== 'none') return false;
  if (Math.hypot(seat.approach.x - at.x, seat.approach.z - at.z) > 1.4 && Math.hypot(seat.x - at.x, seat.z - at.z) > 1.4) return false;
  if (!occupy(seat.id, LOCAL_ID)) return false;
  Object.assign(playerSeat, { phase: 'down', seat, t: 0, gesture: null, from: { ...at }, pending: null });
  return true;
}
/** Stand up (movement input or the button). */
export function stand(): void {
  if (playerSeat.phase !== 'seated' && playerSeat.phase !== 'down') return;
  playerSeat.phase = 'up'; playerSeat.t = 0; playerSeat.gesture = null;
}
/** Toggle a gesture while seated. */
export function gesture(g: Gesture | null): void {
  if (playerSeat.phase !== 'seated') return;
  playerSeat.gesture = playerSeat.gesture === g ? null : g;
}

/**
 * One frame of the sitting state machine (pure apart from playerSeat). `moving`: the visitor pressed a movement key, moved
 * the joystick or started a walk. Returns where the visitor's body is (x, z, heading), or null when not sitting.
 */
export function seatStep(dt: number, moving: boolean): { x: number; z: number; heading: number; phase: Phase; k: number } | null {
  const s = playerSeat, seat = s.seat;
  if (s.phase === 'none' || !seat) return null;
  s.t += dt;
  if (s.phase === 'down') {
    const k = Math.min(1, s.t / SIT_DOWN_S);
    if (moving && k > 0.3) stand();
    else if (k >= 1) { s.phase = 'seated'; s.t = 0; }
    // onto the seat point early: the sit-down clip itself steps the hips back from in front of the seat
    const e = ease(Math.min(1, k * 2.6));
    return { x: s.from.x + (seat.x - s.from.x) * e, z: s.from.z + (seat.z - s.from.z) * e, heading: lerpAngle(s.from.heading, seat.heading, ease(Math.min(1, k * 1.8))), phase: 'down', k };
  }
  if (s.phase === 'seated') {
    if (moving) stand();
    else return { x: seat.x, z: seat.z, heading: seat.heading, phase: 'seated', k: 1 };
  }
  // up: back to the approach point, facing away from the seat's front only as much as the visitor steers
  const k = Math.min(1, s.t / STAND_UP_S);
  const e = ease(Math.max(0, (k - 0.65) / 0.35)); // the clip stands up first, then the small step away
  const out = { x: seat.x + (seat.approach.x - seat.x) * e, z: seat.z + (seat.approach.z - seat.z) * e, heading: seat.heading, phase: 'up' as Phase, k };
  if (k >= 1) { release(seat.id); s.phase = 'none'; s.seat = null; s.t = 0; }
  return out;
}
