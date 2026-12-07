/**
 * Wishing ritual proof of concept: pure, testable logic (no three.js, no React).
 * Wish placement on the tree, the light-flower bloom curve, the closing-ceremony wave,
 * visitor spots around the tree and the reflection quality tier.
 */

export type Vec3 = [number, number, number];

/** One tier of the stand-in fir: a cone from y0 (base) to y0 + height, base radius `radius`. */
export interface FirTier { y0: number; height: number; radius: number }

/**
 * The tree shape the placement needs. The vegetation library's fir supplies its own tiers plus `samples`: real points on
 * its foliage (crown: spray centres and bough tips; reach: low bough points a standing visitor can tie a ribbon to).
 * With samples, wishes sit on the real boughs; without, on the cone tiers (the POC stand-in).
 */
export interface TreeShape { tiers: FirTier[]; trunkRadius: number; samples?: { crown: WishSlot[]; reach: WishSlot[] } }

export interface WishSlot { position: Vec3; normal: Vec3; tier: number }

/** Deterministic random numbers (mulberry32): same seed, same tree, every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The approved POC fir: 7 drooping tiers, 14 m tall, 5.2 m wide at the base. */
export function defaultFir(): TreeShape {
  const tiers: FirTier[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    tiers.push({ y0: 1.1 + i * 1.75, height: 3.4 - k * 1.2, radius: 5.2 * (1 - k * 0.82) });
  }
  return { tiers, trunkRadius: 0.45 };
}

/** Outer radius of a tier's cone at height y (0 outside the tier). */
export function tierRadiusAt(t: FirTier, y: number): number {
  if (y < t.y0 || y > t.y0 + t.height) return 0;
  return t.radius * (1 - (y - t.y0) / t.height);
}

/**
 * A point on the lower, outer half of a tier (where real boughs droop and a ribbon can be tied),
 * pushed slightly outside the needles so it is visible. The weighting by radius keeps the density even.
 */
function sampleSlot(tree: TreeShape, r: () => number, minY: number, maxY: number): WishSlot | null {
  if (tree.samples?.crown.length) return jitterSample(tree.samples.crown, r, 0.22, 0.16, minY, maxY);
  const weights = tree.tiers.map((t) => t.radius * t.height);
  const total = weights.reduce((a, b) => a + b, 0);
  let pick = r() * total, i = 0;
  while (i < weights.length - 1 && pick > weights[i]) pick -= weights[i++];
  const t = tree.tiers[i];
  // favour the outer branch tips: most flowers sit on the lower, outer part of each tier
  const y = t.y0 + t.height * (0.04 + 0.5 * Math.pow(r(), 1.6));
  if (y < minY || y > maxY) return null;
  const rad = tierRadiusAt(t, y) + 0.08;
  const a = r() * Math.PI * 2;
  const slope = t.radius / t.height; // outward normal of a cone surface
  const len = Math.hypot(1, slope);
  return {
    position: [Math.cos(a) * rad, y, Math.sin(a) * rad],
    normal: [Math.cos(a) / len, slope / len, Math.sin(a) / len],
    tier: i,
  };
}

/** A random sample point moved up to `side` metres sideways (around the trunk) and `rise` metres up or down. */
function jitterSample(samples: WishSlot[], r: () => number, side: number, rise: number, minY: number, maxY: number): WishSlot | null {
  const s = samples[Math.floor(r() * samples.length)];
  const [x, y, z] = s.position;
  const rad = Math.hypot(x, z), a = Math.atan2(z, x) + ((r() - 0.5) * 2 * side) / Math.max(rad, 0.3);
  const ny = Math.min(maxY, Math.max(minY, y + (r() - 0.5) * 2 * rise));
  if (ny < minY || ny > maxY) return null;
  const turn = a - Math.atan2(z, x), c = Math.cos(turn), sn = Math.sin(turn);
  const n = s.normal;
  return { position: [Math.cos(a) * rad, ny, Math.sin(a) * rad], normal: [n[0] * c - n[2] * sn, n[1], n[0] * sn + n[2] * c], tier: s.tier };
}

export interface PlaceOptions { spacing?: number; seed?: number; minY?: number; maxY?: number; tries?: number }

/**
 * Place `count` light flowers anywhere on the fir's crown (outer branch tips favoured), no two closer
 * than `spacing` metres, so the whole tree fills evenly.
 * If the tree is too crowded for the spacing, the spacing shrinks by 10% (never silently overlapping).
 * Returns the slots and the spacing actually used.
 */
