/**
 * Stream geometry builders (three.js BufferGeometry from the pure layout): water ribbons, riverbed and banks, terrain,
 * retaining walls, paths, ice and the procedural rock shapes the instanced rocks share.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../seeded';
import type { Side } from '../config/stream';
import { bankAt, groundAt, isNear, nearest, profileHeight, trenchHalf, type Ground, type Sample } from './spline';
import type { Rock } from './layout';

const SPEED: Record<string, number> = { rocky: 1.0, spring_pool: 0.04, cafe: 0.22, calm: 0.32, cascade: 1.3, waterfall_far: 1 };
const BASE_FOAM: Record<string, number> = { rocky: 0.3, spring_pool: 0, cafe: 0, calm: 0.03, cascade: 0.5, waterfall_far: 0 };

function hash2(x: number, z: number) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
}

/**
 * One section's water surface. Local frame (x, -z, y - planeY) so the mesh can be a Reflector rotated -90 deg about x.
 * `stillness` 0..1 calms the flow (pool and mirror reaches).
 */
export function waterGeometry(g: Ground, i0: number, i1: number, boulders: Rock[], planeY: number, across = 8): THREE.BufferGeometry {
  const S = g.samples;
  const pos: number[] = [], flow: number[] = [], foam: number[] = [], depth: number[] = [], index: number[] = [];
  const near = boulders.filter((b) => b.inFlow);
  for (let i = i0; i <= i1; i++) {
    const s = S[i];
    const hw = s.width / 2;
    const speed = SPEED[s.character] + Math.min(1.2, s.slope * 3);
    for (let k = 0; k <= across; k++) {
      const d = -hw + (2 * hw * k) / across;
      const x = s.x + s.nx * d, z = s.z + s.nz * d;
      let fx = s.tx * speed, fz = s.tz * speed;
      let fm = BASE_FOAM[s.character] * (0.4 + 0.6 * Math.abs(d / hw)) + Math.max(0, Math.min(0.75, (s.slope - 0.08) * 1.6));
      // potential flow around each nearby boulder (a cylinder): the water bends around it, foams at its nose and in its wake
      for (const b of near) {
        const rx = x - b.x, rz = z - b.z, r2 = rx * rx + rz * rz;
        if (r2 > (b.r * 3.2) ** 2) continue;
        const R2 = b.r * b.r * 1.1;
        const ax = rx * s.tx + rz * s.tz, ay = rx * -s.tz + rz * s.tx; // along / across the flow
        const q = Math.max(r2, R2);
        const vx = 1 - (R2 * (ax * ax - ay * ay)) / (q * q), vy = -(R2 * 2 * ax * ay) / (q * q);
        fx = (s.tx * vx - s.tz * vy) * speed;
        fz = (s.tz * vx + s.tx * vy) * speed;
        const dist = Math.sqrt(r2);
        // a little at the nose, mostly a torn wake trailing downstream (white water, not rings)
        fm += Math.max(0, 1 - (dist - b.r) / (b.r * 0.6)) * 0.3 * (ax < 0 ? 1 : 0.4);
        if (ax > 0 && Math.abs(ay) < b.r * 1.4) fm += 0.6 * Math.exp(-ax / (b.r * 4)) * (1 - Math.abs(ay) / (b.r * 1.4));
      }
      pos.push(x, -z, s.level - planeY + 0.0);
      flow.push(fx, fz);
      foam.push(Math.min(1, fm));
      depth.push(Math.max(0, s.level - profileHeight(g.cfg, s, d)));
    }
  }
  const row = across + 1;
  for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < across; k++) {
    const a = i * row + k, b = a + 1, c = a + row, d = c + 1;
    index.push(a, b, c, b, d, c); // faces local +z (world up once rotated)
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  geo.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam, 1));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** Lateral stations across the corridor, village side positive: bed (inner) and bank (outer) parts. */
function stations(g: Ground, s: Sample, part: 'bed' | 'bank'): { d: number; y: number; wall?: boolean }[] {
  const hw = s.width / 2;
  const out: { d: number; y: number }[] = [];
  const sides: Side[] = ['forest', 'village'];
  const half = (side: Side) => trenchHalf(g.cfg, s, side);
  if (part === 'bed') {
    const inner = (side: Side) => hw + bankAt(g.cfg, s, side).run * 0.45;
    const ds = [-inner('forest'), -(hw + bankAt(g.cfg, s, 'forest').run * 0.2), -hw, -hw * 0.6, 0, hw * 0.6, hw, hw + bankAt(g.cfg, s, 'village').run * 0.2, inner('village')];
    for (const d of ds) out.push({ d, y: profileHeight(g.cfg, s, d) });
    return out;
  }
  // bank: from the bed's outer edge to the bank top, (a wall drop), then a skirt of ground
  const res: { d: number; y: number; wall?: boolean }[] = [];
  for (const side of sides) {
    const sign = side === 'village' ? 1 : -1;
    const bank = bankAt(g.cfg, s, side);
    const list: { d: number; y: number; wall?: boolean }[] = [];
    for (const f of [0.45, 0.65, 0.85, 1]) list.push({ d: sign * (hw + bank.run * f), y: profileHeight(g.cfg, s, sign * (hw + bank.run * f - 1e-4)) });
    // always one wall station (a zero-height step where there is no wall) so every cross-section has the same columns
    list.push({ d: sign * (half(side) + 0.001), y: bank.wall > 0.02 ? bank.ground : bank.top, wall: bank.wall > 0.02 });
    for (const f of [0.8, 2.2]) {
      const d = sign * (half(side) + f);
      const p = { x: s.x + s.nx * d, z: s.z + s.nz * d };
      list.push({ d, y: groundAt(g, p.x, p.z) });
    }
    res.push(...(sign < 0 ? list.reverse() : list));
  }
  // forest side listed outer->inner, then village inner->outer; split into two strips by the caller
  return res;
}

