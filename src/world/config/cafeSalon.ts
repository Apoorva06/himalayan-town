/**
 * The International café interior, "the travellers' sitting room" (prototype, 4 Dec 2026). Data only.
 *
 * Room coordinates (u, v) in metres, as in internationalCafe.json: u runs west → east (0 … 11.2), v north → south (0 … 8.2).
 * The main door is in the south wall (u 3.1–4.7), the glass gable and stream bay in the east wall, the counter and the
 * fireplace on the north wall, the piano on the south wall.
 *
 * Six places, each with its own focal point and its own light: the social table, the fireplace lounge, the window seats, the
 * piano corner, the café counter, and the books and postcards wall. Rugs, upholstery, orientation and lamps define them.
 * `facing` is the direction the front of a piece looks, in radians, 0 = towards +v (south), π/2 = towards +u (east).
 */

export interface Placement {
  /** shared library model (public/assets/models/props/<model>.glb) */
  model: string;
  u: number; v: number;
  /** height of the piece's base above the floor (0 = standing on it) */
  y?: number;
  facing: number;
  /** target size in metres: the model is scaled to fit (w across its front, d deep, h tall); one value keeps proportions */
  fit: { w?: number; d?: number; h?: number };
  /** multiplies the model's colours (upholstery re-covered in the palette) */
  tint?: string;
  /** the shade or flame glows (a lamp) */
  lit?: boolean;
  /** repeat the model side by side along its front to fill this length (book rows) */
  row?: number;
}

/** A light inside the room: drawn as a lamp object elsewhere; here, the light it gives (virtual lamps, see SalonLighting). */
export interface Lamp {
  name: string;
  u: number; v: number; y: number;
  /** warm white unless stated (about 2800 K) */
  color: string;
  /** lumen-like strength for the virtual lamp shader (tuned by eye on the six views; round 2, 5 Dec: against a weaker fill) */
  power: number;
  /** soft radius (m): how wide the pool is before it falls off */
  radius: number;
  /** 1 = the shade sends light only downwards (pendants, table and floor lamps); 0 = all round (fire, candles) */
  down: number;
  /** where the pool ends (m); light fades smoothly to nothing there */
  range?: number;
}

export interface Rug { name: string; u: number; v: number; w: number; d: number; turn?: number; round?: boolean; pattern: 'border' | 'herringbone' | 'kilim' | 'plain'; field: string; accent: string }

/** Palette (approved 4 Dec 2026). */
export const PALETTE = {
  plaster: '#ece3d2',
  walnut: '#6e4f38',
  walnutDark: '#4a3526',
  floor: '#8a7461',
  sage: '#7d8a6a',
  oatmeal: '#d8cdb8',
  greyWool: '#9a958c',
  brass: '#b08a4a',
  slate: '#4a4d50',
  iron: '#262321',
  linen: '#efe6d6',
} as const;

import { IC } from './internationalCafe';

const PI = Math.PI;
/** Town coordinates → room coordinates (u, v). */
const roomUV = (x: number, z: number) => ({ u: x - IC.centre.x + IC.interior.w / 2, v: z - IC.centre.z + IC.interior.d / 2 });

/** The balcony's table height (the round table's top, above the deck). */
export const BALCONY_TABLE_TOP = 0.74;
/** One candle in a glass storm lantern on each balcony table (room coordinates), slightly off centre, towards the stream. */
export const BALCONY_CANDLES = () => IC.balcony.tables.map(([x, z]) => { const p = roomUV(x, z); return { u: p.u + 0.08, v: p.v - 0.05 }; });

/**
 * The balcony's five tables for two (positions and seats from internationalCafe.json), with library furniture. Deep walnut
 * tables and lighter, honey-toned walnut chairs, so the two read apart (user, 5 Dec 2026); the candles are built in
 * salon/build.ts.
 */
export function balconyPlacements(): Placement[] {
  const out: Placement[] = [];
  for (const [x, z] of IC.balcony.tables) out.push({ model: 'table-round', ...roomUV(x, z), facing: 0, fit: { w: 0.62, h: BALCONY_TABLE_TOP }, tint: '#9a8a7c' });
  for (const s of IC.balcony.seats) out.push({ model: 'chair-painted', ...roomUV(s.x, s.z), facing: s.facing, fit: { h: 0.92 }, tint: '#5c4231' }); // white paint → light walnut
  return out;
}

