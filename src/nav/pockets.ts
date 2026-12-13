import { cellOf, centreOf, walkable, type NavGrid } from './navGrid';

/**
 * Zero stuck spots (stabilisation, 7 Dec 2026; the user: "no one should get stuck any place"). Pure.
 *
 * The walkable map splits into connected areas (8-neighbour moves without cutting corners, as the walker and the route
 * finder move). The town's main area is the one holding a given anchor (the arrival). Any other walkable area is a
 * pocket: a place one can stand but never walk out of (between furniture, behind a collider gap). Nobody walks into a
 * pocket, but a visitor can land in one (a venue loading round them, a teleport, being pushed), so live recovery takes
 * them to the nearest cell of the main area.
 */
export interface Areas { label: Int32Array; sizes: number[]; main: number }

export function connectedAreas(g: NavGrid, anchor: [number, number]): Areas {
  const steps = connectedAreasSteps(g, anchor);
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}

/** The same as connectedAreas, as steps: yields after about every `every` cells visited (spread over frames). */
export function* connectedAreasSteps(g: NavGrid, anchor: [number, number], every = Infinity): Generator<void, Areas> {
  const { nx, nz } = g, label = new Int32Array(nx * nz).fill(-1), sizes: number[] = [];
  const queue = new Int32Array(nx * nz);
  let work = 0;
  for (let k0 = 0; k0 < nx * nz; k0++) {
    if (++work >= every) { work = 0; yield; }
    if (label[k0] !== -1 || g.state[k0] !== 1) continue;
    const id = sizes.length; let head = 0, tail = 0, n = 0;
    queue[tail++] = k0; label[k0] = id;
    while (head < tail) {
      if (++work >= every) { work = 0; yield; }
      const k = queue[head++], i = k % nx, j = (k / nx) | 0; n++;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (!walkable(g, ni, nj)) continue;
        if (di && dj && (!walkable(g, i + di, j) || !walkable(g, i, j + dj))) continue;
        const nk = nj * nx + ni;
        if (label[nk] === -1) { label[nk] = id; queue[tail++] = nk; }
      }
    }
    sizes.push(n);
  }
  const [ai, aj] = cellOf(g, anchor[0], anchor[1]);
  let main = walkable(g, ai, aj) ? label[aj * nx + ai] : -1;
  if (main < 0) main = sizes.indexOf(Math.max(...sizes)); // anchor off the map: the largest area
  return { label, sizes, main };
}

/** Pockets: walkable areas cut off from the main one, with their size (cells) and a sample point. */
export function pockets(g: NavGrid, a: Areas): { id: number; cells: number; at: [number, number] }[] {
  const out: { id: number; cells: number; at: [number, number] }[] = [];
  const first = new Map<number, number>();
  for (let k = 0; k < a.label.length; k++) { const l = a.label[k]; if (l >= 0 && l !== a.main && !first.has(l)) first.set(l, k); }
  for (const [id, k] of first) out.push({ id, cells: a.sizes[id], at: centreOf(g, k % g.nx, (k / g.nx) | 0) as [number, number] });
  return out.sort((p, q) => q.cells - p.cells);
}

/** Is (x, z) on the town's main walkable area? */
export function onMainArea(g: NavGrid, a: Areas, x: number, z: number): boolean {
  const [i, j] = cellOf(g, x, z);
  return i >= 0 && j >= 0 && i < g.nx && j < g.nz && a.label[j * g.nx + i] === a.main;
}

/** The nearest cell of the main area (searched in rings), or null within `reach` metres. */
export function nearestMain(g: NavGrid, a: Areas, x: number, z: number, reach = 6): [number, number] | null {
  const [ci, cj] = cellOf(g, x, z), R = Math.ceil(reach / g.cell);
  for (let r = 0; r <= R; r++) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || a.label[j * g.nx + i] !== a.main) continue;
      // prefer a cell with room round it (clearance), so the visitor is not put back against the same wall
      const clear = g.clear ? g.clear[j * g.nx + i] : 2;
      const d = di * di + dj * dj - clear * 0.5;
      if (d < bd) { bd = d; best = centreOf(g, i, j) as [number, number]; }
    }
    if (best) return best;
  }
  return null;
}
