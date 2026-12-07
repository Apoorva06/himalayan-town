/**
 * The clearing's ground masks for the town-wide natural ground material (naturalGround.ts), made from the fire's layout
 * (pure; no three.js). Two RGBA byte images over a square box round the fire:
 * - ground: R usage (trodden snow: round the fire, in front of the seats, on the paths), G drift (snow banked behind
 *   seats, rocks and trunks, away from the fire), B canopy (thin snow and needles under the deodars), A exposed (patches);
 * - classes: R garden (unused), G courtyard (the trampled ring: a few flat stones show), B trail (the approach paths),
 *   A the town's paved path running into the clearing (the edge fades into it).
 */
import { hash01, type FireLayout } from './config';

export interface Masks { size: number; box: [number, number, number]; ground: Uint8Array; classes: Uint8Array }

/** Distance from a point to a polyline. */
export function distToPolyline(pts: [number, number][], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const vn = (x: number, z: number) => { // cheap value noise for mask edges
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const h = (i: number, j: number) => hash01(i * 57.3 + j * 113.1);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
};

/**
 * @param paths the clearing's own paths (approach, back trail), world polylines with widths
 * @param townPaved the town's paved paths near the clearing (the edge blends into them)
 */
export function clearingMasks(l: FireLayout, paths: { points: [number, number][]; width: number }[], townPaved: { points: [number, number][]; width: number }[], size = 128): Masks {
  const R = l.def.ground.radius + 1;
  const box: [number, number, number] = [l.x - R, l.z - R, 2 * R];
  const ground = new Uint8Array(size * size * 4), classes = new Uint8Array(size * size * 4);
  const trees = l.vegetation.filter((v) => v.item.startsWith('deodar')).map((v) => ({ ...v, crown: v.item.includes('young') ? 2.0 : v.item.includes('giant') ? 5.5 : 4.0 }));
  const rocks = l.vegetation.filter((v) => v.item.startsWith('moss_'));
  const trampled = l.def.ground.trampledRadius, ringR = l.ring.r;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = box[0] + ((i + 0.5) / size) * box[2], z = box[1] + ((j + 0.5) / size) * box[2];
    const d = Math.hypot(x - l.x, z - l.z);
    const n = vn(x * 0.9, z * 0.9), n2 = vn(x * 2.7 + 9, z * 2.7);
    // usage: the walking ring between the fire and the seats, and in front of every seat
    // (kept away from the middle values where the shared material's thin-snow specks show as small squares)
    // the trodden area's edge: wobbling, with snow tongues reaching in where nobody walks (never a circle)
    const ang = Math.atan2(z - l.z, x - l.x);
    const tongues = (vn(ang * 2.4 + 7, 1.3) - 0.5) * 3.2 + (vn(ang * 6.5, d * 0.35) - 0.5) * 1.2;
    let usage = sm(trampled + 0.8, trampled - 1.6, d + (n - 0.5) * 2.2 + tongues) * 0.42;
    for (const s of l.seats) usage = Math.max(usage, sm(0.9, 0.2, Math.hypot(x - s.approach.x, z - s.approach.z)));
    let trail = 0;
    for (const p of paths) { const pd = distToPolyline(p.points, x, z); trail = Math.max(trail, sm(p.width / 2 + 0.5, p.width / 2 - 0.25, pd + (n2 - 0.5) * 0.5)); }
    usage = Math.max(usage, trail * 0.9);
    // drift: behind seats and rocks (away from the fire) and on the north (shaded) side of trunks
    let drift = 0;
    for (const p of l.props) {
      const ox = p.x - l.x, oz = p.z - l.z, ol = Math.hypot(ox, oz) || 1;
      const bx = p.x + (ox / ol) * 0.45, bz = p.z + (oz / ol) * 0.45;
      drift = Math.max(drift, sm(0.9, 0.2, Math.hypot(x - bx, z - bz)) * 0.8);
    }
    for (const r of rocks) drift = Math.max(drift, sm(1.3 * r.scale, 0.4, Math.hypot(x - r.x, z - (r.z - 0.4))) * 0.7);
    for (const t of trees) drift = Math.max(drift, sm(1.6, 0.5, Math.hypot(x - t.x, z - (t.z - 0.8))) * 0.6);
    drift *= sm(ringR + 1.2, ringR + 3.0, d) * (1 - trail * 0.8);
    // canopy: thin snow and needles under the crowns
    let canopy = 0;
    for (const t of trees) canopy = Math.max(canopy, sm(t.crown * t.scale, t.crown * t.scale * 0.35, Math.hypot(x - t.x, z - t.z)));
    // (the earth ring round the fire is drawn by the bonfire's own melt, not here: see materials.ts)
    const exposed = Math.min(1, sm(0.7, 0.85, n2) * 0.5) * sm(ringR + 2.5, ringR + 4.0, d);
    let paved = 0;
    for (const p of townPaved) paved = Math.max(paved, sm(p.width / 2 + 0.15, p.width / 2 - 0.15, distToPolyline(p.points, x, z)));
    const k = (j * size + i) * 4;
    ground[k] = Math.round(Math.min(1, usage) * 255); ground[k + 1] = Math.round(drift * 255); ground[k + 2] = Math.round(canopy * 255); ground[k + 3] = Math.round(exposed * 255);
    const court = usage * sm(trampled + 0.5, trampled - 1.0, d) * 0.12 * (1 - trail);
    // the spring's paths stay trodden snow only (discovered, not advertised): no laid stones
    const trailClass = l.def.purpose === 'stay' ? 0 : trail;
    classes[k] = 0; classes[k + 1] = Math.round(court * 255); classes[k + 2] = Math.round(trailClass * 255); classes[k + 3] = Math.round(paved * 255);
  }
  return { size, box, ground, classes };
}
