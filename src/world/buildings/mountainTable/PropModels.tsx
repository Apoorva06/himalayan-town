import { useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { fitScale, placements, type ModelId } from './placements';
import { PARAMS } from '../../../app/testMode';
import { sharedKtx2Loader } from '../../../materials/ktx2';

const url = (id: ModelId) => `${import.meta.env.BASE_URL}assets/models/props/${id}.glb`;
const INSIDE_WARMTH = new THREE.Color('#1d1915');

/**
 * Loads each prop model once and draws every copy of it as one instanced mesh per material (one draw call per
 * model material, however many chairs there are). Materials get the room's reflections; lantern glass glows.
 */
export function Props({ env, where = () => true }: { env: THREE.Texture | null; where?: (p: { x: number; z: number }) => boolean }) {
  const all = useMemo(() => placements(), []);
  const list = useMemo(() => all.filter(where), [all, where]);
  // every model is loaded (and cached by the loader) whichever subset is drawn here
  const ids = useMemo(() => [...new Set(all.map((p) => p.model))], [all]);
  const gl = useThree((s) => s.gl);
  const gltfs = useLoader(GLTFLoader, ids.map(url), (loader) => { (loader as GLTFLoader).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl)); });

  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    ids.forEach((id, k) => {
      const scene = gltfs[k].scene;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const mine = list.filter((p) => p.model === id);
      if (!mine.length) return;
      const lit = mine.some((p) => p.lit);
      const flat = Math.min(size.x, size.y, size.z) < 0.005; // e.g. the postcard board: show both sides
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const material = mesh.material as THREE.MeshStandardMaterial;
        if (flat) material.side = THREE.DoubleSide;
        // no glass "transmission" in town: while any transmissive material is on screen, three.js draws everything in view a
        // second time into an extra image, every frame, and compiles a second shader for each material on first sight
        // (measured by the International café session: 1,063 vs 565 draw calls, 823k vs 426k triangles, 5-11 s first-sight
        // stalls). At lantern size, plain see-through glass looks the same (Chitthi Ghar does the same). ?transmission=1: as before.
        const phys = material as unknown as THREE.MeshPhysicalMaterial;
        if (phys.isMeshPhysicalMaterial && phys.transmission > 0 && PARAMS.get('transmission') !== '1') {
          phys.transmission = 0;
          phys.transparent = true;
          phys.opacity = Math.min(phys.opacity, 0.35);
          phys.depthWrite = false;
        }
        if (material.isMeshStandardMaterial) {
          material.envMap = env;
          material.envMapIntensity = 0.55;
          const glassy = /glass|flame|candle|bulb|light/i.test(material.name) || material.transparent;
          if (lit && glassy) {
            material.emissive.set('#ffbf6e');
            material.emissiveIntensity = 1.6;
          } else if (!material.emissiveMap) {
            material.emissive.copy(INSIDE_WARMTH);
            material.emissiveIntensity = 0.3;
          }
        }
        const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, mine.length);
        inst.name = `${id}:${material.name}`;
        mine.forEach((p, i) => {
          const s = fitScale(size, p.fit);
          const lift = p.anchor === 'centre' ? -centre.y : -box.min.y;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry), new THREE.Vector3(1, 1, 1))
            .multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z))
            .multiply(new THREE.Matrix4().makeTranslation(-centre.x, lift, -centre.z))
            .multiply(mesh.matrixWorld);
          inst.setMatrixAt(i, m);
          if (mine.some((q) => q.tint)) inst.setColorAt(i, new THREE.Color(p.tint ?? '#ffffff'));
        });
        inst.computeBoundingSphere();
        out.push(inst);
      });
    });
    return out;
  }, [gltfs, ids, list, env]);

  return <group name="props">{meshes.map((m) => <primitive key={m.name + m.uuid} object={m} />)}</group>;
}
