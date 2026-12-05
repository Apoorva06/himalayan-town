/**
 * A tiny geometry kit for the House of Fortune: boxes, turned (lathe) parts and cylinders with UVs in metres (the shared
 * material library tiles by metres), collected per material key and merged into one mesh per key (one draw call each).
 * Every vertex also gets a colour: a cheap baked light (warm pools near the lanterns, darker low corners), so the
 * interior reads as lamp-lit with at most two real lights.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

export type Group = 'shell' | 'roof' | 'ceiling' | 'interior' | 'veranda';
export interface Pool { x: number; y: number; z: number; strength: number; radius: number }

const tmp = new THREE.Vector3();

/** Box from min/max corners; UVs in metres on each face; optional subdivision (for smoother baked light on big faces). */
let bevel = 0;
/** Chamfer radius for the blocks that follow (furniture: a cheap rounded edge that catches the light); 0 = sharp. */
export function setBevel(r: number): void { bevel = r; }

export function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, step = 0): THREE.BufferGeometry {
  const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
  const seg = (v: number) => (step > 0 ? Math.max(1, Math.round(v / step)) : 1);
  const r = Math.min(bevel, sx * 0.3, sy * 0.3, sz * 0.3);
  // chamfer only pieces big enough to show it (tiny brass corners, rails and slats stay 12-triangle boxes)
  if (step === 0 && r > 0.002 && Math.min(sx, sy, sz) > 0.035) return chamfered(x0, x1, y0, y1, z0, z1, r);
  const g = new THREE.BoxGeometry(sx, sy, sz, seg(sx), seg(sy), seg(sz));
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const [w, h] = ax > 0.5 ? [sz, sy] : ay > 0.5 ? [sx, sz] : [sx, sy];
    // grain convention: the face's longer side runs along u (Poly Haven veneers have their grain along u)
    if (h > w) uv.setXY(i, uv.getY(i) * h, uv.getX(i) * w); else uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** A box with chamfered edges and corners: the convex hull of 24 points, 44 triangles; box-projected UVs in metres. */
function chamfered(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number): THREE.BufferGeometry {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
  const pts: THREE.Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    pts.push(new THREE.Vector3(cx + a * hx, cy + b * (hy - r), cz + c * (hz - r)));
    pts.push(new THREE.Vector3(cx + a * (hx - r), cy + b * hy, cz + c * (hz - r)));
    pts.push(new THREE.Vector3(cx + a * (hx - r), cy + b * (hy - r), cz + c * hz));
  }
  const g = new ConvexGeometry(pts);
  const pos = g.getAttribute('position'), n = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    // face axes; the longer box dimension of the two runs along u (grain convention, as in block())
    const [a, b, la, lb] = ax >= ay && ax >= az ? [pos.getZ(i), pos.getY(i), hz, hy] : ay >= az ? [pos.getX(i), pos.getZ(i), hx, hz] : [pos.getX(i), pos.getY(i), hx, hy];
    const [u, v] = lb > la ? [b, a] : [a, b];
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * Draped cloth over a round table: a flat top, then a skirt that falls and flares with soft folds that deepen towards the
 * hem. UVs in metres (u around, v down the drape) so library textiles tile at their real scale.
 */
export function drapedCloth(x: number, yTop: number, z: number, r: number, drop: number, folds = 11, seg = 56): THREE.BufferGeometry {
  const rows = 8, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const ring = (k: number) => {
    const t = k / rows;   // 0 at the table edge, 1 at the hem
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const fold = Math.sin(a * folds + Math.sin(a * 3) * 0.8) * 0.03 * t ** 1.3;
      const rr = r + 0.012 + t * 0.07 + fold;
      pos.push(x + Math.cos(a) * rr, yTop - t * drop - Math.max(0, fold) * 0.4, z + Math.sin(a) * rr);
      uv.push((i / seg) * Math.PI * 2 * r, t * drop + 0.02);
    }
  };
  // top disc (a fan) then the skirt rows
  pos.push(x, yTop + 0.004, z); uv.push(r, 0);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(x + Math.cos(a) * (r + 0.012), yTop + 0.004, z + Math.sin(a) * (r + 0.012)); uv.push(r + Math.cos(a) * r, r + Math.sin(a) * r); }
  for (let i = 0; i < seg; i++) idx.push(0, i + 2, i + 1);
  const base = seg + 2;
  for (let k = 0; k <= rows; k++) ring(k);
  for (let k = 0; k < rows; k++) for (let i = 0; i < seg; i++) {
    const a = base + k * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A curtain tied back: full width at the rail, gathered to a narrow tie, flaring again below; soft vertical folds.
 * Hangs in the x-y plane at depth z; `side` = which way the tie pulls (-1 left, +1 right).
 */
export function tiedCurtain(x0: number, x1: number, yTop: number, yBottom: number, tieY: number, side: number, z: number): THREE.BufferGeometry {
  const cols = 16, rows = 14, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const width = x1 - x0, anchor = side < 0 ? x0 : x1;
  for (let j = 0; j <= rows; j++) {
    const y = yTop - (j / rows) * (yTop - yBottom);
    const tieT = y >= tieY ? (yTop - y) / (yTop - tieY) : 1 - (tieY - y) / (tieY - yBottom) * 0.25;
    const w = width * (1 - 0.78 * Math.sin(Math.min(1, Math.max(0, tieT)) * Math.PI / 2));
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const x = anchor - side * u * w;
      const fz = Math.sin(u * Math.PI * 7) * (0.035 + 0.02 * (1 - tieT));
      pos.push(x, y, z + fz); uv.push(u * width * 1.4, yTop - y);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Turned part (lathe) from [radius, height] points, at (x, y, z). UVs: u around in metres, v up in metres. */
export function lathe(points: [number, number][], x: number, y: number, z: number, segments = 12): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), segments);
  const maxR = Math.max(...points.map((p) => p[0])), hgt = points[points.length - 1][1] - points[0][1];
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // grain along the turning (u = height), as a turned leg or post is cut along the grain
  for (let i = 0; i < uv.count; i++) { const around = uv.getX(i) * Math.PI * 2 * maxR, up = uv.getY(i) * hgt; uv.setXY(i, up, around); }
  return g.translate(x, y, z);
}

