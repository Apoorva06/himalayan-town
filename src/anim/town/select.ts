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

export interface CupFind {
  select: Select
  /** each instance of an instanced mesh is one cup (Kashmiri kahwa cups); otherwise cups are found as small clusters */
  perInstance?: boolean
  /** venue-frame height of a cup's rim: cups on tables, not on shelves */
  rimY?: [number, number]
  /** largest cup footprint (m, saucer included); a teapot or a jug is bigger and gets no steam */
  maxSize?: number
  /** smallest footprint (m): a cup on its saucer, not an ink bottle or a candle */
  minSize?: number
  /** ignore this many metres at the bottom of each instance (a tray under a tea set), so the cups separate */
  skipBottom?: number
}

/**
 * Cup positions (rim centres, venue frame) read from the venue's own meshes: instanced cups by instance, merged ones as
 * small connected clusters of vertices (4 cm grid) at table height. Pure apart from reading geometry.
 */
export function findCups(venue: THREE.Object3D, f: CupFind): [number, number, number][] {
  const meshes = selectMeshes(venue, f.select)
  venue.updateMatrixWorld(true)
  const inv = venue.matrixWorld.clone().invert()
  const out: [number, number, number][] = []
  const [y0, y1] = f.rimY ?? [0.3, 1.3], maxSize = f.maxSize ?? 0.12
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4()
  const cells = new Map<string, { x: number; z: number; top: number }>()
  const G = 0.04
  for (const m of meshes) {
    const im = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh) : null
    const base = m.matrixWorld.clone().premultiply(inv)
    const pos = m.geometry.attributes.position
    const n = im ? im.count : 1
    for (let k = 0; k < n; k++) {
      M.copy(base)
      if (im) M.multiply(I.fromArray(im.instanceMatrix.array, k * 16))
      if (im && f.perInstance) {
        m.geometry.computeBoundingBox()
        const b = m.geometry.boundingBox!.clone().applyMatrix4(M)
        if (b.max.y >= y0 && b.max.y <= y1) out.push([(b.min.x + b.max.x) / 2, b.max.y + 0.005, (b.min.z + b.max.z) / 2])
        continue
      }
      let floor = -Infinity
      if (f.skipBottom) { m.geometry.computeBoundingBox(); floor = m.geometry.boundingBox!.clone().applyMatrix4(M).min.y + f.skipBottom }
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(M)
        if (v.y < y0 - 0.15 || v.y > y1 || v.y < floor) continue
        const key = `${Math.floor(v.x / G)},${Math.floor(v.z / G)}`
        const c = cells.get(key)
        if (!c) cells.set(key, { x: Math.floor(v.x / G), z: Math.floor(v.z / G), top: v.y })
        else c.top = Math.max(c.top, v.y)
      }
    }
  }
  // connected components of occupied cells (8-neighbour flood fill)
  const seen = new Set<string>()
  for (const [key, c] of cells) {
    if (seen.has(key)) continue
    const stack = [c], comp: typeof c[] = []
    seen.add(key)
    while (stack.length) {
      const a = stack.pop()!
      comp.push(a)
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const k = `${a.x + dx},${a.z + dz}`
        const b = cells.get(k)
        if (b && !seen.has(k)) { seen.add(k); stack.push(b) }
      }
    }
    const xs = comp.map((a) => a.x), zs = comp.map((a) => a.z), top = Math.max(...comp.map((a) => a.top))
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * G, d = (Math.max(...zs) - Math.min(...zs) + 1) * G
    if (w > maxSize || d > maxSize || top < y0 || top > y1) continue
    if (f.minSize && Math.max(w, d) < f.minSize) continue
    out.push([((Math.max(...xs) + Math.min(...xs) + 1) / 2) * G, top + 0.005, ((Math.max(...zs) + Math.min(...zs) + 1) / 2) * G])
  }
  return out
}
