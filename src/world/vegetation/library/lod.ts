/**
 * Level-of-detail choice for instanced vegetation (pure, tested). Each plant has three versions: 0 close (full
 * geometry), 1 medium (fewer branches and cards), 2 far (a billboard, or nothing for small plants). The choice uses the
 * distance to the camera with hysteresis, so a plant standing right at a threshold does not flicker between versions.
 */
export type Lod = 0 | 1 | 2 | 3; // 3 = not drawn (beyond the far distance for plants without a billboard)

/**
 * thresholds: [close -> medium, medium -> far] in metres; scale multiplies both (quality profile).
 * hysteresis: fraction of a threshold a plant must cross back before it switches to the more detailed version again.
 * cull: distance beyond which plants without a billboard are not drawn (null = never culled).
 */
export function pickLod(distance: number, thresholds: readonly [number, number], previous: Lod | null, scale = 1, hysteresis = 0.08,
  hasFar = true, cull: number | null = null): Lod {
  const [a, b] = [thresholds[0] * scale, thresholds[1] * scale];
  const limit = cull === null ? Infinity : cull * scale;
  const raw: Lod = distance < a ? 0 : distance < b ? 1 : hasFar ? 2 : distance < limit ? 1 : 3;
  if (previous === null || raw >= previous) return raw;
  // moving to a more detailed version: only once clearly inside the threshold
  const edge = previous === 1 ? a : previous === 2 ? b : limit;
  return distance < edge * (1 - hysteresis) ? raw : previous;
}

/** Index lists per version for many plants at once (positions as flat x, y, z triples). */
export function assignLods(positions: ArrayLike<number>, camera: { x: number; y: number; z: number }, thresholds: readonly [number, number],
  previous: Lod[] | null, scale = 1, hasFar = true, cull: number | null = null): { lods: Lod[]; groups: [number[], number[], number[]] } {
  const n = positions.length / 3;
  const lods: Lod[] = new Array(n);
  const groups: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < n; i++) {
    const dx = positions[i * 3] - camera.x, dy = positions[i * 3 + 1] - camera.y, dz = positions[i * 3 + 2] - camera.z;
    const lod = pickLod(Math.hypot(dx, dy, dz), thresholds, previous ? previous[i] : null, scale, 0.08, hasFar, cull);
    lods[i] = lod;
    if (lod < 3) groups[lod as 0 | 1 | 2].push(i);
  }
  return { lods, groups };
}

/** Mean and maximum fragment layers per pixel from an overdraw capture (red channel = layers, one per 1/255). */
export function overdrawStats(pixels: ArrayLike<number>, stride = 4): { meanCovered: number; meanScreen: number; max: number; covered: number } {
  let sum = 0, covered = 0, max = 0;
  const n = pixels.length / stride;
  for (let i = 0; i < n; i++) {
    const v = pixels[i * stride];
    if (v > 0) { covered++; sum += v; if (v > max) max = v; }
  }
  return { meanCovered: covered ? sum / covered : 0, meanScreen: n ? sum / n : 0, max, covered: n ? covered / n : 0 };
}

/** Splits plant indices into those nearer than `distance` to the camera (they cast real shadows) and the rest. */
export function splitByDistance(positions: ArrayLike<number>, indices: number[], camera: { x: number; y: number; z: number }, distance: number):
  { near: number[]; far: number[] } {
  const near: number[] = [], far: number[] = [];
  for (const i of indices) {
    const d = Math.hypot(positions[i * 3] - camera.x, positions[i * 3 + 1] - camera.y, positions[i * 3 + 2] - camera.z);
    (d < distance ? near : far).push(i);
  }
  return { near, far };
}
