import data from '../config/signage.json';
import type { TownBuilding } from '../town/layout';
import type { TownGroundData } from '../town/ground';

/**
 * Named places of the town shown (stabilisation fix 10; pure): the venues and the artisan street at their live positions,
 * the square and the ground's named areas. Used by the walking HUD ("You are at", "Nearby"), the junction fingerposts and
 * the town map, so all three always agree with the layout shown.
 */
export interface Place { id: string; en: string; hi: string; purpose: string; x: number; z: number; r: number }
type Entry = { en: string; hi: string; purpose: string };
export const SIGNAGE = data as unknown as { places: Record<string, Entry>; junctions: Record<string, { id: string; at: [number, number]; to: string[] }[]>; boards: { venue: string; place: string; at: [number, number]; faceDeg: number }[] };

export function townPlaces(buildings: TownBuilding[], ground: TownGroundData): Place[] {
  const out: Place[] = [];
  for (const b of buildings) {
    const key = b.venue ?? b.id, e = SIGNAGE.places[key];
    if (!e || b.kind === 'shop') continue;
    out.push({ id: key, ...e, x: b.x, z: b.z, r: Math.max(b.footprint.w, b.footprint.d) / 2 + 2.5 });
  }
  const shops = buildings.filter((b) => b.kind === 'shop');
  if (shops.length) {
    const x = shops.reduce((s, b) => s + b.x, 0) / shops.length, z = shops.reduce((s, b) => s + b.z, 0) / shops.length;
    const r = Math.max(...shops.map((b) => Math.hypot(b.x - x, b.z - z))) + 3;
    out.push({ id: 'shops', ...SIGNAGE.places.shops, x, z, r });
  }
  out.push({ id: 'square', ...SIGNAGE.places.square, x: ground.square.tree[0], z: ground.square.tree[1], r: 11 });
  for (const a of ground.areas) if (!a.hidden) out.push({ id: a.name, en: a.name, hi: '', purpose: '', x: a.centre[0], z: a.centre[1], r: Math.max(a.rx, a.rz) });
  return out;
}

/** The place the visitor is in (smallest containing radius first), or null. */
export function placeAt(places: Place[], x: number, z: number): Place | null {
  let best: Place | null = null;
  for (const p of places) if (Math.hypot(p.x - x, p.z - z) < p.r && (!best || p.r < best.r)) best = p;
  return best;
}

/** "The House of Fortune (left, 12 m) · Town square (ahead, 30 m)": the nearest named places and where they are. */
export function placesAround(places: Place[], x: number, z: number, heading: number, exclude: string | null, range = 45, count = 2): string {
  return places
    .filter((p) => p.id !== exclude)
    .map((p) => {
      const dx = p.x - x, dz = p.z - z, a = Math.atan2(Math.sin(Math.atan2(dx, dz) - heading), Math.cos(Math.atan2(dx, dz) - heading));
      const side = Math.abs(a) < Math.PI / 4 ? 'ahead' : Math.abs(a) > (3 * Math.PI) / 4 ? 'behind' : a > 0 ? 'left' : 'right';
      return { name: p.en, d: Math.hypot(dx, dz), side };
    })
    .filter((p) => p.d <= range && p.d > 3)
    .sort((p, q) => p.d - q.d)
    .slice(0, count)
    .map((p) => `${p.name} (${p.side}, ${Math.round(p.d / 5) * 5 || 5} m)`)
    .join(' · ');
}

/** A place by id (venue id, 'shops', 'square' or an area name). */
export const placeById = (places: Place[], id: string) => places.find((p) => p.id === id) ?? null;

/** The live registry (the V04 town fills it; null = the original town's own place names). */
export const placesNow: { list: Place[] | null } = { list: null };
