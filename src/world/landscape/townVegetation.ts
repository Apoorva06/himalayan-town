/**
 * Town-wide vegetation data (user brief, 8 Dec 2026; config/landscape/vegetationTown.json from
 * tools/terrain/vegetation_town.py), pure: the placements on the terrain and the trunks walkers cannot walk through.
 * On with the terrain; `&veg=0` turns it off (the old instanced cone forest comes back, for before/after comparisons).
 */
import data from '../config/landscape/vegetationTown.json';
import type { Placement } from '../vegetation/library/field';
import { trunkRadius } from '../vegetation/trunks';
import { streamTrees } from './streamTrees';

export const TOWN_VEGETATION = data;
const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
export const townVegetationOff = params.get('veg') === '0';

/** Every tree and plant as a library placement standing on the ground (pure). */
export function townPlacements(ground: (x: number, z: number) => number): Placement[] {
  return [...townTrees(), ...data.plants].map((p) => ({ item: p.item, x: p.x, z: p.z, y: ground(p.x, p.z) - 0.05, rot: p.rot, scale: p.scale }));
}

/** Every tree of the town: the planted ones and the stream's slots. */
export const townTrees = () => [...data.trees, ...streamTrees(data.trees)];

/** Trunks block walkers; shrubs, ferns and grass are walked through. */
export function townTrunks(): { x: number; z: number; r: number; trunk: true }[] {
  return townTrees().map((t) => ({ x: t.x, z: t.z, r: trunkRadius(t.item, t.scale), trunk: true as const })).filter((c) => c.r > 0);
}
