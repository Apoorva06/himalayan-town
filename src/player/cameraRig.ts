import { cameraBack, cameraPlace } from './followCamera';
import { AVATAR_HEIGHT } from './avatarSize';
import { cameraFree, doorApproach, doorAxes, roomAt, type Room } from '../world/cameraSpaces';

/**
 * The town-wide camera (pure and testable; Player.tsx calls stepCamera every frame).
 *
 * - **close** (default): a natural third-person view just behind the shoulder, at about head height. Indoors it stays under
 *   the real ceiling, so the room's beams, lanterns and windows are seen as they are.
 * - **first**: through the visitor's eyes; R and F look up and down.
 * - **overhead**: the high navigation view. Only in this view, indoors, are the roof and ceiling hidden (the "dollhouse").
 *
 * Wherever it goes, the camera is kept out of walls, roofs and ceilings: it is pulled in along the line from the visitor's
 * head (a "spring arm"), swung round when a wall is right behind, and never slides through a wall while moving.
 */
export type CameraMode = 'close' | 'first' | 'overhead';
export const CAMERA_MODES: CameraMode[] = ['close', 'first', 'overhead'];
export const CAMERA_LABEL: Record<CameraMode, string> = { close: 'Close', first: 'First person', overhead: 'Overhead' };

export const EYE = AVATAR_HEIGHT * 0.93; // about 1.63 m
const DIST: Record<'close' | 'overhead', { out: [number, number]; in: [number, number] }> = { // [metres behind, height]
  close: { out: [3.4, 2.15], in: [2.5, 1.95] },
  overhead: { out: [7, 4.2], in: [3.4, 5.2] },
};
/** Close view: the camera sits this far to the right of the visitor (over the right shoulder), so the avatar is off centre. */
const SHOULDER = 0.35;
/** When walls squeeze the camera this close to the head, the avatar is hidden so its back does not fill the screen. */
const HIDE_WITHIN = 1.2;

export interface Pose { x: number; z: number; heading: number }
export interface Vec { x: number; y: number; z: number }
/** The camera between frames. `swing` is the target swing (for its stickiness); `yaw`, `dist`, `up`, `side` and `lookY` are
 * the smoothed values (absent: the next frame snaps to its target). */
export interface CameraState { pos: Vec; swing: number; room: Room | null; mode: CameraMode; yaw?: number; dist?: number; up?: number; side?: number; lookY?: number; heading?: number }
export interface CameraFrame { pos: Vec; look: Vec; hideRoof: boolean; hideAvatar: boolean; room: Room | null }

/** The roof and ceiling are hidden only in the overhead view, and only indoors. */
export const roofHidden = (mode: CameraMode, room: Room | null) => mode === 'overhead' && room !== null;

/**
 * Walks from `from` towards `to` and returns the last point the camera may be, a little short of anything in the way.
 * The walk tests `margin` beyond `to` as well, so the result changes smoothly as `to` moves (otherwise a camera easing
 * outwards would go a step past the margin, hit, come back, and flicker).
 */
export function springArm(from: Vec, to: Vec, free: (p: Vec) => boolean, step = 0.05, margin = 0.1): Vec {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return { ...to };
  let ok = 0;
  const n = Math.max(1, Math.ceil((len + margin) / step));
  for (let i = 1; i <= n; i++) { // every step, the far end and the margin beyond it included
    const d = ((len + margin) * i) / n, t = d / len;
    if (!free({ x: from.x + dx * t, y: from.y + dy * t, z: from.z + dz * t })) {
      const back = Math.min(len, Math.max(0, ok - margin)) / len;
      return { x: from.x + dx * back, y: from.y + dy * back, z: from.z + dz * back };
    }
    ok = d;
  }
  return { ...to };
}

/**
 * Keeps the camera point `p` out of things the arm was allowed to pass (small hanging lamps): if anything is at `p` or
 * within `margin` beyond it, the camera comes back along the line towards `from` to `margin` short of it (smoothly, as above).
 */
