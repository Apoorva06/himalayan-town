import { centreOf, cellOf, nearestWalkable, walkable, type NavGrid } from './navGrid';

/**
 * Route finding on the nav grid (PROTOTYPE; pure): A* with 8 neighbours (no corner cutting), an extra cost near walls and
 * furniture so routes keep to the middle of doorways and aisles, then string pulling (straight legs where the grid has line
 * of sight). Returns world points from start to goal, or null when there is no way.
 */
const SQRT2 = Math.SQRT2;
const WALL_COST = [2.5, 1.2, 0.4, 0, 0]; // extra cost per step at clearance 0..4 cells (0 never happens on walkable cells)

/** The heuristic is weighted a little (1.3): routes may be up to about 30 % longer than the very best in the worst case, but
 * the search no longer floods the town round the wall-clearance costs (a 45 m route to a narrow door used to visit 400k
 * cells and give up). */
const H_WEIGHT = 1.3;
export function findPath(g: NavGrid, from: [number, number], to: [number, number], maxNodes = g.nx * g.nz): [number, number][] | null {
  const s = nearestWalkable(g, from[0], from[1], 1), t = nearestWalkable(g, to[0], to[1], 2);
  if (!s || !t) return null;
  const { nx } = g, start = s[1] * nx + s[0], goal = t[1] * nx + t[0];
  const gScore = new Float32Array(g.nx * g.nz).fill(Infinity), came = new Int32Array(g.nx * g.nz).fill(-1);
  const heap = new MinHeap(), closed = new Uint8Array(g.nx * g.nz);
  const h = (k: number) => { const dx = Math.abs((k % nx) - t[0]), dz = Math.abs(((k / nx) | 0) - t[1]); return H_WEIGHT * (Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz)); };
  gScore[start] = 0; heap.push(start, h(start));
  let visited = 0;
  while (heap.size) {
    const k = heap.pop();
    if (k === goal) break;
    // a cell is expanded once; later, costlier copies of it in the heap are skipped (they used to count towards the
    // limit, so a long route round many wall-cost cells gave up although a way existed)
    if (closed[k]) continue;
    closed[k] = 1;
    if (++visited > maxNodes) return null;
    const i = k % nx, j = (k / nx) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (!walkable(g, ni, nj)) continue;
      if (di && dj && (!walkable(g, i + di, j) || !walkable(g, i, j + dj))) continue; // no corner cutting
      const nk = nj * nx + ni, c = g.clear ? WALL_COST[Math.min(4, g.clear[nk])] : 0;
      const cost = gScore[k] + (di && dj ? SQRT2 : 1) * (1 + c);
      if (cost < gScore[nk]) { gScore[nk] = cost; came[nk] = k; heap.push(nk, cost + h(nk)); }
    }
  }
  if (came[goal] === -1 && goal !== start) return null;
  const cells: number[] = [];
  for (let k = goal; k !== -1; k = came[k]) { cells.push(k); if (k === start) break; }
  cells.reverse();
  return smooth(g, cells.map((k) => centreOf(g, k % nx, (k / nx) | 0) as [number, number]), to);
}

/** Is the straight line between two points walkable all along (sampled every half cell)? */
export function lineFree(g: NavGrid, a: [number, number], b: [number, number]): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / (g.cell * 0.5)));
  for (let s = 0; s <= n; s++) {
    const [i, j] = cellOf(g, a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n);
    if (!walkable(g, i, j) || (g.clear && g.clear[j * g.nx + i] < 2 && s > 0 && s < n)) return false;
  }
  return true;
}

/** String pulling: from each kept point, jump to the furthest later point in a straight walkable line. */
function smooth(g: NavGrid, pts: [number, number][], goal: [number, number]): [number, number][] {
  if (pts.length <= 2) return pts;
  const out: [number, number][] = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineFree(g, pts[i], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  // end exactly on the click when it is walkable
  const [gi, gj] = cellOf(g, goal[0], goal[1]);
  if (walkable(g, gi, gj) && lineFree(g, out[out.length - 1], goal)) out[out.length - 1] = goal;
  return out;
}

class MinHeap {
  private k: number[] = []; private p: number[] = [];
  get size() { return this.k.length; }
  push(key: number, pri: number) {
    const k = this.k, p = this.p; let i = k.length; k.push(key); p.push(pri);
    while (i > 0) { const q = (i - 1) >> 1; if (p[q] <= pri) break; k[i] = k[q]; p[i] = p[q]; i = q; }
    k[i] = key; p[i] = pri;
  }
  pop(): number {
    const k = this.k, p = this.p, top = k[0], lk = k.pop()!, lp = p.pop()!;
    if (k.length) {
      let i = 0; const n = k.length;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && p[c + 1] < p[c]) c++; if (p[c] >= lp) break; k[i] = k[c]; p[i] = p[c]; i = c; }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
