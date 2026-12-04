/**
 * Where the stream's small things go (pure, seeded, no three.js): boulders in and beside the water, riverbed pebbles,
 * cascade rocks, bridge foundation stones, step slabs and the footprints on them. Rendering reads these lists.
 */
import { seeded } from '../seeded';
import type { Side } from '../config/stream';
import { bankAt, groundAt, isNear, nearest, profileHeight, sectionRuns, type Ground, type Sample } from './spline';

export interface Rock {
  x: number; y: number; z: number;
  /** radius across (x, z) and height scale */
  r: number; h: number;
  rot: number; tilt: number;
  /** local water level for wetness (-100 = dry land) */
  water: number;
  /** 0 = rounded boulder, 1 = angular block */
  variant: 0 | 1;
  /** true for boulders standing in the flow (the water bends and foams around them) */
  inFlow?: boolean;
}

function lateralPoint(s: Sample, d: number) { return { x: s.x + s.nx * d, z: s.z + s.nz * d }; }

/** Boulders in the flow of the rocky upstream and cascade: the water bends around these. */
export function flowBoulders(g: Ground, seed = 11): Rock[] {
  const rnd = seeded(seed);
  const out: Rock[] = [];
  for (const run of sectionRuns(g.samples)) {
    if (run.character !== 'rocky' && run.character !== 'cascade') continue;
    let next = g.samples[run.i0].s + 0.8;
    for (let i = run.i0; i < run.i1; i++) {
      const s = g.samples[i];
      if (s.s < next) continue;
      next = s.s + (run.character === 'cascade' ? 0.7 + rnd() * 0.9 : 1.3 + rnd() * 1.6);
      const hw = s.width / 2;
      if (hw < 0.45) continue;
      const d = (rnd() * 2 - 1) * hw * 0.7;
      const p = lateralPoint(s, d);
      const r = 0.22 + rnd() * Math.min(0.38, hw * 0.45);
      out.push({ ...p, y: s.level - r * 0.35, r, h: 0.75 + rnd() * 0.35, rot: rnd() * 6.28, tilt: (rnd() - 0.5) * 0.3, water: s.level, variant: rnd() < 0.3 ? 1 : 0, inFlow: true });
    }
  }
  return out;
}

/** Boulders on the banks, at the cascade lip and in the pool's edge; denser upstream, sparse and calm in the village. */
export function bankBoulders(g: Ground, seed = 23): Rock[] {
  const rnd = seeded(seed);
  const out: Rock[] = [];
  const spacing: Record<string, number> = { rocky: 1.6, spring_pool: 2.4, cafe: 9, calm: 4.2, cascade: 1.4 };
  for (const run of sectionRuns(g.samples)) {
    if (!isNear(run.character)) continue;
    let next = g.samples[run.i0].s;
    for (let i = run.i0; i < run.i1; i++) {
      const s = g.samples[i];
      if (s.s < next) continue;
      next = s.s + spacing[run.character] * (0.6 + rnd() * 0.8);
      for (const side of ['village', 'forest'] as Side[]) {
        if (rnd() < 0.35) continue;
        // keep the cafe's pebble shore and the bridge clear
        if (side === 'village' && s.cafe > 0.05) continue;
        if (Math.abs(s.z - g.cfg.bridge.z) < 1.6 && s.x > g.cfg.bridge.x0 - 0.5 && s.x < g.cfg.bridge.x1 + 0.5) continue;
        const bank = bankAt(g.cfg, s, side);
        const sign = side === 'village' ? 1 : -1;
        const d = sign * (s.width / 2 + bank.run * (0.05 + rnd() * 0.55));
        const p = lateralPoint(s, d);
        const r = (run.character === 'calm' || run.character === 'cafe' ? 0.18 : 0.25) + rnd() * 0.35;
        const y = profileHeight(g.cfg, s, d) - r * 0.25;
        out.push({ ...p, y, r, h: 0.6 + rnd() * 0.4, rot: rnd() * 6.28, tilt: (rnd() - 0.5) * 0.4, water: s.level, variant: rnd() < 0.4 ? 1 : 0 });
      }
    }
  }
  return out;
}

/** Big natural formations (the village bend follows them), seats and the pool lip: from the data. */
export function placedRocks(g: Ground, seed = 31): Rock[] {
  const rnd = seeded(seed);
  const out: Rock[] = [];
  for (const o of g.cfg.outcrops) {
    const n = nearest(g.samples, o.x, o.z);
    const water = Number.isFinite(n.d) && Math.abs(n.d) < 6 ? n.sample.level : -100;
    const base = groundAt(g, o.x, o.z);
    out.push({ x: o.x, z: o.z, y: Math.min(base, water + 0.3) - 0.2, r: o.r, h: o.h / o.r, rot: rnd() * 6.28, tilt: 0.1, water, variant: 1 });
    // a few companions so a formation never reads as one ball
    for (let k = 0; k < 3; k++) {
      const a = rnd() * 6.28, dist = o.r * (0.8 + rnd() * 0.5);
      const x = o.x + Math.cos(a) * dist, z = o.z + Math.sin(a) * dist;
      const r = o.r * (0.35 + rnd() * 0.3);
      out.push({ x, z, y: groundAt(g, x, z) - r * 0.3, r, h: 0.7 + rnd() * 0.3, rot: rnd() * 6.28, tilt: (rnd() - 0.5) * 0.4, water, variant: rnd() < 0.5 ? 1 : 0 });
    }
  }
  for (const s of g.cfg.seats) {
    // a seat rock: broad, with a flatter top at sitting height
    const base = groundAt(g, s.x, s.z);
    const n = nearest(g.samples, s.x, s.z);
    out.push({ x: s.x, z: s.z, y: base - 0.05, r: s.r * 1.25, h: s.h / (s.r * 1.25), rot: rnd() * 6.28, tilt: 0.04, water: Number.isFinite(n.d) ? n.sample.level : -100, variant: 1 });
  }
  return out;
}

