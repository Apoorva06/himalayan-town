/**
 * The suggested arrangement (5 Dec 2026): the town's buildings placed by the agreed rules (townRules.json) and the
 * patterns measured in real Himachali settlements (docs/layout/HIMACHAL_TOWN_PATTERNS.md). Pure and deterministic; the
 * result is saved as src/world/config/townBuildings.proposal.json and shown in the placement tool as "Suggested".
 *
 * 1. Houses: one valley direction (south, downhill), turned towards their lane by at most 15 degrees, in hamlets with
 *    2-4 m between neighbours: the square hamlet (both gallery houses lining the square's north edge either side of the
 *    garden path), the farm hamlet on the scenic lane (farmhouse with its garden, the three granaries in a row uphill
 *    round a shared courtyard), the forest-edge granaries by the bonfire, the welcome cottage by the garden. The tower
 *    stays alone on its high ground.
 * 2. Commercial fronts (shops, cafés, Chitthi Ghar, fortune cabin, art studio, bookshop): each turned to face its route
 *    and nudged (shops up to 1.5 m, Chitthi Ghar and the small venues up to 1 m and 20 degrees; the cafés not moved)
 *    to be seen from as many walking points as possible, never into a road, a protected view or another building.
 */
import { normaliseDeg, type TownBuilding } from './layout';
import type { Path } from './dressing';
import {
  RULES, alignToLane, blockedFronts, nearestOnPaths, corners, corridorIntrusions, faceValley, overlaps, polygonsOverlap, samplePoints, visibilityScores, type TownRules,
} from './rules';

/** Where the houses go (x, z); their turn comes from faceValley. */
export const HOUSE_SPOTS: Record<string, { x: number; z: number; why: string }> = {
  gallery_house_1: { x: 2.5, z: -17, why: 'square hamlet: north edge, east of the garden path, its gallery looking down over the square; clear of the mountain view and the café lane' },
  gallery_house_2: { x: 11, z: -31, why: 'square hamlet, second row: one step up the slope behind gallery house 1, so the two rooflines layer as on a Himachali hillside; the west wedge it stood in is the bookshop front and the mountain view' },
  farmhouse: { x: 35, z: 16, why: 'farm hamlet: faces the valley, its kitchen garden reaching back towards the scenic lane, clear of the lane' },
  granary_farm_1: { x: 31, z: 5, why: 'farm hamlet: granaries in a row uphill of the farmhouse round a shared courtyard, 2.2 m apart' },
  granary_farm_2: { x: 37, z: 5, why: 'farm hamlet (as above)' },
  granary_farm_3: { x: 43, z: 5, why: 'farm hamlet (as above); moved from its lone spot south of the farm' },
  granary_bonfire_1: { x: -32.2, z: -49.5, why: 'forest-edge pair by the bonfire: turned to the valley, 2.5 m apart' },
  granary_bonfire_2: { x: -33, z: -55.5, why: 'forest-edge pair by the bonfire (as above)' },
  welcome_host_cottage: { x: -11, z: 45.4, why: 'welcome garden: faces the valley and the garden, clear of the arrival view' },
  trail_cottage: { x: 10.4, z: -71.6, why: 'forest edge where the trail meets the trees; 0.5 m back off the trail' },
  koti_banal_tower: { x: -7, z: -83, why: 'alone on its high ground, like Naggar castle' },
};
/** The temple steps back from the stargazing terrace so the open sky stays clear (it was 0.5 m inside the view). */
export const VENUE_NUDGES: Record<string, { x: number; z: number; why: string }> = {
  temple: { x: 50.5, z: -57, why: '4 m east: its 22 m platform (door towards the terrace) no longer reaches into the stargazing terrace open sky' },
};

const QUARTER = new Set(['mountain_table', 'international_cafe']);
const FIXED = new Set(['mountain_table', 'international_cafe', 'kashmiri_hall', 'main_stage', 'fortune_cabin']);
/** How far each commercial building may move (metres) and turn (degrees either side of facing its route). */
const LIMITS = (b: TownBuilding): { move: number; turn: number } => {
  if (FIXED.has(b.id)) return { move: 0, turn: 0 };
  if (b.kind === 'shop') return { move: 1.5, turn: 30 };
  return { move: 1, turn: 20 }; // Chitthi Ghar, fortune cabin, art studio, bookshop: small shifts only
};

export interface Proposal { buildings: TownBuilding[]; notes: Record<string, string> }

