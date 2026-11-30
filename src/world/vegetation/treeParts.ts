import * as THREE from 'three';
import { C } from '../config/palette';

export type Tree = { x: number; z: number; s: number };

/** The four parts of a deodar, exactly as the original one-mesh-per-part trees were built. */
export const DEODAR_PARTS = [
  { name: 'trunk', y: 1, color: '#3a2416', geometry: () => new THREE.CylinderGeometry(0.2, 0.32, 2) },
  { name: 'lower', y: 3, color: C.pine, geometry: () => new THREE.ConeGeometry(2, 3.2, 8) },
  { name: 'middle', y: 4.8, color: '#244432', geometry: () => new THREE.ConeGeometry(1.5, 2.8, 8) },
  { name: 'snowcap', y: 6.4, color: '#e9eef2', geometry: () => new THREE.ConeGeometry(0.9, 2.2, 8) },
] as const;

const NO_ROTATION = new THREE.Quaternion();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();

/**
 * World matrix of one tree part. Same result as the old nesting: a group at (x, 0, z) scaled by s,
 * holding a part raised by y. Composing it directly gives (x, s*y, z) with uniform scale s.
 */
export function treePartMatrix(tree: Tree, partY: number, target = new THREE.Matrix4()) {
  return target.compose(position.set(tree.x, tree.s * partY, tree.z), NO_ROTATION, scale.setScalar(tree.s));
}