/** The riverbed (stone) or the banks (earth and moss) as ribbons along the near stream. aWater = local water level. */
export function corridorGeometry(g: Ground, part: 'bed' | 'bank', seed = 3): THREE.BufferGeometry {
  const S = g.samples.filter((s) => isNear(s.character));
  const rnd = seeded(seed);
  const pos: number[] = [], uv: number[] = [], water: number[] = [], index: number[] = [];
  let base = 0;
  const strips = part === 'bed' ? 1 : 2;
  for (let strip = 0; strip < strips; strip++) {
    let cols = 0;
    S.forEach((s) => {
      let st = stations(g, s, part);
      if (part === 'bank') { const mid = st.length / 2; st = strip === 0 ? st.slice(0, mid) : st.slice(mid); }
      cols = st.length;
      for (const p of st) {
        const x = s.x + s.nx * p.d, z = s.z + s.nz * p.d;
        // a little irregularity above the waterline, none under the cafe shore (its view line is checked)
        const j = p.y > s.level + 0.05 && s.cafe < 0.05 && !p.wall ? (vnoise(x * 0.9, z * 0.9) - 0.5) * 0.12 : 0;
        pos.push(x, p.y + j, z);
        uv.push(x, z);
        water.push(s.level);
      }
    });
    for (let i = 0; i < S.length - 1; i++) {
      // skip the segment that jumps from the far waterfall
      if (Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z) > 3) continue;
      for (let k = 0; k < cols - 1; k++) {
        const a = base + i * cols + k, b = a + 1, c = a + cols, d = c + 1;
        index.push(a, b, c, b, d, c);
      }
    }
    base += S.length * cols;
  }
  void rnd;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aWater', new THREE.Float32BufferAttribute(water, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // the riverbed normals face up whichever way the strip winds
  const n = geo.getAttribute('normal');
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return geo;
}

/** Terrain grid around the stream (1 m), lowered under the corridor so the banks cover it. */
export function terrainGeometry(g: Ground, box: { x0: number; x1: number; z0: number; z1: number }, step = 1): THREE.BufferGeometry {
  const nx = Math.round((box.x1 - box.x0) / step) + 1, nz = Math.round((box.z1 - box.z0) / step) + 1;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), water = new Float32Array(nx * nz).fill(-100);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = box.x0 + i * step, z = box.z0 + j * step, o = j * nx + i;
    let y = groundAt(g, x, z);
    const n = nearest(g.samples, x, z);
    if (Number.isFinite(n.d)) {
      const side: Side = n.d >= 0 ? 'village' : 'forest';
      const half = trenchHalf(g.cfg, n.sample, side);
      if (Math.abs(n.d) < half + 2.0) y -= Math.abs(n.d) < half ? 0.5 : 0.12;
    }
    pos.set([x, y + (vnoise(x * 0.35, z * 0.35) - 0.5) * 0.08, z], o * 3);
    uv.set([x, z], o * 2);
  }
  const index: number[] = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aWater', new THREE.BufferAttribute(water, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Retaining walls: a stone face where a bank top is lower than the ground behind it, with a capstone ledge. */
