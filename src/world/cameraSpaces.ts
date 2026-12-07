import { BOXES, type Box } from '../physics/collision';
import { HANGING_SIGNS, HANGING_SIGN_BOTTOM, MT, MT_OUTER, MT_WALLS, insideMountainTable, toWorld } from './config/mountainTable';
import { cafeCameraSolid, GALLERY_CLEAR_Y, IC, IC_CAMERA_SOLIDS, IC_DOOR_LEAF_SOLIDS, IC_OUTER, insideCafe, underCafeGallery } from './config/internationalCafe';

/**
 * Where the camera may be, for the whole town (pure data and functions; used by the player's camera rig).
 *
 * **One registry for every venue (stabilisation B1, 6 Dec 2026).** The rooms, doors and interior solids the camera uses come
 * from `setCameraRooms` (the V04 town fills it from the venue adapters, `src/world/town/venues.tsx` → `cameraRoom`); the
 * original town keeps the built-in Mountain Table and International café rooms below (`ROOMS`, the default). A room's data
 * (box, doors, solids) is in its own frame: `toLocal` maps a world point into it and `toWorld` back (absent: the frame is
 * the world). So a venue describes its room once, where it was built, and the town carries it to its spot.
 *
 * - A **room** is the inside of a building that visitors walk into. While the player is in a room, the camera stays inside it:
 *   within its walls and under its ceiling, so the view is a real one (ceiling, lanterns, windows) and never from inside a wall.
 * - A **solid** is anything the camera must never be inside when the player is outdoors: every building's walls and roof.
 *
 * Buildings without their own entry here are taken from the collision boxes, as solids up to 9 m (above any roof in town).
 */
export interface Solid extends Box { y0: number; y1: number }
const GROUND_Y = 0.25;
export interface Room extends Box {
  /** venue room id ('mountainTable', 'internationalCafe', 'fortune:tarot_room', ...) */
  id: string;
  /** lowest thing overhead, in metres above the floor */
  ceiling: number;
  /** world -> the frame the box, doors and solids are in (absent: world) */
  toLocal?: (x: number, z: number) => { x: number; z: number };
  toWorld?: (x: number, z: number) => { x: number; z: number };
  /** exact inside test in the room's frame (absent: the box) */
  inside?: (x: number, z: number) => boolean;
  /** what hangs low or stands tall inside (room frame) */
  solids?: Solid[];
  /** close view indoors: camera distance behind and height (absent: 2.5 m, 1.95 m) */
  distance?: number; height?: number;
  /** the overhead view may hide this room's roof and ceiling (the venue draws its own cutaway) */
  cutaway?: boolean;
  /** inside, the town's camera solids count too (venues whose collision boxes carry real heights, e.g. the Kashmiri hall) */
  townSolids?: boolean;
}

const inset = (b: Box, m: number): Box => ({ minX: b.minX + m, maxX: b.maxX - m, minZ: b.minZ + m, maxZ: b.maxZ - m });
const grow = (b: Box, m: number): Box => inset(b, -m);

/** Rooms, with the lowest thing overhead (beams, not the boards above them). */
export const ROOMS: Room[] = [
  { id: 'mountainTable', ...inset(MT_OUTER, MT.wall), ceiling: MT.wallHeight - 0.26, inside: insideMountainTable, cutaway: true },
  { id: 'internationalCafe', ...inset(IC_OUTER, IC.wall), ceiling: 2.7, inside: insideCafe, cutaway: true },
];

const RIDGE = MT.wallHeight + (MT.outer.d / 2) * Math.tan((32 * Math.PI) / 180);
/** The Mountain Table from outside: walls, roof (with its overhang and snow) and the porch roof. */
const MT_SOLIDS: Solid[] = [
  { ...grow(MT_OUTER, 0.65), y0: MT.wallHeight - 0.2, y1: RIDGE + 0.5 }, // roof and eaves
  { ...MT_OUTER, y0: 0, y1: RIDGE + 0.5 },                               // the building itself
  { minX: MT_OUTER.minX - MT.porch.depth - 0.45, maxX: MT_OUTER.minX, minZ: MT.centre.z + MT.porch.zSpan[0] - 0.35, maxZ: MT.centre.z + MT.porch.zSpan[1] + 0.35, y0: 2.45, y1: 3.7 }, // porch roof
];

export const SOLIDS: Solid[] = [
  ...BOXES.filter((b) => !MT_WALLS.includes(b)).map((b) => ({ ...b, y0: 0, y1: 9 })),
  ...MT_SOLIDS,
  ...IC_DOOR_LEAF_SOLIDS.map((s) => ({ ...s })), // the International café's open door leaves
];

