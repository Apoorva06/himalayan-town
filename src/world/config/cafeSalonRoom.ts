/**
 * The travellers' sitting room (the International café's interior, approved for the town 5 Dec 2026) as walking data: what
 * the avatar bumps into, where people can sit, and what the camera keeps clear of. Room coordinates, like
 * internationalCafe.json: u east and v south from the inner north-west corner (metres); boxes are their north-west corner
 * plus width and depth. The furniture itself is placed by cafeSalon.ts (SALON_PROPS) and salon/build.ts; a unit test checks
 * that every seat here sits on a placed chair, stool, armchair or the sofa.
 *
 * No imports, so src/world/config/internationalCafe.ts can use it without a cycle.
 */

export interface RoomFixed {
  id: string; kind: string; name: string; x: number; z: number; w: number; d: number;
  /** heights the walking camera keeps clear of (m above the floor); none = low furniture the camera may pass over */
  cam?: [number, number];
}
export interface RoomSeat { id: string; area: string; kind: 'chair' | 'armchair' | 'stool' | 'sofa'; x: number; z: number; facing: number }
export interface RoomLamp { u: number; v: number; half: number; y0: number }

const PI = Math.PI;
const f = (name: string, kind: string, x: number, z: number, w: number, d: number, cam?: [number, number]): RoomFixed =>
  ({ id: `IC_${name.toUpperCase().replace(/[^A-Z]+/g, '_')}`, kind, name, x, z, w, d, cam });

export const SALON_FIXED: RoomFixed[] = [
  // the café counter, north-west, with the glazed dresser behind it and the cup shelves on the north wall
  f('dresser', 'joinery', 1.05, 0.0, 1.9, 0.55, [0, 2.15]),
  f('coffee counter', 'joinery', 0.85, 1.55, 2.55, 0.55, [0, 1.25]),
  f('cup wall', 'joinery', 3.7, 0.0, 1.4, 0.25, [1.1, 2.0]),
  // the fireplace: lime-plastered chimney breast to the ceiling, the raised slate hearth with the iron stove on it
  f('chimney breast', 'joinery', 5.25, 0.0, 1.7, 0.45, [0, 2.7]),
  f('hearth', 'joinery', 5.3, 0.45, 1.6, 1.0, [0, 1.3]),
  // west wall: bookshelves and the framed world map
  f('bookshelves', 'joinery', 0.0, 2.55, 0.35, 2.4, [0, 2.25]),
  f('world map', 'wall', 0.0, 5.15, 0.06, 1.7),
  // the social table for six
  f('social table', 'table', 2.6, 4.25, 1.4, 1.4),
  // the fireplace lounge
  f('sofa', 'furniture', 5.15, 3.02, 1.9, 0.86),
  f('tea table', 'table', 5.63, 2.15, 0.95, 0.6),
  f('lounge side table', 'table', 4.0, 1.45, 0.4, 0.4, [0, 1.2]),
  // the stream bay: built-in window bench and its table
  f('window bench', 'joinery', 10.6, 0.22, 0.6, 2.55),
  f('bay side table', 'table', 9.55, 1.3, 0.4, 0.4),
  // the glass gable
  f('gable side table', 'table', 10.1, 4.15, 0.5, 0.5),
  // the piano corner
  f('piano', 'furniture', 7.72, 7.55, 1.5, 0.65, [0, 1.35]),
  f('ottoman', 'furniture', 8.08, 6.8, 0.75, 0.5),
  f('plant', 'furniture', 6.95, 7.45, 0.6, 0.6, [0, 1.1]),
  f('floor lamp', 'furniture', 9.43, 7.58, 0.34, 0.34, [0, 1.6]),
];

const social = [0, 1, 2, 3, 4, 5].map((i): RoomSeat => {
  const a = (i / 6) * 2 * PI + PI / 6;
  return { id: `SEAT_IC_SOCIAL_${i + 1}`, area: 'social', kind: 'chair', x: +(3.3 + Math.sin(a) * 0.86).toFixed(3), z: +(4.95 + Math.cos(a) * 0.86).toFixed(3), facing: +(a + PI).toFixed(3) };
});

/** Indoor seats (the balcony's ten are in internationalCafe.json). */
export const SALON_SEATS: RoomSeat[] = [
  ...social,
  { id: 'SEAT_IC_LOUNGE_1', area: 'lounge', kind: 'armchair', x: 4.7, z: 2.35, facing: PI / 2 + 0.55 },
  { id: 'SEAT_IC_LOUNGE_2', area: 'lounge', kind: 'armchair', x: 7.45, z: 2.45, facing: -PI / 2 - 0.55 },
  { id: 'SEAT_IC_SOFA_1', area: 'lounge', kind: 'sofa', x: 5.7, z: 3.4, facing: PI },
  { id: 'SEAT_IC_SOFA_2', area: 'lounge', kind: 'sofa', x: 6.5, z: 3.4, facing: PI },
  { id: 'SEAT_IC_BAY_1', area: 'bay', kind: 'armchair', x: 9.85, z: 0.9, facing: PI / 2 - 0.3 },
  { id: 'SEAT_IC_BAY_2', area: 'bay', kind: 'armchair', x: 9.85, z: 2.1, facing: PI / 2 + 0.3 },
  { id: 'SEAT_IC_GLASS_1', area: 'glass', kind: 'armchair', x: 9.75, z: 3.75, facing: PI / 2 + 0.6 },
  { id: 'SEAT_IC_GLASS_2', area: 'glass', kind: 'armchair', x: 9.75, z: 5.05, facing: PI / 2 - 0.6 },
  { id: 'SEAT_IC_PIANO_1', area: 'piano', kind: 'armchair', x: 9.95, z: 6.65, facing: -PI / 2 - 0.9 },
  ...[1.15, 1.75, 2.35].map((u, i): RoomSeat => ({ id: `SEAT_IC_COUNTER_${i + 1}`, area: 'counter', kind: 'stool', x: u, z: 2.5, facing: PI })),
];

/** Hanging lamps (for the camera): the two counter pendants and the chandelier over the social table. */
export const SALON_HANGING: RoomLamp[] = [
  { u: 1.55, v: 1.85, half: 0.22, y0: 1.95 },
  { u: 2.7, v: 1.85, half: 0.22, y0: 1.95 },
  { u: 3.3, v: 4.95, half: 0.45, y0: 2.0 },
];
