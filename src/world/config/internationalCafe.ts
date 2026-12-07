import data from './internationalCafe.json';
import type { Box, Circle } from '../../physics/collision';
import { SALON_FIXED, SALON_HANGING, SALON_SEATS, type RoomFixed, type RoomLamp, type RoomSeat } from './cafeSalonRoom';

/**
 * The International café (cafe_main): one data file (internationalCafe.json, written by tools/cafe/export_config.py from the
 * approved design) drives the 3D building, the collision and the tests. Interior coordinates (u east, v south) start at the
 * inner north-west corner; toWorld() converts them to town coordinates.
 */
export type Seat = { id: string; area: string; kind: 'chair' | 'armchair' | 'stool' | 'sofa'; x: number; z: number; facing: number };
export type Fixed = { id: string; kind: string; name: string; x: number; z: number; w: number; d: number };
export type Span = [number, number];

export const IC = data as unknown as {
  centre: { x: number; z: number }; outer: { w: number; d: number }; wall: number; interior: { w: number; d: number };
  heights: { wall: number; eave: number; ridge: number; pitchDeg: number; floor: number };
  doors: Record<'main' | 'rear' | 'balcony', { wall: 'south' | 'north' | 'east'; span: Span; height: number }>;
  glass: { bay: { span: Span; sill: number; head: number }; tall: { span: Span; sill: number; head: number }; south: Span[]; sillSouth: number; headSouth: number; west: Span[]; sillWest: number; headWest: number };
  outdoor: { boxes: { x0: number; x1: number; z0: number; z1: number }[]; circles: { x: number; z: number; r: number }[] };
  fixed: Fixed[]; seats: Seat[]; pendants: Span[]; anchors: Record<string, Span>;
  balcony: { deck: { x0: number; x1: number; z0: number; z1: number }; tables: Span[]; tableRadius: number; seats: Seat[]; lanterns: Span[] };
  host: { closable: string[]; notClosable: string[]; areas: Record<string, { label: string; gate: Span[]; sign: Span; signText: string | null }> };
  props: { cups: Span[]; cupsDeck: Span[]; books: Span[]; shawls: Span[]; shawlsDeck: Span[] };
  staff: { barista: Span; attendant: Span };
  stream: { bridge: { x0: number; x1: number; z: number; width: number; deckLevel: number } };
  path: { x: number; z: number }[]; screen: { x: number; z: number; r: number }[];
  viewCheck: { eye: number; sill: number; ledge: number; toe: number; nearEdge: number; wide: number };
};

/**
 * Which interior the café shows. The travellers' sitting room (approved for the town 5 Dec 2026) is the default; the earlier
 * interior stays as the fallback with ?cafe=classic. Collision, seats and the camera's no-go boxes follow the same choice.
 */
export const CAFE_INTERIOR: 'salon' | 'classic' =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('cafe') === 'classic' ? 'classic' : 'salon';

/** The active interior's furniture, seats and hanging lamps (room coordinates). */
export const ROOM: { fixed: RoomFixed[]; seats: RoomSeat[]; hanging: RoomLamp[] } = CAFE_INTERIOR === 'salon'
  ? { fixed: SALON_FIXED, seats: SALON_SEATS, hanging: SALON_HANGING }
  : { fixed: IC.fixed, seats: IC.seats, hanging: IC.pendants.map(([u, v]) => ({ u, v, half: 0.22, y0: 2.15 })) };

/** Outer footprint in town coordinates. */
export const IC_OUTER: Box = {
  minX: IC.centre.x - IC.outer.w / 2, maxX: IC.centre.x + IC.outer.w / 2,
  minZ: IC.centre.z - IC.outer.d / 2, maxZ: IC.centre.z + IC.outer.d / 2,
};
const T = IC.wall;
const ORIGIN = { x: IC_OUTER.minX + T, z: IC_OUTER.minZ + T };
export const toWorld = (u: number, v: number) => ({ x: ORIGIN.x + u, z: ORIGIN.z + v });

