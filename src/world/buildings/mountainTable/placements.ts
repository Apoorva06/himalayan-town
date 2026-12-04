import * as THREE from 'three';
import { MT, type Seat } from '../../config/mountainTable';

/**
 * Where each Poly Haven model (public/assets/models/props, see tools/models/models.json) goes in The Mountain Table.
 * Positions are in the building's own frame (centre of the building, x east, z south, y up), like build.ts.
 * Size is given as a target in metres (`fit`): w = across (x), h = height (y), d = depth (z) of the model as authored.
 * Axes left out follow the average scale of the given ones, so a single number scales evenly.
 * anchor 'base' stands the model on y; 'centre' centres it on (x, y, z) (wall-hung boards).
 */
export const MODEL_IDS = [
  'armchair-upholstered', 'chair-leather', 'chair-painted', 'stool-turned', 'stool-block', 'table-round', 'table-tea',
  'lantern-kerosene', 'lantern-brass', 'oil-lamp', 'tea-set', 'jug-floral', 'pot-brass', 'milk-can', 'compass', 'postcards',
  'basket-wicker', 'plate-carved',
] as const;
export type ModelId = typeof MODEL_IDS[number];

export interface Placement {
  model: ModelId;
  x: number; y: number; z: number;
  ry: number;
  fit: { w?: number; h?: number; d?: number };
  anchor?: 'base' | 'centre';
  /** Lantern glass and flames glow. */
  lit?: boolean;
  /** Multiplies the model's colours (upholstery dyed in the café's palette). */
  tint?: string;
}

const IW = MT.interior.w, ID = MT.interior.d;
const FLOOR = 0.05; // top of the plank floor
export const place = (X: number, Z: number) => ({ x: X - IW / 2, z: Z - ID / 2 });
const table = (id: string) => MT.tables.find((t) => t.id === id)!;
const fixed = (id: string) => MT.fixed.find((f) => f.id === id)!;

/** Heights of the tops, used by build.ts for what sits on them. */
export const TOPS = { A: FLOOR + 0.76, B: FLOOR + 0.45, C: FLOOR + 0.72, F: FLOOR + 0.45 };

