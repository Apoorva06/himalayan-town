import { bakeSome, cellOf, centreOf, clearanceSteps, createNavGrid, walkable, type NavGrid } from './navGrid';
import { connectedAreas, connectedAreasSteps, nearestMain, pockets, type Areas } from './pockets';
import { SPAWN } from '../world/config/landmarks';
import { findPath } from './astar';
import { followRoute, junctions, roadAssist, type Road } from './assist';
import { PARAMS } from '../app/testMode';
import { input, player } from '../player/input';
import { useSettings } from '../app/settings/store';

/**
 * Walking help, the runtime side (approved by the user 7 Dec 2026 and on for everyone; switches in Settings).
 * One shared system for the whole town: the nav grid is baked from the walker's own collision test, the roads come from the
 * town's ground data, and the help only ever drives the same input axes as the keyboard and joystick. Any manual input
 * cancels a route at once; road help stops at junctions and whenever the visitor turns.
 */
/** Assisted walking (approved and rolled out 7 Dec 2026): on by default; Settings has the two switches (stored with the
 * other settings in localStorage). &assist=0 switches it off for development. */
const OFF = PARAMS.get('assist') === '0';
export const WALK_HELP = {
  get enabled() { return !OFF && useSettings.getState().assistedWalking; },
  get roadHelp() { return !OFF && useSettings.getState().assistedWalking && useSettings.getState().roadHelp; },
  /** the map is baked whenever assisted walking could be switched on */
  get bake() { return !OFF; },
  /** keep walking after a click-to-walk arrives or the keys are released (Settings) */
  get keepWalking() { return !OFF && useSettings.getState().assistedWalking && useSettings.getState().keepWalking; },
};

const state = {
  grid: null as NavGrid | null, blocked: null as ((x: number, z: number) => boolean) | null, bakeMs: 0, bakeStart: 0,
  roads: [] as Road[], joins: [] as [number, number][],
  route: null as [number, number][] | null, target: null as [number, number] | null, lastPathMs: 0, lastTurn: -1e9,
  cruising: false, areas: null as Areas | null, areasFor: -1,
  /** pocket cells sealed after the last full bake (walker-solid), and what was found then (the stuck sweep's report) */
  side: 1,
  /** inside a venue's footprint (set by the town with its walking world) */
  inVenue: null as ((x: number, z: number) => boolean) | null,
  sealed: null as Uint8Array | null, found: [] as { cells: number; at: [number, number] }[],
  /** the last step after a full bake (clearance, areas, sealing), spread over frames; null when not running */
  finishing: null as Generator<void, void> | null,
};
/** Road help stays off this long after the visitor turns by hand (seconds). */
const AFTER_TURN = 1.5;
/** `baked` reaches 1 only once the map is baked and finished (sealed): the moment walking help has its full map. */
export const walkHelpStats = () => ({ baked: state.grid ? (mapReady(state.grid) ? 1 : Math.min(0.999, state.grid.next / (state.grid.nx * state.grid.nz))) : 0, bakeMs: state.bakeMs, lastPathMs: state.lastPathMs, route: state.route?.length ?? 0, cells: state.grid ? state.grid.nx * state.grid.nz : 0 });

