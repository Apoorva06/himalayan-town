/**
 * The pagoda temple: a Kullu-style shrine inspired by the Hadimba Devi temple, Manali (reference photos in
 * docs/references/temple/). Not yet placed in the town: the user places it later, near the mountains.
 *
 * Local frame: origin at the centre of the shrine on the ground (y = 0 is the ground around the stone platform).
 * The door faces +z. Everything here is data; build.ts turns it into geometry and the tests check it.
 */

/** Stone platform: a raised paved terrace, step-free by a ramp on the east side. */
export const PLATFORM = { minX: -10, maxX: 10, minZ: -9, maxZ: 11, height: 0.9 };
/** Front steps: four treads below the platform edge, 0.18 m risers. */
export const STEPS = { halfWidth: 2.5, riser: 0.18, tread: 0.36, count: 4 };
/** Ramp along the east side, 1:12 slope, rising from the front (z = bottom) to a landing at the platform level. */
export const RAMP = { minX: 10.1, maxX: 11.5, bottomZ: 12.2, topZ: 1.4, landingZ: -0.2, parapet: 0.25 };

const P = PLATFORM.height;

/** The shrine (garbhagriha): square Kath-Kuni walls. */
export const CELLA = { half: 3.8, wall: 0.55, top: P + 4.4 };
/** Door: a carved, stepped frame; two leaves stand open inwards. */
export const DOOR = { halfWidth: 0.62, height: 2.25, frames: 4, frameWidth: 0.2, frameRise: 0.18 };
/** Veranda (pradakshina path): timber posts carrying the lowest roof. */
export const VERANDA = { half: 5.0, post: 0.26, postTop: P + 2.6, plateTop: P + 3.15, sidePosts: [-1.7, 1.7] };

/** The three square timber roofs, each hipped: eave half-width and height, top half-width, pitch (degrees). */
export type Tier = { eave: number; eaveY: number; top: number; pitch: number };
const tier = (eave: number, eaveY: number, top: number, pitch: number): Tier & { topY: number } =>
  ({ eave, eaveY, top, pitch, topY: eaveY + (eave - top) * Math.tan((pitch * Math.PI) / 180) });
export const ROOFS = [
  tier(5.85, P + 2.55, 3.45, 44),
  tier(4.55, P + 5.55, 2.3, 40),
  tier(3.15, P + 8.2, 1.65, 28),
];
/** The walls between the roofs: a banded timber-and-stone drum, then a slatted gallery. */
export const DRUMS = [
  { half: 3.4, from: ROOFS[0].topY - 0.4 },
  { half: 2.2, from: ROOFS[1].topY - 0.4 },
];
/** The metal cone and finial on top. */
export const CONE = { collarR: 1.62, collarFrom: ROOFS[2].topY - 0.1, collarTo: ROOFS[2].topY + 0.25, baseR: 2.0, height: 2.6, finial: 1.1 };
export const TOP_Y = CONE.collarTo + CONE.height + CONE.finial;

/**
 * The temple bell hangs from the east tie beam over the veranda path, high enough to walk under (its rim at about
 * 2.1 m above the platform; only the soft rope and cloth hang lower, to about 1.85 m, within reach).
 */
export const BELL = { x: VERANDA.sidePosts[1], z: CELLA.half + 0.6, hangY: VERANDA.postTop, chain: 0.12, rimY: P + 2.12, ropeEndY: P + 1.85 };
/** A stone diya stand (lamp pillar) in the courtyard, west of the approach to the door, at waist height. */
export const DIYA_STAND = { x: -1.9, z: 7.2, base: 0.6, topY: P + 0.935 };

/**
 * Interaction anchors (local frame) for the shared interaction phase: where the prompt appears, where the visitor
 * stands, and the point the animation or sound comes from. Nothing is wired to them yet.
 */
export type Anchor = { id: string; kind: 'ring-bell' | 'light-diya'; at: [number, number, number]; stand: [number, number, number]; reach: number; label: string };
export const ANCHORS: Anchor[] = [
  { id: 'temple-bell', kind: 'ring-bell', at: [BELL.x, BELL.rimY + 0.18, BELL.z], stand: [BELL.x, P, BELL.z - 0.05], reach: 1.6, label: 'Ring the bell' },
  { id: 'temple-diya', kind: 'light-diya', at: [DIYA_STAND.x, DIYA_STAND.topY + 0.03, DIYA_STAND.z], stand: [DIYA_STAND.x + 0.15, P, DIYA_STAND.z + 0.75], reach: 1.8, label: 'Light a diya' },
];

