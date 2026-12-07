/**
 * The landscape's walkable structures, drawn (config/landscape/structures.json): the explorers' split-log footbridge
 * (two split deodar logs side by side on stone abutments, a single pole handrail on rough posts) and the stone steps from
 * the stargazing terrace to the temple (irregular slabs, each a little turned and tilted, with cheek stones). Their walking
 * heights come from structures.ts through the shared ground hook. Four instanced draw calls.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { createTownMaterial } from '../../materials';
import { townMap } from '../town/houseAssets';
import { groundY } from '../terrain/terrain';
import { STRUCTURES, stairEnd, streamBankNear, structureHeight } from './structures';

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function Structures() {
  const parts = useMemo(() => {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const wood = createTownMaterial('wood-weathered-exterior');
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d2ccc3', roughness: 0.95 });
    townMap('stone-grey', 'color').then((t) => { stoneMat.map = t; stoneMat.needsUpdate = true; }).catch(() => {});
    // logs: half-cylinders (the split face up), rails and posts: thin cylinders
    const logGeo = new THREE.CylinderGeometry(0.2, 0.22, 1, 10).rotateX(Math.PI / 2).scale(1, 0.72, 1); // a log along z, its top adzed flatter
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 1, 7);
    const logs: THREE.Matrix4[] = [], poles: THREE.Matrix4[] = [], slabs: { m: THREE.Matrix4; k: number }[] = [];
    const r = rng(17);
    for (const b of STRUCTURES.logBridges) {
      const [ax, az] = b.from, [bx, bz] = b.to, len = Math.hypot(bx - ax, bz - az) + 1.4;
      const yaw = Math.atan2(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const bank = streamBankNear((ax + bx) / 2, (az + bz) / 2);
      const ya = Math.max(groundY(ax, az), bank), yb = Math.max(groundY(bx, bz), bank), pitch = Math.atan2(ya - yb, len - 1.4);
      const ny = (ya + yb) / 2 + b.deckAbove - 0.02;
      const side = (s: number) => ({ x: Math.cos(yaw) * s, z: -Math.sin(yaw) * s });
      for (const s of [-0.24, 0.24]) {
        const o = side(s);
        logs.push(new THREE.Matrix4().compose(v.set(mx + o.x, ny, mz + o.z), q.setFromEuler(e.set(pitch, yaw, (r() - 0.5) * 0.04, 'YXZ')), sc.set(1, 1, len)));
      }
      // one handrail: posts at the ends and the middle, a pole along them
      const hs = (b.handrail === 'right' ? 1 : -1) * (b.width / 2 + 0.05), o = side(hs);
      for (const t of [0.04, 0.5, 0.96]) {
        const x = ax + (bx - ax) * t + o.x, z = az + (bz - az) * t + o.z;
        const y = (structureHeight(ax + (bx - ax) * t, az + (bz - az) * t, groundY) ?? groundY(x, z));
        poles.push(new THREE.Matrix4().compose(v.set(x, y + 0.45, z), q.setFromEuler(e.set((r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06)), sc.set(1, 1.05, 1)));
      }
      poles.push(new THREE.Matrix4().compose(v.set(mx + o.x, ny + 0.95, mz + o.z), q.setFromEuler(e.set(Math.PI / 2 + pitch, yaw, 0, 'YXZ')), sc.set(0.85, len - 0.9, 0.85)));
      // stone abutments under both ends
      for (const [x, z] of [[ax, az], [bx, bz]]) for (let k = 0; k < 3; k++)
        slabs.push({ m: new THREE.Matrix4().compose(v.set(x + (r() - 0.5) * 0.8, Math.max(groundY(x, z), bank) - 0.12, z + (r() - 0.5) * 0.4), q.setFromEuler(e.set(0, r() * 3, 0)), sc.set(0.7 + r() * 0.4, 0.3, 0.5 + r() * 0.3)), k: 0.7 + r() * 0.2 });
    }
    for (const s of STRUCTURES.stairs) {
      const [ax, az] = s.from, [bx, bz] = s.to;
      const ya = stairEnd(s.from, groundY), yb = stairEnd(s.to, groundY), n = Math.max(1, Math.ceil(Math.abs(ya - yb) / s.riser));
      const yaw = Math.atan2(bx - ax, bz - az), len = Math.hypot(bx - ax, bz - az);
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / (n + 1), y = ya + (yb - ya) * Math.min(1, i / n);
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        // each tread two or three stones across, irregular
        const across = 2 + Math.round(r());
        for (let k = 0; k < across; k++) {
          const off = (k - (across - 1) / 2) * (s.width / across) + (r() - 0.5) * 0.12;
          const ox = Math.cos(yaw) * off, oz = -Math.sin(yaw) * off;
          slabs.push({ m: new THREE.Matrix4().compose(v.set(x + ox, y - 0.09, z + oz), q.setFromEuler(e.set((r() - 0.5) * 0.05, yaw + (r() - 0.5) * 0.2, (r() - 0.5) * 0.05)),
            sc.set(s.width / across * (0.92 + r() * 0.12), 0.17, len / (n + 1) * (1.02 + r() * 0.15))), k: 0.85 + r() * 0.2 });
        }
      }
    }
    const logMesh = new THREE.InstancedMesh(logGeo, wood, Math.max(1, logs.length)); logs.forEach((x, i) => logMesh.setMatrixAt(i, x)); logMesh.count = logs.length;
    const poleMesh = new THREE.InstancedMesh(poleGeo, wood, Math.max(1, poles.length)); poles.forEach((x, i) => poleMesh.setMatrixAt(i, x)); poleMesh.count = poles.length;
    const slabGeo = new THREE.DodecahedronGeometry(0.5, 0).scale(1, 1, 1);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const slabMesh = new THREE.InstancedMesh(box, stoneMat, Math.max(1, slabs.length));
    slabs.forEach((s, i) => { slabMesh.setMatrixAt(i, s.m); slabMesh.setColorAt(i, c.set('#ffffff').multiplyScalar(s.k)); });
    slabMesh.count = slabs.length;
    for (const x of [logMesh, poleMesh, slabMesh]) { x.computeBoundingSphere(); x.name = 'landscape-structures'; }
    slabGeo.dispose();
    return [logMesh, poleMesh, slabMesh];
  }, []);
  return <group name="landscape-structures">{parts.map((p, i) => <primitive key={i} object={p} />)}</group>;
}