/**
 * Inside a room: what hangs low or stands tall enough to be in the camera's way (it rides at about 1.6–1.9 m).
 * Tables and chairs are lower than the line from the head to the camera, so they never block it.
 * The Mountain Table: the five hanging lamps (heights as built in buildings/mountainTable) and the dresser,
 * game shelves and chimney breast. A unit test checks every built lamp is covered.
 */
const tableAt = (id: string) => { const t = MT.tables.find((x) => x.id === id)!; return toWorld(t.x, t.z); };
const hanging = (p: { x: number; z: number }, r: number, bottom: number): Solid =>
  ({ minX: p.x - r, maxX: p.x + r, minZ: p.z - r, maxZ: p.z + r, y0: bottom - 0.05, y1: 9 });
const tall = (id: string, top: number): Solid => {
  const f = MT.fixed.find((x) => x.id === id)!, p = toWorld(f.x, f.z);
  return { minX: p.x - f.w / 2, maxX: p.x + f.w / 2, minZ: p.z - f.d / 2, maxZ: p.z + f.d / 2, y0: 0, y1: top };
};
const WH = MT.wallHeight;
export const ROOM_SOLIDS: Record<string, Solid[]> = {
  mountainTable: [
    hanging(tableAt('A'), 0.2, WH - 0.95),           // brass lantern over the communal table
    hanging(tableAt('B'), 0.2, WH - 1.05),           // brass lantern over the traveller's table
    hanging(tableAt('D'), 0.28, WH - 0.85 - 0.26),   // fabric drum over the booth
    hanging(tableAt('E'), 0.28, WH - 0.95 - 0.26),   // fabric drum over the little table
    hanging(toWorld(MT.fixed.find((f) => f.id === 'chai_counter')!.x, 1.0), 0.24, WH - 0.8 - 0.22), // copper dome over the counter
    ...HANGING_SIGNS.map((s) => hanging(toWorld(s.x, s.z), 0.34, HANGING_SIGN_BOTTOM)), // the signature games' name boards
    tall('kettle_shelf', 2.0), tall('game_shelves', 1.9), tall('fireplace', 9),
  ],
  internationalCafe: IC_CAMERA_SOLIDS, // pendants, stove and flue, bookshelves, piano, shelves, cup wall, counter (that café's data)
};

/**
 * Every doorway a visitor walks through, for the whole town (built from each venue's own data, so a new venue only adds
 * its doors here). `normal` is the axis across the wall, `outer` the outside face of the wall, `inward` the direction
 * into the room (+1 or -1), `span` the opening along the wall, `top` its height.
 */
export interface Door { room: string; name: string; normal: 'x' | 'z'; outer: number; inward: 1 | -1; wall: number; span: [number, number]; top: number }
const icDoor = (name: 'main' | 'rear' | 'balcony'): Door => {
  const d = IC.doors[name], o = IC_OUTER, t = IC.wall;
  if (d.wall === 'east') { const a = icWorld(0, d.span[0]).z, b = icWorld(0, d.span[1]).z; return { room: 'internationalCafe', name, normal: 'x', outer: o.maxX, inward: -1, wall: t, span: [a, b], top: d.height }; }
  const a = icWorld(d.span[0], 0).x, b = icWorld(d.span[1], 0).x;
  return d.wall === 'south'
    ? { room: 'internationalCafe', name, normal: 'z', outer: o.maxZ, inward: -1, wall: t, span: [a, b], top: d.height }
    : { room: 'internationalCafe', name, normal: 'z', outer: o.minZ, inward: 1, wall: t, span: [a, b], top: d.height };
};
export const DOORS: Door[] = [
  { room: 'mountainTable', name: 'front', normal: 'x', outer: MT_OUTER.minX, inward: 1, wall: MT.wall,
    span: [MT_OUTER.minZ + MT.wall + MT.entrance.z[0], MT_OUTER.minZ + MT.wall + MT.entrance.z[1]], top: MT.entrance.height },
  icDoor('main'), icDoor('rear'), icDoor('balcony'),
];

ROOMS[0].solids = ROOM_SOLIDS.mountainTable;
ROOMS[1].solids = ROOM_SOLIDS.internationalCafe;

