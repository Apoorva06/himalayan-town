/**
 * Multiplayer message format and the server's safety rules (S01).
 * Shared by the browser and the room server (`server/room.ts`), so it uses only plain,
 * type-strippable TypeScript: no enums, decorators or parameter properties.
 */

export const ROOM_NAME = 'town';
export const SEND_HZ = 12; // how often each browser sends its position
export const SNAPSHOT_HZ = 12; // how often the server sends everyone's positions
export const MAX_PLAYERS = 50;
export const RECONNECT_SECONDS = 20; // a dropped guest keeps their place this long
export const MAX_SPEED = 8; // m/s, the app's run speed (Player.tsx)
export const NAME_MAX = 20;
/** Same walkable area as src/physics/collision.ts (checked by a unit test). */
export const BOUNDS = { x0: -62, x1: 62, z0: -82, z1: 60 };

/** What a browser sends: position (m), heading (rad), whether it is walking. */
export type Move = { x: number; z: number; h: number; m: 0 | 1 };
/** One player in a snapshot: [id, x, z, heading, moving]. Positions are rounded to 1 cm. */
export type SnapshotEntry = [string, number, number, number, 0 | 1];
export type Snapshot = { p: SnapshotEntry[] };
/** id → display name; sent whenever someone joins, leaves or reconnects. */
export type Roster = Record<string, string>;

// oxlint-disable-next-line no-control-regex -- removing control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

/** A safe display name: no control or direction-override characters, single spaces, at most 20 characters. */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Guest';
  const clean = raw.replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  return Array.from(clean).slice(0, NAME_MAX).join('').trim() || 'Guest';
}

export function wrapAngle(a: number): number {
  const t = (a + Math.PI) % (2 * Math.PI);
  return (t < 0 ? t + 2 * Math.PI : t) - Math.PI;
}

/**
 * The server's check on a move. Returns the accepted position, or null to keep the old one.
 * Rejects non-numbers, positions outside the town, and jumps faster than running allows
 * (with 50% tolerance plus 0.5 m for network jitter).
 */
export function acceptMove(prev: { x: number; z: number; t: number }, m: unknown, now: number): { x: number; z: number; h: number; m: 0 | 1 } | null {
  if (!m || typeof m !== 'object') return null;
  const { x, z, h, m: moving } = m as Record<string, unknown>;
  if (typeof x !== 'number' || typeof z !== 'number' || typeof h !== 'number') return null;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(h)) return null;
  if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) return null;
  const dt = Math.max((now - prev.t) / 1000, 1 / SEND_HZ);
  if (Math.hypot(x - prev.x, z - prev.z) > MAX_SPEED * 1.5 * dt + 0.5) return null;
  return { x, z, h: wrapAngle(h), m: moving ? 1 : 0 };
}

export const round2 = (v: number) => Math.round(v * 100) / 100;
