/**
 * Colliders and camera rooms of the new town (V04), from the live building list (pure functions).
 *
 * - Every building blocks its footprint (an oriented box at its own angle), plus a small margin.
 * - A venue whose own module is present brings its own colliders (walls with door gaps, furniture, its rules), carried to
 *   the venue's layout spot by venueDelta; without it, the greybox footprint blocks.
 * - Rooms: the inside of a walk-in venue; while the player is in one, the camera stays under its ceiling and inside its walls.
 */
import type { Box, Circle, CollisionWorld, OrientedBox } from '../../physics/collision';
import { DEG, venueDelta, type Pose, type TownBuilding } from './layout';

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
}

export interface Room { box: OrientedBox; ceiling: number; venue: string }

export function footprintBox(b: Pick<TownBuilding, 'x' | 'z' | 'rotationY' | 'footprint'>, margin = MARGIN): OrientedBox {
  return { x: b.x, z: b.z, hw: b.footprint.w / 2 + margin, hd: b.footprint.d / 2 + margin, rot: b.rotationY * DEG };
}

const aabbToObb = (b: Box, rounded = false): OrientedBox =>
  ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, hw: (b.maxX - b.minX) / 2, hd: (b.maxZ - b.minZ) / 2, rot: 0, rounded });

/** A venue's colliders carried from where it was built to its spot in the town. */
export function placeVenue(v: VenueColliders, spot: Pose, venue: string): { boxes: OrientedBox[]; circles: Circle[]; extra: CollisionWorld['extra']; rooms: Room[] } {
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
  return { boxes, circles, extra, rooms };
}

/** The whole town's collision world and camera rooms. */
export function buildTownCollision(buildings: TownBuilding[], venues: Record<string, VenueColliders | undefined>, circles: Circle[]): { world: CollisionWorld; rooms: Room[] } {
  const world: CollisionWorld = { bounds: NEW_TOWN_BOUNDS, boxes: [], circles: [...circles], extra: [] };
  const rooms: Room[] = [];
  for (const b of buildings) {
    const v = b.venue ? venues[b.venue] : undefined;
    if (!v) { world.boxes.push(footprintBox(b)); continue; }
    const placed = placeVenue(v, { x: b.x, z: b.z, rotationY: b.rotationY }, b.venue!);
    world.boxes.push(...placed.boxes);
    world.circles.push(...placed.circles);
    world.extra.push(...placed.extra);
    rooms.push(...placed.rooms);
  }
  return { world, rooms };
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