export function placeWishes(count: number, tree: TreeShape, opts: PlaceOptions = {}): { slots: WishSlot[]; spacing: number } {
  let spacing = opts.spacing ?? 0.42;
  const r = rng(opts.seed ?? 7);
  const minY = opts.minY ?? -Infinity, maxY = opts.maxY ?? Infinity, tries = opts.tries ?? 60;
  const slots: WishSlot[] = [];
  while (slots.length < count) {
    let placed = false;
    for (let k = 0; k < tries && !placed; k++) {
      const s = sampleSlot(tree, r, minY, maxY);
      if (s && slots.every((o) => dist(o.position, s.position) >= spacing)) {
        slots.push(s);
        placed = true;
      }
    }
    if (!placed) spacing *= 0.9;
  }
  return { slots, spacing };
}

/** The reachable band of the lowest boughs, where a standing visitor ties a ribbon. */
export const REACH = { minY: 0.95, maxY: 1.75 };

/**
 * Ribbon spots on the lowest tier's drooping bough tips, within reach of a standing visitor
 * (height REACH, at most ~0.7 m inside the tree's outer edge). No two closer than `spacing`;
 * the spacing shrinks (never overlaps) when many hundreds of ribbons crowd the band.
 */
export function placeRibbons(count: number, tree: TreeShape, opts: { spacing?: number; seed?: number; tries?: number } = {}): { slots: WishSlot[]; spacing: number } {
  let spacing = opts.spacing ?? 0.35;
  const r = rng(opts.seed ?? 13), tries = opts.tries ?? 40;
  const rim = tree.tiers[0].radius;
  const slots: WishSlot[] = [];
  while (slots.length < count) {
    let placed = false;
    for (let k = 0; k < tries && !placed; k++) {
      if (tree.samples?.reach.length) { // the real fir: its own low bough tips within reach
        const s = jitterSample(tree.samples.reach, r, 0.45, 0.2, REACH.minY, REACH.maxY)!;
        if (slots.every((o) => dist(o.position, s.position) >= spacing)) { slots.push(s); placed = true; }
        continue;
      }
      const a = r() * Math.PI * 2;
      const y = REACH.minY + (REACH.maxY - REACH.minY) * r();
      const rad = rim - (y - REACH.minY) * 0.6 + 0.06;
      const s: WishSlot = { position: [Math.cos(a) * rad, y, Math.sin(a) * rad], normal: [Math.cos(a), 0, Math.sin(a)], tier: 0 };
      if (slots.every((o) => dist(o.position, s.position) >= spacing)) { slots.push(s); placed = true; }
    }
    if (!placed) spacing *= 0.9;
  }
  return { slots, spacing };
}

/** The free ribbon spot nearest to a visitor standing at `at` (ignoring spots within `spacing` of taken ones). */
export function nearestFreeRibbon(at: Vec3, taken: WishSlot[], tree: TreeShape, spacing = 0.25): WishSlot {
  const candidates = placeRibbons(120, tree, { seed: 99, spacing: 0.3 }).slots;
  const free = candidates.filter((c) => taken.every((t) => dist(t.position, c.position) >= spacing));
  const pool = free.length ? free : candidates;
  const flat = (p: Vec3) => Math.hypot(p[0] - at[0], p[2] - at[2]);
  return pool.reduce((best, c) => (flat(c.position) < flat(best.position) ? c : best));
}

/** Seconds the light flower takes to drift from the ribbon up to its place on the crown. */
export const DRIFT_SECONDS = 3.2;
/** 0..1 progress of the drift (gentle ease in and out). Mirrored in the flower shader. */
export function drift(t: number, duration = DRIFT_SECONDS): number {
  const x = Math.min(1, Math.max(0, t / duration));
  return x * x * (3 - 2 * x);
}

// ---------------------------------------------------------------- the walkable scene

/** One small scene: the great fir in the square and the still spring ~30 m away along a path. */
export const WORLD = {
  fir: [0, 0, 0] as Vec3,
  firBlock: 5.7, // visitors cannot walk into the fir's lowest boughs
  squareRadius: 9,
  spring: [7, 0, -30] as Vec3,
  poolRadius: 2.3,
  reflectionSpot: [7, 0, -27.3] as Vec3, // stand here, facing the water, to see your reflection
  spawn: [5, 0, -11] as Vec3,
  bounds: 42,
  path: [[3.5, 0, -8.5], [5.5, 0, -14], [3.5, 0, -19], [6, 0, -24], [7, 0, -26.6]] as Vec3[],
};

export interface Circle { x: number; z: number; r: number }

/** Push a point out of blocking circles and keep it inside the world. Pure; used every frame. */
export function resolveCollisions(p: Vec3, circles: Circle[], bounds = WORLD.bounds): Vec3 {
  let x = p[0], z = p[2];
  for (const c of circles) {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d < c.r) {
      const k = d > 1e-6 ? c.r / d : 1;
      x = c.x + (d > 1e-6 ? dx * k : c.r); z = c.z + (d > 1e-6 ? dz * k : 0);
    }
  }
  const d = Math.hypot(x, z);
  if (d > bounds) { x *= bounds / d; z *= bounds / d; }
  return [x, p[1], z];
}

