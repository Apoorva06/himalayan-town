import { LOCATIONS } from './config/locations';

const READOUTS = LOCATIONS.flatMap((l) => (l.readout ? [l.readout] : []));

export function nearestPlace(x: number, z: number) {
  let best = '';
  let bestD = Infinity;
  for (const p of READOUTS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r && d < bestD) { best = p.name; bestD = d; }
  }
  return best;
}

const LABELLED = LOCATIONS.filter((l) => l.label && l.visibility === 'public');

/**
 * Words for the nearest named places and where they are, for walking without floating labels, e.g.
 * "The Mountain Table (left, 12 m) · Main stage (ahead, 20 m)". Heading 0 faces +z; turning left increases it,
 * and +x lies to the left of someone facing +z.
 */
export function nearbyPlaces(x: number, z: number, heading: number, exclude = '', range = 35, count = 2): string {
  return LABELLED
    .map((l) => {
      const dx = l.position.x - x, dz = l.position.z - z;
      const a = Math.atan2(Math.sin(Math.atan2(dx, dz) - heading), Math.cos(Math.atan2(dx, dz) - heading));
      const side = Math.abs(a) < Math.PI / 4 ? 'ahead' : Math.abs(a) > (3 * Math.PI) / 4 ? 'behind' : a > 0 ? 'left' : 'right';
      return { name: l.label!.text, d: Math.hypot(dx, dz), side };
    })
    .filter((p) => p.d <= range && p.name !== exclude && p.d > 3)
    .sort((p, q) => p.d - q.d)
    .slice(0, count)
    .map((p) => `${p.name} (${p.side}, ${Math.round(p.d)} m)`)
    .join(' · ');
}
