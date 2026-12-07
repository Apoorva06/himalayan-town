// Seeded randomness for animation (same generators as the sound engine's src/audio/random.ts in the sound branch;
// at integration both import one copy). Pure and deterministic for a given seed.

/** mulberry32: small, fast, seedable PRNG returning [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const uniform = (r: () => number, lo: number, hi: number) => lo + (hi - lo) * r()

/** Integer hash -> [0, 1) (CPU side; the GLSL chunks use their own sin-hash with the same role). */
export function hash1(n: number, seed = 0): number {
  let h = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x27d4eb2d), 0x9e3779b1)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

/** Smooth 1-D value noise in [0, 1]: deterministic, continuous, no allocation. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return hash1(i, seed) * (1 - u) + hash1(i + 1, seed) * u
}

/** Weighted pick that never repeats any of the last `memory` picks (when another choice exists). */
export function pickWeighted(weights: readonly number[], recent: readonly number[], r: () => number, blocked?: (i: number) => boolean): number {
  let total = 0
  for (let i = 0; i < weights.length; i++) if (!recent.includes(i) && !blocked?.(i)) total += weights[i]
  if (total <= 0) {
    // everything is excluded: fall back to anything but the very last pick
    const last = recent[recent.length - 1]
    for (let i = 0; i < weights.length; i++) if (i !== last && weights[i] > 0) total += weights[i]
    let x = r() * total
    for (let i = 0; i < weights.length; i++) if (i !== last && weights[i] > 0) { x -= weights[i]; if (x <= 0) return i }
    return 0
  }
  let x = r() * total
  for (let i = 0; i < weights.length; i++) {
    if (recent.includes(i) || blocked?.(i)) continue
    x -= weights[i]
    if (x <= 0) return i
  }
  return weights.length - 1
}