export function clearOf(from: Vec, p: Vec, free: (p: Vec) => boolean, step = 0.05, margin = 0.1): Vec {
  const dx = p.x - from.x, dy = p.y - from.y, dz = p.z - from.z, len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return p;
  const at = (d: number) => ({ x: from.x + (dx * d) / len, y: from.y + (dy * d) / len, z: from.z + (dz * d) / len });
  // the furthest blocked point up to the margin beyond p
  let blockedAt = -1;
  for (let d = len + margin; d > 0; d -= step) if (!free(at(d))) { blockedAt = d; break; }
  if (blockedAt < 0) return p;
  // back from there to the first free point, then the margin
  let d = blockedAt;
  while (d > 0 && !free(at(d))) d -= step;
  return at(Math.min(len, Math.max(0, d - margin)));
}

/** Is every point on the segment free? (Used to stop a moving camera sliding through a wall.) */
export function segmentFree(a: Vec, b: Vec, free: (p: Vec) => boolean, step = 0.1): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(1, Math.ceil(len / step));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!free({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })) return false;
  }
  return true;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Camera smoothing rate (per second): the same feel as before (about 0.15 s to settle). */
const RATE = 6.9;
/** The camera moves back out (after being pulled in by a wall) at most this fast, so it never flutters in and out. */
const OUT_SPEED = 3;

/** While the camera is turning, the angles ahead of it (in the direction it turns) that are probed for walls about to swing
 * in behind (radians), and how much the allowed distance may grow per radian away from a probe that hit (metres per radian).
 * Standing still or walking straight, nothing is probed: the camera is exactly where the spring arm puts it. */
const PROBES = [0.15, 0.3, 0.45, 0.6];
const PROBE_SLOPE = 2.5;
/** A camera pulled in closer than this (metres) while its target has room is "squeezed". */
const SQUEEZED = 0.6;
/** Turning slower than this (radians per second) counts as not turning. */
const TURNING = 0.3;

interface Params { back: number; up: number; swing: number; d: number; side: number; lookY: number; open: boolean }
/** What the camera wants this frame, as distance, height, swing and shoulder offset (before smoothing). */
function targetParams(pose: Pose, mode: Exclude<CameraMode, 'first'>, room: Room | null, lastSwing: number, pitch: number): Params {
  const open = roofHidden(mode, room);
  // approaching a door, the distance and height ease from the outdoor to the indoor values, so crossing it changes nothing
  const near = mode === 'close' && !room ? doorApproach(pose.x, pose.z) : { inward: room ? 1 : 0, centred: 0 };
  const t = room ? 1 : near.inward;
  const centred = mode === 'close' ? (room ? doorApproach(pose.x, pose.z).centred : near.centred) : 0;
  const back = lerp(DIST[mode].out[0], DIST[mode].in[0], mode === 'close' ? t : room ? 1 : 0);
  const up = lerp(DIST[mode].out[1], DIST[mode].in[1], mode === 'close' ? t : room ? 1 : 0);
  const sight = (p: Vec) => cameraFree(p.x, p.y, p.z, room, open, true);
  // a wall right behind: swing round to the side where there is room (keeping the angle it is on while that still works).
  // Tested along the camera arm as it really runs, rising from the eyes to the camera height (a low doorway is passable).
  const along = (x: number, z: number) => sight({ x, y: EYE + (up - EYE) * Math.min(1, Math.hypot(x - pose.x, z - pose.z) / back), z });
  let place = open ? { swing: 0, d: back } : cameraPlace(pose.x, pose.z, pose.heading, back, along, undefined, lastSwing);
  if (!open && place.d < back * 0.6) {
    // wedged by a door post: also try straight out or in along the doorway's centre line, which is always open
    for (const a of doorAxes(pose.x, pose.z, back)) {
      const swing = wrap(Math.atan2(-(a.x - pose.x), -(a.z - pose.z)) - pose.heading);
      const d = cameraBack(pose.x, pose.z, pose.heading + swing, back, along);
      if (d > place.d + 0.3) place = { swing, d };
    }
  }
  // over the right shoulder, except when swung round or going through a doorway (then straight through the opening)
  const side = mode === 'close' && place.swing === 0 ? SHOULDER * (1 - centred) : 0;
  const lookY = mode === 'overhead' ? (room ? 0.6 : 1.45) : lerp(1.5, 1.25, mode === 'close' ? t : 0) + Math.sin(pitch) * 1.5;
  return { back, up, swing: place.swing, d: place.d, side, lookY, open };
}

