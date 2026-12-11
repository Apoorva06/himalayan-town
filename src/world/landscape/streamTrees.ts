/**
 * The conifers the stream's layout asks for (streamTown.json vegetation_slots), as trees of the shared vegetation library
 * (pure). They were drawn as the stream's own see-through cone stand-ins with no colliders (11 Dec 2026: green cones by the
 * temple, and visitors walking through them). The broadleaf slots stay empty, as before (bare in December).
 */
import stream from '../config/streamTown.json';

const AS: Record<string, { item: string; scale: number }> = {
  deodar: { item: 'deodar_mature_b', scale: 1 },
  blue_pine: { item: 'bluepine_old', scale: 0.7 },
  silver_fir: { item: 'silverfir_young', scale: 1.15 },
};

export interface StreamTree { item: string; x: number; z: number; rot: number; scale: number }

export const streamTrees = (taken: { x: number; z: number }[]): StreamTree[] =>
  (stream.vegetation_slots as { species: string; x: number; z: number; scale: number }[]).flatMap((s, i) => {
    const as = AS[s.species];
    // where the town's own planting already stands, that tree fills the slot
    if (!as || taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 1.5)) return [];
    return [{ item: as.item, x: s.x, z: s.z, rot: i * 2.4, scale: +(s.scale * as.scale).toFixed(2) }];
  });
