/**
 * The new town's building list (V04): parsing, validation, placement maths, LOD choice and save format.
 * Pure functions only (no three.js, no React), so they are unit-tested directly.
 */

export const HOUSE_MODELS = ['house_2f_a', 'cottage_a', 'farmhouse_a', 'farmhouse_garden', 'farmhouse_harvest', 'granary_a', 'tower_a'] as const;
export type HouseModel = (typeof HOUSE_MODELS)[number];
export const LOOK_IDS = ['heritage-house', 'warm-welcoming-house', 'winter-cottage'] as const;
export type LookId = (typeof LOOK_IDS)[number];
export const SNOW_PICKS = ['none', 'light', 'moderate', 'heavy'] as const;
export type SnowPick = (typeof SNOW_PICKS)[number];
export type BuildingKind = 'house' | 'venue' | 'shop' | 'stage';

export interface TownBuilding {
  id: string;
  name: string;
  kind: BuildingKind;
  model: HouseModel | null;
  venue: string | null;
  x: number;
  z: number;
  /** degrees, three.js rotation.y: 0 = the front faces +z (south) */
  rotationY: number;
  footprint: { w: number; d: number };
  elevation: number;
  look: LookId | null;
  snow: SnowPick | null;
}

export interface TownLayoutFile {
  comment?: string;
  source?: string;
  edited?: boolean;
  buildings: TownBuilding[];
}

