/**
 * Wishing ritual proof of concept: pure, testable logic (no three.js, no React).
 * Wish placement on the tree, the light-flower bloom curve, the closing-ceremony wave,
 * visitor spots around the tree and the reflection quality tier.
 */

export type Vec3 = [number, number, number];

/** One tier of the stand-in fir: a cone from y0 (base) to y0 + height, base radius `radius`. */
export interface FirTier { y0: number; height: number; radius: number }

/** The tree shape the placement needs. The vegetation library's silver fir can supply its own tiers later. */
export interface TreeShape { tiers: FirTier[]; trunkRadius: number }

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
  const weights = tree.tiers.map((t) => t.radius * t.height);
  const total = weights.reduce((a, b) => a + b, 0);
  let pick = r() * total, i = 0;
  while (i < weights.length - 1 && pick > weights[i]) pick -= weights[i++];
  const t = tree.tiers[i];
  const y = t.y0 + t.height * (0.05 + 0.45 * r());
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

export interface PlaceOptions { spacing?: number; seed?: number; minY?: number; maxY?: number; tries?: number }

/**
 * Place `count` wishes on the tree so no two are closer than `spacing` metres.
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
export const BLOOM_SECONDS = 2.6;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

export interface BloomState { scale: number; open: number; glow: number; sparkle: number }

/**
 * The light flower at `t` seconds after the ribbon is tied.
 * 0–25%: a warm closed bud swells in. 25–100%: petals open softly (ease out) while the glow rises.
 * A faint sparkle peaks as the flower finishes opening, then fades to a gentle twinkle.
 * Mirrored exactly in the flower shader (FLOWER_GLSL) so tests cover what is drawn.
 */
export function bloom(t: number, duration = BLOOM_SECONDS): BloomState {
  if (t <= 0) return { scale: 0, open: 0, glow: 0, sparkle: 0 };
  const p = t / duration;
  const scale = smooth(p / 0.25);
  const q = clamp01((p - 0.25) / 0.75);
  const open = 1 - Math.pow(1 - q, 3);
  const glow = 0.35 * scale + 0.65 * smooth(q);
  const sparkle = Math.exp(-Math.pow((p - 0.9) / 0.12, 2));
  return { scale, open, glow, sparkle };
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
export interface Wish { text: string; visibility: 'private' | 'public-anonymous-pending-moderation' }
export function makeWish(text: string, shareAnonymously = false): Wish {
  return { text: cleanWish(text), visibility: shareAnonymously ? 'public-anonymous-pending-moderation' : 'private' };
}