/** Distance from a point to the path polyline (for colouring the ground and keeping hints simple). */
export function distanceToPath(x: number, z: number, path: Vec3[] = WORLD.path): number {
  let m = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, , az] = path[i], [bx, , bz] = path[i + 1];
    const vx = bx - ax, vz = bz - az, len2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / len2));
    m = Math.min(m, Math.hypot(x - ax - t * vx, z - az - t * vz));
  }
  return m;
}

export function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Smallest distance between any two wishes (for tests and the overlay). */
export function minPairDistance(slots: WishSlot[]): number {
  let m = Infinity;
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++) m = Math.min(m, dist(slots[i].position, slots[j].position));
  return m;
}

// ---------------------------------------------------------------- bloom

/** Bud-to-bloom duration in seconds (approved range 2–3 s). */
/** Petal opening time in seconds (user review: slower, 4–5 s), after the bud has drifted up to its place. */
export const BLOOM_SECONDS = 4.5;
/** Seconds for the bud to swell in at the ribbon. */
export const BUD_SWELL = 0.6;
/** Delay between neighbouring petals, as a fraction of the opening: they unfurl one by one. */
export const PETAL_STAGGER = 0.12;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

export interface BloomState { scale: number; open: number; glow: number; sparkle: number }

/**
 * The light flower `t` seconds after the ribbon is tied. A warm closed bud swells in (BUD_SWELL) and glows
 * while it drifts up (`bud` seconds); then the petals unfurl over `open` seconds while a soft light swells
 * and the flower grows a little (up to 1.25×) as it settles; sparkles rise near the end of opening.
 * Mirrored exactly in the flower shader (bloomState) so tests cover what is drawn.
 */
export function bloom(t: number, open = BLOOM_SECONDS, bud = DRIFT_SECONDS): BloomState {
  if (t <= 0) return { scale: 0, open: 0, glow: 0, sparkle: 0 };
  const q = clamp01((t - bud) / open);
  const swell = smooth(t / BUD_SWELL);
  return {
    scale: swell * (1 + 0.25 * smooth(q)),
    open: 1 - Math.pow(1 - q, 3),
    glow: 0.5 * swell + 0.5 * smooth(q),
    sparkle: Math.exp(-Math.pow((q - 0.85) / 0.12, 2)),
  };
}

/** How open petal `k` (0–4) is when the whole flower's opening progress is `q` (0–1): one by one, each easing out. */
export function petalOpen(q: number, k: number, stagger = PETAL_STAGGER): number {
  const x = clamp01((q - k * stagger) / (1 - 4 * stagger));
  return 1 - Math.pow(1 - x, 3);
}

/**
 * Where a drifting flower is `age` seconds after tying: it rises from its ribbon (`from`) to its place on the
 * crown (`to`) with a soft sway. Mirrors driftOffset() in the flower shader (seed = the wish's aSeed).
 */
export function driftPosition(from: Vec3, to: Vec3, age: number, seed: number): Vec3 {
  const x = clamp01(age / DRIFT_SECONDS), k = x * x * (3 - 2 * x), sway = Math.sin(x * Math.PI);
  return [
    to[0] + (from[0] - to[0]) * (1 - k) + Math.sin(x * 7 + seed * 6) * 0.25 * sway,
    to[1] + (from[1] - to[1]) * (1 - k) + 0.4 * sway,
    to[2] + (from[2] - to[2]) * (1 - k) + Math.cos(x * 6 + seed * 5) * 0.25 * sway,
  ];
}

// ---------------------------------------------------------------- closing ceremony

/**
 * Extra glow (0..1) of a wish at height y during the closing ceremony, `t` seconds after it starts:
 * a soft wave rises from the base to the crown in `rise` seconds, then all wishes glow together.
 */
export function ceremonyGlow(t: number, y: number, treeHeight: number, rise = 4): number {
  if (t <= 0) return 0;
  const front = (t / rise) * (treeHeight + 2) - 1;
  const reached = smooth((front - y) / 1.5);
  const together = smooth((t - rise) / 2);
  return Math.max(reached * (0.75 + 0.25 * Math.sin(t * 2.2 - y * 0.6)), together);
}

// ---------------------------------------------------------------- visitors around the tree

/**
 * Standing spots around the tree for visitors tying ribbons, on concentric rings starting at `innerRadius`.
 * Neighbours are at least `gap` metres apart so many people can tie wishes at once without blocking.
 */
