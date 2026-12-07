/**
 * Shared rug fringe (ML2 follow-up, 4 Dec 2026): one geometry builder so every venue's rugs end the same way. Tassels of wool
 * warp threads at both short ends of a rug, as thin bent ribbons (each tassel two crossing ribbons), lying on the floor with
 * a little droop and splay. One merged geometry per rug: one draw call. Material: createTownMaterial('rug-fringe',
 * { side: THREE.DoubleSide }). UVs in metres (u across a ribbon, v along it) so the wool twill relief is at real scale.
 *
 * Rug convention (as the library rugs): the rug lies in x-z with one corner at the origin, length along x, width along z,
 * top surface at `top` metres. Fringes hang off x = 0 and x = length.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface FringeOptions {
  /** Mean tassel length, metres (default 0.07). */
  length?: number;
  /** Distance between tassels along the rug's end, metres (default 0.012). */
  spacing?: number;
  /** Height of the rug's top surface, metres (default 0.012). */
  top?: number;
  /** Random seed (so two rugs do not fringe identically). */
  seed?: number;
}

/** Fringe geometry for a rug of `sizeMetres` = [length, width]. */
export function createRugFringe(sizeMetres: [number, number], options: FringeOptions = {}): THREE.BufferGeometry {
  const { length = 0.07, spacing = 0.012, top = 0.012, seed = 1 } = options;
  let s = seed * 7919 + 17;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const [L, W] = sizeMetres;
  const parts: THREE.BufferGeometry[] = [];
  const width = 0.0045;
  const segs = 5;
  for (const end of [0, 1]) {
    const dir = end === 0 ? -1 : 1; // fringes point away from the rug
    const x0 = end === 0 ? 0 : L;
    for (let z = spacing / 2; z < W; z += spacing) {
      const len = length * (0.85 + 0.3 * rnd());
      for (const cross of [-1, 1]) {
        const splay = (rnd() - 0.5) * 0.5 + cross * 0.12;
        const g = new THREE.PlaneGeometry(width, len, 1, segs);
        const p = g.attributes.position as THREE.BufferAttribute;
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const across = p.getX(i);
          const t = p.getY(i) / len + 0.5; // 0 at the rug edge, 1 at the tip
          const along = t * len;
          // from the rug's top edge the threads bend down to the floor within the first quarter, then lie on it
          const y = top * Math.max(0, 1 - t * 4) + 0.0015 + 0.001 * Math.sin(t * 9 + z * 300);
          const x = x0 + dir * along * Math.cos(splay);
          const zz = z + along * Math.sin(splay) + across;
          p.setXYZ(i, x, y, zz);
          uv.setXY(i, (across + width / 2), along);
        }
        g.computeVertexNormals();
        parts.push(g.index ? g.toNonIndexed() : g);
      }
    }
  }
  const merged = mergeGeometries(parts);
  merged.computeBoundingSphere();
  return merged;
}
