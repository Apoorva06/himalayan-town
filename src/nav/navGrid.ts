/**
 * The walkable map for assisted walking (PROTOTYPE, stabilisation sprint 6 Dec 2026; see
 * docs/stabilisation/ASSISTED_WALKING_FEASIBILITY.md). Pure: a raster of the town at `cell` metres, each cell walkable or
 * not, asked of the walker's own collision test (`blocked`), so the planner and the walker always agree. Baked a little at a
 * time (bakeSome) so it never stalls a frame.
 */
export interface NavGrid {
  x0: number; z0: number; cell: number; nx: number; nz: number;
  /** 0 unknown (not baked yet), 1 walkable, 2 blocked */
  state: Uint8Array;
  /** cells baked so far (count; baking goes tile by tile, nearest tiles to the visitor first) */
  next: number;
  /** tiles (TILE x TILE cells) in baking order, and how far through the current tile */
  tiles: Int32Array; tile: number; inTile: number;
  /** distance to the nearest blocked cell, in cells (capped), for the "keep off walls" cost; filled by finishClearance */
  clear: Uint8Array | null;
}

const TILE = 32;
export function createNavGrid(b: { minX: number; maxX: number; minZ: number; maxZ: number }, cell = 0.2, focus?: [number, number]): NavGrid {
  const nx = Math.ceil((b.maxX - b.minX) / cell), nz = Math.ceil((b.maxZ - b.minZ) / cell);
  const tx = Math.ceil(nx / TILE), tz = Math.ceil(nz / TILE);
  const f = focus ?? [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
  const centre = (t: number) => [b.minX + ((t % tx) + 0.5) * TILE * cell, b.minZ + (((t / tx) | 0) + 0.5) * TILE * cell];
  const tiles = Int32Array.from({ length: tx * tz }, (_, t) => t).sort((a, c) => {
    const [ax, az] = centre(a), [cx, cz] = centre(c);
    return Math.hypot(ax - f[0], az - f[1]) - Math.hypot(cx - f[0], cz - f[1]);
  });
  return { x0: b.minX, z0: b.minZ, cell, nx, nz, state: new Uint8Array(nx * nz), next: 0, clear: null, tiles, tile: 0, inTile: 0 };
}

export const cellOf = (g: NavGrid, x: number, z: number) => [Math.floor((x - g.x0) / g.cell), Math.floor((z - g.z0) / g.cell)] as const;
export const centreOf = (g: NavGrid, i: number, j: number) => [g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell] as const;
export const inGrid = (g: NavGrid, i: number, j: number) => i >= 0 && j >= 0 && i < g.nx && j < g.nz;

/**
 * Bakes cells until `budgetMs` has passed (or `maxCells`); returns true when the whole grid is done. With `finish` (the
 * default) the clearance map is computed at once when the bake completes; the town passes false and computes it a little
 * per frame instead (clearanceSteps), so the last bake step does not stall a frame.
 */
export function bakeSome(g: NavGrid, blocked: (x: number, z: number) => boolean, budgetMs = 3, now = () => performance.now(), maxCells = Infinity, finish = true): boolean {
  const t0 = now(), tx = Math.ceil(g.nx / TILE), wasDone = g.tile >= g.tiles.length;
  let n = 0;
  while (g.tile < g.tiles.length && n < maxCells) {
    const t = g.tiles[g.tile], i = (t % tx) * TILE + (g.inTile % TILE), j = ((t / tx) | 0) * TILE + ((g.inTile / TILE) | 0);
    if (i < g.nx && j < g.nz) {
      const [x, z] = centreOf(g, i, j);
      g.state[j * g.nx + i] = blocked(x, z) ? 2 : 1;
      g.next++; n++;
    }
    if (++g.inTile >= TILE * TILE) { g.inTile = 0; g.tile++; }
    if ((n & 255) === 255 && now() - t0 > budgetMs) break;
  }
  const done = g.tile >= g.tiles.length;
  if (finish && done && (!wasDone || !g.clear)) g.clear = clearance(g, 4); // after every full (re)bake
  return done;
}

/** Chamfer distance (in cells, up to `cap`) from every cell to the nearest blocked cell (two passes). */
export function clearance(g: NavGrid, cap: number): Uint8Array {
  const steps = clearanceSteps(g, cap);
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}

/** The same as clearance, as steps: yields after every `rows` rows (the caller spreads it over frames). */
export function* clearanceSteps(g: NavGrid, cap: number, rows = Infinity): Generator<void, Uint8Array> {
  const { nx, nz } = g, d = new Uint8Array(nx * nz).fill(cap);
  for (let k = 0; k < nx * nz; k++) if (g.state[k] !== 1) d[k] = 0;
  let n = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (i > 0) d[k] = Math.min(d[k], d[k - 1] + 1);
      if (j > 0) d[k] = Math.min(d[k], d[k - nx] + 1);
    }
    if (++n >= rows) { n = 0; yield; }
  }
  for (let j = nz - 1; j >= 0; j--) {
    for (let i = nx - 1; i >= 0; i--) {
      const k = j * nx + i;
      if (i < nx - 1) d[k] = Math.min(d[k], d[k + 1] + 1);
      if (j < nz - 1) d[k] = Math.min(d[k], d[k + nx] + 1);
    }
    if (++n >= rows) { n = 0; yield; }
  }
  return d;
}

export const walkable = (g: NavGrid, i: number, j: number) => inGrid(g, i, j) && g.state[j * g.nx + i] === 1;

/** The nearest walkable cell to (x, z) within `reach` metres (a click on a table walks to beside it). */
export function nearestWalkable(g: NavGrid, x: number, z: number, reach = 2): [number, number] | null {
  const [ci, cj] = cellOf(g, x, z), R = Math.ceil(reach / g.cell);
  let best: [number, number] | null = null, bestD = Infinity;
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const d = di * di + dj * dj;
    if (d < bestD && d <= R * R && walkable(g, ci + di, cj + dj)) { bestD = d; best = [ci + di, cj + dj]; }
  }
  return best;
}