export function visitorSpots(count: number, innerRadius = 6, gap = 1.2, ringStep = 1.4): Vec3[] {
  const out: Vec3[] = [];
  for (let ring = 0; out.length < count; ring++) {
    const radius = innerRadius + ring * ringStep;
    const fits = Math.floor((2 * Math.PI * radius) / gap);
    const offset = ring % 2 ? Math.PI / fits : 0;
    for (let i = 0; i < fits && out.length < count; i++) {
      const a = offset + (i / fits) * Math.PI * 2;
      out.push([Math.cos(a) * radius, 0, Math.sin(a) * radius]);
    }
  }
  return out;
}

// ---------------------------------------------------------------- quality tier

export type Tier = 'high' | 'low';

export interface DeviceHints {
  override?: string | null; // ?tier=high|low
  isMobile?: boolean;
  deviceMemoryGB?: number; // navigator.deviceMemory (Chrome only)
  cores?: number;
  renderer?: string; // WEBGL_debug_renderer_info, when available
  maxTextureSize?: number;
}

/**
 * Real planar reflection (an extra render of the scene) only on capable devices; everything else
 * gets the cheap stylised reflection. Unknown values count in the device's favour, except on phones.
 */
export function chooseTier(h: DeviceHints): Tier {
  if (h.override === 'high' || h.override === 'low') return h.override;
  if (h.renderer && /swiftshader|llvmpipe|software|mali-4|adreno \(tm\) [34]\d\d|powervr/i.test(h.renderer)) return 'low';
  if (h.deviceMemoryGB !== undefined && h.deviceMemoryGB < 4) return 'low';
  if (h.cores !== undefined && h.cores < 4) return 'low';
  if (h.maxTextureSize !== undefined && h.maxTextureSize < 8192) return 'low';
  if (h.isMobile) return h.deviceMemoryGB !== undefined && h.deviceMemoryGB >= 8 ? 'high' : 'low';
  return 'high';
}

// ---------------------------------------------------------------- privacy

/** Wish text rules: trimmed, at most 80 characters, private unless the visitor opts in to anonymous sharing. */
export const WISH_MAX = 80;
export function cleanWish(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, WISH_MAX);
}
export type Moderation = 'none' | 'pending' | 'approved' | 'rejected';
/** A wish: private unless the visitor opts in to anonymous sharing, which then waits for a moderator. No name is ever stored. */
export interface Wish { text: string; share: boolean; moderation: Moderation }
export function makeWish(text: string, shareAnonymously = false): Wish {
  return { text: cleanWish(text), share: shareAnonymously, moderation: shareAnonymously ? 'pending' : 'none' };
}
/** A moderator's decision; only shared wishes can be approved. */
export function moderate(w: Wish, approve: boolean): Wish {
  if (!w.share) return w;
  return { ...w, moderation: approve ? 'approved' : 'rejected' };
}

export type Viewer = 'self' | 'other';
/** Can this viewer read the ribbon's text (when close to it)? The writer always can; others only an approved shared wish. */
export function canRead(w: Wish, viewer: Viewer): boolean {
  return viewer === 'self' || (w.share && w.moderation === 'approved');
}
/** What the ribbon shows a viewer: its text, or a blank folded ribbon. */
export function ribbonFace(w: Wish, viewer: Viewer): 'text' | 'blank' {
  return canRead(w, viewer) ? 'text' : 'blank';
}
/** The small tag shown to the writer next to their own ribbon. */
export function privacyTag(w: Wish): string {
  if (!w.share) return 'Only you can read this';
  if (w.moderation === 'pending') return 'Waiting for moderation';
  if (w.moderation === 'approved') return 'Shared anonymously: anyone nearby can read it';
  return 'Not approved: only you can read this';
}

/** Seeded, anonymous sample wishes for the "Wishes from the town" board (simulated, local only). */
export const SAMPLE_WISHES = [
  'May everyone at home stay healthy this winter',
  'सबके घर में सुख और शांति रहे',
  'I hope I find the courage to sing on stage',
  'माँ के घुटनों का दर्द ठीक हो जाए',
  'May the snow come early to the orchards',
  'Let my brother get the job he wants',
  'हर साल इसी तरह मिलते रहें',
  'A quiet, kind new year for all of us',
  'May my grandfather see the hills once more',
  'पहाड़ों की हवा हमेशा साफ़ रहे',
  'I wish to learn the flute by spring',
  'Safe travels to everyone going home tonight',
  'दोस्ती यूँ ही बनी रहे',
];

/** Board entries: approved shared wishes first (newest first), then seeded samples. Never a private or pending wish, never a name. */
export function boardWishes(wishes: Wish[], samples: string[] = SAMPLE_WISHES): string[] {
  const shared = wishes.filter((w) => canRead(w, 'other') && w.text).map((w) => w.text).reverse();
  return [...shared, ...samples];
}