const KINDS: BuildingKind[] = ['house', 'venue', 'shop', 'stage'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Problems in a building list (empty = valid). */
export function layoutErrors(data: unknown): string[] {
  const errors: string[] = [];
  const list = (data as TownLayoutFile | null)?.buildings;
  if (!Array.isArray(list)) return ['expected { buildings: [...] }'];
  const seen = new Set<string>();
  list.forEach((b: Partial<TownBuilding>, i) => {
    const name = typeof b?.id === 'string' && b.id ? b.id : `building ${i}`;
    if (typeof b?.id !== 'string' || !b.id) errors.push(`${name}: missing id`);
    else if (seen.has(b.id)) errors.push(`${name}: duplicate id`);
    else seen.add(b.id);
    if (!KINDS.includes(b?.kind as BuildingKind)) errors.push(`${name}: unknown kind "${String(b?.kind)}"`);
    if (!isNum(b?.x) || !isNum(b?.z) || !isNum(b?.rotationY)) errors.push(`${name}: x, z and rotationY must be numbers`);
    if (!isNum(b?.footprint?.w) || !isNum(b?.footprint?.d) || b.footprint.w <= 0 || b.footprint.d <= 0) errors.push(`${name}: footprint must be positive`);
    if (b?.kind === 'house' && !HOUSE_MODELS.includes(b.model as HouseModel)) errors.push(`${name}: unknown house model "${String(b.model)}"`);
    if (b?.look != null && !LOOK_IDS.includes(b.look)) errors.push(`${name}: unknown look "${String(b.look)}"`);
    if (b?.snow != null && !SNOW_PICKS.includes(b.snow)) errors.push(`${name}: unknown snow "${String(b.snow)}"`);
  });
  return errors;
}

/** Validated building list; throws with every problem listed. */
export function parseTownLayout(data: unknown): TownBuilding[] {
  const errors = layoutErrors(data);
  if (errors.length) throw new Error(`townBuildings.json: ${errors.join('; ')}`);
  return (data as TownLayoutFile).buildings.map((b) => ({ ...b, footprint: { ...b.footprint }, look: b.look ?? null, snow: b.snow ?? null }));
}

/** A house's look: its own, else alternate the three looks by position in the list (neighbours differ). */
export function lookFor(b: TownBuilding, index: number): LookId {
  return b.look ?? LOOK_IDS[index % LOOK_IDS.length];
}

/** A stable per-building seed for small variations (same id = same seed). */
export function seedFor(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/* ---------- placement maths ---------- */

export const DEG = Math.PI / 180;

/** Local (x, z) of a building to world, three.js rotation.y convention. */
export function toWorld(b: { x: number; z: number; rotationY: number }, lx: number, lz: number): { x: number; z: number } {
  const r = b.rotationY * DEG, c = Math.cos(r), s = Math.sin(r);
  return { x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c };
}

/** World (x, z) into a building's local frame. */
export function toLocal(b: { x: number; z: number; rotationY: number }, wx: number, wz: number): { x: number; z: number } {
  const r = b.rotationY * DEG, c = Math.cos(r), s = Math.sin(r);
  const dx = wx - b.x, dz = wz - b.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** A pose in the layout's convention: where a venue was built and how it was turned. */
export interface Pose { x: number; z: number; rotationY: number }

/**
 * The rigid move that carries a venue from where it was built (native) to its layout spot: world point -> world point.
 * Returns the yaw change (degrees) and the function.
 */
export function venueDelta(native: Pose, spot: Pose): { yawDeg: number; apply: (x: number, z: number) => { x: number; z: number }; invert: (x: number, z: number) => { x: number; z: number } } {
  const yawDeg = spot.rotationY - native.rotationY;
  const r = yawDeg * DEG, c = Math.cos(r), s = Math.sin(r);
  return {
    yawDeg,
    apply: (x, z) => { const dx = x - native.x, dz = z - native.z; return { x: spot.x + dx * c + dz * s, z: spot.z - dx * s + dz * c }; },
    invert: (x, z) => { const dx = x - spot.x, dz = z - spot.z; return { x: native.x + dx * c - dz * s, z: native.z + dx * s + dz * c }; },
  };
}

/* ---------- LOD ---------- */

/** Switch distances in metres (detailed -> medium -> distant), tuned in the town at dusk (see TESTING_BOOK §13, V04). */
export const LOD_SWITCH = [25, 60] as const;
/** Fraction of a switch distance the camera must come back past before a house switches back (stops flicker). */
export const LOD_HYSTERESIS = 0.1;
/** Big buildings keep detail further away, small ones switch sooner. */
export const LOD_SCALE: Record<HouseModel, number> = {
  house_2f_a: 1, cottage_a: 1, farmhouse_a: 1.1, farmhouse_garden: 1.1, farmhouse_harvest: 1.1, granary_a: 0.7, tower_a: 1.6,
};

/** Which level (0 detailed, 1 medium, 2 distant) to show at a distance, given the level shown now. */
export function chooseLod(distance: number, current: number, scale = 1, switches: readonly number[] = LOD_SWITCH, hysteresis = LOD_HYSTERESIS): number {
  let level = 0;
  for (let i = 0; i < switches.length; i++) {
    const at = switches[i] * scale;
    // moving outwards switches at the distance; coming back needs to get hysteresis closer
    const threshold = current > i ? at * (1 - hysteresis) : at;
    if (distance >= threshold) level = i + 1;
  }
  return level;
}

/* ---------- placement tool: edits and saving ---------- */

export interface Placement { x: number; z: number; rotationY: number; look: LookId | null }

/** Rounds to centimetres and tenths of a degree, as saved. */
export const roundPlacement = (p: Placement): Placement =>
  ({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, rotationY: Math.round(normaliseDeg(p.rotationY) * 10) / 10, look: p.look });

/** Degrees into (-180, 180]. */
export function normaliseDeg(d: number): number {
  let r = ((d % 360) + 360) % 360;
  if (r > 180) r -= 360;
  return r;
}

/** Snapped value (step 0 = no snapping). */
export const snap = (v: number, step: number): number => (step > 0 ? Math.round(v / step) * step : v);

/** The file contents after the placement tool's edits: same order and fields, only positions, rotations and looks change. */
export function applyPlacements(file: TownLayoutFile, edits: Record<string, Placement>): TownLayoutFile {
  return {
    ...file,
    edited: file.edited || Object.keys(edits).length > 0,
    buildings: file.buildings.map((b) => {
      const e = edits[b.id];
      if (!e) return b;
      const p = roundPlacement(e);
      return { ...b, x: p.x, z: p.z, rotationY: p.rotationY, look: b.kind === 'house' ? p.look : b.look };
    }),
  };
}

/** The JSON text written by Save (one space indent like the generator, trailing newline). */
export function serialiseLayout(file: TownLayoutFile): string {
  return `${JSON.stringify(file, null, 1)}\n`;
}

/** Undo stack: a bounded list of snapshots. */
export function pushHistory<T>(stack: T[], entry: T, limit = 100): T[] {
  const next = [...stack, entry];
  return next.length > limit ? next.slice(next.length - limit) : next;
}
