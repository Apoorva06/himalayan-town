/**
 * Swappable wishing-tree model. This procedural cone-tier fir is a stand-in only: the vegetation
 * library's silver fir replaces it later by rendering its own model and supplying a TreeShape
 * (the tiers the wish placement uses). Nothing else in the ritual depends on this file.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, type TreeShape } from './logic';

function tierGeometry(radius: number, height: number, seed: number, low = false): THREE.BufferGeometry {
  const g = low ? new THREE.ConeGeometry(radius, height, 14, 2, true) : new THREE.ConeGeometry(radius, height, 28, 6, true);
  const p = g.getAttribute('position');
  const r = rng(seed);
  const colours: number[] = [];
  const deep = new THREE.Color('#1c3624'), mid = new THREE.Color('#3a5c3a'), snow = new THREE.Color('#dfe6ea');
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), zz = p.getZ(i);
    const k = (y + height / 2) / height; // 0 at rim, 1 at tip
    const a = Math.atan2(zz, x);
    // ragged, drooping bough tips at the rim; needle clumps elsewhere
    const jag = 1 + (r() - 0.5) * 0.18 + Math.sin(a * 9 + seed) * 0.06 * (1 - k);
    const droop = (1 - k) * (1 - k) * 0.45 * (0.7 + 0.6 * Math.abs(Math.sin(a * 4.5 + seed)));
    p.setXYZ(i, x * jag, y - droop, zz * jag);
    c.copy(deep).lerp(mid, 0.3 + 0.5 * k + (r() - 0.5) * 0.2);
    if (k > 0.25 && r() < 0.18) c.lerp(snow, 0.55); // a light dusting of snow on the upper sides
    colours.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

/** The whole stand-in fir as ONE geometry (tiers + trunk, vertex-coloured): one draw call, instanceable. */
export function firGeometry(shape: TreeShape, seed = 0, low = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = shape.tiers.map((t, i) => {
    const g = tierGeometry(t.radius, t.height, 11 + i * 7 + seed, low);
    g.rotateY(i * 0.7 + seed);
    g.translate(0, t.y0 + t.height / 2, 0);
    return g;
  });
  const top = shape.tiers[shape.tiers.length - 1];
  const h = top.y0 + top.height;
  const trunk = new THREE.CylinderGeometry(shape.trunkRadius * 0.35, shape.trunkRadius, h, 10);
  trunk.translate(0, h / 2, 0);
  const bark = new THREE.Color('#3b2a20');
  trunk.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: trunk.getAttribute('position').count }, () => [bark.r, bark.g, bark.b]).flat(), 3));
  parts.push(trunk);
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  parts.forEach((g) => g.dispose());
  return merged;
}

export const firMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });

/**
 * Swappable wishing-tree model: renders the fir for a TreeShape. The vegetation library's silver fir
 * replaces this component later; wish placement only needs the TreeShape.
 */
export function FirStandIn({ shape }: { shape: TreeShape }) {
  const geo = useMemo(() => firGeometry(shape), [shape]);
  return <mesh geometry={geo} material={firMaterial} />;
}
