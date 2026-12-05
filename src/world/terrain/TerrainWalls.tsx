/**
 * Dry-stone retaining walls and stone steps from the terrain data (W01). Walls: stacked, uneven stones in courses (one
 * instanced mesh, dark wet stone with moss low down), a dark backing so no light shows between them, and a soft snow cap
 * along the top. Steps: one instanced slab per tread on the steep secondary paths and trails (main routes have none).
 * Four draw calls.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { townMap } from '../town/houseAssets';
import { TERRAIN_META } from './terrain';
import { wallStones } from './walls';

export function TerrainWalls() {
  const parts = useMemo(() => {
    const stones = TERRAIN_META.walls.flatMap((w, i) => wallStones(w.points, 7 + i * 31));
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
    // backing and snow cap, one geometry each for all walls
    const back: number[] = [], cap: number[] = [];
    for (const w of TERRAIN_META.walls) {
      const pts = w.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az, ab, at, anx, anz] = pts[i], [bx, bz, bb, bt, bnx, bnz] = pts[i + 1];
        const o = 0.32;
        back.push(ax - anx * o, ab, az - anz * o, bx - bnx * o, bb, bz - bnz * o, ax - anx * o, at - 0.05, az - anz * o,
          bx - bnx * o, bb, bz - bnz * o, bx - bnx * o, bt - 0.05, bz - bnz * o, ax - anx * o, at - 0.05, az - anz * o);
        // the cap: a rounded snow roll along the top (front edge, crest, back edge)
        const ring = [[0.03, -0.02], [-0.06, 0.06], [-0.2, 0.08], [-0.34, 0.05], [-0.44, -0.01]];
        for (let k = 0; k < ring.length - 1; k++) {
          const [o1, y1] = ring[k], [o2, y2] = ring[k + 1];
          const A = [ax + anx * o1, at + y1, az + anz * o1], B = [bx + bnx * o1, bt + y1, bz + bnz * o1];
          const C = [ax + anx * o2, at + y2, az + anz * o2], D = [bx + bnx * o2, bt + y2, bz + bnz * o2];
          cap.push(...A, ...C, ...B, ...B, ...C, ...D);
        }
      }
    }
    const backGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(back, 3));
    backGeo.computeVertexNormals();
    const capGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cap, 3));
    capGeo.computeVertexNormals();
    const backMat = new THREE.MeshStandardMaterial({ color: '#2b2826', roughness: 1, side: THREE.DoubleSide });
    const capMat = new THREE.MeshStandardMaterial({ color: '#dfe3ec', roughness: 0.95, side: THREE.DoubleSide });
    // steps: one slab per tread
    const steps = TERRAIN_META.steps as number[][];
    const slab = new THREE.BoxGeometry(1, 0.16, 0.42);
    const stepMat = new THREE.MeshStandardMaterial({ color: '#9a948c', roughness: 0.9 });
    townMap('rock-surface', 'color').then((t) => { stepMat.map = t; stepMat.needsUpdate = true; }).catch(() => {});
    const stepMesh = new THREE.InstancedMesh(slab, stepMat, Math.max(1, steps.length));
    steps.forEach(([x, z, y, rot, width], i) => {
      m.compose(v.set(x, y - 0.02, z), q.setFromEuler(e.set(0, THREE.MathUtils.degToRad(rot), 0)), sc.set(width * 0.92, 1, 1));
      stepMesh.setMatrixAt(i, m);
    });
    stepMesh.count = steps.length;
    stepMesh.computeBoundingSphere();
    stepMesh.name = 'terrain-steps';
    return { mesh, backGeo, capGeo, backMat, capMat, stepMesh, stones: stones.length };
  }, []);
  useEffect(() => () => { parts.mesh.geometry.dispose(); parts.backGeo.dispose(); parts.capGeo.dispose(); parts.stepMesh.geometry.dispose(); }, [parts]);
  return (
    <group name="terrain-walls">
      <primitive object={parts.mesh} />
      <mesh geometry={parts.backGeo} material={parts.backMat} name="terrain-wall-backing" />
      <mesh geometry={parts.capGeo} material={parts.capMat} name="terrain-wall-snow" />
      <primitive object={parts.stepMesh} />
    </group>
  );
}
