import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { TREES } from '../config/trees';
import { DEODAR_PARTS, treePartMatrix } from './treeParts';

/**
 * All deodars with instancing: one draw call per tree part (4 in total) instead of one per part
 * per tree (about 680). Same geometry, colours, positions and sizes as before.
 */
export function Forest() {
  const meshes = useMemo(() => {
    const matrix = new THREE.Matrix4();
    return DEODAR_PARTS.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry(), new THREE.MeshStandardMaterial({ color: part.color }), TREES.length);
      mesh.name = `deodar-${part.name}`;
      TREES.forEach((tree, i) => mesh.setMatrixAt(i, treePartMatrix(tree, part.y, matrix)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere(); // whole-forest culling bounds, from every instance
      return mesh;
    });
  }, []);

  useEffect(() => () => {
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }, [meshes]);

  return <>{meshes.map((mesh) => <primitive key={mesh.name} object={mesh} />)}</>;
}
