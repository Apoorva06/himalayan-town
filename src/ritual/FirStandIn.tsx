/**
 * Swappable wishing-tree model. This procedural cone-tier fir is a stand-in only: the vegetation
 * library's silver fir replaces it later by rendering its own model and supplying a TreeShape
 * (the tiers the wish placement uses). Nothing else in the ritual depends on this file.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { rng, type TreeShape } from './logic';

function tierGeometry(radius: number, height: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(radius, height, 28, 6, true);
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

export function FirStandIn({ shape }: { shape: TreeShape }) {
  const geos = useMemo(() => shape.tiers.map((t, i) => tierGeometry(t.radius, t.height, 11 + i * 7)), [shape]);
  const top = shape.tiers[shape.tiers.length - 1];
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), []);
  return (
    <group>
      <mesh position={[0, (top.y0 + top.height) / 2, 0]} castShadow>
        <cylinderGeometry args={[shape.trunkRadius * 0.35, shape.trunkRadius, top.y0 + top.height, 10]} />
        <meshStandardMaterial color="#3b2a20" roughness={1} />
      </mesh>
      {shape.tiers.map((t, i) => (
        <mesh key={i} geometry={geos[i]} material={material} position={[0, t.y0 + t.height / 2, 0]} rotation={[0, i * 0.7, 0]} castShadow />
      ))}
    </group>
  );
}
