// Pine swags made of the vegetation library's needle pictures (fir, deodar and blue-pine sprays from the shared atlas,
// src/world/config/vegetation/catalogue.json): many small cards tied along a sagging rope, spraying both ways along it
// and drooping, with a few fairy bulbs on the front. Pure geometry: no textures or React here (tested in node).
import * as THREE from 'three'

type P3 = [number, number, number]
export interface SwagPath {
  from: P3; to: P3
  /** how far the middle hangs below the ends (m) */
  sag: number
  /** sprig length (m): the swag is about 1.4 x this thick */
  width: number
  /** outward direction (towards the visitor), in the venue's frame */
  out: P3
  /** fairy bulbs every this many metres along the front (0 = none) */
  bulbs?: number
  seed?: number
}
export interface Atlas { grid: number; cells: string[] }

/** Points along a hanging rope from a to b (a parabola through both ends, `sag` below them in the middle). */
export function ropePoints(a: THREE.Vector3, b: THREE.Vector3, sag: number, spacing: number): THREE.Vector3[] {
  const n = Math.max(2, Math.round(a.distanceTo(b) / spacing))
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    return a.clone().lerp(b, t).add(new THREE.Vector3(0, -4 * sag * t * (1 - t), 0))
  })
}

const INSET = 3 / 2048
/** u0, v0, u1, v1 of an atlas cell (pictures attach at the middle of the cell's top edge, v0, and grow towards v1). */
export function cellRect(atlas: Atlas, name: string): [number, number, number, number] {
  const i = Math.max(0, atlas.cells.indexOf(name)), g = atlas.grid
  const u0 = (i % g) / g + INSET, v0 = Math.floor(i / g) / g + INSET
  return [u0, v0, u0 + 1 / g - 2 * INSET, v0 + 1 / g - 2 * INSET]
}

function rand(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Needle cards for one swag, relative to its `from` point (so the mesh can swing about the line between its ends).
 *  Attributes: position, normal (bent outwards and up, as the library's crowns), uv (atlas), _veg (r = sway weight
 *  0 at the rope -> 1 at the tip, g = snow catch, b = shade, a = flutter), matching the vegetation foliage material. */
export function swagGeometry(p: SwagPath, atlas: Atlas): { needles: THREE.BufferGeometry; bulbs: THREE.BufferGeometry | null; cards: number } {
  const r = rand(p.seed ?? 11)
  const a = new THREE.Vector3(...p.from), b = new THREE.Vector3(...p.to)
  const out = new THREE.Vector3(...p.out).normalize(), up = new THREE.Vector3(0, 1, 0)
  const rope = ropePoints(a, b, p.sag, 0.04)
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], veg: number[] = [], idx: number[] = []
  const cells = ['fir', 'fir', 'fir', 'fir', 'fir', 'fir', 'deodar', 'deodar', 'deodar']
  const tmp = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3()
  let cards = 0
  for (let i = 0; i < rope.length; i++) {
    const p0 = rope[i]
    const tan = (i < rope.length - 1 ? rope[i + 1].clone().sub(p0) : p0.clone().sub(rope[i - 1])).normalize()
    for (let k = 0; k < 3; k++) {
      const along = (r() < 0.5 ? -1 : 1) * (0.35 + 0.6 * r())
      d.copy(tan).multiplyScalar(along).addScaledVector(up, -(0.12 + 0.5 * r())).addScaledVector(out, -0.1 + 0.5 * r()).normalize()
      // the card's face: mostly towards the visitor, turned a little at random about the sprig's own axis
      n.copy(out).addScaledVector(up, 0.4 * r()).applyAxisAngle(d, (r() - 0.5) * 1.6)
      w.crossVectors(d, n).normalize()
      n.crossVectors(w, d).normalize()
      const L = p.width * (0.75 + 0.5 * r()), W = L * (0.55 + 0.2 * r())
      const [u0, v0, u1, v1] = cellRect(atlas, cells[Math.floor(r() * cells.length)])
      const flip = r() < 0.5
      const base = tmp.copy(p0).add(new THREE.Vector3((r() - 0.5) * 0.03, (r() - 0.5) * 0.03, (r() - 0.5) * 0.03)).sub(a).clone()
      const bent = n.clone().multiplyScalar(0.45).addScaledVector(out, 0.5).addScaledVector(up, 0.45).normalize()
      const snowy = d.y > -0.45 && r() < 0.3 ? 0.45 : 0.05, shade = 0.7 + 0.3 * r()
      const s = pos.length / 3
      for (const [ex, ey] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]] as const) {
        const v = base.clone().addScaledVector(w, ex * W * (ey ? 1 : 0.35)).addScaledVector(d, ey * L)
        pos.push(v.x, v.y, v.z); nrm.push(bent.x, bent.y, bent.z)
        uv.push(flip !== (ex > 0) ? u1 : u0, ey ? v1 : v0)
        veg.push(ey, snowy, shade, 1)
      }
      idx.push(s, s + 2, s + 1, s + 1, s + 2, s + 3)
      cards++
    }
  }
  const needles = new THREE.BufferGeometry()
  needles.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  needles.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  needles.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  needles.setAttribute('_veg', new THREE.Float32BufferAttribute(veg, 4))
  needles.setIndex(idx)
  needles.computeBoundingSphere()
  let bulbs: THREE.BufferGeometry | null = null
  if (p.bulbs) {
    const pts = ropePoints(a, b, p.sag, p.bulbs)
    const parts = pts.slice(1, -1).map((q) => {
      const g = new THREE.IcosahedronGeometry(0.014, 1)
      const o = q.clone().sub(a).addScaledVector(out, 0.05 + 0.03 * r()).add(new THREE.Vector3(0, -0.03 - 0.05 * r(), 0))
      return g.translate(o.x, o.y, o.z)
    })
    bulbs = mergeAll(parts)
  }
  return { needles, bulbs, cards }
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = []
  for (const g of parts) {
    const ng = g.index ? g.toNonIndexed() : g
    pos.push(...(ng.attributes.position.array as Float32Array)); nrm.push(...(ng.attributes.normal.array as Float32Array))
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  out.computeBoundingSphere()
  return out
}

/** The swing of a swag about the line between its ends (radians): a slow pendulum pushed by the gusts, its own phase. */
export function swagAngle(t: number, wind: number, gust: number, phase: number, ampDeg: number): number {
  const s = Math.sin(t * 1.25 + phase) * 0.7 + Math.sin(t * 2.9 + phase * 1.7) * 0.2 + Math.sin(t * 0.41 + phase * 0.6) * 0.3
  return (ampDeg * Math.PI / 180) * (0.35 + wind + 0.9 * gust) * s
}
