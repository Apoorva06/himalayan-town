/**
 * A tiny geometry kit for the House of Fortune: boxes, turned (lathe) parts and cylinders with UVs in metres (the shared
 * material library tiles by metres), collected per material key and merged into one mesh per key (one draw call each).
 * Every vertex also gets a colour: a cheap baked light (warm pools near the lanterns, darker low corners), so the
 * interior reads as lamp-lit with at most two real lights.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Group = 'shell' | 'roof' | 'ceiling' | 'interior' | 'veranda';
export interface Pool { x: number; y: number; z: number; strength: number; radius: number }

const tmp = new THREE.Vector3();

/** Box from min/max corners; UVs in metres on each face; optional subdivision (for smoother baked light on big faces). */
export function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, step = 0): THREE.BufferGeometry {
  const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
  const seg = (v: number) => (step > 0 ? Math.max(1, Math.round(v / step)) : 1);
  const g = new THREE.BoxGeometry(sx, sy, sz, seg(sx), seg(sy), seg(sz));
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const [w, h] = ax > 0.5 ? [sz, sy] : ay > 0.5 ? [sx, sz] : [sx, sy];
    uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** Turned part (lathe) from [radius, height] points, at (x, y, z). UVs: u around in metres, v up in metres. */
export function lathe(points: [number, number][], x: number, y: number, z: number, segments = 12): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), segments);
  const maxR = Math.max(...points.map((p) => p[0])), hgt = points[points.length - 1][1] - points[0][1];
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * maxR, uv.getY(i) * hgt);
  return g.translate(x, y, z);
}

export function cylinder(x: number, y0: number, y1: number, z: number, r0: number, r1 = r0, segments = 10): THREE.BufferGeometry {
  return lathe([[0, 0], [r0, 0], [r1, y1 - y0], [0, y1 - y0]], x, y0, z, segments);
}

export function sphere(x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, w = 10, h = 7): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, w, h);
  g.scale(sx, sy, sz);
  return g.translate(x, y, z);
}

export function torus(x: number, y: number, z: number, r: number, tube: number, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 6, 24, arc);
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
export class Kit {
  readonly parts = new Map<Group, Map<string, THREE.BufferGeometry[]>>();
  private pools: Pool[];
  private ambient: (y: number, x: number, z: number) => number;
  constructor(pools: Pool[], ambient: (y: number, x: number, z: number) => number) { this.pools = pools; this.ambient = ambient; }

  add(group: Group, mat: string, g: THREE.BufferGeometry, tint: THREE.ColorRepresentation = '#ffffff', bake = true): void {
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
      col[i * 3] = base.r * k * (1 + warm * 0.42);
      col[i * 3 + 1] = base.g * k * (1 + warm * 0.36);
      col[i * 3 + 2] = base.b * k * (1 + warm * 0.12);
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
