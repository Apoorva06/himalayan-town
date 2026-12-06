/**
 * Geometry kit for the shops: the House of Fortune's metre-UV primitives (block, lathe, cylinder, sphere, quad) plus a few
 * shop shapes (slabs from four corners, gable triangles, hanging cloth, a sagging canopy). Parts are collected per group and
 * material key and merged (one draw call per key per group). Every vertex gets a colour: baked warm pools and soft
 * ambient occlusion, so the shops read as lamp-lit without real lights.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export { block, cylinder, lathe, quad, setBevel, sphere, torus } from '../houseOfFortune/kit';

export type Group = 'shell' | 'interior' | 'snow' | 'far' | 'farSnow';
export interface Pool { x: number; y: number; z: number; strength: number; radius: number }

const tmp = new THREE.Vector3();
/** Material keys whose texture grain runs along v (the deodar sets): UVs turned so the grain follows each beam. */
const GRAIN_V = new Set(['timber']);

/** A slab between four top corners (counter-clockwise seen from above), extruded down by `thick`. UVs in metres (planar). */
export function slab(c: [number, number, number][], thick: number): THREE.BufferGeometry {
  const top = c.map((p) => new THREE.Vector3(...p));
  const bot = top.map((p) => p.clone().setY(p.y - thick));
  const pos: number[] = [], uv: number[] = [];
  const face = (a: THREE.Vector3, b: THREE.Vector3, cc: THREE.Vector3, d: THREE.Vector3) => {
    // planar UVs along the face's own edges (metres)
    const u = b.clone().sub(a), v = d.clone().sub(a), lu = u.length() || 1, lv = v.length() || 1;
    const uvOf = (p: THREE.Vector3) => { const q = p.clone().sub(a); return [q.dot(u) / lu, q.dot(v) / lv]; };
    for (const p of [a, b, cc, a, cc, d]) { pos.push(p.x, p.y, p.z); uv.push(...uvOf(p)); }
  };
  face(top[0], top[1], top[2], top[3]);
  face(bot[3], bot[2], bot[1], bot[0]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(bot[i], bot[j], top[j], top[i]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** A flat triangle (a gable) with both faces, UVs in metres in its plane (x along u, y along v). */
export function triangle(a: [number, number, number], b: [number, number, number], c: [number, number, number]): THREE.BufferGeometry {
  const pos = [...a, ...b, ...c, ...a, ...c, ...b];
  const uv = [a[0], a[1], b[0], b[1], c[0], c[1], a[0], a[1], c[0], c[1], b[0], b[1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/**
 * A shawl hanging over a rail: two layers falling from the rail (front longer than back), soft vertical folds that deepen
 * towards the hem, a little sway. Rail along x at the origin; UVs in metres.
 */
export function hangingCloth(w: number, dropFront: number, dropBack: number, seed = 1, cols = 10, rows = 8): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  const layer = (drop: number, side: number) => {
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols, x = (u - 0.5) * w * (1 - 0.08 * t);
        const fold = Math.sin(u * Math.PI * (3 + (seed % 3)) + seed) * 0.025 * (0.3 + t);
        const z = side * (0.02 + 0.03 * Math.sin(t * Math.PI * 0.5)) + fold;
        pos.push(x, -t * drop - 0.015, z);
        uv.push(u * w, (side > 0 ? 0 : 2) + t * drop);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = base + j * (cols + 1) + i, b = a + cols + 1;
      if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    base += (rows + 1) * (cols + 1);
  };
  layer(dropFront, 1);
  layer(dropBack, -1);
  // the fold over the rail: a half tube
  for (let k = 0; k <= 4; k++) {
    const a = Math.PI * (k / 4);
    for (let i = 0; i <= cols; i++) { const u = i / cols; pos.push((u - 0.5) * w, Math.sin(a) * 0.022 - 0.005, Math.cos(a) * 0.022); uv.push(u * w, 1.9 + k * 0.01); }
  }
  for (let k = 0; k < 4; k++) for (let i = 0; i < cols; i++) {
    const a = base + k * (cols + 1) + i, b = a + cols + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A cloth canopy: from the wall (z0, y0) out to (z1, y1), sagging between the rods, with a scalloped valance at the front.
 * stripes > 0 paints alternating bands along x (vertex colour), for the striped pop-up canopy.
 */
export function canopyCloth(x0: number, x1: number, z0: number, y0: number, z1: number, y1: number, valance = 0.18): THREE.BufferGeometry {
  const cols = 16, rows = 6, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const w = x1 - x0;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, x = x0 + u * w;
      const sag = Math.sin(t * Math.PI) * 0.06 + Math.abs(Math.sin(u * Math.PI * 3)) * 0.025 * t;
      pos.push(x, y0 + (y1 - y0) * t - sag, z0 + (z1 - z0) * t);
      uv.push(u * w, t * Math.hypot(z1 - z0, y1 - y0));
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  // valance: a hanging strip with scallops
  const vb = pos.length / 3, vcols = cols * 2;
  for (let j = 0; j <= 1; j++) for (let i = 0; i <= vcols; i++) {
    const u = i / vcols, x = x0 + u * w;
    const drop = j === 0 ? 0 : valance * (0.65 + 0.35 * Math.abs(Math.cos(u * Math.PI * (vcols / 2))));
    pos.push(x, y1 - drop, z1 + 0.005); uv.push(u * w, j * valance);
  }
  for (let i = 0; i < vcols; i++) { const a = vb + i, b = a + vcols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Soft snow on a sloping board or cloth: a pillow-shaped layer (thickest in the middle, feathered to nothing at the edges)
 * from the back edge (zb, yb) to the front edge (zf, yf), and a rounded roll overhanging the front.
 */
export function softSnow(x0: number, x1: number, zb: number, yb: number, zf: number, yf: number, thick = 0.07): THREE.BufferGeometry {
  const cols = 14, rows = 5, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows, h = thick * Math.pow(Math.sin(Math.PI * u), 0.35) * Math.pow(Math.sin(Math.PI * (0.15 + 0.85 * v)), 0.5);
    pos.push(x0 + (x1 - x0) * u, yb + (yf - yb) * v + h, zb + (zf - zb) * v); uv.push(u * (x1 - x0), v);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const roll = new THREE.CapsuleGeometry(thick * 0.55, (x1 - x0) * 0.9, 3, 7).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, yf + thick * 0.35, zf + 0.01);
  const merged = mergeGeometries([g.toNonIndexed(), roll.toNonIndexed()], false)!;
  return merged;
}

/** Remap a geometry's 0..1 UVs into an atlas rect. */
export function atlasUV(g: THREE.BufferGeometry, r: [number, number, number, number], flipU = false): THREE.BufferGeometry {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const u = flipU ? 1 - uv.getX(i) : uv.getX(i);
    uv.setXY(i, r[0] + u * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
  }
  return g;
}

export class ShopKit {
  readonly parts = new Map<Group, Map<string, THREE.BufferGeometry[]>>();
  pools: Pool[] = [];
  /** Warm-white tint of the inside (the shop's palette), multiplied into the 'interior' group's baked colours. */
  glow: THREE.Color | null = null;
  /** Ambient occlusion-ish factor by position (darker low and deep inside). */
  ambient: (x: number, y: number, z: number) => number = () => 1;

  add(group: Group, mat: string, g: THREE.BufferGeometry, tint: THREE.ColorRepresentation = '#ffffff', bake = true): void {
    if (GRAIN_V.has(mat)) { const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); }
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const col = new Float32Array(pos.count * 3), warmA = new Float32Array(pos.count);
    const base = new THREE.Color(tint);
    if (group === 'interior' && this.glow) base.multiply(this.glow);
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      let k = 1, warm = 0;
      if (bake) {
        k = this.ambient(tmp.x, tmp.y, tmp.z);
        for (const p of this.pools) {
          const d2 = (tmp.x - p.x) ** 2 + (tmp.y - p.y) ** 2 + (tmp.z - p.z) ** 2;
          warm += p.strength / (1 + d2 / (p.radius * p.radius));
        }
      }
      warmA[i] = warm;
      // warm white pools (about 2900 K), not orange
      col[i * 3] = base.r * k * (1 + warm * 0.32);
      col[i * 3 + 1] = base.g * k * (1 + warm * 0.24);
      col[i * 3 + 2] = base.b * k * (1 + warm * 0.12);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // the warm pool strength again on its own: outside materials turn it into lamp light on the façade (materials.ts)
    g.setAttribute('warm', new THREE.BufferAttribute(warmA, 1));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'warm'].includes(name)) g.deleteAttribute(name);
    g.clearGroups();
    let byMat = this.parts.get(group);
    if (!byMat) this.parts.set(group, (byMat = new Map()));
    const list = byMat.get(mat) ?? [];
    list.push(g.index ? g.toNonIndexed() : g);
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

/** Triangles in a geometry map (for the budget check). */
export function triangles(parts: Map<string, Map<string, THREE.BufferGeometry>>): number {
  let n = 0;
  for (const byMat of parts.values()) for (const g of byMat.values()) n += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  return n;
}
