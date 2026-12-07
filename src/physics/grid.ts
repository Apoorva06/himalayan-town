/**
 * A uniform 2D grid over things with an axis-aligned extent (pure; stabilisation A2, 6 Dec 2026).
 *
 * The town's collision and camera tests used to loop over every box and tree in the town for every sample point
 * (hundreds of points per frame for the camera alone: a quarter of all main-thread time). The grid hands back only the
 * things whose extent, grown by `pad`, touches the query point's cell. Answers are identical to the brute-force loop as long
 * as every test's reach (player radius, camera margin) is at most `pad`; tests/unit/stabilise-grid.test.ts checks this.
 */
export interface Extent { minX: number; maxX: number; minZ: number; maxZ: number }

export interface Grid<T> { cell: number; x0: number; z0: number; nx: number; nz: number; cells: T[][]; all: T[] }

export function buildGrid<T>(items: T[], extent: (t: T) => Extent, pad: number, cell = 2): Grid<T> {
  if (!items.length) return { cell, x0: 0, z0: 0, nx: 0, nz: 0, cells: [], all: items };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const ex = items.map((t) => { const e = extent(t); minX = Math.min(minX, e.minX - pad); maxX = Math.max(maxX, e.maxX + pad); minZ = Math.min(minZ, e.minZ - pad); maxZ = Math.max(maxZ, e.maxZ + pad); return e; });
  const nx = Math.max(1, Math.ceil((maxX - minX) / cell)), nz = Math.max(1, Math.ceil((maxZ - minZ) / cell));
  const cells: T[][] = Array.from({ length: nx * nz }, () => []);
  items.forEach((t, i) => {
    const e = ex[i];
    const i0 = Math.max(0, Math.floor((e.minX - pad - minX) / cell)), i1 = Math.min(nx - 1, Math.floor((e.maxX + pad - minX) / cell));
    const j0 = Math.max(0, Math.floor((e.minZ - pad - minZ) / cell)), j1 = Math.min(nz - 1, Math.floor((e.maxZ + pad - minZ) / cell));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) cells[j * nx + k].push(t);
  });
  return { cell, x0: minX, z0: minZ, nx, nz, cells, all: items };
}

const NONE: never[] = [];
/** The things that may touch (x, z) within the grid's pad. */
export function nearby<T>(g: Grid<T>, x: number, z: number): T[] {
  const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return NONE;
  return g.cells[j * g.nx + i];
}

/** Axis-aligned extent of an oriented box (centre, half sizes, yaw). */
export function obbExtent(b: { x: number; z: number; hw: number; hd: number; rot: number }): Extent {
  const c = Math.abs(Math.cos(b.rot)), s = Math.abs(Math.sin(b.rot));
  const ex = b.hw * c + b.hd * s, ez = b.hw * s + b.hd * c;
  return { minX: b.x - ex, maxX: b.x + ex, minZ: b.z - ez, maxZ: b.z + ez };
}
export const circleExtent = (c: { x: number; z: number; r: number }): Extent => ({ minX: c.x - c.r, maxX: c.x + c.r, minZ: c.z - c.r, maxZ: c.z + c.r });