export function wallGeometry(g: Ground): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], water: number[] = [], index: number[] = [];
  let prev: number | null = null, along = 0;
  const S = g.samples.filter((s) => isNear(s.character));
  S.forEach((s, i) => {
    const bank = bankAt(g.cfg, s, 'village');
    if (bank.wall < 0.05) { prev = null; return; }
    const d = trenchHalf(g.cfg, s, 'village') - 0.04;
    const x = s.x + s.nx * d, z = s.z + s.nz * d;
    const xb = x + s.nx * 0.35, zb = z + s.nz * 0.35;
    if (i > 0) along += Math.hypot(s.x - S[i - 1].x, s.z - S[i - 1].z);
    const v = pos.length / 3;
    // face (top, foot), cap (front, back)
    pos.push(x, bank.ground + 0.06, z, x, bank.top - 0.15, z, x, bank.ground + 0.06, z, xb, bank.ground + 0.06, zb);
    uv.push(along, bank.ground, along, bank.top, along, 0, along, 0.35);
    water.push(s.level, s.level, s.level, s.level);
    if (prev !== null) index.push(prev, prev + 1, v, v, prev + 1, v + 1, prev + 2, v + 2, prev + 3, prev + 3, v + 2, v + 3);
    prev = v;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aWater', new THREE.Float32BufferAttribute(water, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Flat path ribbons laid on the ground (a few centimetres up). */
export function pathGeometry(g: Ground): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (const path of g.cfg.paths) {
    const pts: [number, number][] = [];
    for (let i = 0; i < path.points.length - 1; i++) {
      const [ax, az] = path.points[i], [bx, bz] = path.points[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    pts.push(path.points[path.points.length - 1]);
    const start = pos.length / 3;
    let along = 0;
    pts.forEach(([x, z], i) => {
      const [px, pz] = pts[Math.max(0, i - 1)], [qx, qz] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(qx - px, qz - pz) || 1, nx = -(qz - pz) / l, nz = (qx - px) / l;
      if (i > 0) along += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const w = path.width / 2 * (0.9 + 0.2 * vnoise(x, z));
      for (const sgn of [-1, 1]) {
        const vx = x + nx * w * sgn, vz = z + nz * w * sgn;
        const onBridge = vx > g.cfg.bridge.x0 - 0.2 && vx < g.cfg.bridge.x1 + 0.2 && Math.abs(vz - g.cfg.bridge.z) < g.cfg.bridge.width;
        pos.push(vx, onBridge ? -50 : groundAt(g, vx, vz) + 0.03, vz);
        uv.push(vx, vz);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const a = start + i * 2;
      if (pos[(a) * 3 + 1] < -40 || pos[(a + 2) * 3 + 1] < -40) continue; // no path on the bridge deck
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Thin, irregular ice at the chosen calm edges: a strip from the water's edge inwards, with a ragged inner edge. */
export function iceGeometry(g: Ground, amount: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], index: number[] = [];
  for (const e of g.cfg.iceEdges) {
    const S = g.samples.filter((s) => s.u >= e.from && s.u <= e.to);
    if (S.length < 2) continue;
    const sign = e.side === 'village' ? 1 : -1;
    const start = pos.length / 3;
    S.forEach((s, i) => {
      const t = i / (S.length - 1);
      const taper = Math.sin(Math.PI * t) ** 0.6;
      const hw = s.width / 2;
      const reach = Math.min(hw * 0.7, e.reach * amount * taper * (0.55 + 0.9 * vnoise(s.x * 2.3, s.z * 2.3)));
      for (const f of [1.02, 0.5, 0]) {
        const d = sign * (hw * 1.02 - reach * (1 - f) - (f === 1.02 ? 0 : 0));
        const dd = f === 1.02 ? sign * hw * 1.04 : sign * (hw - reach * (1 - f));
        void d;
        pos.push(s.x + s.nx * dd, s.level + 0.012, s.z + s.nz * dd);
        const alpha = f === 0 ? 0.0 : f === 0.5 ? 0.55 : 0.8;
        col.push(0.82, 0.9, 0.96, alpha * Math.min(1, amount * 1.5));
      }
    });
    for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < 2; k++) {
      const a = start + i * 3 + k, b = a + 1, c = a + 3, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const n = geo.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return geo;
}

/** A hand-made looking rock: a displaced icosphere, flattened underneath. variant 1 is more angular (a split block). */
export function rockGeometry(variant: 0 | 1, detail = 2, seed = 5): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const p = geo.getAttribute('position');
  const rnd = seeded(seed + variant * 17);
  const lobes = Array.from({ length: 6 }, () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let r = 1;
    for (const l of lobes) r += (variant ? 0.16 : 0.1) * Math.max(0, v.dot(l)) ** (variant ? 6 : 2);
    r += (hash2(v.x * 3.1 + v.z, v.y * 3.7) - 0.5) * (variant ? 0.12 : 0.06);
    if (variant) {
      // flat facets: pull towards the nearest of a few planes
      const f = Math.max(Math.abs(v.x), Math.abs(v.y) * 1.2, Math.abs(v.z));
      r = THREE.MathUtils.lerp(r, r / f * 0.8, 0.45);
    }
    v.multiplyScalar(r);
    if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.3; // sits on the ground
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  // weld the icosphere so the normals are smooth (no faceted look)
  const welded = mergeVertices(geo);
  return finishRock(welded);
}

function finishRock(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geo.getAttribute('position');
  // world-ish UVs from a box projection so the library rock texture tiles at a natural size
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uv[i * 2] = x + z * 0.7;
    uv[i * 2 + 1] = y + z * 0.3;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Instance matrices for a list of rocks. */
export function rockMatrices(rocks: Rock[]): THREE.Matrix4[] {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return rocks.map((r) => {
    e.set(r.tilt, r.rot, r.tilt * 0.6);
    q.setFromEuler(e);
    return m.clone().compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.r, r.r * r.h, r.r * (0.85 + 0.3 * hash2(r.x, r.z))));
  });
}
