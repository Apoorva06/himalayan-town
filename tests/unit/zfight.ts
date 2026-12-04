/**
 * Z-fighting audit for merged geometry: finds pairs of triangles that lie in the same plane, face the same way and
 * overlap by a real area. On screen such pairs flicker, because the depth buffer cannot tell which one is in front.
 * (Triangles of one box that only share an edge have no overlap area and are ignored.)
 */
import * as THREE from 'three';

type Tri = { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3; d: number; label: string };
export type Fight = { labels: [string, string]; at: [number, number, number]; area: number };

function triangles(label: string, g: THREE.BufferGeometry, matrix?: THREE.Matrix4): Tri[] {
  const p = g.attributes.position;
  const idx = g.index ? Array.from(g.index.array) : [...Array(p.count).keys()];
  const out: Tri[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]].map((k) => {
      const v = new THREE.Vector3().fromBufferAttribute(p, k);
      return matrix ? v.applyMatrix4(matrix) : v;
    });
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.length() < 1e-9) continue;
    n.normalize();
    out.push({ a, b, c, n, d: n.dot(a), label });
  }
  return out;
}

/** Area of the overlap of two convex polygons in 2D (Sutherland–Hodgman clipping). */
function overlapArea(p: THREE.Vector2[], q: THREE.Vector2[]): number {
  const orient = (poly: THREE.Vector2[]) => {
    let s = 0;
    for (let i = 0; i < poly.length; i++) { const u = poly[i], v = poly[(i + 1) % poly.length]; s += u.x * v.y - v.x * u.y; }
    return s;
  };
  if (orient(q) < 0) q = [...q].reverse();
  let out = p;
  for (let i = 0; i < q.length && out.length; i++) {
    const e0 = q[i], e1 = q[(i + 1) % q.length];
    const inside = (v: THREE.Vector2) => (e1.x - e0.x) * (v.y - e0.y) - (e1.y - e0.y) * (v.x - e0.x) >= 0;
    const input = out;
    out = [];
    for (let k = 0; k < input.length; k++) {
      const cur = input[k], prev = input[(k + input.length - 1) % input.length];
      const hit = () => {
        const d1 = prev.clone().sub(cur), d2 = e1.clone().sub(e0);
        const den = d1.x * d2.y - d1.y * d2.x;
        const t = ((e0.x - cur.x) * d2.y - (e0.y - cur.y) * d2.x) / den;
        return cur.clone().addScaledVector(d1, t);
      };
      if (inside(cur)) { if (!inside(prev)) out.push(hit()); out.push(cur); } else if (inside(prev)) out.push(hit());
    }
  }
  return Math.abs(orient(out)) / 2;
}

/**
 * Returns overlapping coplanar pairs. `doubleSided` labels also fight with opposite-facing neighbours.
 * minArea filters slivers (m²).
 */
export function findFights(parts: { label: string; geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4; doubleSided?: boolean }[], minArea = 1e-4, planeTol = 1e-3): Fight[] {
  const all = parts.flatMap((p) => triangles(p.label, p.geometry, p.matrix).map((t) => Object.assign(t, { ds: !!p.doubleSided })));
  // bucket by plane: the dominant normal axis, then distance along it
  const buckets = new Map<string, typeof all>();
  for (const t of all) {
    const key = `${Math.round(Math.abs(t.n.x) * 50)},${Math.round(Math.abs(t.n.y) * 50)},${Math.round(Math.abs(t.n.z) * 50)}`;
    const sign = t.n.x + t.n.y * 1.3 + t.n.z * 1.7 >= 0 ? 1 : -1; // canonical orientation of the plane
    const dist = Math.round((sign * t.d) / planeTol);
    for (const dd of [dist - 1, dist, dist + 1]) {
      const k = `${key}|${dd}`;
      if (dd === dist) { if (!buckets.has(k)) buckets.set(k, []); buckets.get(k)!.push(t); }
    }
  }
  const fights: Fight[] = [];
  const seen = new Set<string>();
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const boxes = list.map((t) => new THREE.Box3().setFromPoints([t.a, t.b, t.c]));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const s = list[i], t = list[j];
      const same = s.n.dot(t.n) > 0.999;
      if (!same && !(s.n.dot(t.n) < -0.999 && (s.ds || t.ds))) continue;
      if (Math.abs(s.d - (same ? t.d : -t.d)) > planeTol) continue;
      if (!boxes[i].intersectsBox(boxes[j])) continue;
      // project onto the plane
      const u = new THREE.Vector3().subVectors(s.b, s.a).normalize(), v = s.n.clone().cross(u);
      const to2 = (x: THREE.Vector3) => new THREE.Vector2(x.dot(u), x.dot(v));
      const area = overlapArea([s.a, s.b, s.c].map(to2), [t.a, t.b, t.c].map(to2));
      if (area < minArea) continue;
      const c = s.a.clone().add(s.b).add(s.c).divideScalar(3);
      const key = `${s.label}|${t.label}|${c.toArray().map((x) => x.toFixed(1)).join()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      fights.push({ labels: [s.label, t.label], at: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)], area: +area.toFixed(4) });
    }
  }
  return fights;
}
