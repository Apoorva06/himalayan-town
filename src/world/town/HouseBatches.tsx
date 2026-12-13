/**
 * Every house of the town drawn with instancing and per-house LOD (V04).
 *
 * For each (house type, look) there is one InstancedMesh per part of each detail level; every few frames each house picks
 * its level from its distance to the camera (chooseLod, with hysteresis), and each level's meshes are refilled with the
 * houses currently at that level. So 5 granaries in two looks cost the same draw calls as 2, and a far house costs one call.
 * Per house: an instanced snow amount (aSnow) and a small colour variation (instanceColor), so houses sharing a look differ.
 */
import { groundY } from '../terrain/terrain';
import { useEffect, useMemo, useRef, useState } from 'react';
import { qualityNow } from '../../app/settings/quality';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { chooseLod, LOD_SCALE, lookFor, seedFor, type HouseModel, type TownBuilding } from './layout';
import { loadHouse, type HouseAsset, type Part } from './houseAssets';
import { adoptProduceMap, farMaterial, nearMaterial, preloadLooks, snowCoverage, SNOW_MATERIAL_NAME } from './lookMaterials';
import { houseGroupKey, useTown } from './store';
import { Greybox } from './Greybox';

/** Live numbers for the stats overlay and the automated checks (outside React). */
export const houseStats = { levels: [0, 0, 0], models: 0, failed: [] as string[] };
/** Test hook: force a level for every house (null = by distance). */
export const lodOverride: { level: number | null } = { level: null };

interface Batch {
  members: TownBuilding[];
  levels: number[];
  meshes: { level: number; part: Part; mesh: THREE.InstancedMesh; snowCap: boolean }[];
}

const tmp = new THREE.Matrix4();
const place = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const one = new THREE.Vector3(1, 1, 1);
const pos = new THREE.Vector3();
const colour = new THREE.Color();

export function buildingMatrix(b: { x: number; z: number; rotationY: number }, target = place): THREE.Matrix4 {
  q.setFromAxisAngle(up, THREE.MathUtils.degToRad(b.rotationY));
  return target.compose(pos.set(b.x, groundY(b.x, b.z), b.z), q, one); // W01: on its terrain pad (0 when flat)
}