export const SALON_PROPS: Placement[] = [
  /* ---- 1. the social table for six (centre-west, first sight from the door) ---- */
  { model: 'table-round', u: 3.3, v: 4.95, facing: 0, fit: { w: 1.4, h: 0.76 }, tint: '#b8ada0' },
  ...[0, 1, 2, 3, 4, 5].map((i): Placement => {
    const a = (i / 6) * 2 * PI + PI / 6;
    return { model: 'chair-bentwood', u: 3.3 + Math.sin(a) * 0.86, v: 4.95 + Math.cos(a) * 0.86, facing: a + PI, fit: { h: 0.9 } }; // the café's own chair (Sketchfab, CC-BY)
  }),
  { model: 'moka-pot', u: 3.2, v: 4.85, y: 0.76, facing: 0.4, fit: { h: 0.2 } }, // coffee for the table (Sketchfab, CC-BY)
  { model: 'compass', u: 3.6, v: 5.2, y: 0.76, facing: 1.1, fit: { w: 0.12 } },
  { model: 'chandelier-brass', u: 3.3, v: 4.95, y: 2.02, facing: 0, fit: { h: 0.88 }, lit: true },

  /* ---- 2. the fireplace lounge (north centre): sofa facing the fire, two armchairs, low table ---- */
  { model: 'sofa-linen', u: 6.1, v: 3.45, facing: PI, fit: { w: 1.9 }, tint: '#e8dfd0' }, // soft off-white (user, 5 Dec 2026)
  { model: 'armchair-sage', u: 4.7, v: 2.35, facing: PI / 2 + 0.55, fit: { h: 1.0 } },
  { model: 'armchair-sage', u: 7.45, v: 2.45, facing: -PI / 2 - 0.55, fit: { h: 1.0 } }, // both fireside armchairs sage (user, 5 Dec 2026)
  { model: 'table-tea', u: 6.1, v: 2.45, facing: 0, fit: { w: 0.95, h: 0.42 } },
  { model: 'stove-iron', u: 6.1, v: 0.8, y: 0.06, facing: 0, fit: { h: 1.25 }, lit: true }, // flue meets the mantel's underside // on the slate hearth (Sketchfab, CC-BY)
  { model: 'side-table-tall', u: 4.2, v: 1.65, facing: 0, fit: { h: 0.62 } },
  { model: 'pot-brass', u: 6.0, v: 2.4, y: 0.42, facing: 0, fit: { w: 0.16 } },
  // the mantel (walnut shelf at 1.32 m on the chimney breast, front at v 0.66)
  { model: 'clock-mantel', u: 6.1, v: 0.55, y: 1.32, facing: 0, fit: { w: 0.3 } },
  { model: 'candleholders-brass', u: 5.5, v: 0.55, y: 1.32, facing: 0, fit: { w: 0.32 }, lit: true },
  { model: 'vase-ceramic-blue', u: 6.7, v: 0.55, y: 1.32, facing: 0.3, fit: { h: 0.2 } },
  { model: 'picture-landscape', u: 6.1, v: 0.47, y: 1.55, facing: 0, fit: { w: 0.9 } },

  /* ---- 3. the window seats (east): the stream-bay nook and a pair at the glass gable ---- */
  // the two armchairs sit close to the glass so the stream below is in view (agreed: bay seats see the water; walk check 5 Dec
  // 2026: from 2 m back the sill hides it), with a small lantern table between them, not in front
  { model: 'armchair-sage', u: 9.85, v: 0.9, facing: PI / 2 - 0.3, fit: { h: 1.0 } },
  { model: 'armchair-sage', u: 9.85, v: 2.1, facing: PI / 2 + 0.3, fit: { h: 1.0 } },
  { model: 'side-table-tall', u: 9.75, v: 1.5, facing: 0, fit: { h: 0.62 } },
  { model: 'lantern-brass', u: 9.75, v: 1.5, y: 0.62, facing: 0, fit: { h: 0.24 }, lit: true },
  { model: 'pillows-throw', u: 10.95, v: 0.7, y: 0.5, facing: -PI / 2, fit: { w: 0.5 }, tint: '#a7ae98' },
  { model: 'pillows-throw', u: 10.95, v: 2.3, y: 0.5, facing: -PI / 2, fit: { w: 0.5 }, tint: '#8f9a80' },
  // a conversation pair (user, 5 Dec 2026): facing each other across the lantern table, each turned a little to the glass
  { model: 'armchair-upholstered', u: 9.75, v: 3.75, facing: 0.42, fit: { h: 1.0 }, tint: '#e8dfd0' }, // the sofa's off-white
  { model: 'armchair-upholstered', u: 9.75, v: 5.05, facing: PI - 0.42, fit: { h: 1.0 }, tint: '#e8dfd0' },
  { model: 'side-table-tall', u: 10.35, v: 4.4, facing: 0, fit: { h: 0.62 } },
  { model: 'lantern-brass', u: 10.35, v: 4.4, y: 0.62, facing: 0, fit: { h: 0.24 }, lit: true },

  /* ---- 4. the piano corner (south-east) ---- */
  { model: 'piano-upright', u: 8.47, v: 7.88, facing: PI, fit: { w: 1.5 }, tint: '#b29a88' }, // cherry toned towards walnut // keyboard to the room (Sketchfab, CC-BY)
  { model: 'ottoman-leather', u: 8.45, v: 7.05, facing: 0, fit: { w: 0.75, h: 0.46 }, tint: '#c9b8a0' },
  { model: 'picture-landscape', u: 8.45, v: 8.12, y: 1.62, facing: PI, fit: { w: 0.85 } },
  { model: 'candleholders-brass', u: 7.95, v: 7.85, y: 1.25, facing: PI, fit: { w: 0.28 }, lit: true },
  { model: 'plant-potted', u: 7.25, v: 7.75, facing: 0.4, fit: { h: 1.05 } },
  // the listening chair, in the south-east corner beside the floor lamp, turned to the piano and the room (moved 5 Dec 2026:
  // where it stood it narrowed the way to the balcony door)
  { model: 'armchair-sage', u: 10.6, v: 7.6, facing: -3 * PI / 4, fit: { h: 1.0 } },

  /* ---- 5. the café counter (north-west): dresser behind, stools in front ---- */
  { model: 'dresser-glazed', u: 2.0, v: 0.3, facing: 0, fit: { w: 1.9, h: 2.15 } },
  // three stools at the west end; the east end, by the cake and pastries, stays free for ordering (walk check, 5 Dec 2026)
  ...[1.15, 1.75, 2.35].map((u): Placement => ({ model: 'stool-turned', u, v: 2.5, facing: PI, fit: { h: 0.72 }, tint: '#8a6a52' })),
  // the coffee counter (5 Dec 2026: the café makes coffee, not chai): lever espresso machine, hand grinder, pastries
  { model: 'espresso-lever', u: 1.45, v: 1.8, y: 1.0, facing: 0.35, fit: { h: 0.5 } },
  { model: 'coffee-grinder', u: 2.05, v: 1.78, y: 1.0, facing: -0.3, fit: { h: 0.28 } },
  { model: 'jug-floral', u: 2.4, v: 1.72, y: 1.0, facing: -0.4, fit: { h: 0.16 } }, // the milk jug
  { model: 'cake-carrot', u: 2.8, v: 1.82, y: 1.0, facing: 0.2, fit: { w: 0.26 } },
  { model: 'pastry-croissant', u: 3.15, v: 1.75, y: 1.0, facing: 0.9, fit: { w: 0.13 } },
  { model: 'pastry-croissant', u: 3.2, v: 1.9, y: 1.0, facing: -0.6, fit: { w: 0.13 } },

  // the cup shelves (north wall, u 3.7–5.1; shelves at 1.2, 1.55, 1.9 m)
  { model: 'jug-floral', u: 3.95, v: 0.14, y: 1.18, facing: 0.3, fit: { h: 0.19 } },
  { model: 'vase-ceramic-blue', u: 4.4, v: 0.14, y: 1.18, facing: 0, fit: { h: 0.18 } },
  { model: 'cezve-copper', u: 4.7, v: 0.15, y: 1.53, facing: 0.5, fit: { w: 0.3 } },
  { model: 'moka-pot', u: 4.3, v: 0.14, y: 1.53, facing: -0.3, fit: { h: 0.19 } },
  { model: 'vase-ceramic-white', u: 3.9, v: 0.14, y: 1.53, facing: 0, fit: { h: 0.2 } },
  { model: 'pot-brass', u: 4.2, v: 0.14, y: 1.88, facing: 0, fit: { w: 0.15 } },
  { model: 'vase-brass', u: 4.8, v: 0.14, y: 1.88, facing: 0, fit: { h: 0.2 } },

  /* ---- 6. books and postcards (west wall) ---- */
  { model: 'postcards', u: 0.06, v: 7.55, y: 1.3, facing: PI / 2, fit: { w: 0.5 } },
  { model: 'vase-ceramic-white', u: 0.2, v: 2.85, y: 1.85, facing: 0, fit: { h: 0.24 } },
  { model: 'compass', u: 0.2, v: 4.6, y: 1.85, facing: 0.6, fit: { w: 0.14 } },
  { model: 'vase-ceramic-blue', u: 0.2, v: 2.85, y: 0.89, facing: 0.2, fit: { h: 0.22 } },
  { model: 'jug-floral', u: 0.2, v: 4.55, y: 0.89, facing: 1.2, fit: { h: 0.18 } },
  { model: 'pot-brass', u: 0.2, v: 3.82, y: 1.37, facing: 0, fit: { w: 0.15 } },
  { model: 'vase-brass', u: 0.2, v: 3.68, y: 0.41, facing: 0, fit: { h: 0.2 } },
];