const boxAt = (cx: number, cz: number, w: number, d: number): Box => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
const fixedBox = (f: { x: number; z: number; w: number; d: number }): Box => ({ minX: ORIGIN.x + f.x, maxX: ORIGIN.x + f.x + f.w, minZ: ORIGIN.z + f.z, maxZ: ORIGIN.z + f.z + f.d });

const [mainA, mainB] = IC.doors.main.span.map((u) => ORIGIN.x + u);
const [rearA, rearB] = IC.doors.rear.span.map((u) => ORIGIN.x + u);
const [balA, balB] = IC.doors.balcony.span.map((v) => ORIGIN.z + v);
const o = IC_OUTER;

/** Walls, with the three door gaps. Plain boxes, like every other building. */
export const IC_WALLS: Box[] = [
  { minX: o.minX, maxX: mainA, minZ: o.maxZ - T, maxZ: o.maxZ }, { minX: mainB, maxX: o.maxX, minZ: o.maxZ - T, maxZ: o.maxZ },
  { minX: o.minX, maxX: rearA, minZ: o.minZ, maxZ: o.minZ + T }, { minX: rearB, maxX: o.maxX, minZ: o.minZ, maxZ: o.minZ + T },
  { minX: o.minX, maxX: o.minX + T, minZ: o.minZ, maxZ: o.maxZ },
  { minX: o.maxX - T, maxX: o.maxX, minZ: o.minZ, maxZ: balA }, { minX: o.maxX - T, maxX: o.maxX, minZ: balB, maxZ: o.maxZ },
];

export const DECK = IC.balcony.deck;
const RAIL = 0.1;
/** Balcony edges: open railings. The wall side needs none; the south-west edge has one so it can only be entered by its door. */
export const IC_RAILS: Box[] = [
  { minX: DECK.x1 - RAIL, maxX: DECK.x1, minZ: DECK.z0, maxZ: DECK.z1 },
  { minX: DECK.x0, maxX: DECK.x1, minZ: DECK.z0, maxZ: DECK.z0 + RAIL },
  { minX: DECK.x0, maxX: DECK.x1, minZ: DECK.z1 - RAIL, maxZ: DECK.z1 },
  { minX: DECK.x0, maxX: DECK.x0 + RAIL, minZ: IC_OUTER.maxZ, maxZ: DECK.z1 },
];

const BR = IC.stream.bridge;
export const BRIDGE = { x0: BR.x0, x1: BR.x1, z0: BR.z - BR.width / 2, z1: BR.z + BR.width / 2 };
/** Bridge handrails along both sides. */
export const IC_BRIDGE_RAILS: Box[] = [
  { minX: BR.x0, maxX: BR.x1, minZ: BRIDGE.z0 - 0.06, maxZ: BRIDGE.z0 + 0.06 },
  { minX: BR.x0, maxX: BR.x1, minZ: BRIDGE.z1 - 0.06, maxZ: BRIDGE.z1 + 0.06 },
];

const SEAT_SIZE = 0.44, ARMCHAIR_R = 0.38;
export const IC_SEATS = [...ROOM.seats.map((s) => ({ ...s, ...toWorld(s.x, s.z) })), ...IC.balcony.seats];

/** Furniture is tested with the exact distance to the shape, so round avatars can slip past corners. */
export const IC_ROUNDED: Box[] = [
  ...ROOM.fixed.filter((f) => f.kind !== 'dark' || f.name !== 'bukhari').map(fixedBox),
  // chairs and stools are boxes, armchairs circles (IC_CIRCLES); sofa seats are inside the sofa's box
  ...ROOM.seats.filter((s) => s.kind === 'chair' || s.kind === 'stool').map((s) => { const w = toWorld(s.x, s.z); return boxAt(w.x, w.z, SEAT_SIZE, SEAT_SIZE); }),
  ...IC.balcony.seats.map((s) => boxAt(s.x, s.z, SEAT_SIZE, SEAT_SIZE)),
  ...IC_RAILS, ...IC_BRIDGE_RAILS,
  // outside: the woodpile and the bench under the west window
  ...IC.outdoor.boxes.map((b) => ({ minX: b.x0, maxX: b.x1, minZ: b.z0, maxZ: b.z1 })),
];