/** Camera and look point from the (smoothed) parameters, kept out of geometry by the spring arm from the head. */
function place(pose: Pose, mode: CameraMode, room: Room | null, yaw: number, d: number, up: number, side: number, lookY: number, open: boolean, turn = 0) {
  const head: Vec = { x: pose.x, y: EYE, z: pose.z };
  const free = (p: Vec) => cameraFree(p.x, p.y, p.z, room, open);
  const sight = (p: Vec) => cameraFree(p.x, p.y, p.z, room, open, true);
  // right of a heading h is (-cos h, sin h): +x is to the left when facing +z
  const rx = -Math.cos(yaw) * side, rz = Math.sin(yaw) * side;
  const want: Vec = { x: pose.x - Math.sin(yaw) * d + rx, y: up, z: pose.z - Math.cos(yaw) * d + rz };
  let pos = want;
  if (!open) {
    // turning: look a little ahead of the swing. If a wall is about to swing in behind (beside a doorway or a corner), start
    // coming in before it arrives, so the distance changes gradually with the angle instead of all at once at its edge
    const len = Math.hypot(want.x - head.x, want.y - head.y, want.z - head.z);
    let allowed = len;
    for (const p of turn ? PROBES : []) {
      const da = p * turn, a = yaw + da, w = { x: pose.x - Math.sin(a) * d + rx, y: up, z: pose.z - Math.cos(a) * d + rz };
      const r = clearOf(head, springArm(head, w, sight, 0.1), free, 0.1);
      allowed = Math.min(allowed, Math.hypot(r.x - head.x, r.y - head.y, r.z - head.z) + PROBE_SLOPE * Math.abs(da));
    }
    const k = len > 1e-6 ? Math.min(1, allowed / len) : 1;
    const short = { x: head.x + (want.x - head.x) * k, y: head.y + (want.y - head.y) * k, z: head.z + (want.z - head.z) * k };
    // the arm stops at walls and big furniture; the camera's own place is then kept out of small hanging things too
    pos = clearOf(head, springArm(head, short, sight), free);
  }
  const ahead = mode === 'overhead' ? 0.8 : 1.6, sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
  const look: Vec = { x: pose.x + sin * ahead + rx, y: lookY, z: pose.z + cos * ahead + rz };
  const reach = Math.hypot(want.x - head.x, want.y - head.y, want.z - head.z);
  return { pos, look, frac: reach > 1e-6 ? Math.hypot(pos.x - head.x, pos.y - head.y, pos.z - head.z) / reach : 1 };
}

/** Where the camera wants to be this frame, before smoothing. `pitch` (radians, up positive) is used in first person. */
export function cameraTarget(pose: Pose, mode: CameraMode, room: Room | null, lastSwing: number, pitch = 0): { pos: Vec; look: Vec; swing: number } {
  const sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
  const head: Vec = { x: pose.x, y: EYE, z: pose.z };
  if (mode === 'first') {
    const ahead = { x: pose.x + sin * 0.12, y: EYE, z: pose.z + cos * 0.12 };
    const pos = cameraFree(ahead.x, ahead.y, ahead.z, room) ? ahead : head; // in a doorway or a tight gap: at the eyes
    const c = Math.cos(pitch);
    return { pos, look: { x: pos.x + sin * c, y: pos.y + Math.sin(pitch), z: pos.z + cos * c }, swing: 0 };
  }
  const t = targetParams(pose, mode, room, lastSwing, pitch);
  const p = place(pose, mode, room, pose.heading + t.swing, t.d, t.up, t.side, t.lookY, t.open);
  return { pos: p.pos, look: p.look, swing: t.swing };
}

