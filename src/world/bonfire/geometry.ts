/**
 * Own-work procedural geometry for the bonfires (no downloaded models): split firewood with bark, sawn and split faces and
 * end grain; weathered stones; the coal bed; benches on stumps; draped blankets. Deterministic (seeded), so every visit
 * and every client builds the same clearing.
 *
 * Wood carries per-vertex data the wood shader reads (materials.ts):
 * - aPart: 0 = bark, 1 = split or sawn face (pale grain), 2 = end grain (rings);
 * - aChar: 0..1 how burnt this point is (1 = the end that sits in the fire);
 * - aRing: the end-grain ring coordinate (distance from the heart, metres) and the grain direction coordinate.
 * Stones carry a vertex colour (baked ambient occlusion: darker underneath and in crevices).
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- seeded randomness and noise ---------- */

export function rng(seed: number): () => number {
  let s = (Math.floor(seed * 9973) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const h3 = (x: number, y: number, z: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453; return v - Math.floor(v); };
/** Smooth 3D value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (i: number, j: number, k: number) => h3(xi + i, yi + j, zi + k, seed);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export const fbm3 = (x: number, y: number, z: number, seed = 0) => 0.55 * noise3(x, y, z, seed) + 0.3 * noise3(x * 2.03, y * 2.03, z * 2.03, seed + 7) + 0.15 * noise3(x * 4.1, y * 4.1, z * 4.1, seed + 13);

/* ---------- wood ---------- */

export type Split = 'round' | 'half' | 'quarter' | 'third';
export interface LogOptions {
  length: number; radius: number; split?: Split; seed: number;
  /** burnt amount at the +x end and at the -x end (0..1) */
  charPlus?: number; charMinus?: number;
  /** how far along the log the burn reaches from each end (0..1 of the length) */
  charReach?: number;
  /** tapered, burnt-away end at +x (a log half consumed) */
  eaten?: number;
  segments?: number;
  /** no bend along the length (seats) */
  straight?: boolean;
}

interface Part { pos: number[]; nor?: number[]; uv: number[]; part: number[]; char: number[]; ring: number[]; idx: number[] }
const newPart = (): Part => ({ pos: [], uv: [], part: [], char: [], ring: [], idx: [] });
function partGeometry(p: Part): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(p.part, 1));
  g.setAttribute('aChar', new THREE.Float32BufferAttribute(p.char, 1));
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(p.ring, 2));
  g.setIndex(p.idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A piece of firewood or a sitting log along the x axis, centred on the origin, resting with its lowest point near y = 0
 * when placed at y = radius (the caller positions it). The cross-section is a lumpy circle, or a split piece (half,
 * third, quarter) with flat pale faces.
 */
export function logGeometry(o: LogOptions): THREE.BufferGeometry {
  const r = rng(o.seed);
  const L = o.length, R = o.radius, seg = o.segments ?? Math.max(4, Math.round(L / 0.12));
  const split = o.split ?? 'round';
  const arc = split === 'round' ? Math.PI * 2 : split === 'half' ? Math.PI : split === 'third' ? (Math.PI * 2) / 3 : Math.PI / 2;
  const a0 = split === 'round' ? 0 : -arc / 2 + Math.PI / 2; // split pieces: bark on top, faces down
  const around = split === 'round' ? 14 : Math.max(5, Math.round(14 * arc / (Math.PI * 2)) + 2);
  const charP = o.charPlus ?? 0, charM = o.charMinus ?? 0, reach = o.charReach ?? 0.35, eaten = o.eaten ?? 0;
  const seed = r() * 100;
  // radius at angle and length position (bark lumps, a slight bend, a knot or two)
  const knot = [r(), r() * Math.PI * 2];
  const radius = (t: number, ang: number) => {
    let k = R * (0.92 + 0.12 * noise3(t * 3, Math.cos(ang) * 1.5, Math.sin(ang) * 1.5, seed) + 0.04 * Math.sin(ang * 7 + t * 2 + seed));
    const dk = Math.hypot(t - knot[0], (Math.atan2(Math.sin(ang - knot[1]), Math.cos(ang - knot[1]))) * 0.25);
    k += R * 0.12 * Math.max(0, 1 - dk * 12);
    // a burnt-away end tapers and roughens
    if (eaten > 0) { const e = Math.max(0, (t - (1 - eaten)) / eaten); k *= 1 - 0.35 * e * (0.6 + 0.8 * noise3(ang * 2, t * 9, 0, seed + 3)); }
    return k;
  };
  const bend = (t: number) => (o.straight ? 0 : (noise3(t * 1.3, seed, 0, 5) - 0.5) * R * 0.5);
  const charAt = (t: number) => Math.max(charP * Math.max(0, 1 - (1 - t) / Math.max(0.05, reach)), charM * Math.max(0, 1 - t / Math.max(0.05, reach)));
  const pt = (t: number, ang: number, rr: number): [number, number, number] => [(t - 0.5) * L, Math.sin(ang) * rr + bend(t), Math.cos(ang) * rr];

  // bark: (seg + 1) x (around + 1) grid over the arc
  const bark = newPart();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    for (let j = 0; j <= around; j++) {
      const ang = a0 + (j / around) * arc;
      const rr = radius(t, ang);
      bark.pos.push(...pt(t, ang, rr));
      bark.uv.push((j / around) * arc * R / 0.35, t * L / 0.5);
      bark.part.push(0); bark.char.push(charAt(t)); bark.ring.push(rr, t * L);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < around; j++) {
    const a = i * (around + 1) + j, b = a + around + 1;
    bark.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const parts = [partGeometry(bark)];

  // split faces (flat, pale): from the heart to the bark edge on each side of the arc
  if (split !== 'round') {
    for (const side of [0, 1]) {
      const f = newPart();
      const ang = side === 0 ? a0 : a0 + arc;
      const rows = 3;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        for (let k = 0; k <= rows; k++) {
          const s = k / rows;
          const rr = radius(t, ang) * s;
          const p = pt(t, ang, rr);
          // splitting leaves a slightly uneven, fibrous face
          p[1] += (noise3(t * 6, s * 3, side, seed + 11) - 0.5) * R * 0.08;
          f.pos.push(...p);
          f.uv.push(s * R / 0.3, t * L / 0.6);
          f.part.push(1); f.char.push(charAt(t)); f.ring.push(rr, t * L);
        }
      }
      for (let i = 0; i < seg; i++) for (let k = 0; k < rows; k++) {
        const a = i * (rows + 1) + k, b = a + rows + 1;
        if (side === 0) f.idx.push(a, a + 1, b, a + 1, b + 1, b); else f.idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
      parts.push(partGeometry(f));
    }
  }
  // end caps (end grain with rings)
  for (const end of [0, 1]) {
    const c = newPart();
    const t = end;
    const hub = pt(t, 0, 0);
    // the heart of a split piece is at the arc's apex, the cap is a fan from it
    c.pos.push(...hub); c.uv.push(0, 0); c.part.push(2); c.char.push(charAt(t)); c.ring.push(0, t * L);
    for (let j = 0; j <= around; j++) {
      const ang = a0 + (j / around) * arc;
      const rr = radius(t, ang);
      const p = pt(t, ang, rr);
      p[0] += (r() - 0.5) * R * 0.15; // saw or axe cut, not perfectly square
      c.pos.push(...p); c.uv.push(Math.sin(ang) * rr / 0.3, Math.cos(ang) * rr / 0.3); c.part.push(2); c.char.push(charAt(t)); c.ring.push(rr, t * L);
    }
    for (let j = 0; j < around; j++) { if (end === 0) c.idx.push(0, j + 2, j + 1); else c.idx.push(0, j + 1, j + 2); }
    parts.push(partGeometry(c));
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** A plank (sawn, weathered) for a bench seat: length along x, width along z, thickness along y, top at y = 0. */
export function plankGeometry(length: number, width: number, thick: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(length, thick, width, Math.max(4, Math.round(length / 0.2)), 1, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const s = rng(seed)() * 50;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // hand-hewn: edges wander, the top dips a little where people sit
    const e = (noise3(x * 2.2, z * 3, 0, s) - 0.5) * 0.025;
    p.setXYZ(i, x, y - thick / 2 + (y > 0 ? -Math.sin((x / length + 0.5) * Math.PI * 2) * 0.004 : 0), z + Math.sign(z) * e);
  }
  g.computeVertexNormals();
  const n = p.count, part = new Float32Array(n).fill(3), char = new Float32Array(n), ring = new Float32Array(n * 2);
  const nor = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    if (Math.abs(nor.getX(i)) > 0.7) part[i] = 2; // sawn ends show end grain
    ring[i * 2] = Math.hypot(p.getY(i) + thick * 0.5 + 0.12, p.getZ(i)); ring[i * 2 + 1] = p.getX(i);
  }
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) uv.setXY(i, p.getZ(i) / 0.6 + p.getY(i) / 0.6, p.getX(i) / 0.6);
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  g.setAttribute('aChar', new THREE.BufferAttribute(char, 1));
  g.setAttribute('aRing', new THREE.BufferAttribute(ring, 2));
  g.clearGroups();
  return g;
}

/** Puts a wood piece in place: yaw about y, roll (about its own length), pitch (one end up), then position. */
export function placed(g: THREE.BufferGeometry, at: [number, number, number], yaw = 0, pitch = 0, roll = 0): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, pitch, 'YZX')), new THREE.Vector3(1, 1, 1));
  return g.applyMatrix4(m);
}