/** Book rows on the west bookshelves (u 0–0.35, v 2.55–4.95): the encyclopedia set, re-bound in muted colours. */
export const BOOK_ROWS: { v0: number; v1: number; y: number; tint: string }[] = [
  // styled, not packed: runs of books with space and objects between them (the vases and brass are SALON_PROPS)
  { v0: 2.62, v1: 3.4, y: 0.41, tint: '#9aa48a' }, { v0: 3.95, v1: 4.88, y: 0.41, tint: '#b49c86' },
  { v0: 3.1, v1: 4.1, y: 0.89, tint: '#8f9aa6' },
  { v0: 2.62, v1: 3.5, y: 1.37, tint: '#c4ab8a' }, { v0: 4.15, v1: 4.88, y: 1.37, tint: '#9aa48a' },
  { v0: 3.4, v1: 4.4, y: 1.85, tint: '#b0aaa0' },
];

/** Lamps and fire: the light they give (the lamp objects are SALON_FIXTURES and the lit props above). */
export const SALON_LAMPS: Lamp[] = [
  { name: 'chandelier (social table)', u: 3.3, v: 4.95, y: 1.75, color: '#ffd9b0', power: 6.8, radius: 0.9, down: 0.7, range: 3.1 },
  { name: 'counter pendant west', u: 1.55, v: 1.85, y: 1.95, color: '#ffd9b0', power: 5.2, radius: 0.5, down: 1, range: 2 },
  { name: 'counter pendant east', u: 2.7, v: 1.85, y: 1.95, color: '#ffd9b0', power: 5.2, radius: 0.5, down: 1, range: 2 },
  { name: 'lounge reading lamp', u: 4.2, v: 1.65, y: 1.15, color: '#ffd2a6', power: 2.6, radius: 0.45, down: 0.6, range: 1.9 },
  { name: 'fire', u: 6.1, v: 1.0, y: 0.45, color: '#ff9a4a', power: 2.2, radius: 0.7, down: 0, range: 2.7 },
  { name: 'bay lantern', u: 9.75, v: 1.5, y: 0.8, color: '#ffc98e', power: 1.4, radius: 0.35, down: 0, range: 1.4 },
  { name: 'gable lantern', u: 10.35, v: 4.4, y: 0.8, color: '#ffc98e', power: 1.4, radius: 0.35, down: 0, range: 1.4 },
  { name: 'piano floor lamp', u: 9.6, v: 7.75, y: 1.5, color: '#ffd2a6', power: 3, radius: 0.5, down: 0.6, range: 2.2 },
  { name: 'map sconce north', u: 0.12, v: 5.0, y: 1.85, color: '#ffd2a6', power: 1.8, radius: 0.35, down: 0, range: 1.7 },
  { name: 'map sconce south', u: 0.12, v: 7.0, y: 1.85, color: '#ffd2a6', power: 1.8, radius: 0.35, down: 0, range: 1.7 },
  // the balcony candles (user, 5 Dec 2026): about 1,900 K, dim, a small pool on each table and the two faces; their slow
  // flicker is in Salon.tsx. Calming, not exciting: warm, low, enclosed, gently moving light
  ...BALCONY_CANDLES().map((c, i): Lamp => ({ name: `balcony candle ${i + 1}`, u: c.u, v: c.v, y: BALCONY_TABLE_TOP + 0.12, color: '#ff9446', power: 0.55, radius: 0.18, down: 0, range: 1.3 })),
];