/** (Re)start the bake for a collision world (called when the town's colliders change). */
export function setWalkWorld(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, blocked: (x: number, z: number) => boolean, roads: Road[], inVenue: ((x: number, z: number) => boolean) | null = null): void {
  if (!WALK_HELP.bake) return;
  state.inVenue = inVenue;
  const old = state.grid;
  if (old && old.x0 === bounds.minX && old.z0 === bounds.minZ && old.nx === Math.ceil((bounds.maxX - bounds.minX) / old.cell) && old.nz === Math.ceil((bounds.maxZ - bounds.minZ) / old.cell)) {
    // the town changed (a venue arrived, a building moved): bake again over the same map, nearest tiles first, while the
    // previous answers stay usable (a late venue no longer leaves the map blank, so clicks keep working meanwhile)
    const fresh = createNavGrid(bounds, old.cell, [player.x, player.z]);
    old.tiles = fresh.tiles; old.tile = 0; old.inTile = 0; old.next = 0;
  } else state.grid = createNavGrid(bounds, 0.2, [player.x, player.z]); // nearest tiles first
  state.blocked = blocked; state.bakeMs = 0; state.bakeStart = performance.now();
  state.sealed = null; state.found = []; // the new world is judged afresh (stale seals must not block a moved building's door)
  state.finishing = null; state.areas = null; state.areasFor = -1;
  state.roads = roads; state.joins = junctions(roads);
  state.route = null; state.target = null;
}
/** Per-frame budget for the bake and for its finishing step (ms). */
const STEP_MS = 4;
/** A little baking each frame (about 4 ms); once the whole map is baked, its finishing step a little each frame too. */
export function bakeStep(): void {
  const g = state.grid;
  if (!g || !state.blocked) return;
  const t0 = performance.now();
  if (g.tile < g.tiles.length) {
    if (bakeSome(g, state.blocked, STEP_MS, undefined, Infinity, false)) state.finishing = finishBake(g);
  } else if (state.finishing) {
    // the finishing step (clearance, the town's walkable areas, sealing pockets) used to run at once when the last cell
    // was baked (about 300 ms on the laptop, a visible hitch); it now resumes where it left off, within the same budget
    while (performance.now() - t0 < STEP_MS) { if (state.finishing.next().done) { state.finishing = null; break; } }
  } else return;
  state.bakeMs += performance.now() - t0;
}

/** Bake from the town scene before the walking view opens (the visitor still on the welcome view, after the town is
 * shown). The walking view (Player) bakes on its own, so this never runs alongside it. */
export function bakeAhead(): void { if (!input.walking) bakeStep(); }

/** Is the walkable map complete (baked and finished)? Until then the walk is free (collision still holds). */
const mapReady = (g: NavGrid) => g.next >= g.nx * g.nz && !state.finishing && !!g.clear;

/**
 * The finishing step after every full bake, as steps (resumed by bakeStep within its budget). The result is the same as
 * computing it in one go: the clearance map, then zero stuck spots (7 Dec 2026): every walkable area cut off from the town
 * (a gap between a chair and a wall, behind a counter) is sealed: its cells leave the walkable map and become solid to the
 * walker (sealedAt, a collision rule), so nobody can drift into a place with no way out. Anyone already in one (seated
 * there, set down by a teleport) is walked out by the live recovery (Player: escapeFrom). Pure apart from the module state.
 */
