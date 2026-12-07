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
export interface CameraState { pos: Vec; swing: number; room: Room | null; mode: CameraMode; yaw?: number; dist?: number; up?: number; side?: number; lookY?: number; heading?: number; y?: number; hold?: number }
export interface CameraFrame { pos: Vec; look: Vec; hideRoof: boolean; hideAvatar: boolean; room: Room | null }

/** The roof and ceiling are hidden only in the overhead view, and only indoors. */
export const roofHidden = (mode: CameraMode, room: Room | null) => mode === 'overhead' && !!room?.cutaway;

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
/**
 * Distance hysteresis (stabilisation B2, 6 Dec 2026). The camera comes in at once when something is in the way; it goes
 * back out only once the way has been clear by more than OUT_MARGIN for OUT_HOLD seconds, then at most OUT_SPEED m/s.
 * One collision query (the spring arm at the camera's own angle and height) decides both how far the camera may be and
 * where it is placed, so two different tests can no longer disagree from frame to frame (the café "shiver").
 */
const OUT_MARGIN = 0.03, OUT_HOLD = 0.25, OUT_SPEED = 1.5, OUT_RATE = 3;
/** Height: the camera is lowered (towards eye height) rather than pulled in when a lintel, porch roof or ceiling is in the
 * way, and rises or sinks at most this fast (m/s), so going under a lintel never drops the view in one frame. */
const Y_SPEED = 1.2;
/** A camera pulled in closer than this (metres) while its target has room is "squeezed": it swings round faster. */
const SQUEEZED = 0.6;
/** While the visitor turns, the angles ahead of the camera (in the direction it swings) that are probed for walls about
 * to swing in behind (radians), and how much the allowed distance may grow per radian away from a probe that hit (m/rad):
 * the camera starts coming in before a wall arrives, so the distance changes with the angle instead of all at once. The
 * probes feed the same distance as the arm (one decision), so they cannot fight it. */
const PROBES = [0.15, 0.3, 0.45, 0.6];
const PROBE_SLOPE = 2.5;
const TURNING = 0.3;

interface Params { back: number; up: number; swing: number; side: number; lookY: number; open: boolean }
/** What the camera wants this frame, as distance, height, swing and shoulder offset (before smoothing). */
function targetParams(pose: Pose, mode: Exclude<CameraMode, 'first'>, room: Room | null, lastSwing: number, pitch: number): Params {
  const open = roofHidden(mode, room);
  // approaching a door, the distance and height ease from the outdoor to the indoor values, so crossing it changes nothing
  const door = doorApproach(pose.x, pose.z);
  const near = mode === 'close' && !room ? door : { inward: room ? 1 : 0, centred: 0, room };
  const inside = room ?? door.room; // the room the indoor values come from (its own camera distance and height)
  const t = room ? 1 : near.inward;
  const centred = mode === 'close' ? door.centred : 0;
  const inVals: [number, number] = mode === 'close' ? [inside?.distance ?? DIST.close.in[0], inside?.height ?? DIST.close.in[1]] : DIST[mode].in;
  const k = mode === 'close' ? t : room ? 1 : 0;
  const back = lerp(DIST[mode].out[0], inVals[0], k);
  const up = lerp(DIST[mode].out[1], inVals[1], k);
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
  return { back, up, swing: place.swing, side, lookY, open };
}

/**
 * The spring arm at one angle, distance and height: how much of the arm is free (0..1) and where the camera would be.
 * The arm stops at walls and big furniture; the camera's own place is then kept out of small hanging things too.
 */
function reach(pose: Pose, room: Room | null, open: boolean, yaw: number, d: number, y: number, side: number): { pos: Vec; frac: number } {
  const head: Vec = { x: pose.x, y: EYE, z: pose.z };
  // right of a heading h is (-cos h, sin h): +x is to the left when facing +z
  const rx = -Math.cos(yaw) * side, rz = Math.sin(yaw) * side;
  const want: Vec = { x: pose.x - Math.sin(yaw) * d + rx, y, z: pose.z - Math.cos(yaw) * d + rz };
  if (open) return { pos: want, frac: 1 };
  const free = (p: Vec) => cameraFree(p.x, p.y, p.z, room, open);
  const sight = (p: Vec) => cameraFree(p.x, p.y, p.z, room, open, true);
  const pos = clearOf(head, springArm(head, want, sight), free);
  const full = Math.hypot(want.x - head.x, want.y - head.y, want.z - head.z);
  return { pos, frac: full > 1e-6 ? Math.hypot(pos.x - head.x, pos.y - head.y, pos.z - head.z) / full : 1 };
}