export function cylinder(x: number, y0: number, y1: number, z: number, r0: number, r1 = r0, segments = 10): THREE.BufferGeometry {
  return lathe([[0, 0], [r0, 0], [r1, y1 - y0], [0, y1 - y0]], x, y0, z, segments);
}

export function sphere(x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, w = 8, h = 5): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, w, h);
  g.scale(sx, sy, sz);
  return g.translate(x, y, z);
}

export function torus(x: number, y: number, z: number, r: number, tube: number, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 5, 16, arc);
  g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
  return g.translate(x, y, z);
}

/** A flat quad (w x h) with UVs 0..1 or a given rect, facing +z before rotation, centred at (x, y, z). */
export function quad(w: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, uvRect?: [number, number, number, number]): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  if (uvRect) {
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uvRect[0] + uv.getX(i) * (uvRect[2] - uvRect[0]), uvRect[1] + uv.getY(i) * (uvRect[3] - uvRect[1]));
  }
  g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
  return g.translate(x, y, z);
}

/** Rotate a geometry about the vertical axis through (cx, cz). */
export function turnY(g: THREE.BufferGeometry, angle: number, cx: number, cz: number): THREE.BufferGeometry {
  return g.translate(-cx, 0, -cz).rotateY(angle).translate(cx, 0, cz);
}

/** Collects parts per group and material key; bakes vertex light; merges. */
/** Material keys whose texture grain runs along v (the library's deodar-weathered set). */
const GRAIN_V = new Set(['timber']);

export class Kit {
  readonly parts = new Map<Group, Map<string, THREE.BufferGeometry[]>>();
  private pools: Pool[];
  private ambient: (y: number, x: number, z: number) => number;
  constructor(pools: Pool[], ambient: (y: number, x: number, z: number) => number) { this.pools = pools; this.ambient = ambient; }

  add(group: Group, mat: string, g: THREE.BufferGeometry, tint: THREE.ColorRepresentation = '#ffffff', bake = true): void {
    // the deodar set has its grain along v: turn its UVs so the grain follows each beam's length
    if (GRAIN_V.has(mat)) { const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); }
    const geo = g;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(tint);
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      let k = 1, warm = 0;
      if (bake) {
        k = this.ambient(tmp.y, tmp.x, tmp.z);
        for (const p of this.pools) {
          const d2 = (tmp.x - p.x) ** 2 + (tmp.y - p.y) ** 2 + (tmp.z - p.z) ** 2;
          warm += p.strength / (1 + d2 / (p.radius * p.radius));
        }
      }
      // baked pools in a warm white (about 2900 K), not orange
      col[i * 3] = base.r * k * (1 + warm * 0.3);
      col[i * 3 + 1] = base.g * k * (1 + warm * 0.25);
      col[i * 3 + 2] = base.b * k * (1 + warm * 0.17);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // merging needs the same attributes everywhere: position, normal, uv, color (no uv1, no groups)
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
    geo.clearGroups();
    let byMat = this.parts.get(group);
    if (!byMat) this.parts.set(group, (byMat = new Map()));
    const list = byMat.get(mat) ?? [];
    list.push(geo.index ? geo.toNonIndexed() : geo);
    byMat.set(mat, list);
  }

  merged(): Map<Group, Map<string, THREE.BufferGeometry>> {
    const out = new Map<Group, Map<string, THREE.BufferGeometry>>();
    for (const [group, byMat] of this.parts) {
      const m = new Map<string, THREE.BufferGeometry>();
      for (const [mat, list] of byMat) {
        const g = mergeGeometries(list, false);
        if (!g) throw new Error(`merge failed: ${group}/${mat}`);
        g.computeBoundingSphere();
        m.set(mat, g);
      }
      out.set(group, m);
    }
    return out;
  }
}
