/**
 * A tasteful stand-in for a building that has no model yet, is still loading, or failed to load (V04): Kath-Kuni
 * courses of stone and deodar on a stone plinth, a slate gable with snow, a carved door and warm lit windows, and a small
 * name board. Library materials only (shared, cached), so many greyboxes cost little.
 */
import { groundY } from '../terrain/terrain';
import { useMemo } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createEmissiveMaterial, createTownMaterial } from '../../materials';
import type { TownBuilding } from './layout';

/** A box whose UVs are in metres (library textures tile by metres). */
function metreBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const sizes: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * sizes[f][0], uv.getY(k) * sizes[f][1]); }
  return g;
}

const mats = () => ({
  stone: createTownMaterial('stone-wall'),
  timber: createTownMaterial('deodar-aged'),
  slate: createTownMaterial('slate-roof'),
  door: createTownMaterial('wood-polished-walnut'),
  glow: createEmissiveMaterial('window-glow'),
  snow: new THREE.MeshStandardMaterial({ color: '#eef1f8', roughness: 0.9 }),
  board: new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.8 }),
});
let shared: ReturnType<typeof mats> | null = null;

/** The merged geometry of one greybox size: one mesh per material (stone, timber, slate, snow, door, glow). */
const shapes = new Map<string, Record<'stone' | 'timber' | 'slate' | 'snow' | 'door' | 'glow', THREE.BufferGeometry>>();
function shapeFor(w: number, d: number, storeys: number) {
  const key = `${w}x${d}x${storeys}`;
  const hit = shapes.get(key);
  if (hit) return hit;
  const wallH = 3.1 * storeys;
  const top = 0.5 + wallH;
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0) =>
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1)));
  const stone: THREE.BufferGeometry[] = [at(metreBox(w + 0.3, 0.5, d + 0.3), 0, 0.25, 0)];
  const timber: THREE.BufferGeometry[] = [];
  // Kath-Kuni: thick dry-stone courses bound by deodar beams
  for (let y = 0.5, i = 0; y < top - 0.01; i++) {
    const h = Math.min(i % 2 ? 0.22 : 0.62, top - y);
    (i % 2 ? timber : stone).push(at(metreBox(w, h, d), 0, y + h / 2, 0));
    y += h;
  }
  const rise = Math.min(d, w) * 0.32, half = d / 2 + 0.55, slope = Math.hypot(half, rise), angle = Math.atan2(rise, half);
  const slate: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(0, top + rise / 2, (s * half) / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(s * angle, 0, 0)), new THREE.Vector3(1, 1, 1));
    slate.push(metreBox(w + 1.1, 0.16, slope).applyMatrix4(m));
    snow.push(metreBox(w + 1.0, 0.1, slope * 0.92).translate(0, 0.12, 0).applyMatrix4(m));
    const gable = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]));
    gable.setAttribute('uv', gable.attributes.uv); // ShapeGeometry UVs are already in metres
    timber.push(at(gable, s * (w / 2 - 0.05), top, 0, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2));
  }
  const glow: THREE.BufferGeometry[] = [at(new THREE.PlaneGeometry(0.9, 0.22), 0, 2.8, d / 2 + 0.02)];
  if (w > 3.5) for (const s of [-1, 1]) glow.push(at(new THREE.PlaneGeometry(0.7, 0.85), s * Math.min(w / 2 - 0.9, 2.1), 2, d / 2 + 0.02));
  if (d > 3.5) for (const s of [-1, 1]) glow.push(at(new THREE.PlaneGeometry(0.7, 0.85), s * (w / 2 + 0.02), 2, 0, 0, s * Math.PI / 2));
  const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { g.deleteAttribute('uv1'); return g; }), false)!;
  const out = { stone: merge(stone), timber: merge(timber), slate: merge(slate), snow: merge(snow), door: at(new THREE.PlaneGeometry(1.1, 2.1), 0, 1.55, d / 2 + 0.02), glow: merge(glow) };
  shapes.set(key, out);
  return out;
}

export function Greybox({ building, storeys = 1, label = true }: { building: TownBuilding; storeys?: number; label?: boolean }) {
  const m = (shared ??= mats());
  const { w, d } = building.footprint;
  const g = useMemo(() => shapeFor(w, d, storeys), [w, d, storeys]);
  const wallH = 3.1 * storeys;
  return (
    <group position={[building.x, groundY(building.x, building.z), building.z]} rotation-y={THREE.MathUtils.degToRad(building.rotationY)} name={`greybox-${building.id}`}>
      <mesh geometry={g.stone} material={m.stone} />
      <mesh geometry={g.timber} material={m.timber} />
      <mesh geometry={g.slate} material={m.slate} />
      <mesh geometry={g.snow} material={m.snow} />
      <mesh geometry={g.door} material={m.door} />
      <mesh geometry={g.glow} material={m.glow} />
      {label && (
        <group position={[0, 0.5 + Math.min(wallH, 3.1) - 0.1, d / 2 + 0.25]}>
          <mesh material={m.board}><boxGeometry args={[Math.min(w - 0.6, 3.2), 0.42, 0.06]} /></mesh>
          <Text position={[0, 0, 0.04]} fontSize={0.2} color="#3b2414" anchorX="center" anchorY="middle" maxWidth={Math.min(w - 0.8, 3)}>
            {building.name}
          </Text>
        </group>
      )}
    </group>
  );
}
