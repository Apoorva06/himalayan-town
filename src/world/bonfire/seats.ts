/** The fires' seats for the shared seat registry (pure). */
import type { Seat } from '../../player/seat';
import type { FireLayout } from './config';

export function seatsOf(layouts: FireLayout[]): Seat[] {
  return layouts.flatMap((l) => l.seats.map((s) => ({ id: s.id, group: `bonfire:${l.def.id}`, kind: s.kind, x: s.x, z: s.z, height: s.height, heading: s.heading, approach: s.approach })));
}
