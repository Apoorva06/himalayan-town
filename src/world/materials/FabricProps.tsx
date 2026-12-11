import { useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sharedKtx2Loader } from '../../materials/ktx2';

/** One placed fabric model: position, turn (Euler YXZ: ry, then rx), scale, and an optional material override key. */
export type FabricPlacement = {
  model: string; x: number; y: number; z: number; ry: number; rx?: number; scale?: [number, number, number];
  /** Picks the material for the model's 'shawl' or 'linen' parts from `materials` (e.g. 'shawl-oatmeal'). */
  look?: string;
};

/**
 * Shared draped-fabric models (public/assets/models/props/curtain-linen-tied-*, shawl-kullu-chair), instanced: one
 * draw call per model part and look. Parts get materials by the model's material name (linen, brass, cord, shawl);
 * a placement's `look` overrides the name for its fabric part. Parts without baked vertex colours (rings, cord) get
 * materials without vertex colours.
 */
export function FabricProps({ list, materials, name = 'fabrics' }: { list: FabricPlacement[]; materials: Record<string, THREE.Material>; name?: string }) {
  const ids = useMemo(() => [...new Set(list.map((p) => p.model))], [list]);
  const gl = useThree((s) => s.gl);
  const gltfs = useLoader(GLTFLoader, ids.map((id) => `${import.meta.env.BASE_URL}assets/models/props/${id}.glb`), (l) => { (l as GLTFLoader).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl)); });
  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    ids.forEach((id, k) => {
      const scene = gltfs[k].scene;
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const part = (mesh.material as THREE.Material).name;
        const fabric = part === 'linen' || part === 'shawl';
        const groups = new Map<string, FabricPlacement[]>();
        for (const p of list) if (p.model === id) { const key = fabric && p.look ? p.look : part; (groups.get(key) ?? groups.set(key, []).get(key)!).push(p); }
        for (const [key, mine] of groups) {
          const material = materials[key] ?? materials[part];
          if (!material) continue;
          const inst = new THREE.InstancedMesh(mesh.geometry, material, mine.length);
          inst.name = `${id}:${key}`;
          mine.forEach((p, i) => {
            const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry, 0, 'YXZ')), new THREE.Vector3(...(p.scale ?? [1, 1, 1])));
            inst.setMatrixAt(i, m.multiply(mesh.matrixWorld));
          });
          inst.computeBoundingSphere();
          out.push(inst);
        }
      });
    });
    return out;
  }, [gltfs, ids, list, materials]);
  return <group name={name}>{meshes.map((m) => <primitive key={m.name + m.uuid} object={m} />)}</group>;
}