const SEAL_MAX = 300; // cells (0.04 m2 each): 12 m2
const ROWS = 16, CELLS = 16384;
function* finishBake(g: NavGrid): Generator<void, void> {
  // the clearance is published only when complete (an unfinished map leaves the walk free: openHeading)
  const pre = yield* clearanceSteps(g, 4, ROWS);
  const first = !g.clear;
  if (first) g.clear = pre; // first bake: walking help may use the map from here (sealing follows within frames)
  const a = yield* connectedAreasSteps(g, [SPAWN.x, SPAWN.z], CELLS);
  // only small gaps are sealed (furniture, corners, slivers at the map's edge: up to 12 m2, or any size when nowhere wider than 0.4 m from a wall); a larger cut-off area is a place people should reach, so
  // it stays a pocket and the sweep reports it as an access bug to fix
  // a long sliver between two walls (nowhere more than 0.4 m from a wall, e.g. behind the temple's parapet) is a gap too
  const widest = new Map<number, number>();
  for (let k = 0; k < a.label.length; k++) {
    const l = a.label[k]; if (l >= 0 && l !== a.main) widest.set(l, Math.max(widest.get(l) ?? 0, pre[k]));
    if ((k & (CELLS * 4 - 1)) === 0) yield;
  }
  // and a pocket wholly inside a venue's footprint is part of that venue's own structure (a stepped base's tier, a space
  // its colliders close): the venue decides, as it does for walking there (e.g. the temple's lower plinth tier)
  const outside = new Set<number>();
  if (state.inVenue) for (let k = 0; k < a.label.length; k++) {
    const l = a.label[k];
    if (l >= 0 && l !== a.main && !outside.has(l)) { const [x, z] = centreOf(g, k % g.nx, (k / g.nx) | 0); if (!state.inVenue(x, z)) outside.add(l); }
    if ((k & (CELLS * 4 - 1)) === 0) yield;
  }
  const found = pockets(g, a).filter((q) => q.cells <= SEAL_MAX || (widest.get(q.id) ?? 0) <= 2 || (state.inVenue && !outside.has(q.id)));
  yield;
  if (!found.length) { g.clear = pre; state.areas = a; state.areasFor = g.tile + g.next; return; }
  const small = new Set(found.map((q) => q.id));
  const mask = new Uint8Array(g.nx * g.nz);
  for (let k = 0; k < mask.length; k++) {
    const l = a.label[k];
    if (l >= 0 && small.has(l)) { mask[k] = 1; g.state[k] = 2; a.label[k] = -1; }
    if ((k & (CELLS * 4 - 1)) === 0) yield;
  }
  state.sealed = mask;
  state.found.push(...found.map((q) => ({ cells: q.cells, at: q.at })));
  // the areas after sealing: the sealed pockets simply leave (the same answers as labelling the map again)
  for (const id of small) a.sizes[id] = 0;
  state.areas = a; state.areasFor = g.tile + g.next;
  g.clear = yield* clearanceSteps(g, 4, ROWS);
}
/** Collision rule: is (x, z) in a sealed pocket? (False until a full bake has run.) */
export function sealedAt(x: number, z: number): boolean {
  const g = state.grid, m = state.sealed;
  if (!g || !m) return false;
  const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell);
  return i >= 0 && j >= 0 && i < g.nx && j < g.nz && m[j * g.nx + i] === 1;
}
/** Click or tap: walk to (x, z). Returns false when there is no way (or the map is not ready there yet). */
export function walkTo(from: [number, number], to: [number, number]): boolean {
  const g = state.grid;
  if (!WALK_HELP.enabled) return false;
  if (!g) return false; // unbaked cells count as blocked until their tile is done (the nearest tiles bake first)
  const t0 = performance.now();
  const p = findPath(g, from, to);
  state.lastPathMs = performance.now() - t0;
  if (!p) return false;
  state.route = p.slice(1); state.target = to;
  return true;
}
export const currentTarget = () => (state.route ? state.target : null);
export function cancelWalk(): void { state.route = null; state.target = null; }

/**
 * Continuous walking (the user, 7 Dec 2026: "with a single click it starts walking, I want it to keep walking and not
 * stop; if we give directions, take them, but don't stop"). Once walking (a click, or forward pressed), the visitor keeps
 * walking: a finished route carries on along the road with road help; turning keys, the joystick and drags steer
 * without stopping; releasing the keys keeps walking in the last direction. It stops only when asked: S / down, a click
 * on the avatar, E at an interaction. Walking into a wall never leaves the visitor pushing at it: the walk turns along
 * the open side (the walkable map). Settings: "Keep walking after arrival" (on by default).
 */
export function requestStop(): void { cancelWalk(); state.cruising = false; }
export const isCruising = () => state.cruising || !!state.route;

/** A free direction near `heading` (the walkable map, 2 m ahead clear), nearest first, alternating sides; null if none. */
function openHeading(x: number, z: number, heading: number): number | null {
  const g = state.grid;
  // the map is not ready yet (being baked after the town opens): walk freely, straight on. The walker's own collision
  // test still holds (slideMove); before this fix keep-walking stopped the visitor every frame until the bake finished
  if (!g || !g.clear) return heading;
  const clearAt = (h: number) => { for (let d = 0.6; d <= 2.0; d += 0.2) { const [i, j] = cellOf(g, x + Math.sin(h) * d, z + Math.cos(h) * d); if (!walkable(g, i, j)) return false; } return true; };
  if (clearAt(heading)) return heading;
  // the side chosen last time first (no dithering left-right in front of a wall)
  for (let k = 1; k <= 12; k++) for (const side of [state.side, -state.side]) { const h = heading + side * k * 0.26; if (clearAt(h)) { state.side = side; return h; } }
  return null;
}