/**
 * The open door leaves (shell: tools/blender/kathkuni/cafe.py door_leaves, the same angle). They open INWARDS and fold almost
 * flat against the inside wall (170 degrees from closed), so nothing stands in the way of a visitor coming to a door at any
 * angle (café access audit, 2 Dec 2026: leaves opening outwards blocked every diagonal approach). Small circles along each leaf
 * make it solid, so nobody walks through a door leaf.
 */
export const DOOR_LEAF_OPEN_DEG = 170;
export const DOOR_LEAVES: Circle[] = (() => {
  const a = (DOOR_LEAF_OPEN_DEG * Math.PI) / 180, out: Circle[] = [];
  const frontIn = IC_OUTER.maxZ - T - 0.03, rearIn = IC_OUTER.minZ + T + 0.03;
  const leaf = (mainB - mainA) / 2, rear = rearB - rearA;
  for (const [hinge, sign] of [[mainA, 1], [mainB, -1]] as const) {
    for (const t of [0.15, 0.4, 0.65, 0.9]) out.push({ x: hinge + sign * Math.cos(a) * leaf * t, z: frontIn - Math.sin(a) * leaf * t, r: 0.05 });
  }
  // the single rear leaf, hinged on the west jamb, folded west along the inside of the north wall
  for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) out.push({ x: rearA + Math.cos(a) * rear * t, z: rearIn + Math.sin(a) * rear * t, r: 0.05 });
  return out;
})();

export const IC_CIRCLES: Circle[] = [
  ...ROOM.fixed.filter((f) => f.name === 'bukhari').map((f) => { const b = fixedBox(f); return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, r: f.w / 2 }; }),
  ...ROOM.seats.filter((s) => s.kind === 'armchair').map((s) => ({ ...toWorld(s.x, s.z), r: ARMCHAIR_R })),
  ...IC.balcony.tables.map(([x, z]) => ({ x, z, r: IC.balcony.tableRadius })),
  // the shrubs and rocks that screen the hidden spring: nobody walks through them, only along the path
  ...IC.screen.map((s) => ({ x: s.x, z: s.z, r: s.r * 0.8 })),
  // the potted firs either side of the door
  ...IC.outdoor.circles,
  ...DOOR_LEAVES,
];