/** A geometry sharing the model's buffers plus this batch's own per-instance snow attribute. */
function batchGeometry(source: THREE.BufferGeometry, capacity: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
  g.setIndex(source.index);
  g.boundingBox = source.boundingBox;
  g.boundingSphere = source.boundingSphere;
  g.setAttribute('aSnow', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
  return g;
}

function makeBatch(asset: HouseAsset, look: TownBuilding['look'] & string, members: TownBuilding[]): Batch {
  const n = members.length;
  const meshes: Batch['meshes'] = [];
  const add = (level: number, part: Part, material: THREE.Material) => {
    part.geometry.computeBoundingSphere();
    const mesh = new THREE.InstancedMesh(batchGeometry(part.geometry, n), material, n);
    mesh.name = `${asset.model}:${look}:L${level}:${part.material}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    // the per-instance colour buffer exists from the start (fill() sets a colour for every instance it draws): the shader
    // warm-up then prepares the program these meshes are drawn with, instead of one without instance colours (the farm
    // produce's own program was being compiled mid-walk, 449 ms; stutter fix, 13 Dec 2026). Same values setColorAt makes.
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    meshes.push({ level, part, mesh, snowCap: part.material === SNOW_MATERIAL_NAME });
  };
  for (const part of asset.near) {
    const m = nearMaterial(look, part.material);
    add(0, part, m);
  }
  const produce = asset.near.find((p) => p.material === 'produce');
  if (produce) adoptProduceMap(produce.source);
  const fm = farMaterial(asset, look);
  add(1, asset.far[0], fm);
  add(2, asset.far[1], fm);
  return { members, levels: members.map(() => -1), meshes };
}

function fill(batch: Batch): void {
  const counts = new Map<THREE.InstancedMesh, number>();
  for (const { mesh } of batch.meshes) counts.set(mesh, 0);
  batch.members.forEach((b, i) => {
    const level = batch.levels[i];
    const snow = snowCoverage(b.look ?? 'heritage-house', b.snow);
    const seed = seedFor(b.id);
    // small, warm-or-cool brightness variation: no two neighbours exactly alike
    colour.setRGB(0.95 + seed * 0.1, 0.95 + seed * 0.08, 0.96 + (1 - seed) * 0.06);
    buildingMatrix(b);
    for (const { level: l, part, mesh, snowCap } of batch.meshes) {
      if (l !== level || (snowCap && snow <= 0.001)) continue;
      const k = counts.get(mesh)!;
      mesh.setMatrixAt(k, tmp.multiplyMatrices(place, part.matrix));
      mesh.setColorAt(k, colour);
      (mesh.geometry.attributes.aSnow as THREE.InstancedBufferAttribute).setX(k, snow);
      counts.set(mesh, k + 1);
    }
  });
  for (const { mesh } of batch.meshes) {
    const n = counts.get(mesh)!;
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) continue;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.geometry.attributes.aSnow.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
}

/** Detailed, medium and distant houses, instanced, with greyboxes while a model loads or if it fails. */
export function HouseBatches() {
  const groupKey = useTown(houseGroupKey);
  const houses = useMemo(() => useTown.getState().buildings.filter((b) => b.kind === 'house'), [groupKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const models = useMemo(() => [...new Set(houses.map((h) => h.model as HouseModel))], [houses]);
  const [assets, setAssets] = useState<Partial<Record<HouseModel, HouseAsset | null>>>({});

  useEffect(() => {
    let live = true;
    for (const m of models) {
      Promise.all([loadHouse(m), preloadLooks()]).then(([a]) => {
        if (!live) return;
        if (!a) houseStats.failed.push(m);
        setAssets((s) => ({ ...s, [m]: a }));
      });
    }
    return () => { live = false; };
  }, [models]);

  const group = useMemo(() => new THREE.Group(), []);
  // built without touching the scene (React may run this twice in development); added and removed in the effect below
  const batches = useMemo(() => {
    const out: Batch[] = [];
    const byKey = new Map<string, TownBuilding[]>();
    houses.forEach((h, i) => {
      if (!assets[h.model as HouseModel]) return;
      const look = lookFor(h, i);
      const key = `${h.model}|${look}`;
      byKey.set(key, [...(byKey.get(key) ?? []), { ...h, look }]);
    });
    for (const [key, members] of byKey) {
      const [model, look] = key.split('|') as [HouseModel, string];
      out.push(makeBatch(assets[model]!, look as NonNullable<TownBuilding['look']>, members));
    }
    houseStats.models = Object.values(assets).filter(Boolean).length;
    return out;
  }, [houses, assets]);

  // the batches whose meshes are actually in the scene: the frame loop and the placement tool's moves update these
  // (filling a batch React built but did not keep left the drawn meshes empty until the first move)
  const live = useRef<Batch[]>([]);
  useEffect(() => {
    for (const b of batches) {
      b.levels.fill(-1); // fill again on the next frame (also after React re-adds the same meshes in development)
      for (const { mesh } of b.meshes) group.add(mesh);
    }
    live.current = batches;
    return () => {
      if (live.current === batches) live.current = [];
      for (const b of batches) for (const { mesh } of b.meshes) { group.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
    };
  }, [batches, group]);

  // moves from the placement tool: refresh positions (members keep their order and look)
  useEffect(() => useTown.subscribe((s, prev) => {
    if (s.version === prev.version) return;
    for (const batch of live.current) {
      batch.members = batch.members.map((m) => {
        const b = s.buildings.find((x) => x.id === m.id)!;
        return { ...m, x: b.x, z: b.z, rotationY: b.rotationY, snow: b.snow };
      });
      fill(batch);
    }
  }), []);

  const camera = useThree((s) => s.camera);
  const frame = useMemo(() => ({ n: 0 }), []);
  useFrame(() => {
    if (frame.n++ % 4 !== 0) return; // LOD choice 15 times a second is plenty at walking speed
    const levels = [0, 0, 0], lodScale = qualityNow().lodScale; // the picture quality setting (fix 8)
    for (const batch of live.current) {
      let changed = batch.levels.includes(-1);
      batch.members.forEach((b, i) => {
        const d = Math.hypot(camera.position.x - b.x, camera.position.y - 3, camera.position.z - b.z);
        const next = lodOverride.level ?? chooseLod(d, Math.max(0, batch.levels[i]), LOD_SCALE[b.model as HouseModel] * lodScale);
        if (next !== batch.levels[i]) { batch.levels[i] = next; changed = true; }
        levels[next]++;
      });
      if (changed) fill(batch);
    }
    houseStats.levels = levels;
  });

  const waiting = houses.filter((h) => !assets[h.model as HouseModel]);
  return (
    <>
      <primitive object={group} />
      {waiting.map((h) => <Greybox key={h.id} building={h} />)}
    </>
  );
}