export function placements(): Placement[] {
  const out: Placement[] = [];
  const seat = (s: Seat, model: ModelId, fit: Placement['fit']) => {
    const p = place(s.x, s.z);
    out.push({ model, x: p.x, y: FLOOR, z: p.z, ry: s.facing, fit });
  };
  for (const s of MT.seats) {
    if (s.area === 'A') seat(s, 'chair-leather', { h: 0.97 });
    else if (s.area === 'C') {
      seat(s, 'chair-painted', { h: 0.95 });
      out[out.length - 1].tint = '#9fb3a6'; // repainted a soft sage instead of stark white
    }
    else if (s.area === 'D' && s.kind === 'stool') seat(s, 'stool-block', { w: 0.56, h: 0.44 });
    else if (s.area === 'E') seat(s, 'stool-turned', { h: 0.44 });
    else if (s.area === 'F') {
      seat(s, 'armchair-upholstered', { w: 0.8, h: 1.0 });
      out[out.length - 1].tint = s.id === 'SEAT_F1' || s.id === 'SEAT_F4' ? '#b0706a' : '#86a08c'; // muted burgundy and forest green
    }
  }
  const A = table('A'), B = table('B'), C = table('C');
  const a = place(A.x, A.z), b = place(B.x, B.z), c = place(C.x, C.z);
  // A: the communal table (natural wood, round), with a tea set and a small lantern
  out.push({ model: 'table-round', x: a.x, y: FLOOR, z: a.z, ry: 0.3, fit: { w: A.w, h: 0.76, d: A.d } });
  out.push({ model: 'tea-set', x: a.x - 0.28, y: TOPS.A, z: a.z + 0.18, ry: 0.5, fit: { w: 0.5 } });
  out.push({ model: 'lantern-kerosene', x: a.x + 0.3, y: TOPS.A, z: a.z - 0.22, ry: 0.4, fit: { h: 0.27 }, lit: true });
  // B: the traveller's table is a low carved table, sat at from floor cushions
  const turned = B.w >= B.d; // the long side of the table runs east-west when its cushions sit north and south
  out.push({ model: 'table-tea', x: b.x, y: FLOOR, z: b.z, ry: turned ? 0 : Math.PI / 2, fit: turned ? { w: B.w, h: 0.45, d: B.d } : { w: B.d, h: 0.45, d: B.w } });
  out.push({ model: 'compass', x: b.x + 0.33, y: TOPS.B, z: b.z - 0.2, ry: 0.6, fit: { d: 0.16 } });
  out.push({ model: 'plate-carved', x: b.x - 0.34, y: TOPS.B, z: b.z + 0.2, ry: 0, fit: { w: 0.2 } });
  // pinned postcards on the south wall beside the traveller's table
  const pc = place(2.93, ID);
  out.push({ model: 'postcards', x: pc.x, y: 1.45, z: pc.z - 0.03, ry: Math.PI, fit: { w: 0.7 }, anchor: 'centre' });
  // C: a small round table at the chess window, with a vintage oil lamp
  out.push({ model: 'table-round', x: c.x, y: FLOOR, z: c.z, ry: 0, fit: { w: 0.62, h: 0.72, d: 0.62 } });
  out.push({ model: 'oil-lamp', x: c.x - 0.2, y: TOPS.C, z: c.z - 0.22, ry: 0, fit: { h: 0.36 }, lit: true });
  // D: a carved plate of snacks at the booth
  const D = table('D'), d = place(D.x, D.z);
  out.push({ model: 'plate-carved', x: d.x + 0.36, y: FLOOR + 0.745, z: d.z + 0.05, ry: 0.4, fit: { w: 0.2 } });
  // brass hanging lamps over the two signature tables
  out.push({ model: 'lantern-brass', x: a.x, y: MT.wallHeight - 0.95, z: a.z, ry: 0, fit: { h: 0.62 }, lit: true });
  out.push({ model: 'lantern-brass', x: b.x, y: MT.wallHeight - 1.05, z: b.z, ry: 0.5, fit: { h: 0.55 }, lit: true });
  // chai counter: a second tea set, the floral jug and a brass pot
  const k = fixed('chai_counter'), kp = place(k.x, k.z), top = FLOOR + 0.9;
  out.push({ model: 'tea-set', x: kp.x - 0.3, y: top, z: kp.z + 0.05, ry: Math.PI, fit: { w: 0.55 } });
  out.push({ model: 'jug-floral', x: kp.x + 0.45, y: top, z: kp.z + 0.04, ry: 2.4, fit: { h: 0.2 } });
  out.push({ model: 'pot-brass', x: kp.x + 0.72, y: top, z: kp.z - 0.05, ry: 0, fit: { h: 0.2 } });
  // fireside: the small tea table in the middle of the conversation circle, with a tea set
  const F = table('F'), f = place(F.x, F.z);
  out.push({ model: 'table-round', x: f.x, y: FLOOR, z: f.z, ry: 0.5, fit: { w: F.w, h: 0.45, d: F.d } });
  out.push({ model: 'tea-set', x: f.x, y: TOPS.F, z: f.z, ry: 1.2, fit: { w: 0.36 } });
  // hearth: firewood basket and a big brass pot
  const h = place(MT.hearth.x, MT.hearth.z), lb = fixed('log_basket'), lp = place(lb.x, lb.z);
  out.push({ model: 'basket-wicker', x: lp.x, y: FLOOR, z: lp.z, ry: Math.PI / 2, fit: { w: lb.d } });
  out.push({ model: 'pot-brass', x: h.x - 0.05, y: FLOOR + 0.12, z: h.z - 0.75, ry: 0, fit: { h: 0.26 } });
  // porch: two hanging lanterns and two on the boards by the entrance
  const west = -(MT.outer.w / 2);
  for (const s of [-1.2, 1.2]) out.push({ model: 'lantern-kerosene', x: west - MT.porch.depth + 0.12, y: 2.05, z: s, ry: 0, fit: { h: 0.4 }, lit: true });
  for (const s of [-1.12, 1.12]) out.push({ model: 'lantern-kerosene', x: west - MT.porch.depth + 0.22, y: 0.07, z: s, ry: 0.6, fit: { h: 0.36 }, lit: true });
  // an old milk can by the door, holding pine branches
  out.push({ model: 'milk-can', x: west - 0.25, y: 0.07, z: -1.2, ry: 0.4, fit: { h: 0.45 } });
  return out;
}

/** Seats drawn by a model; the rest (traveller's cushions, booth bench) are built in build.ts. */
export const MODEL_SEATS = new Set(MT.seats.filter((s) => s.area !== 'B' && !(s.area === 'D' && s.kind === 'bench')).map((s) => s.id));

/** Per-axis scale that makes a model of `size` match `fit` (missing axes follow the average of the given ones). */
export function fitScale(size: THREE.Vector3, fit: Placement['fit']): THREE.Vector3 {
  const s = { x: fit.w ? fit.w / size.x : NaN, y: fit.h ? fit.h / size.y : NaN, z: fit.d ? fit.d / size.z : NaN };
  const given = Object.values(s).filter((v) => !Number.isNaN(v));
  const mean = given.length ? given.reduce((a, b) => a + b, 0) / given.length : 1;
  return new THREE.Vector3(Number.isNaN(s.x) ? mean : s.x, Number.isNaN(s.y) ? mean : s.y, Number.isNaN(s.z) ? mean : s.z);
}
