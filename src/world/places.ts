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