/** Lamp objects built in the café's own code (the library has no fabric-shaded table, floor or wall lamp). */
export const SALON_FIXTURES: { kind: 'pendant' | 'table' | 'floor' | 'sconce'; u: number; v: number; y: number; facing?: number }[] = [
  { kind: 'pendant', u: 1.55, v: 1.85, y: 2.9 },
  { kind: 'pendant', u: 2.7, v: 1.85, y: 2.9 },
  { kind: 'table', u: 4.2, v: 1.65, y: 0.66 },
  { kind: 'floor', u: 9.6, v: 7.75, y: 0 },
  { kind: 'sconce', u: 0, v: 5.0, y: 1.8, facing: PI / 2 },
  { kind: 'sconce', u: 0, v: 7.0, y: 1.8, facing: PI / 2 },
];

export const SALON_RUGS: Rug[] = [
  { name: 'social table', u: 3.3, v: 4.95, w: 2.7, d: 2.7, round: true, pattern: 'border', field: '#d9cdb6', accent: '#7d8a6a' },
  { name: 'fireplace lounge', u: 6.1, v: 2.55, w: 3.0, d: 2.2, pattern: 'kilim', field: '#cfc2a9', accent: '#6f7c60' },
  { name: 'bay nook', u: 9.75, v: 1.5, w: 1.6, d: 2.2, pattern: 'herringbone', field: '#bdb6a6', accent: '#8a8478' },
  { name: 'piano', u: 8.45, v: 7.0, w: 1.9, d: 1.3, pattern: 'border', field: '#c4b59b', accent: '#5e6b78' },
  { name: 'entrance runner', u: 3.9, v: 7.3, w: 0.95, d: 1.6, pattern: 'kilim', field: '#cdbfa5', accent: '#7d8a6a' },
];

/** Fixed eye-level review views (u, v, eye height) → look-at point. Standing eye 1.6 m; seated 1.2 m. */
export const SALON_VIEWS: Record<string, { label: string; eye: [number, number, number]; at: [number, number, number]; fov: number }> = {
  entrance: { label: 'Entrance', eye: [3.9, 1.6, 7.75], at: [5.4, 1.25, 2.2], fov: 64 },
  lounge: { label: 'Fireplace lounge', eye: [8.35, 1.5, 4.4], at: [5.6, 1.0, 1.1], fov: 62 },
  social: { label: 'Social table', eye: [6.2, 1.55, 6.9], at: [2.6, 1.0, 4.3], fov: 62 },
  window: { label: 'Window seating', eye: [6.9, 1.45, 3.4], at: [11.2, 1.15, 2.0], fov: 62 },
  piano: { label: 'Piano corner', eye: [5.6, 1.55, 4.9], at: [8.6, 1.0, 7.9], fov: 60 },
  counter: { label: 'Café counter', eye: [4.9, 1.55, 4.6], at: [1.9, 1.15, 1.0], fov: 62 },
};
