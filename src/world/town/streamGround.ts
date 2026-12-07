/**
 * The shared stream as laid out for the V04 town (layout revision 2): config/streamTown.json (tools/layout/stream_town.py),
 * its centreline and banks (src/world/stream/spline.ts, pure), the hole it cuts in the town's flat snow, and its walking
 * rule (the water and the trench block, the bridge and the café's balcony deck do not).
 */
import data from '../config/streamTown.json';
import type { StreamConfig } from '../config/stream';
import { TERRAIN_META, terrainOn } from '../terrain/terrain';
import { streamOnTerrain } from '../terrain/streamOnTerrain';
import { blocked, buildSamples, isNear, makeGround, trenchHalf, type Ground } from '../stream/spline';

// W01 hook (?terrain=1): the stream rides on the terrain (its heights plus the terrain's base under each point)
export const STREAM_TOWN = terrainOn && TERRAIN_META.stream ? streamOnTerrain(data as unknown as StreamConfig, TERRAIN_META.stream.base) : data as unknown as StreamConfig;
let cached: Ground | null = null;
export const streamGround = (): Ground => (cached ??= makeGround(STREAM_TOWN, buildSamples(STREAM_TOWN)));

/**
 * The outline of the trench (water and banks), slightly inset so the snow overlaps the bank tops (which sit 6 cm lower):
 * a closed polygon [x, z], one point about every `step` metres along each bank.
 */
export function streamHole(inset = 0.3, step = 0.6): [number, number][] {
  const g = streamGround();
  const near = g.samples.filter((s) => isNear(s.character));
  const picked = near.filter((s, i) => i === 0 || i === near.length - 1 || Math.floor(s.s / step) !== Math.floor(near[i - 1].s / step));
  const left = picked.map((s) => { const h = trenchHalf(g.cfg, s, 'village') - inset; return [s.x + s.nx * h, s.z + s.nz * h] as [number, number]; });
  const right = picked.map((s) => { const h = trenchHalf(g.cfg, s, 'forest') - inset; return [s.x - s.nx * h, s.z - s.nz * h] as [number, number]; });
  return [...left, ...right.reverse()];
}

/** The café's balcony deck (stand-in numbers in the stream data, the same as internationalCafe.json): walkable over the trench. */
const onDeck = (x: number, z: number) => { const d = STREAM_TOWN.cafe.deck; return x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1; };
/** Inside the café (it stands over its own reach of the stream by design): its walls and floor decide, not the trench.
 * Stabilisation, 7 Dec 2026: the trench test, with the walker's 0.3 m radius, reached through the east wall's balcony door
 * (x 30.8-31.0), so nobody could step from the room onto the deck. */
const inCafe = (x: number, z: number) => { const b = STREAM_TOWN.cafe.building; return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1; };

/** A grid of the stream's reach (5 m cells): true where the trench may be within reach. Far from the water the walking test
 * answers at once instead of searching the whole centreline (stabilisation 7 Dec 2026: the walkable-map bake asks about
 * every 0.2 m cell of the town, and this search was most of its time). */
let near: { x0: number; z0: number; nx: number; nz: number; cells: Uint8Array } | null = null;
function nearStream(x: number, z: number): boolean {
  if (!near) {
    const g = streamGround(), C = 5, pad = 12; // trench half-width + bank + walker margin, generously
    const xs = g.samples.map((s) => s.x), zs = g.samples.map((s) => s.z);
    const x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad;
    const nx = Math.ceil((Math.max(...xs) + pad - x0) / C), nz = Math.ceil((Math.max(...zs) + pad - z0) / C);
    const cells = new Uint8Array(nx * nz);
    for (const s of g.samples) {
      const i0 = Math.floor((s.x - pad - x0) / C), i1 = Math.floor((s.x + pad - x0) / C), j0 = Math.floor((s.z - pad - z0) / C), j1 = Math.floor((s.z + pad - z0) / C);
      for (let j = Math.max(0, j0); j <= Math.min(nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) cells[j * nx + i] = 1;
    }
    near = { x0, z0, nx, nz, cells };
  }
  const i = Math.floor((x - near.x0) / 5), j = Math.floor((z - near.z0) / 5);
  return i >= 0 && j >= 0 && i < near.nx && j < near.nz && near.cells[j * near.nx + i] === 1;
}

/**
 * The bridge's landings: the path meets the bridge ends on level ground, but the trench test (bank + margin + the walker's
 * radius) reached up to 2 m past the west end, so the explorers' bridge could not be walked onto and the whole forest bank
 * (914 m2) was a pocket nobody could reach (stuck sweep, 7 Dec 2026). The band of the deck carries on over the landing.
 */
export const BRIDGE_LANDING = 2.2;
export function onBridgeLanding(x: number, z: number, r = 0.3): boolean {
  const b = STREAM_TOWN.bridge;
  return Math.abs(z - b.z) <= b.width / 2 - r && ((x >= b.x0 - BRIDGE_LANDING && x <= b.x0) || (x >= b.x1 && x <= b.x1 + BRIDGE_LANDING));
}
/** The explorers' bridge with its landings (a walking corridor through the terrain's steep-bank rule). */
export function onCafeBridge(x: number, z: number): boolean {
  const b = STREAM_TOWN.bridge;
  return Math.abs(z - b.z) <= b.width / 2 && x >= b.x0 - BRIDGE_LANDING && x <= b.x1 + BRIDGE_LANDING;
}
/** Its deck height over the terrain: level between the banks at its two ends (as drawn); null off the deck. */
export function cafeBridgeDeck(x: number, z: number, ground: (x: number, z: number) => number): number | null {
  const b = STREAM_TOWN.bridge;
  if (Math.abs(z - b.z) > b.width / 2 || x < b.x0 - 0.3 || x > b.x1 + 0.3) return null;
  return Math.max(ground(b.x0 - 0.6, b.z), ground(b.x1 + 0.6, b.z));
}
/** Walking rule: the water and the trench block, except on the bridge (and its landings), the ritual ledge and the café's deck. */
export const streamBlocks = (x: number, z: number, r: number): boolean => nearStream(x, z) && !onDeck(x, z) && !inCafe(x, z) && !onBridgeLanding(x, z, r) && blocked(streamGround(), x, z, r);