/** The gate the host closes across the balcony door (a thin box in the doorway, inside the room). */
export const BALCONY_GATE: Box = (() => {
  const [a, b] = IC.host.areas.cafe_balcony.gate.map((p) => toWorld(p[0], p[1]));
  return { minX: a.x - 0.05, maxX: a.x + 0.05, minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
})();

/** True while the player is under the café's roof (past a doorway), so the roof and ceiling can be hidden. */
export function insideCafe(x: number, z: number): boolean {
  return x > IC_OUTER.minX + T * 0.5 && x < IC_OUTER.maxX - T * 0.5 && z > IC_OUTER.minZ + T * 0.5 && z < IC_OUTER.maxZ - T * 0.5;
}

const CAM_MARGIN = 0.2;
/** Outside, the camera keeps clear of what stands out from the walls: open door leaves (0.8 m), planters, the potted firs,
 * the garland and lanterns (south), the open rear door (north), the woodpile and bench (west). The east has the balcony. */
const CAM_CLEAR = { south: 0.95, north: 0.9, west: 0.9, east: 0.2 };
/**
 * Where the follow camera may be. From inside, only inside the room (under the ceiling, clear of the walls). From outside,
 * anywhere but inside the building and the things on its walls, so it never shows the back of the walls, the floor from
 * below, or the inside of a door leaf or planter.
 */
export function cafeCameraFree(x: number, z: number, playerInside: boolean): boolean {
  if (playerInside) {
    return x > IC_OUTER.minX + T + CAM_MARGIN && x < IC_OUTER.maxX - T - CAM_MARGIN && z > IC_OUTER.minZ + T + CAM_MARGIN && z < IC_OUTER.maxZ - T - CAM_MARGIN;
  }
  return !(x > IC_OUTER.minX - CAM_CLEAR.west && x < IC_OUTER.maxX + CAM_CLEAR.east && z > IC_OUTER.minZ - CAM_CLEAR.north && z < IC_OUTER.maxZ + CAM_CLEAR.south);
}

/** What the line from the player to the camera may never cross: the building itself (from outside), the walls (from inside). */
export function cafeCameraSolid(x: number, z: number, playerInside: boolean): boolean {
  if (playerInside) return !cafeCameraFree(x, z, true);
  return x > IC_OUTER.minX - CAM_MARGIN && x < IC_OUTER.maxX + CAM_MARGIN && z > IC_OUTER.minZ - CAM_MARGIN && z < IC_OUTER.maxZ + CAM_MARGIN;
}

/** Under the front gallery (its floor is at 2.9 m, its brackets come down to 2.5 m, the signboard and lanterns hang in front). */
export const GALLERY_CLEAR_Y = 2.3;
export function underCafeGallery(x: number, z: number): boolean {
  return x > IC_OUTER.minX - 0.5 && x < IC_OUTER.maxX + 0.5 && z > IC_OUTER.maxZ - 0.1 && z < IC_OUTER.maxZ + 0.85 + 0.35;
}

/** Standing points on the deck or the bridge: inside the trench but safe to walk on. */
export function onWalkway(x: number, z: number): boolean {
  const deck = x >= DECK.x0 && x <= DECK.x1 && z >= DECK.z0 && z <= DECK.z1;
  const bridge = x >= BRIDGE.x0 && x <= BRIDGE.x1 && z >= BRIDGE.z0 && z <= BRIDGE.z1;
  // the doorway threshold between the room and the deck
  const door = x >= IC_OUTER.maxX - T - 0.2 && x <= DECK.x0 && z >= balA && z <= balB;
  return deck || bridge || door;
}

/**
 * What the walking camera must not pass through inside the café (for src/world/cameraSpaces.ts ROOM_SOLIDS.internationalCafe):
 * everything that reaches the camera's height (eye level 1.6 m, close view about 1.95 m): the seven pendant lamps and their
 * cords, the bukhari and its flue, the bookshelves, the piano, the stove shelves, the cup wall and the counter. Low furniture
 * (tables, chairs) is left out on purpose, so the camera does not fight the seats. Town coordinates, y0..y1 in metres.
 */
export const IC_CAMERA_SOLIDS: { minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number }[] = (() => {
  const out: { minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number }[] = [];
  const top = IC.heights.wall;
  for (const l of ROOM.hanging) { const p = toWorld(l.u, l.v); out.push({ minX: p.x - l.half, maxX: p.x + l.half, minZ: p.z - l.half, maxZ: p.z + l.half, y0: l.y0, y1: top }); }
  const tops: Record<string, [number, number]> = {
    bukhari: [0, 1.1], piano: [0, 1.35], bookshelves: [0, 2.2], 'stove shelves': [0, 2.15], 'cup wall': [1.1, 2.0], 'coffee counter': [0, 1.25],
  };
  for (const f of ROOM.fixed) {
    const range = (f as RoomFixed).cam ?? tops[f.name];
    if (!range) continue;
    const b = fixedBox(f);
    out.push({ ...b, y0: range[0], y1: range[1] });
    if (f.name === 'bukhari') { const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2; out.push({ minX: cx - 0.1, maxX: cx + 0.1, minZ: cz - 0.1, maxZ: cz + 0.1, y0: 1.1, y1: top }); }
  }
  return out;
})();

/** The open door leaves as camera obstacles (thin boxes from the ground to their tops). Since the 2 Dec 2026 access audit they open inwards, flat to the inside walls. */
export const IC_DOOR_LEAF_SOLIDS = (() => {
  const groups = [DOOR_LEAVES.slice(0, 4), DOOR_LEAVES.slice(4, 8), DOOR_LEAVES.slice(8)];
  return groups.map((g, i) => ({
    minX: Math.min(...g.map((c) => c.x)) - 0.06, maxX: Math.max(...g.map((c) => c.x)) + 0.06,
    minZ: Math.min(...g.map((c) => c.z)) - 0.06, maxZ: Math.max(...g.map((c) => c.z)) + 0.06,
    y0: 0, y1: i < 2 ? IC.doors.main.height : IC.doors.rear.height,
  }));
})();
