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

/** Walking rule: the water and the trench block, except on the bridge, the ritual ledge and the café's deck. */
export const streamBlocks = (x: number, z: number, r: number): boolean => !onDeck(x, z) && blocked(streamGround(), x, z, r);
