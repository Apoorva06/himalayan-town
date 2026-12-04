import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface PartOptions {
  color?: string | number | THREE.Color;
  rx?: number; ry?: number; rz?: number;
  /** Metres per texture tile (box faces are mapped in metres, so textures keep one scale everywhere). */
  tile?: number;
  /** Random texture offset, so repeated pieces do not show the same grain. */
  jitter?: number;
}

/**
 * Collects boxes, cylinders and other pieces, then merges them by group and material: a whole building becomes a handful of
 * draw calls. Every piece carries a vertex colour, so one material can show many colours (hand-made variation).
 */
export class Kit {
  group = 'static';
  /** Per-material UV scale (1 / metres per texture tile) and grain turn, applied to every piece of that material. */
  uv: Record<string, { scale: number; swap: boolean }> = {};
  private parts = new Map<string, THREE.BufferGeometry[]>();
  private base = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private seed = 1234;

  private rand() {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  /** Everything added inside fn is placed relative to (x, y, z), turned by ry about the vertical axis. */
  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    this.stack.push(this.base.clone());
    this.base.multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationY(ry));
    fn();
    this.base = this.stack.pop()!;
  }

  private add(mat: string, g: THREE.BufferGeometry, x: number, y: number, z: number, o: PartOptions) {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (o.ry || o.rx || o.rz) m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.base, m));
    const uvc = this.uv[mat], uv = g.getAttribute('uv');
    if (uvc && uv) for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) * uvc.scale, v = uv.getY(i) * uvc.scale;
      if (uvc.swap) uv.setXY(i, v, u); else uv.setXY(i, u, v);
    }
    // a piece may bring its own vertex colours (soft snow shading); otherwise it gets one colour
    if (!(g.getAttribute('color') && o.color === undefined)) {
      const count = g.attributes.position.count;
      const c = new THREE.Color(o.color ?? '#ffffff');
      const col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const key = `${this.group}|${mat}`;
    (this.parts.get(key) ?? this.parts.set(key, []).get(key)!).push(g);
  }

  box(mat: string, x: number, y: number, z: number, w: number, h: number, d: number, o: PartOptions = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const tile = o.tile ?? 1;
    const jx = this.rand() * (o.jitter ?? 1), jy = this.rand() * (o.jitter ?? 1);
    const uv = g.attributes.uv;
    // BoxGeometry faces: +x, -x, +y, -y, +z, -z (4 vertices each); the face size in metres sets the texture scale
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile + jx, (uv.getY(i) * dims[f][1]) / tile + jy);
      }
    }
    this.add(mat, g, x, y, z, o);
  }

  cyl(mat: string, x: number, y: number, z: number, rTop: number, rBottom: number, h: number, o: PartOptions = {}, segments = 14) {
    this.add(mat, new THREE.CylinderGeometry(rTop, rBottom, h, segments), x, y, z, o);
  }

  sphere(mat: string, x: number, y: number, z: number, r: number, o: PartOptions = {}) {
    // tiny spheres (fairy lights, berries) need few triangles
    this.add(mat, r < 0.03 ? new THREE.SphereGeometry(r, 6, 4) : new THREE.SphereGeometry(r, 12, 8), x, y, z, o);
  }

  geometry(mat: string, g: THREE.BufferGeometry, x: number, y: number, z: number, o: PartOptions = {}) {
    if (!g.index) g = g.clone();
    this.add(mat, g, x, y, z, o);
  }

  /** group name -> material name -> merged geometry */
  build(): Map<string, Map<string, THREE.BufferGeometry>> {
    const out = new Map<string, Map<string, THREE.BufferGeometry>>();
    for (const [key, list] of this.parts) {
      const [group, mat] = key.split('|');
      // indexed and non-indexed geometry cannot be merged together: if any piece lacks an index, flatten them all
      const flat = list.some((g) => !g.index);
      const merged = mergeGeometries(flat ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list, false);
      list.forEach((g) => g.dispose());
      (out.get(group) ?? out.set(group, new Map()).get(group)!).set(mat, merged);
    }
    return out;
  }

  get pieceCount() {
    let n = 0;
    for (const l of this.parts.values()) n += l.length;
    return n;
  }
}