/** Dry-stone foundations at both ends of the bridge: stacked blocks from the bank down towards the water. */
export function bridgeFoundations(g: Ground, seed = 41): Rock[] {
  const rnd = seeded(seed);
  const b = g.cfg.bridge;
  const out: Rock[] = [];
  for (const [x, dir] of [[b.x0 + 0.45, 1], [b.x1 - 0.45, -1]] as const) {
    const n = nearest(g.samples, x + dir * 1.0, b.z);
    const water = n.sample.level;
    for (let layer = 0; layer < 5; layer++) {
      const y = b.deck - 0.32 - layer * 0.24;
      if (y < water - 0.1) break;
      for (let k = 0; k < 5; k++) {
        const z = b.z - b.width / 2 - 0.1 + (k + 0.5) * ((b.width + 0.2) / 5) + (rnd() - 0.5) * 0.08;
        const xx = x + dir * (layer * 0.16) + (rnd() - 0.5) * 0.1;
        const r = 0.24 + rnd() * 0.1;
        out.push({ x: xx, z, y, r, h: 0.42 + rnd() * 0.18, rot: rnd() * 0.6 - 0.3, tilt: (rnd() - 0.5) * 0.12, water, variant: 1 });
      }
    }
  }
  return out;
}

/** Riverbed pebbles in the shallow water at the edges of calm stretches and the pool, seen through the water. */
export function pebbles(g: Ground, seed = 53): Rock[] {
  const rnd = seeded(seed);
  const out: Rock[] = [];
  const density: Record<string, number> = { spring_pool: 9, cafe: 6, calm: 6, rocky: 4, cascade: 2 };
  for (const run of sectionRuns(g.samples)) {
    if (!isNear(run.character)) continue;
    for (let i = run.i0; i < run.i1; i++) {
      const s = g.samples[i], next = g.samples[i + 1];
      const count = Math.round(density[run.character] * (next.s - s.s) + rnd() - 0.5);
      for (let k = 0; k < count; k++) {
        const side = rnd() < 0.5 ? 1 : -1;
        const frac = 0.35 + rnd() * 0.75; // mostly the shallow edges, some just out on the bank
        const d = side * s.width / 2 * frac;
        const p = lateralPoint(s, d);
        const r = 0.035 + rnd() * 0.07;
        out.push({ ...p, y: profileHeight(g.cfg, s, d) + r * 0.2, r, h: 0.45 + rnd() * 0.3, rot: rnd() * 6.28, tilt: (rnd() - 0.5) * 0.3, water: s.level, variant: 0 });
      }
    }
  }
  return out;
}

export interface Step { x: number; y: number; z: number; w: number; d: number; rot: number; tilt: number }

/** Irregular natural stone steps: one slab per step point, sitting on the rising ground, yawed along the climb. */
export function stepSlabs(g: Ground, seed = 61): Step[] {
  const rnd = seeded(seed);
  const pts = g.cfg.steps.points;
  return pts.map(([x, z], i) => {
    const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
    const [px, pz] = pts[Math.max(0, i - 1)];
    const rot = Math.atan2(nx - px, nz - pz);
    return { x: x + (rnd() - 0.5) * 0.12, z: z + (rnd() - 0.5) * 0.12, y: groundAt(g, x, z) + 0.05 + rnd() * 0.04, w: g.cfg.steps.width * (0.85 + rnd() * 0.35),
      d: 0.55 + rnd() * 0.25, rot: rot + (rnd() - 0.5) * 0.35, tilt: (rnd() - 0.5) * 0.06 };
  });
}

export interface Footprint { x: number; y: number; z: number; rot: number; left: boolean }

/** A few footprints in the snow on the first steps: someone went up before you. */
export function footprints(g: Ground, steps: Step[], seed = 71): Footprint[] {
  const rnd = seeded(seed);
  const out: Footprint[] = [];
  const n = Math.min(g.cfg.steps.footprints, steps.length);
  for (let i = 0; i < n; i++) {
    const s = steps[i];
    const left = i % 2 === 0;
    const side = left ? -0.13 : 0.13;
    out.push({ x: s.x + Math.cos(s.rot) * side + (rnd() - 0.5) * 0.05, z: s.z - Math.sin(s.rot) * side + (rnd() - 0.5) * 0.05, y: s.y + 0.1, rot: s.rot + (rnd() - 0.5) * 0.25, left });
  }
  return out;
}