/**
 * One frame. The camera is described by its yaw, distance, height and shoulder offset; each eases towards its target, so
 * the camera swings round the visitor instead of cutting across a room, and crossing a door or turning by a wall moves it
 * smoothly. It comes in at once when something is in the way (the spring arm from the head, checked every frame, so it is
 * never inside a wall, roof or ceiling) and moves back out gently. It snaps only on a change of view (and, in the overhead
 * view, of room, where the roof is hidden or shown).
 */
export function stepCamera(state: CameraState, pose: Pose, mode: CameraMode, dt: number, pitch = 0): { state: CameraState; frame: CameraFrame } {
  const room = roomAt(pose.x, pose.z);
  const head: Vec = { x: pose.x, y: EYE, z: pose.z };
  if (mode === 'first') {
    const t = cameraTarget(pose, mode, room, 0, pitch);
    return { state: { pos: t.pos, swing: 0, room, mode }, frame: { pos: t.pos, look: t.look, hideRoof: false, hideAvatar: true, room } };
  }
  const t = targetParams(pose, mode, room, state.swing, pitch);
  const targetYaw = pose.heading + t.swing;
  const snap = mode !== state.mode || state.yaw === undefined || (mode === 'overhead' && room !== state.room);
  const k = 1 - Math.exp(-RATE * dt);
  let yaw = targetYaw, d = t.d, up = t.up, side = t.side, lookY = t.lookY;
  if (!snap) {
    yaw = state.yaw! + wrap(targetYaw - state.yaw!) * k;
    d = t.d < state.dist! ? t.d : Math.min(t.d, state.dist! + Math.min(OUT_SPEED * dt, (t.d - state.dist!) * Math.max(k, 0.05)));
    up = lerp(state.up!, t.up, k);
    side = lerp(state.side!, t.side, k);
    lookY = lerp(state.lookY!, t.lookY, k);
  }
  // the visitor turning: look ahead on the side the camera is swinging towards
  const spin = state.heading === undefined || snap ? 0 : wrap(pose.heading - state.heading) / Math.max(dt, 1e-3);
  const turning = Math.abs(spin) > TURNING ? Math.sign(spin) : 0;
  let p = place(pose, mode, room, yaw, d, up, side, lookY, t.open, turning);
  const near = (q: Vec) => Math.hypot(q.x - pose.x, q.z - pose.z);
  if (!snap && !t.open && near(p.pos) < SQUEEZED && t.d > 2 * SQUEEZED) {
    // the camera, still swinging round, is pressed against something right beside the visitor (a door post), while where
    // it is going is open: go there at once rather than sweep through the post into the head
    // (without the look-ahead: the post it would see is the one being skipped)
    yaw = targetYaw;
    p = place(pose, mode, room, yaw, d, up, side, lookY, t.open, 0);
  }
  // pulled in by something in the way: remember it, so the way back out is eased too
  if (p.frac < 1) d *= p.frac;
  return {
    state: { pos: p.pos, swing: t.swing, room, mode, yaw, dist: d, up, side, lookY, heading: pose.heading },
    // squeezed close to the head (no room behind): hide the avatar so the view is not filled with its back or from inside it
    frame: { pos: p.pos, look: p.look, hideRoof: t.open, hideAvatar: Math.hypot(p.pos.x - head.x, p.pos.z - head.z) < HIDE_WITHIN, room },
  };
}
