// Finding the things a venue already has (by mesh / material name and where they sit in the venue's own frame), and the
// shared pivot of one hanging lantern (all its parts swing about the same hook). Pure apart from reading the objects.
import * as THREE from 'three'

export interface Select { mesh?: string; material?: string; where?: { x?: [number, number]; y?: [number, number]; z?: [number, number] } }

const matName = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material.map((x) => x.name).join('|') : m.material?.name ?? '')

/** Meshes under `venue` matching `sel`; positions are tested at the mesh's bounding-box centre in the venue frame. */
export function selectMeshes(venue: THREE.Object3D, sel: Select): THREE.Mesh[] {
  const meshRe = sel.mesh ? new RegExp(sel.mesh) : null, matRe = sel.material ? new RegExp(sel.material) : null
  venue.updateMatrixWorld(true)
  const inv = venue.matrixWorld.clone().invert()
  const out: THREE.Mesh[] = [], box = new THREE.Box3(), c = new THREE.Vector3()
  venue.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.geometry) return
    if (meshRe && !meshRe.test(m.name)) return
    if (matRe && !matRe.test(matName(m))) return
    if (sel.where) {
      box.setFromObject(m, false).applyMatrix4(inv)
      box.getCenter(c)
      const inR = (v: number, r?: [number, number]) => !r || (v >= r[0] && v <= r[1])
      if (!inR(c.x, sel.where.x) || !inR(c.y, sel.where.y) || !inR(c.z, sel.where.z)) return
    }
    out.push(m)
  })
  return out
}

/**
 * The hook of a hanging lantern for each mesh, in that mesh's own local (instance) space: the top centre of the
 * lantern's bounds. Parts of one lantern (frame, glass, flame) share the hook: grouped by their parent object, or, for
 * instanced models whose parts share instance matrices, by the union of the parts' geometry bounds.
 */
export function lanternPivots(meshes: THREE.Mesh[], groupBy: 'parent' | 'instance'): Map<THREE.Mesh, [number, number, number]> {
  const out = new Map<THREE.Mesh, [number, number, number]>()
  if (groupBy === 'instance') {
    const u = new THREE.Box3()
    for (const m of meshes) { m.geometry.computeBoundingBox(); u.union(m.geometry.boundingBox!) }
    const top: [number, number, number] = [(u.min.x + u.max.x) / 2, u.max.y, (u.min.z + u.max.z) / 2]
    for (const m of meshes) out.set(m, top)
    return out
  }
  const groups = new Map<THREE.Object3D, THREE.Mesh[]>()
  for (const m of meshes) { const k = m.parent ?? m; groups.set(k, [...(groups.get(k) ?? []), m]) }
  const w = new THREE.Box3(), b = new THREE.Box3(), p = new THREE.Vector3(), inv = new THREE.Matrix4()
  for (const list of groups.values()) {
    w.makeEmpty()
    for (const m of list) { m.updateWorldMatrix(true, false); w.union(b.setFromObject(m, false)) }
    for (const m of list) {
      p.set((w.min.x + w.max.x) / 2, w.max.y, (w.min.z + w.max.z) / 2).applyMatrix4(inv.copy(m.matrixWorld).invert())
      out.set(m, [p.x, p.y, p.z])
    }
  }
  return out
}

/** A venue-frame point to world, and back. */
export const venueToWorld = (venue: THREE.Object3D, p: [number, number, number]) => new THREE.Vector3(...p).applyMatrix4(venue.matrixWorld)
