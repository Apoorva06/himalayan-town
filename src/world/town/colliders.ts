/**
 * Colliders and camera rooms of the new town (V04), from the live building list (pure functions).
 *
 * - Every building blocks its footprint (an oriented box at its own angle), plus a small margin.
 * - A venue whose own module is present brings its own colliders (walls with door gaps, furniture, its rules), carried to
 *   the venue's layout spot by venueDelta; without it, the greybox footprint blocks.
 * - Rooms: the inside of a walk-in venue; while the player is in one, the camera stays under its ceiling and inside its walls.
 */
import { obbDistance, type Box, type Circle, type CollisionWorld, type OrientedBox } from '../../physics/collision';
import { DEG, venueDelta, type Pose, type TownBuilding } from './layout';
import type { Door, Room as CameraRoom } from '../cameraSpaces';

/**
 * A venue's room for the shared camera (stabilisation B1): the room, its doors and what is in the camera's way inside,
 * in the room's own frame. `room.toLocal` / `room.toWorld` map between the venue's *native* world (where it was built) and
 * that frame (absent: the same). placeVenue carries it to the venue's spot; NewTown hands every room to setCameraRooms.
 */
export interface CameraRoomSpec { room: CameraRoom; doors: Door[] }

export const NEW_TOWN_BOUNDS = { minX: -62, maxX: 62, minZ: -95, maxZ: 60 };
const MARGIN = 0.2;

/** A venue's own collision, in the coordinates it was built in (its native pose). */
export interface VenueColliders {
  native: Pose;
  boxes?: Box[];
  rounded?: Box[];
  oriented?: OrientedBox[];
  circles?: Circle[];
  /** extra rules asked with native coordinates (e.g. a stream trench, a closable gate) */
  extra?: ((x: number, z: number, r: number) => boolean)[];
  rooms?: { box: OrientedBox; ceiling: number }[];
  /** the venue's rooms for the shared camera (one camera system for the whole town; no venue camera code) */
  cameraRooms?: CameraRoomSpec[];
}

export interface Room { box: OrientedBox; ceiling: number; venue: string }

export function footprintBox(b: Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'footprint'>, margin = MARGIN): OrientedBox {
  return { x: b.x, z: b.z, hw: b.footprint.w / 2 + margin, hd: b.footprint.d / 2 + margin, rot: b.rotationY * DEG };
}

const aabbToObb = (b: Box, rounded = false): OrientedBox =>
  ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, hw: (b.maxX - b.minX) / 2, hd: (b.maxZ - b.minZ) / 2, rot: 0, rounded });

/** A venue's colliders carried from where it was built to its spot in the town. */
export function placeVenue(v: VenueColliders, spot: Pose, venue: string): { boxes: OrientedBox[]; circles: Circle[]; extra: CollisionWorld['extra']; rooms: Room[]; cameraRooms: CameraRoomSpec[] } {
  const d = venueDelta(v.native, spot);
  const yaw = d.yawDeg * DEG;
  const move = (o: OrientedBox): OrientedBox => { const c = d.apply(o.x, o.z); return { ...o, x: c.x, z: c.z, rot: o.rot + yaw }; };
  const boxes = [
    ...(v.boxes ?? []).map((b) => move(aabbToObb(b))),
    ...(v.rounded ?? []).map((b) => move(aabbToObb(b, true))),
    ...(v.oriented ?? []).map(move),
  ];
  const circles = (v.circles ?? []).map((c) => ({ ...d.apply(c.x, c.z), r: c.r }));
  const extra = (v.extra ?? []).map((f) => (x: number, z: number, r: number) => { const n = d.invert(x, z); return f(n.x, n.z, r); });
  const rooms = (v.rooms ?? []).map((r) => ({ box: move(r.box), ceiling: r.ceiling, venue }));
  // camera rooms: compose the town placement with the room's own frame (world -> native world -> room frame)
  const cameraRooms = (v.cameraRooms ?? []).map(({ room, doors }) => {
    const own = room.toLocal ?? ((x: number, z: number) => ({ x, z })), back = room.toWorld ?? ((x: number, z: number) => ({ x, z }));
    const placed: CameraRoom = { ...room, toLocal: (x, z) => { const n = d.invert(x, z); return own(n.x, n.z); }, toWorld: (x, z) => { const n = back(x, z); return d.apply(n.x, n.z); } };
    return { room: placed, doors };
  });
  return { boxes, circles, extra, rooms, cameraRooms };
}

/** The whole town's collision world and camera rooms. */
export function buildTownCollision(buildings: TownBuilding[], venues: Record<string, VenueColliders | undefined>, circles: Circle[],
  /** a building's own boxes in world coordinates (the shops kit), instead of its footprint; null = footprint */
  own: (b: TownBuilding) => OrientedBox[] | null = () => null): { world: CollisionWorld; rooms: Room[]; cameraRooms: CameraRoomSpec[] } {
  const world: CollisionWorld = { bounds: NEW_TOWN_BOUNDS, boxes: [], circles: [...circles], extra: [] };
  const rooms: Room[] = [];
  const cameraRooms: CameraRoomSpec[] = [];
  for (const b of buildings) {
    const v = b.venue ? venues[b.venue] : undefined;
    if (!v) { world.boxes.push(...(own(b) ?? [footprintBox(b)])); continue; }
    const placed = placeVenue(v, { x: b.x, z: b.z, rotationY: b.rotationY }, b.venue!);
    world.boxes.push(...placed.boxes);
    world.circles.push(...placed.circles);
    world.extra.push(...placed.extra);
    rooms.push(...placed.rooms);
    cameraRooms.push(...placed.cameraRooms);
  }
  return { world, rooms, cameraRooms };
}

/** The room the point is in (null outdoors). */
export function roomAt(rooms: Room[], x: number, z: number): Room | null {
  for (const r of rooms) {
    const c = Math.cos(r.box.rot), s = Math.sin(r.box.rot);
    const dx = x - r.box.x, dz = z - r.box.z;
    if (Math.abs(dx * c - dz * s) < r.box.hw && Math.abs(dx * s + dz * c) < r.box.hd) return r;
  }
  return null;
}

/** Tree trunks as camera solids (walkers have the circles already): the camera may look past one, never stand in it. */
export const trunkPosts = (circles: Circle[]): OrientedBox[] =>
  circles.filter((c) => c.trunk).map((c) => ({ x: c.x, z: c.z, hw: c.r * 0.7, hd: c.r * 0.7, rot: 0, rounded: true, top: 9, cameraOnly: true, post: true }));

/** The camera may not be inside any building box (below its top), nor inside a camera-only blocker (pure). */
export function townCameraSolid(boxes: OrientedBox[], x: number, y: number, z: number, margin = 0.3, sight = false): boolean {
  for (const o of boxes) {
    if (y < (o.bottom ?? 0) - 0.1 || y > (o.top ?? 9) + 0.1) continue;
    // a slender column or post (under 0.6 m across) may stand between the visitor and the camera without pulling the camera
    // in to the head (the Kashmiri hall's columns: a one-frame snap to the eyes); the camera itself still keeps clear of it
    if (sight && (o.post || (o.hw < 0.3 && o.hd < 0.3))) continue;
    if (obbDistance(o, x, z) < margin) return true;
  }
  return false;
}

