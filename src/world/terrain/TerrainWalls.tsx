/**
 * Dry-stone retaining walls, boulders and stone steps from the terrain data (W01). Walls: stacked, uneven stones in
 * courses (dark wet stone, moss low down, a ragged top, both ends dying into the slope), snow in lumps on the top
 * stones, and a dark backing so no light shows between them. Boulders: rock outcrops along stepped bases (the temple)
 * and at wall ends. Steps: irregular slabs on steep secondary paths and trails (main routes have none). Five draw calls.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { townMap } from '../town/houseAssets';
import { TERRAIN_META } from './terrain';
import { snowLumps, taperedTops, wallStones } from './walls';

/** extra: more walls in the same form (the street sample's low boundary walls), drawn in the same draw calls. */
export function TerrainWalls({ extra = [] }: { extra?: { points: number[][] }[] } = {}) {
  const parts = useMemo(() => {
    const walls = [...TERRAIN_META.walls, ...extra];
    const stones = walls.flatMap((w, i) => wallStones(w.points, 7 + i * 31));
    const geo = new THREE.IcosahedronGeometry(0.5, 0); // 20 triangles a stone (about 2,000 stones)
    // flatten the stone's faces a little so the wall reads as dressed rubble, not pebbles
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { p.setX(i, THREE.MathUtils.clamp(p.getX(i) * 1.25, -0.5, 0.5)); p.setY(i, THREE.MathUtils.clamp(p.getY(i) * 1.3, -0.5, 0.5)); p.setZ(i, THREE.MathUtils.clamp(p.getZ(i) * 1.2, -0.5, 0.5)); }
    geo.computeVertexNormals();
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86 });
    townMap('stone-rustic', 'color').then((t) => { stoneMat.map = t; stoneMat.needsUpdate = true; }).catch(() => {});
    const mesh = new THREE.InstancedMesh(geo, stoneMat, Math.max(1, stones.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const wet = new THREE.Color('#5d5a57'), moss = new THREE.Color('#4f5a3c');
    stones.forEach((s, i) => {
      m.compose(v.set(s.x, s.y, s.z), q.setFromEuler(e.set(0, s.rot, 0)), sc.set(s.len, s.h, s.depth));
      mesh.setMatrixAt(i, m);
      c.copy(wet).multiplyScalar(0.8 + ((i * 2654435761) % 97) / 240).lerp(moss, s.moss * 0.6);
      mesh.setColorAt(i, c);
    });
    mesh.count = stones.length;
    mesh.computeBoundingSphere();
    mesh.name = 'terrain-wall-stones';
    // snow lying in lumps on the top stones (no continuous cap), one instanced mesh
    const lumps = walls.flatMap((w, i) => snowLumps(wallStones(w.points, 7 + i * 31), 11 + i * 17));
    const lumpGeo = new THREE.IcosahedronGeometry(0.5, 1);
    const lumpMat = new THREE.MeshStandardMaterial({ color: '#e9edf5', roughness: 0.95 });
    const lumpMesh = new THREE.InstancedMesh(lumpGeo, lumpMat, Math.max(1, lumps.length));
    lumps.forEach((l, i) => { m.compose(v.set(l.x, l.y, l.z), q.setFromEuler(e.set(0, l.rot, 0)), sc.set(l.sx, l.sy, l.sz)); lumpMesh.setMatrixAt(i, m); });
    lumpMesh.count = lumps.length;
    lumpMesh.computeBoundingSphere();
    lumpMesh.name = 'terrain-wall-snow';
    // a dark backing behind the stones (following the wall's tapered top), so no light shows between them
    const back: number[] = [];
    for (const w of walls) {
      const pts = w.points, tops = taperedTops(pts);
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az, ab, , anx, anz] = pts[i], [bx, bz, bb, , bnx, bnz] = pts[i + 1];
        const at = tops[i] - 0.12, bt = tops[i + 1] - 0.12, o = 0.3;
        back.push(ax - anx * o, ab, az - anz * o, bx - bnx * o, bb, bz - bnz * o, ax - anx * o, at, az - anz * o,
          bx - bnx * o, bb, bz - bnz * o, bx - bnx * o, bt, bz - bnz * o, ax - anx * o, at, az - anz * o);
      }
    }
    const backGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(back, 3));
    backGeo.computeVertexNormals();
    const backMat = new THREE.MeshStandardMaterial({ color: '#2b2826', roughness: 1, side: THREE.DoubleSide });
    // boulders: rock outcrops along stepped bases and at the ends of walls (partly buried)
    const rockList = (TERRAIN_META as unknown as { rocks?: number[][] }).rocks ?? [];
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#c4bdb3', roughness: 0.92 }); // lighter than the wet wall stones: weathered, frosted boulders
    townMap('rock-surface', 'color').then((t) => { rockMat.map = t; rockMat.needsUpdate = true; }).catch(() => {});
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, rockList.length));
    rockList.forEach(([x, z, y, r, rot], i) => {
      m.compose(v.set(x, y, z), q.setFromEuler(e.set(0.15 * Math.sin(rot * 3), rot, 0.1 * Math.cos(rot * 5))), sc.set(r * 1.25, r * 0.7, r));
      rockMesh.setMatrixAt(i, m);
      rockMesh.setColorAt(i, c.set('#ffffff').multiplyScalar(0.75 + 0.25 * Math.abs(Math.sin(rot * 7))));
    });
    rockMesh.count = rockList.length;
    rockMesh.computeBoundingSphere();
    rockMesh.name = 'terrain-rocks';
    // steps: one slab per tread
    const steps = TERRAIN_META.steps as number[][];
    const slab = new THREE.BoxGeometry(1, 0.16, 0.42);
    const stepMat = new THREE.MeshStandardMaterial({ color: '#9a948c', roughness: 0.9 });
    townMap('rock-surface', 'color').then((t) => { stepMat.map = t; stepMat.needsUpdate = true; }).catch(() => {});
    const stepMesh = new THREE.InstancedMesh(slab, stepMat, Math.max(1, steps.length));
    steps.forEach(([x, z, y, rot, width], i) => {
      // irregular natural slabs: each a little turned, tilted, wider or narrower, deeper or shallower
      const j = Math.sin(i * 12.9898 + x * 78.233) * 43758.5453, u = j - Math.floor(j), w2 = Math.sin(j) * 0.5 + 0.5;
      m.compose(v.set(x + (u - 0.5) * 0.1, y - 0.02, z), q.setFromEuler(e.set((w2 - 0.5) * 0.06, THREE.MathUtils.degToRad(rot) + (u - 0.5) * 0.3, (u - 0.5) * 0.05)), sc.set(width * (0.8 + 0.3 * w2), 0.9 + 0.3 * u, 1.1 + 0.5 * u));
      stepMesh.setColorAt(i, c.set('#ffffff').multiplyScalar(0.8 + 0.2 * w2));
      stepMesh.setMatrixAt(i, m);
    });
    stepMesh.count = steps.length;
    stepMesh.computeBoundingSphere();
    stepMesh.name = 'terrain-steps';
    return { mesh, backGeo, backMat, lumpMesh, rockMesh, stepMesh, stones: stones.length };
  }, [extra]);
  useEffect(() => () => { for (const g of [parts.mesh.geometry, parts.backGeo, parts.lumpMesh.geometry, parts.rockMesh.geometry, parts.stepMesh.geometry]) g.dispose(); }, [parts]);
  return (
    <group name="terrain-walls">
      <primitive object={parts.mesh} />
      <mesh geometry={parts.backGeo} material={parts.backMat} name="terrain-wall-backing" />
      <primitive object={parts.lumpMesh} />
      <primitive object={parts.rockMesh} />
      <primitive object={parts.stepMesh} />
    </group>
  );
}
