import { PLACES } from './config/town';
import { player } from '../player/input';

export function nearestPlace() {
  let best = '';
  let bestD = Infinity;
  for (const p of PLACES) {
    const d = Math.hypot(player.x - p.x, player.z - p.z);
    if (d < p.r && d < bestD) { best = p.name; bestD = d; }
  }
  return best;
}