/** The camera keeps this far from the door jambs, so a jamb never fills the side of the view. */
const JAMB_MARGIN = 0.2;
const openingOf = (d: Door): Solid => {
  const n0 = d.outer - d.inward * 0.6, n1 = d.outer + d.inward * (d.wall + 0.35);
  const [lo, hi] = [Math.min(n0, n1), Math.max(n0, n1)], [a, b] = [d.span[0] + JAMB_MARGIN, d.span[1] - JAMB_MARGIN];
  return d.normal === 'x' ? { minX: lo, maxX: hi, minZ: a, maxZ: b, y0: GROUND_Y, y1: d.top - 0.15 } : { minX: a, maxX: b, minZ: lo, maxZ: hi, y0: GROUND_Y, y1: d.top - 0.15 };
};

/** The registry: the rooms in use and their doors (each door in its room's frame). */
interface Space { rooms: Room[]; doors: { d: Door; r: Room; o: Solid }[] }
const spaceOf = (rooms: Room[], doors: Door[]): Space =>
  ({ rooms, doors: doors.flatMap((d) => { const r = rooms.find((x) => x.id === d.room); return r ? [{ d, r, o: openingOf(d) }] : []; }) });
const DEFAULT_SPACE = spaceOf(ROOMS, DOORS);
let space = DEFAULT_SPACE;
/**
 * The camera's rooms and doors for the town shown (null: the original town's built-in ones). Called by the V04 town with the
 * rooms its venue adapters bring (src/world/town/venues.tsx); a venue added there needs nothing else for the camera.
 */
export function setCameraRooms(next: { rooms: Room[]; doors: Door[] } | null): void { space = next ? spaceOf(next.rooms, next.doors) : DEFAULT_SPACE; }
export const cameraRooms = (): readonly Room[] => space.rooms;
export const cameraDoors = (): readonly Door[] => space.doors.map((e) => e.d);
/** Doorways as open space through the walls (from 0.6 m outside to 0.35 m inside), for the camera (built-in rooms). */
export const OPENINGS: Solid[] = DOORS.map(openingOf);
const local = (r: Room, x: number, z: number) => (r.toLocal ? r.toLocal(x, z) : { x, z });
const world = (r: Room, x: number, z: number) => (r.toWorld ? r.toWorld(x, z) : { x, z });
const inOpening = (x: number, y: number, z: number) => space.doors.some(({ r, o }) => {
  const l = local(r, x, z);
  return l.x > o.minX && l.x < o.maxX && l.z > o.minZ && l.z < o.maxZ && y < o.y1;
});

const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** How far the camera's approach to a door reaches outside (metres), and how far either side of the opening it fades out. */
export const DOOR_APPROACH = 2.5, DOOR_SIDE_FADE = 1.0;
/**
 * Where the visitor is relative to the doors (pure). `inward`: 0 out in the open, rising smoothly to 1 at the doorway (the
 * camera eases from its outdoor to its indoor distance and height on the way, so there is nothing left to jump when the
 * room changes). `centred`: 1 in and just around a doorway, where the camera drops its over-the-shoulder offset and looks
 * straight through the opening.
 */
export function doorApproach(x: number, z: number): { inward: number; centred: number; room: Room | null } {
  let inward = 0, centred = 0, room: Room | null = null;
  for (const { d, r } of space.doors) {
    const l = local(r, x, z);
    const across = d.normal === 'x' ? l.x : l.z, along = d.normal === 'x' ? l.z : l.x;
    const s = (across - d.outer) * d.inward; // below 0 outside, 0..wall in the doorway, above that inside
    const off = Math.max(0, d.span[0] - along, along - d.span[1]);
    const side = smooth(1 - off / DOOR_SIDE_FADE);
    if (side <= 0) continue;
    const w = side * (s >= 0 ? 1 : smooth(1 + s / DOOR_APPROACH));
    if (w > inward) { inward = w; room = r; }
    centred = Math.max(centred, side * smooth(1 - Math.abs(s - d.wall / 2) / 1.5));
  }
  return { inward, centred, room };
}
/**
 * Standing in or right beside a doorway: points `reach` metres out and in along the middle of the opening (the camera can
 * look through the doorway from there even when a door post is right behind the visitor).
 */
export function doorAxes(x: number, z: number, reach: number): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (const { d, r } of space.doors) {
    const l = local(r, x, z);
    const across = d.normal === 'x' ? l.x : l.z, along = d.normal === 'x' ? l.z : l.x;
    const s = (across - d.outer) * d.inward;
    if (s < -1.2 || s > d.wall + 1.2 || along < d.span[0] - 0.6 || along > d.span[1] + 0.6) continue;
    const mid = (d.span[0] + d.span[1]) / 2;
    for (const k of [-reach, d.wall + reach]) {
      const c = d.outer + d.inward * k;
      out.push(d.normal === 'x' ? world(r, c, mid) : world(r, mid, c));
    }
  }
  return out;
}
function icWorld(u: number, v: number) { return { x: IC_OUTER.minX + IC.wall + u, z: IC_OUTER.minZ + IC.wall + v }; }