/** The axes for this frame: manual input steers (and stops on back), a route walks itself, cruising keeps walking. */
export function helpAxes(x: number, z: number, heading: number, forward: number, turn: number, stop = false): { forward: number; turn: number } {
  if (!WALK_HELP.enabled) { if (state.route) cancelWalk(); state.cruising = false; return { forward, turn }; }
  const keep = WALK_HELP.keepWalking;
  if (stop || forward < -0.01) { requestStop(); return { forward, turn }; } // back or an explicit stop: the walk ends here
  const manualTurn = Math.abs(turn) > 0.01, manualForward = forward > 0.01;
  if ((manualTurn || manualForward) && state.route) { cancelWalk(); if (keep) state.cruising = true; } // steer, don't stop
  if (manualForward && keep) state.cruising = true;
  if (!manualTurn && !manualForward && state.route) {
    const c = followRoute(state.route, x, z, heading);
    if (c) return c;
    cancelWalk();
    state.cruising = keep; // arrived: carry on walking (along the road, with road help) unless the setting says stop
    if (!keep) return { forward: 0, turn: 0 };
  }
  let f = forward, t = turn;
  if (state.cruising && keep) f = 1;
  if (f > 0.01) {
    // never push against a wall: turn towards the open side (nearest free direction on the walkable map)
    const open = openHeading(x, z, heading);
    if (open !== null && Math.abs(open - heading) > 0.01 && !manualTurn) t = Math.max(-1, Math.min(1, (open - heading) * 2.5));
    else if (open === null && !manualTurn && state.cruising) { requestStop(); return { forward: 0, turn: 0 }; } // boxed in: stop
  }
  if (!WALK_HELP.roadHelp) return { forward: f, turn: t };
  const now = performance.now() / 1000;
  if (manualTurn) state.lastTurn = now;
  if (now - state.lastTurn < AFTER_TURN || Math.abs(t) > 0.01) return { forward: f, turn: t };
  return { forward: f, turn: t + roadAssist(state.roads, state.joins, x, z, heading, f, t) };
}

/* ---------- zero stuck spots ---------- */

/** The town's walkable areas once the map is baked (pockets = areas one cannot walk out of). */
export function walkAreas(): { areas: Areas; grid: NavGrid } | null {
  const g = state.grid;
  if (!g || !mapReady(g)) return null; // not baked and finished yet (no big recount in the middle of the walk)
  if (!state.areas || state.areasFor !== g.tile + g.next) { state.areas = connectedAreas(g, [SPAWN.x, SPAWN.z]); state.areasFor = g.tile + g.next; }
  return { areas: state.areas, grid: g };
}
/**
 * Is (x, z) a place with no way out: a sealed pocket, a walkable area cut off from the town, or a sliver off the map (the
 * walker free there but no cell of the town's walkable area within 0.4 m, e.g. pushed out of a sealed pocket against a
 * wall)? False until the map is baked.
 */
export function inPocket(x: number, z: number): boolean {
  if (sealedAt(x, z)) return true;
  const w = walkAreas();
  if (!w) return false;
  const g = w.grid, [i, j] = cellOf(g, x, z);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return false;
  const l = w.areas.label[j * g.nx + i];
  if (l >= 0) return l !== w.areas.main;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < g.nx && b < g.nz && w.areas.label[b * g.nx + a] === w.areas.main) return false;
  }
  return true;
}
/** Where a stuck visitor should go: the nearest spot of the town's main area with room round it (null: stay). */
export function escapeFrom(x: number, z: number): [number, number] | null {
  const w = walkAreas();
  return w ? nearestMain(w.grid, w.areas, x, z, 8) : null;
}
export function pocketReport(): { pockets: number; cells: number; main: number; sealed: number; sealedCells: number; found: { cells: number; at: [number, number] }[]; list: { cells: number; at: [number, number] }[] } | null {
  const w = walkAreas();
  if (!w) return null;
  const p = pockets(w.grid, w.areas);
  return { pockets: p.length, cells: p.reduce((n, q) => n + q.cells, 0), main: w.areas.sizes[w.areas.main] ?? 0,
    sealed: state.found.length, sealedCells: state.found.reduce((n, q) => n + q.cells, 0), found: state.found, list: p.slice(0, 40).map((q) => ({ cells: q.cells, at: q.at })) };
}

// test only: the walkable map (diagnostics)
if (PARAMS.has('test')) Object.assign(window, { __walkGrid: () => state.grid, __pockets: pocketReport, __walkAreas: walkAreas, __sealedAt: sealedAt, __inPocket: inPocket, __cruising: isCruising });
