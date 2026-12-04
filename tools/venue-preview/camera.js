// Third-person camera collision, pure maths (testable in Node). Ground plane is (x, y), z is height, metres.
// Every nav obstacle (boxes, circles) carries a height range z0..z1, and nav.camera adds blockers only the camera
// can reach (lintels, roofs, the tree trunk). The camera keeps CAMERA_RADIUS clear of all of them.
export const CAMERA_RADIUS = 0.18

// Fraction 0..1 of the segment a -> b (the head to the wanted camera spot) that is free of obstacles.
export function cameraFree(nav, a, b, r = CAMERA_RADIUS) {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
  let best = 1
  for (const o of nav.boxes) best = Math.min(best, hitBox(a, d, o, r) ?? 1)
  for (const o of nav.circles) best = Math.min(best, hitCylinder(a, d, o, r) ?? 1)
  for (const o of nav.camera ?? []) best = Math.min(best, (o.r === undefined ? hitBox(a, d, o, r) : hitCylinder(a, d, o, r)) ?? 1)
  return best
}

const z0 = (o) => o.z0 ?? 0
const z1 = (o) => o.z1 ?? 3 // older venue data without heights: treat obstacles as tall

// Entry fraction into a box grown by r, or null. A segment starting inside is ignored (the head is never there).
export function hitBox(a, d, o, r) {
  let t0 = 0
  let t1 = 1
  for (const [p, dp, lo, hi] of [[a.x, d.x, o.x0 - r, o.x1 + r], [a.y, d.y, o.y0 - r, o.y1 + r], [a.z, d.z, z0(o) - r, z1(o) + r]]) {
    if (Math.abs(dp) < 1e-9) {
      if (p < lo || p > hi) return null
      continue
    }
    let ta = (lo - p) / dp
    let tb = (hi - p) / dp
    if (ta > tb) [ta, tb] = [tb, ta]
    t0 = Math.max(t0, ta)
    t1 = Math.min(t1, tb)
    if (t0 > t1) return null
  }
  return t0 > 0 ? t0 : null
}

// Entry fraction into an upright cylinder (radius o.r + r, heights grown by r) through its side or its caps.
export function hitCylinder(a, d, o, r) {
  const R = o.r + r
  const lo = z0(o) - r
  const hi = z1(o) + r
  const fx = a.x - o.x
  const fy = a.y - o.y
  if (fx * fx + fy * fy < R * R && a.z >= lo && a.z <= hi) return null // starts inside
  const hits = []
  const A = d.x * d.x + d.y * d.y
  if (A > 1e-12) {
    const B = 2 * (fx * d.x + fy * d.y)
    const C = fx * fx + fy * fy - R * R
    const disc = B * B - 4 * A * C
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / (2 * A)
      const z = a.z + d.z * t
      if (t >= 0 && t <= 1 && z >= lo && z <= hi) hits.push(t)
    }
  }
  if (Math.abs(d.z) > 1e-9) {
    for (const zc of [lo, hi]) {
      const t = (zc - a.z) / d.z
      if (t < 0 || t > 1) continue
      const x = fx + d.x * t
      const y = fy + d.y * t
      if (x * x + y * y <= R * R) hits.push(t)
    }
  }
  return hits.length ? Math.min(...hits) : null
}