export function roomAt(x: number, z: number): Room | null {
  for (const r of space.rooms) {
    const l = local(r, x, z);
    if (r.inside ? r.inside(l.x, l.z) : l.x > r.minX && l.x < r.maxX && l.z > r.minZ && l.z < r.maxZ) return r;
  }
  return null;
}

/**
 * Small hanging things (lamps, name boards, a stove flue): the line from the head to the camera may pass them (a lamp seen
 * between you and the camera is just a lamp in the view), but the camera itself is never inside one. `sight` = test for that
 * line, ignoring them. Big things (walls, shelves, the chimney breast) block both.
 */
export const isSmall = (s: Solid) => s.maxX - s.minX < 0.75 && s.maxZ - s.minZ < 0.75 && s.y0 > 1.0;
const OBJECT_MARGIN = 0.12, ROOM_MARGIN = 0.22, CEILING_MARGIN = 0.15, SOLID_MARGIN = 0.3, GROUND = GROUND_Y;

/**
 * May the camera be at (x, y, z)? Inside a room: within its walls and under its ceiling. Outside: clear of every solid
 * (and, for the International café, of everything its own rules keep the camera away from). `open` = the room's roof and
 * ceiling are hidden (the overhead view), so the camera may rise above the room.
 */
/**
 * V04 hook (?town=new): the new town's buildings stand at the approved layout's spots, not the original town's, so their
 * camera solids come from the town's own collision world. Null (the default) keeps the original SOLIDS: no change otherwise.
 */
export const townCamera: { solid: ((x: number, y: number, z: number, sight?: boolean) => boolean) | null } = { solid: null };

export function cameraFree(x: number, y: number, z: number, room: Room | null, open = false, sight = false): boolean {
  if (y < GROUND) return false;
  // a doorway is open space for the camera (it stays clear of the jambs)
  if (inOpening(x, y, z)) return true;
  if (room) {
    const { x: lx, z: lz } = local(room, x, z);
    const inside = lx > room.minX + ROOM_MARGIN && lx < room.maxX - ROOM_MARGIN && lz > room.minZ + ROOM_MARGIN && lz < room.maxZ - ROOM_MARGIN;
    if (open) return true; // overhead: the walls in the way drop to a stub and the roof is hidden
    // just through a door, the camera may still be outside behind the visitor: it can only get there through the
    // opening (the spring arm walks out from the head), so this never puts it inside a wall
    const roomBox = lx > room.minX - 0.05 && lx < room.maxX + 0.05 && lz > room.minZ - 0.05 && lz < room.maxZ + 0.05;
    if (!inside) return !roomBox && cameraFree(x, y, z, null, false, sight);
    if (y >= room.ceiling - CEILING_MARGIN) return false;
    if (room.townSolids && townCamera.solid?.(x, y, z, sight)) return false;
    for (const s of room.solids ?? []) {
      if (sight && isSmall(s)) continue;
      if (lx > s.minX - OBJECT_MARGIN && lx < s.maxX + OBJECT_MARGIN && lz > s.minZ - OBJECT_MARGIN && lz < s.maxZ + OBJECT_MARGIN && y > s.y0 - OBJECT_MARGIN && y < s.y1) return false;
    }
    return true;
  }
  // just out of a door, the camera may still be inside behind the visitor (reached only through the opening, as above)
  for (const r of space.rooms) {
    const l = local(r, x, z);
    if (l.x > r.minX - 0.05 && l.x < r.maxX + 0.05 && l.z > r.minZ - 0.05 && l.z < r.maxZ + 0.05) return cameraFree(x, y, z, r, false, sight);
  }
  if (cafeCameraSolid(x, z, false) && y < 9) return false;
  if (underCafeGallery(x, z) && y > GALLERY_CLEAR_Y) return false; // the International café's front gallery
  if (townCamera.solid) return !townCamera.solid(x, y, z, sight);
  for (const s of SOLIDS) {
    if (x > s.minX - SOLID_MARGIN && x < s.maxX + SOLID_MARGIN && z > s.minZ - SOLID_MARGIN && z < s.maxZ + SOLID_MARGIN && y > s.y0 - 0.1 && y < s.y1 + SOLID_MARGIN) return false;
  }
  return true;
}
