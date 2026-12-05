import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { TREES } from '../config/trees';
import { DEODAR_PARTS, treePartMatrix } from './treeParts';
import { groundY } from '../terrain/terrain';

/**
 * All deodars with instancing: one draw call per tree part (4 in total) instead of one per part
 * per tree (about 680). Same geometry, colours, positions and sizes as before.
 */
/** trees: the list to draw (the V04 town passes the forest minus trees on its buildings); defaults to the original. */
export function Forest({ trees = TREES }: { trees?: typeof TREES } = {}) {
  const meshes = useMemo(() => {
    const matrix = new THREE.Matrix4();
    return DEODAR_PARTS.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry(), new THREE.MeshStandardMaterial({ color: part.color }), trees.length);
      mesh.name = `deodar-${part.name}`;
      trees.forEach((tree, i) => { treePartMatrix(tree, part.y, matrix); matrix.elements[13] += groundY(tree.x, tree.z); mesh.setMatrixAt(i, matrix); }); // W01 ground
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere(); // whole-forest culling bounds, from every instance
      return mesh;
    });
  }, [trees]);

  useEffect(() => () => {
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }, [meshes]);

  return <>{meshes.map((mesh) => <primitive key={mesh.name} object={mesh} />)}</>;
}