/* ---------- stones ---------- */

export interface StoneOptions { size: [number, number, number]; seed: number; flatBottom?: number; roughness?: number; detail?: number }
/** A weathered stone: a lumpy, slightly faceted ball with a flattened base, sized in metres. Vertex colour = baked AO. */
export function stoneGeometry(o: StoneOptions): THREE.BufferGeometry {
  // shared vertices (indexed), so the stone is smoothly shaded, not faceted
  const ico = new THREE.IcosahedronGeometry(1, o.detail ?? 3);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico, 1e-4);
  ico.dispose();
  const p = g.attributes.position as THREE.BufferAttribute;
  const r = rng(o.seed), s = r() * 100, rough = o.roughness ?? 1;
  // a couple of broad planes cut into it, like a split or worn face
  // broken, weathered faces: several planes at every angle, some deep (angular local stone, not a pebble)
  const nCuts = 5 + Math.floor(r() * 3);
  const cuts = Array.from({ length: nCuts }, (_, i) => { const v = new THREE.Vector3(r() - 0.5, i === 0 ? 1 : r() - 0.4, r() - 0.5).normalize(); return { v, d: (i === 0 ? 0.5 : 0.48) + r() * 0.24 }; });
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1 + rough * (0.36 * (fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, s) - 0.5) + 0.1 * (noise3(v.x * 5, v.y * 5, v.z * 5, s + 3) - 0.5) + 0.035 * (noise3(v.x * 14, v.y * 14, v.z * 14, s + 5) - 0.5));
    // worn, split faces: broad flattish planes with softened edges (weathered local stone, not river pebbles)
    for (const c of cuts) { const d = v.dot(c.v) * k; if (d > c.d) k -= (d - c.d) * 0.97; }
    v.multiplyScalar(k);
    const fb = o.flatBottom ?? 0.25;
    if (v.y < -fb) v.y = -fb - (v.y + fb) * 0.15;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // the cuts shrink the stone: scale it back to the size asked for (its extent, not its radius before cutting)
  g.computeBoundingBox();
  const bb = g.boundingBox!, ext = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
  g.scale((2 * o.size[0]) / ext[0], (2 * o.size[1]) / ext[1], (2 * o.size[2]) / ext[2]);
  g.computeVertexNormals();
  // baked AO: dark at the contact with the ground and in hollows
  const col = new Float32Array(p.count * 3);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
  for (let i = 0; i < p.count; i++) {
    const h = (p.getY(i) - minY) / Math.max(1e-3, maxY - minY);
    const cav = noise3(p.getX(i) * 9, p.getY(i) * 9, p.getZ(i) * 9, s + 9);
    const ao = Math.min(1, 0.42 + 0.75 * Math.sqrt(h)) * (0.86 + 0.14 * cav);
    col.set([ao, ao, ao], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(0, -minY, 0); // sits on y = 0
  g.computeBoundingSphere();
  return g;
}

/* ---------- the coal bed ---------- */

/** A low, lumpy mound of charcoal and ash (radius R), centre highest. aRing.x = distance from the centre. */
export function coalBedGeometry(R: number, seed: number, height = 0.09): THREE.BufferGeometry {
  const rings = 10, around = 40;
  const s = rng(seed)() * 100;
  const pos: number[] = [], uv: number[] = [], ring: number[] = [], idx: number[] = [];
  pos.push(0, height, 0); uv.push(0.5, 0.5); ring.push(0, 0);
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2;
      const edge = R * (0.9 + 0.2 * noise3(Math.cos(a) * 2, Math.sin(a) * 2, 0, s));
      const rr = (i / rings) * edge;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const t = rr / edge;
      const lumps = (fbm3(x * 9, z * 9, 0, s + 2) - 0.45) * 0.05 * (1 - t * 0.5);
      const y = height * (1 - t * t) * (0.8 + 0.4 * noise3(x * 3, z * 3, 1, s)) + lumps * (1 - t) + 0.006;
      pos.push(x, Math.max(0.004, y), z); uv.push(0.5 + x / (2 * R), 0.5 + z / (2 * R)); ring.push(rr, t);
    }
  }
  for (let j = 0; j < around; j++) idx.push(0, 1 + j, 1 + ((j + 1) % around));
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < around; j++) {
    const a = 1 + i * around + j, b = 1 + i * around + ((j + 1) % around), c = a + around, d = b + around;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------- blankets ---------- */

/**
 * A blanket thrown over a bench or log: a cloth `w` metres wide (along the seat) and `l` long (across it). It lies on the
 * seat top (`profile(z)` = the seat's height at depth z, `half` = half the seat's depth), rolls softly over the front and
 * back edges and hangs down with folds that grow towards the hem, never reaching the ground.
 * uv: u along the width (0..1), v along the length (0..1), so the woven band sits at the ends.
 */
export function blanketGeometry(w: number, l: number, profile: (z: number) => number, seed: number, half = 0.18): THREE.BufferGeometry {
  const nx = 18, nz = 40;
  const g = new THREE.PlaneGeometry(w, l, nx, nz);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const s = rng(seed)() * 50;
  const top = profile(0), R = 0.045, maxHang = Math.max(0.05, top - 0.06);
  // a little sideways shift of the whole cloth so it is not centred like a placemat
  // thrown over the front edge (towards the fire): most of it hangs in front, the back end lies on the seat
  const shift = l * (0.22 + 0.1 * noise3(s, 1, 2));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const sz = p.getZ(i) + shift; // distance along the cloth
    const side = Math.sign(sz) || 1, a = Math.abs(sz);
    let y: number, z: number;
    const lie = half - R * 0.5;
    // on the seat: soft wrinkles and the thickness of a folded cloth
    if (a <= lie) { y = profile(sz) + 0.014 + 0.012 * noise3(x * 6, sz * 6, s + 1) + 0.008 * Math.sin(x * 14 + sz * 5 + s); z = sz; }
    else {
      const over = a - lie, arc = (Math.PI / 2) * R;
      if (over < arc) { const phi = over / R; y = top + 0.012 - R * (1 - Math.cos(phi)); z = side * (lie + R * Math.sin(phi)); }
      else {
        const hang = Math.min(over - arc, maxHang + 0.25);
        const k = Math.min(1, hang / 0.3);
        // folds: a few soft vertical pleats, deeper towards the hem, each blanket its own
        const fold = (Math.sin(x * 9 + s) * 0.6 + Math.sin(x * 21 + s * 2) * 0.4) * 0.06 * k + (noise3(x * 3, hang * 4, s) - 0.5) * 0.05 * k;
        y = top + 0.012 - R - Math.min(hang, maxHang);
        // the hem flares out a little and the extra length gathers on the ground side
        z = side * (lie + R + 0.015 + fold + Math.max(0, hang - maxHang) * 0.5 + hang * 0.06);
      }
    }
    p.setXYZ(i, x + (noise3(sz * 2, x, s + 3) - 0.5) * 0.02, Math.max(0.025, y), z);
  }
  g.computeVertexNormals();
  return g;
}
