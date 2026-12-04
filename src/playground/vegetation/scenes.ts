/**
 * Review scenes for the vegetation playground (pure, tested): placements only, no three.js.
 *  - lineup: the chosen items side by side at true size, with the 1.7 m figure in front
 *  - single: one item
 *  - grove: round 1, about fifteen mixed trees around a clearing with a misty silver-fir wall behind
 *  - stream: round 2, willows, poplars and shrubs along a stream, a chinar courtyard corner and the harsingar garden
 *  - floor: round 3, a forest-floor patch with ground plants, moss on stones and litter
 */
import { seeded } from '../../world/seeded';
import type { Placement } from '../../world/vegetation/library/field';

export interface Sized { id: string; radius: number }

/** Items in a row, each spaced by its own crown radius (largest at the back of nothing: one straight line). */
export function lineup(items: Sized[], gap = 1.0): Placement[] {
  const out: Placement[] = [];
  let x = 0;
  items.forEach((it, i) => {
    const r = Math.max(0.4, it.radius * 0.8);
    if (i) x += r;
    out.push({ item: it.id, x, z: 0, rot: 0.6 * i });
    x += r + gap;
  });
  const mid = out.length ? (out[0].x + out[out.length - 1].x) / 2 : 0;
  return out.map((p) => ({ ...p, x: p.x - mid }));
}

const pick = <T,>(r: () => number, list: T[]) => list[Math.floor(r() * list.length) % list.length];

/** Round-1 grove: a clearing for the viewer, mixed trees around it, a dense fir wall behind fading into mist. */
export function grove(seed = 7, wall = 300): Placement[] {
  const r = seeded(seed);
  const out: Placement[] = [];
  const ring: [string, number][] = [
    ['deodar_giant', 1], ['deodar_mature_a', 2], ['deodar_mature_b', 2], ['deodar_young', 2], ['bluepine_mature', 2], ['bluepine_old', 1],
    ['bluepine_young', 1], ['silverfir_mature', 1], ['silverfir_young', 1], ['cherry_mature', 1], ['cherry_old', 1],
  ];
  const list = ring.flatMap(([id, n]) => Array.from({ length: n }, () => id));
  list.forEach((id, i) => {
    const a = (i / list.length) * Math.PI * 1.7 - Math.PI * 0.35 + (r() - 0.5) * 0.25;
    const big = id.includes('giant') || id.includes('mature') || id.includes('old');
    const d = (id.startsWith('cherry') ? 9 : big ? 17 : 12) + r() * 7;
    out.push({ item: id, x: Math.cos(a) * d, z: -Math.sin(a) * d - 4, rot: r() * 6.28, scale: 0.9 + r() * 0.2 });
  });
  for (let i = 0; i < wall; i++) {
    const x = (r() - 0.5) * 260;
    const z = -45 - r() * 90 - Math.abs(x) * 0.15;
    out.push({ item: pick(r, ['silverfir_mature', 'silverfir_tall', 'silverfir_mature', 'silverfir_tall', 'deodar_mature_a', 'silverfir_mature']), x, z, rot: r() * 6.28, scale: 0.8 + r() * 0.45 });
  }
  return out;
}

/** Round-2 scene: a stream running across, willows and poplars on its banks, shrubs, a chinar corner, the harsingar garden. */
export function stream(seed = 11): Placement[] {
  const r = seeded(seed);
  const out: Placement[] = [];
  for (let i = 0; i < 7; i++) out.push({ item: 'poplar_mature', x: -30 + i * 8 + r() * 1.5, z: -22, rot: r() * 6.28, scale: 0.9 + r() * 0.2 });
  out.push({ item: 'poplar_old', x: 28, z: -21, rot: 1 }, { item: 'poplar_young', x: -36, z: -20, rot: 2 });
  const banks: [string, number, number][] = [['willow_weeping', -14, -9], ['willow_pollard', -4, -6.5], ['willow_pollard', 2, -6.8], ['willow_young', 9, -9],
    ['willow_weeping', 17, -10], ['cotoneaster_mound', -9, -4.5], ['cotoneaster_spreading', 5, -4.2], ['rose_arching', -1, -3.8], ['rose_thicket', 13, -5],
    ['viburnum_buds', -18, -5], ['viburnum_blossom', 20, -5.5], ['viburnum_small', 11, -3.5], ['cotoneaster_upright', -22, -6], ['rose_small', 7, -3]];
  for (const [id, x, z] of banks) out.push({ item: id, x, z, rot: r() * 6.28 });
  out.push({ item: 'chinar_old', x: -24, z: 10, rot: 0.4 }, { item: 'chinar_mature', x: 26, z: 14, rot: 2 }, { item: 'chinar_young', x: 34, z: 4, rot: 1 });
  out.push({ item: 'harsingar_mature', x: 9, z: 9, rot: 0.3 }, { item: 'harsingar_small', x: 13, z: 11, rot: 2 }, { item: 'harsingar_fallen', x: 9.5, z: 9.5, rot: 0 });
  return out;
}

/** Round-3 scene: forest floor at the edge of a deodar wood (ground plants, stones, litter), within a few metres. */
export function floor(seed = 5): Placement[] {
  const r = seeded(seed);
  const out: Placement[] = [];
  const kinds = ['fern_clump', 'fern_large', 'fern_small', 'grass_tussock', 'grass_tall', 'grass_short', 'sarcococca_clump', 'sarcococca_tall',
    'sarcococca_low', 'moss_stone', 'moss_boulder', 'moss_mat', 'litter_pinecones', 'litter_leaves', 'litter_petals', 'shrub_round', 'shrub_low', 'shrub_wide'];
  kinds.forEach((id, i) => {
    const a = i * 2.4 + r() * 0.5;
    const d = 1.5 + Math.sqrt(i) * 1.6;
    out.push({ item: id, x: Math.cos(a) * d, z: Math.sin(a) * d - 2, rot: r() * 6.28 });
  });
  for (let i = 0; i < 40; i++) {
    out.push({ item: pick(r, ['grass_tussock', 'grass_short', 'fern_small', 'litter_pinecones', 'moss_mat', 'grass_tall']), x: (r() - 0.5) * 22, z: -2 - r() * 14,
      rot: r() * 6.28, scale: 0.8 + r() * 0.4 });
  }
  out.push({ item: 'deodar_mature_a', x: -9, z: -14, rot: 1 }, { item: 'deodar_young', x: 6, z: -11, rot: 2 }, { item: 'cherry_mature', x: 8, z: -6, rot: 0.5 });
  return out;
}
