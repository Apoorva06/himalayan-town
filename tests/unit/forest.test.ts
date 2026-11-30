import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { TREES } from '../../src/world/config/trees'
import { DEODAR_PARTS, treePartMatrix } from '../../src/world/vegetation/treeParts'

describe('instanced forest matches the original trees', () => {
  it('puts every part of every tree exactly where the old nested group put it', () => {
    const matrix = new THREE.Matrix4()
    for (const tree of TREES) {
      const group = new THREE.Group()
      group.position.set(tree.x, 0, tree.z)
      group.scale.setScalar(tree.s)
      for (const part of DEODAR_PARTS) {
        const mesh = new THREE.Mesh()
        mesh.position.set(0, part.y, 0)
        group.add(mesh)
        group.updateMatrixWorld(true)
        const expected = mesh.matrixWorld.elements
        const actual = treePartMatrix(tree, part.y, matrix).elements
        actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 6))
      }
    }
  })

  it('keeps the original shapes and tree count', () => {
    expect(TREES.length).toBeGreaterThan(150)
    const counts = DEODAR_PARTS.map((p) => p.geometry().index!.count / 3)
    const reference = [new THREE.CylinderGeometry(0.2, 0.32, 2), new THREE.ConeGeometry(2, 3.2, 8), new THREE.ConeGeometry(1.5, 2.8, 8), new THREE.ConeGeometry(0.9, 2.2, 8)]
    expect(counts).toEqual(reference.map((g) => g.index!.count / 3))
  })
})