/** The height to aim for: the wanted one if the arm is mostly free there, else lower (towards the eyes) where it is freer. */
function bestHeight(pose: Pose, room: Room | null, open: boolean, yaw: number, d: number, up: number, side: number): number {
  if (open || up <= EYE + 0.1) return up;
  let best = up, bestLen = -1;
  for (const y of [up, Math.max(EYE + 0.1, up - 0.25), EYE + 0.05]) {
    const f = reach(pose, room, open, yaw, d, y, side).frac;
    if (f >= 0.85) return y;
    if (f * d > bestLen + 0.05) { best = y; bestLen = f * d; }
  }
  return best;
}

function look(pose: Pose, mode: CameraMode, yaw: number, side: number, lookY: number): Vec {
  const ahead = mode === 'overhead' ? 0.8 : 1.6, sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
  return { x: pose.x + sin * ahead - Math.cos(yaw) * side, y: lookY, z: pose.z + cos * ahead + Math.sin(yaw) * side };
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
  const yaw = pose.heading + t.swing;
  const y = bestHeight(pose, room, t.open, yaw, t.back, t.up, t.side);
  return { pos: reach(pose, room, t.open, yaw, t.back, y, t.side).pos, look: look(pose, mode, yaw, t.side, t.lookY), swing: t.swing };
}

/**
 * One frame. The camera is described by its yaw, distance, height and shoulder offset; each eases towards its target, so
 * the camera swings round the visitor instead of cutting across a room, and crossing a door or turning by a wall moves it
 * smoothly. It comes in at once when something is in the way (the spring arm from the head, checked every frame, so it is
 * never inside a wall, roof or ceiling) and goes back out only once the way has stayed clear (hysteresis), at a limited
 * speed. Everything is scaled by dt, so the feel is the same at 20 and 60 fps. It snaps only on a change of view (and, in
 * the overhead view, of room, where the roof is hidden or shown).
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
  let yaw = targetYaw, up = t.up, side = t.side, lookY = t.lookY, y = t.up, dist = t.back, hold = 0;
  if (!snap) {
    // pressed close to the visitor while swinging round (a door post): swing faster, never in one jump
    const squeezed = (state.dist ?? t.back) < SQUEEZED && t.back > 2 * SQUEEZED;
    yaw = state.yaw! + wrap(targetYaw - state.yaw!) * (squeezed ? 1 - Math.exp(-RATE * 3 * dt) : k);
    up = lerp(state.up!, t.up, k);
    side = lerp(state.side!, t.side, k);
    lookY = lerp(state.lookY!, t.lookY, k);
  }
  // the height first (lower rather than pull in under a lintel), rate-limited
  const yWant = bestHeight(pose, room, t.open, yaw, t.back, up, side);
  y = snap || state.y === undefined ? yWant : state.y + Math.max(-Y_SPEED * dt, Math.min(Y_SPEED * dt, (yWant - state.y) * k));
  // then the distance: one spring-arm query at the camera's own angle and height
  let free = t.back * reach(pose, room, t.open, yaw, t.back, y, side).frac;
  const spin = state.heading === undefined || snap ? 0 : wrap(pose.heading - state.heading) / Math.max(dt, 1e-3);
  if (Math.abs(spin) > TURNING && !t.open) for (const a of PROBES) {
    const da = a * Math.sign(spin);
    free = Math.min(free, t.back * reach(pose, room, t.open, yaw + da, t.back, y, side).frac + PROBE_SLOPE * a);
  }
  if (!snap && state.dist !== undefined) {
    dist = state.dist;
    hold = state.hold ?? 0;
    if (free < dist) { dist = free; hold = 0; }                           // in at once
    else if (free > dist + OUT_MARGIN) {                                  // out only once it has stayed clear
      hold += dt;
      if (hold >= OUT_HOLD) dist = Math.min(free, dist + Math.min(OUT_SPEED * dt, (free - dist) * (1 - Math.exp(-OUT_RATE * dt))) + 1e-4);
    } else hold = 0;
    dist = Math.min(dist, t.back);
  } else dist = free;
  const s = side * (t.back > 1e-6 ? dist / t.back : 1);
  // the final place: the same arm, at the smoothed distance (a last guard: it can only come in from here)
  const p = reach(pose, room, t.open, yaw, dist, y, s);
  if (p.frac < 1) dist *= p.frac; // the guard pulled it in: remember, so the way back out is eased too
  return {
    state: { pos: p.pos, swing: t.swing, room, mode, yaw, dist, up, side, lookY, heading: pose.heading, y, hold },
    // squeezed close to the head (no room behind): hide the avatar so the view is not filled with its back or from inside it
    frame: { pos: p.pos, look: look(pose, mode, yaw, side, lookY), hideRoof: t.open, hideAvatar: Math.hypot(p.pos.x - head.x, p.pos.z - head.z) < HIDE_WITHIN, room },
  };
}