/** Ground height for walking: platform, front steps, the ramp and its landing; 0 elsewhere. */
export function heightAt(x: number, z: number): number {
  const onPlatform = x >= PLATFORM.minX && x <= PLATFORM.maxX && z >= PLATFORM.minZ && z <= PLATFORM.maxZ;
  if (onPlatform) return P;
  // steps: treads in front of the platform edge
  const s = STEPS;
  if (Math.abs(x) <= s.halfWidth && z > PLATFORM.maxZ && z < PLATFORM.maxZ + s.tread * s.count) {
    const i = Math.floor((z - PLATFORM.maxZ) / s.tread);
    return P - s.riser * (i + 1);
  }
  const r = RAMP;
  if (x >= r.minX && x <= r.maxX) {
    if (z >= r.landingZ && z <= r.topZ) return P;
    if (z > r.topZ && z <= r.bottomZ) return (P * (r.bottomZ - z)) / (r.bottomZ - r.topZ);
  }
  return 0;
}

/** Local-frame boxes that block walking (minX, maxX, minZ, maxZ), for the town's 0.3 m walking circle. */
export type LBox = [number, number, number, number];
export const POSTS: [number, number][] = (() => {
  const h = VERANDA.half, out: [number, number][] = [];
  for (const a of [-h, h]) for (const b of [-h, ...VERANDA.sidePosts, h]) { out.push([a, b]); if (Math.abs(b) !== h) out.push([b, a]); }
  return out;
})();
export const COLLIDERS: LBox[] = (() => {
  const c = CELLA.half, p = PLATFORM, s = STEPS, r = RAMP, e = 0.1;
  const out: LBox[] = [[-c, c, -c, c + 0.2]]; // the shrine and its carved front (the door is not walked through)
  for (const [x, z] of POSTS) out.push([x - 0.2, x + 0.2, z - 0.2, z + 0.2]); // posts on their stone bases
  // platform edges (a 0.9 m drop), open at the steps and at the ramp landing
  out.push([p.minX, -s.halfWidth, p.maxZ - e, p.maxZ + e], [s.halfWidth, p.maxX, p.maxZ - e, p.maxZ + e]);
  out.push([p.minX, p.maxX, p.minZ - e, p.minZ + e], [p.minX - e, p.minX + e, p.minZ, p.maxZ]);
  out.push([p.maxX - e, p.maxX + e, p.minZ, r.landingZ], [p.maxX - e, p.maxX + e, r.topZ, p.maxZ]);
  // the steps' side cheeks
  const sEnd = p.maxZ + s.tread * s.count;
  out.push([-s.halfWidth - 0.2, -s.halfWidth, p.maxZ, sEnd], [s.halfWidth, s.halfWidth + 0.2, p.maxZ, sEnd]);
  // ramp parapet (outer side) and its closed back end
  out.push([r.maxX, r.maxX + r.parapet, r.landingZ - 0.2, r.bottomZ], [r.minX, r.maxX + r.parapet, r.landingZ - 0.2, r.landingZ]);
  // the diya stand in the courtyard
  const d = DIYA_STAND;
  out.push([d.x - d.base / 2, d.x + d.base / 2, d.z - d.base / 2, d.z + d.base / 2]);
  return out;
})();

/** Not placed yet: the user chooses the site near the mountains. Set here once decided. */
export const SITE: { x: number; z: number; rotY: number } | null = null;

/** Review cameras for the preview (local frame). */
export const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; fov?: number }> = {
  approach: { pos: [7, 1.7, 34], look: [0, 6.5, 0], fov: 50 },
  front: { pos: [0, 1.7, 20], look: [0, 6.2, 0], fov: 50 },
  'three-quarter': { pos: [17, 2.2, 17], look: [0, 6, 0], fov: 50 },
  side: { pos: [24, 2, 1], look: [0, 6, 0], fov: 48 },
  facade: { pos: [0, P + 1.65, 9.2], look: [0, P + 2.0, 3.8], fov: 55 },
  doorway: { pos: [1.3, P + 1.6, 6.0], look: [-0.2, P + 1.4, 2.5], fov: 55 },
  veranda: { pos: [4.4, P + 1.6, 3.2], look: [4.4, P + 1.5, -4], fov: 62 },
  inside: { pos: [0.2, P + 1.6, 5.4], look: [0, P + 1.1, -3], fov: 50 },
  diya: { pos: [-0.4, P + 1.5, 9.4], look: [-1.9, P + 0.8, 7.2], fov: 50 },
  roofs: { pos: [12, 10, 12], look: [0, 9, 0], fov: 45 },
  ramp: { pos: [15, 1.7, 15], look: [10.8, 0.9, 4], fov: 55 },
  aerial: { pos: [-30, 40, 34], look: [0, 3, 0], fov: 40 },
};
