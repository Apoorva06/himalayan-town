/**
 * The representative artisan-street section (outdoor landscape integration, 6 Dec 2026): its data
 * (config/landscape/streetSample.json, from tools/terrain/street_sample.py) and its flag. Shown with the terrain and
 * `&street=1` until the user approves it; without the flag the town is as before (for before/after comparisons).
 */
import data from '../config/landscape/streetSample.json';

export const streetSample = data;
const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
export const streetSampleOn = params.get('town') === 'new' && params.get('terrain') === '1' && params.get('street') === '1';
export const inSampleSection = (x: number, z: number, pad = 0) =>
  x >= data.section.x0 - pad && x <= data.section.x1 + pad && z >= data.section.z0 - pad && z <= data.section.z1 + pad;

const TRUNK: Record<string, number> = { deodar: 0.35, bluepine: 0.3, silverfir: 0.3, chinar: 0.35, cherry: 0.2, viburnum: 0.25, cotoneaster: 0.3 };
/** What a walker cannot walk through (pure): tree trunks, benches, planters, signposts. Low plants and grass are walkable. */
export function sampleCircles(): { x: number; z: number; r: number }[] {
  const trunks = data.plants.filter((p) => TRUNK[p.item.split('_')[0]]).map((p) => ({ x: p.x, z: p.z, r: TRUNK[p.item.split('_')[0]] * p.scale }));
  return [...trunks, ...data.benches.map((b) => ({ x: b.x, z: b.z, r: 0.75 })), ...data.planters.map((p) => ({ x: p.x, z: p.z, r: p.r })),
    ...data.signposts.map((s) => ({ x: s.x, z: s.z, r: 0.18 }))];
}
