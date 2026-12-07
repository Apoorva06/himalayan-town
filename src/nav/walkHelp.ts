import { bakeSome, createNavGrid, type NavGrid } from './navGrid';
import { findPath } from './astar';
import { followRoute, junctions, roadAssist, type Road } from './assist';
import { PARAMS } from '../app/testMode';
import { player } from '../player/input';

/**
 * Walking help, the runtime side (PROTOTYPE, stabilisation sprint; opt in with ?assist=1 until the user approves it).
 * One shared system for the whole town: the nav grid is baked from the walker's own collision test, the roads come from the
 * town's ground data, and the help only ever drives the same input axes as the keyboard and joystick. Any manual input
 * cancels a route at once; road help stops at junctions and whenever the visitor turns.
 */
export const WALK_HELP = { enabled: PARAMS.has('assist'), roadHelp: PARAMS.get('assist') !== 'click' };

const state = {
  grid: null as NavGrid | null, blocked: null as ((x: number, z: number) => boolean) | null, bakeMs: 0, bakeStart: 0,
  roads: [] as Road[], joins: [] as [number, number][],
  route: null as [number, number][] | null, target: null as [number, number] | null, lastPathMs: 0, lastTurn: -1e9,
};
/** Road help stays off this long after the visitor turns by hand (seconds). */
const AFTER_TURN = 1.5;
export const walkHelpStats = () => ({ baked: state.grid ? state.grid.next / (state.grid.nx * state.grid.nz) : 0, bakeMs: state.bakeMs, lastPathMs: state.lastPathMs, route: state.route?.length ?? 0, cells: state.grid ? state.grid.nx * state.grid.nz : 0 });

/** (Re)start the bake for a collision world (called when the town's colliders change). */
export function setWalkWorld(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, blocked: (x: number, z: number) => boolean, roads: Road[]): void {
  if (!WALK_HELP.enabled) return;
  state.grid = createNavGrid(bounds, 0.2, [player.x, player.z]); // nearest tiles first
  state.blocked = blocked; state.bakeMs = 0; state.bakeStart = performance.now();
  state.roads = roads; state.joins = junctions(roads);
  state.route = null; state.target = null;
}
/** A little baking each frame (about 3 ms). */
export function bakeStep(): void {
  const g = state.grid;
  if (!g || !state.blocked || g.next >= g.nx * g.nz) return;
  const t0 = performance.now();
  bakeSome(g, state.blocked, 4);
  state.bakeMs += performance.now() - t0;
}
/** Click or tap: walk to (x, z). Returns false when there is no way (or the map is not ready there yet). */
export function walkTo(from: [number, number], to: [number, number]): boolean {
  const g = state.grid;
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

/** The axes for this frame: manual input wins (and cancels a route); else the route; plus road help while walking by hand. */
export function helpAxes(x: number, z: number, heading: number, forward: number, turn: number): { forward: number; turn: number } {
  if (!WALK_HELP.enabled) return { forward, turn };
  const manual = Math.abs(forward) > 0.01 || Math.abs(turn) > 0.01;
  if (manual && state.route) cancelWalk();
  if (!manual && state.route) {
    const c = followRoute(state.route, x, z, heading);
    if (!c) { cancelWalk(); return { forward: 0, turn: 0 }; }
    return c;
  }
  if (!WALK_HELP.roadHelp) return { forward, turn };
  const now = performance.now() / 1000;
  if (Math.abs(turn) > 0.01) state.lastTurn = now;
  if (now - state.lastTurn < AFTER_TURN) return { forward, turn };
  return { forward, turn: turn + roadAssist(state.roads, state.joins, x, z, heading, forward, turn) };
}