function legal(b: TownBuilding, all: TownBuilding[], paths: Path[], rules: TownRules): boolean {
  const poly = corners(b, 0.15);
  for (const o of all) if (o.id !== b.id && Math.hypot(o.x - b.x, o.z - b.z) < 40 && polygonsOverlap(poly, corners(o, 0.15))) return false;
  if (overlaps([b], paths).onRoad.length) return false;
  const c = corridorIntrusions([b], rules.corridors);
  if (!Object.values(c).every((v) => !v.length)) return false;
  // no house in front of a shopfront (either way round)
  const town = all.map((o) => (o.id === b.id ? b : o));
  const blocked = blockedFronts(town, rules);
  return !Object.entries(blocked).some(([shop, houses]) => shop === b.id || houses.includes(b.id));
}

export function propose(start: TownBuilding[], paths: Path[], square: [number, number][], rules: TownRules = RULES): Proposal {
  const notes: Record<string, string> = {};
  let town = start.map((b) => ({ ...b, footprint: { ...b.footprint } }));
  const set = (id: string, patch: Partial<TownBuilding>) => { town = town.map((b) => (b.id === id ? { ...b, ...patch } : b)); };

  // 1. houses into hamlets, facing the valley
  for (const [id, s] of Object.entries(HOUSE_SPOTS)) {
    const b = town.find((x) => x.id === id);
    if (!b) continue;
    // the nearest spot to the target that is legal (no overlap, not on a road, out of every protected view)
    let chosen: TownBuilding | null = null;
    for (let ring = 0; ring <= 14 && !chosen; ring++) {
      const cands: TownBuilding[] = [];
      for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const c = { ...b, x: s.x + dx * 0.5, z: s.z + dz * 0.5 };
        cands.push({ ...c, rotationY: faceValley(c, paths, rules) });
      }
      cands.sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z));
      chosen = cands.find((c) => legal(c, town, paths, rules)) ?? null;
    }
    if (chosen) set(id, { x: chosen.x, z: chosen.z, rotationY: chosen.rotationY });
    notes[id] = chosen ? s.why : `${s.why} (no legal spot found near the target: left as it was)`;
  }
  for (const [id, s] of Object.entries(VENUE_NUDGES)) { set(id, { x: s.x, z: s.z }); notes[id] = s.why; }

  // 2. commercial fronts: face the route, then the best small nudge (one building at a time, best first)
  const points = samplePoints(paths, square, rules);
  for (const id of rules.commercial) {
    const b0 = town.find((x) => x.id === id);
    if (!b0) continue;
    const lim = LIMITS(b0);
    if (!lim.move && !lim.turn) {
      if (QUARTER.has(id)) notes[id] ??= 'kept: turns only in 90 degree steps (its camera spaces); already faces its lane';
      continue;
    }
    // face the bazaar street or a main route when one is near (within 9 m), else the nearest lane
    const main = paths.filter((p) => !p.hidden && (p.kind === 'street' || p.kind === 'main'));
    const lane = nearestOnPaths(main, b0.x, b0.z).d < 9 ? alignToLane(b0, main) : alignToLane(b0, paths);
    let best = { b: b0, score: visibilityScores(town, points, rules)[id] ?? 0, legal: legal(b0, town, paths, rules) };
    for (let dx = -lim.move; dx <= lim.move + 1e-9; dx += 0.5) {
      for (let dz = -lim.move; dz <= lim.move + 1e-9; dz += 0.5) {
        for (let dr = -lim.turn; dr <= lim.turn + 1e-9; dr += 5) {
          const cand = { ...b0, x: Math.round((b0.x + dx) * 100) / 100, z: Math.round((b0.z + dz) * 100) / 100, rotationY: normaliseDeg(lane + dr) };
          if (!legal(cand, town, paths, rules)) continue;
          const trial = town.map((x) => (x.id === id ? cand : x));
          const score = visibilityScores(trial, points, rules)[id] ?? 0;
          // a better score, or the same score closer to facing the route squarely
          if (!best.legal || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && Math.abs(dr) < Math.abs(normaliseDeg(best.b.rotationY - lane)))) best = { b: cand, score, legal: true };
        }
      }
    }
    set(id, { x: best.b.x, z: best.b.z, rotationY: Math.round(best.b.rotationY * 10) / 10 });
    notes[id] = `front turned to its route${best.b.x !== b0.x || best.b.z !== b0.z ? ` and moved ${Math.hypot(best.b.x - b0.x, best.b.z - b0.z).toFixed(1)} m` : ''} for the most passers-by`;
  }
  // houses never in front of a shopfront (checked; reported if any)
  const blocked = blockedFronts(town, rules);
  for (const [id, hs] of Object.entries(blocked)) notes[id] = `${notes[id] ?? ''} (still has ${hs.join(', ')} in front)`;
  return { buildings: town, notes };
}
