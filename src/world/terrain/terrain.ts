/**
 * The town's terrain at runtime (W01, behind ?terrain=1 in the V04 town until approved).
 *
 * - `terrainOn`: the flag (the flat ground stays the default and stays reachable without it).
 * - `loadTerrain()`: fetches and decodes the heightmaps once (the town waits for it before it shows).
 * - `groundY(x, z)`: the ground height everyone uses (player, camera, buildings, venues, trees, lamps, the stream); 0 when
 *   the terrain is off or not loaded, so every hook is a no-op on the flat town.
 * Per-frame state (the player's ground) lives here, outside React.
 */
import metaA from '../config/terrain/A.json';
import metaB from '../config/terrain/B.json';
import { browserInflate, decodePng } from './png16';
import { setGroundProvider } from '../../physics/ground';
import { gridFromPng, heightAt, normalAt, slopeAt, type Heightfield } from './heightfield';

// read here, not through app/testMode: the stream and venue code that imports this also runs in node (unit tests)
const PARAMS = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
// on by default in the suggested layout (the user approved the roads and pavement for the main town, 8 Dec 2026);
// &terrain=0 turns it off, &terrain=1 turns it on elsewhere
export const terrainOn = PARAMS.get('town') === 'new' && (PARAMS.get('terrain') === '1' || (PARAMS.get('layout') === 'suggested' && PARAMS.get('terrain') !== '0'));
/** Terrain variants: A moderate (fallback), B moderately steeper (the working version since 6 Dec 2026); ?terrainVariant=A|B. */
export type TerrainVariant = 'A' | 'B';
export const TERRAIN_VARIANT: TerrainVariant = PARAMS.get('terrainVariant') === 'A' ? 'A' : 'B'; // B is the working version (user, 6 Dec 2026); A the fallback
export type TerrainMeta = typeof metaA;
export const TERRAIN_METAS: Record<TerrainVariant, TerrainMeta> = { A: metaA, B: metaB as unknown as TerrainMeta };
export const TERRAIN_META: TerrainMeta = TERRAIN_METAS[TERRAIN_VARIANT];
const meta = TERRAIN_META;

let field: Heightfield | null = null;
let pending: Promise<Heightfield | null> | null = null;

async function fetchPng(file: string) {
  const res = await fetch(`${import.meta.env.BASE_URL}${file}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return decodePng(new Uint8Array(await res.arrayBuffer()), browserInflate);
}

/** Loads the heightmaps (once). Resolves to null when the terrain is off or failed (the town then stays flat). */
export function loadTerrain(): Promise<Heightfield | null> {
  if (!terrainOn) return Promise.resolve(null);
  pending ??= Promise.all([fetchPng(meta.near.file), fetchPng(meta.far.file)])
    .then(([near, far]) => {
      field = { near: gridFromPng(meta.near, near), far: gridFromPng(meta.far, far) };
      const f = field;
      setGroundProvider('terrain', (x, z) => heightAt(f, x, z)); // the shared ground hook: feet, eyes, camera, walking help
      return field;
    })
    .catch((e) => { console.warn('terrain failed to load; flat ground instead', e); return null; });
  return pending;
}

export const terrainField = (): Heightfield | null => field;
/** Ground height (m above the gate datum); 0 without the terrain. */
export const groundY = (x: number, z: number): number => (field ? heightAt(field, x, z) : 0);
export const groundNormal = (x: number, z: number): [number, number, number] => (field ? normalAt(field, x, z) : [0, 1, 0]);
/** Steepest rise round a walker (0 without the terrain). */
export const groundSlope = (x: number, z: number, r = 0.3): number => (field ? slopeAt(field, x, z, r) : 0);

/** Per-frame: the ground under the player (the camera rig works relative to it). */
export const terrainFrame = { playerGround: 0 };

/** Collision: too steep to walk (a retaining wall's face, a rock bank). */
export const tooSteep = (x: number, z: number, r: number): boolean => !!field && slopeAt(field, x, z, r) > meta.rules.maxWalkSlope;

if (terrainOn && typeof window !== 'undefined') (window as unknown as { __terrain?: unknown }).__terrain = { groundY, groundSlope, meta, ready: loadTerrain };
