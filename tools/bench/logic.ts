/** Pure logic for the house benchmark: level choice, layout, camera paths and statistics. */

export type Level = 0 | 1 | 2;
export type Spot = { x: number; z: number; r: number };
export type Pose = { position: [number, number, number]; target: [number, number, number] };

/** Same rule as THREE.LOD: only the level now on screen gets the hysteresis discount. */
export function pickLevel(distance: number, current: Level, thresholds: [number, number], hysteresis: number): Level {
  let level: Level = 0;
  for (const next of [1, 2] as const) {
    let limit = thresholds[next - 1];
    if (current === next) limit -= limit * hysteresis;
    if (distance >= limit) level = next;
    else break;
  }
  return level;
}

export const SPACING_X = 13.5;
export const SPACING_Z = 18;
const columns = (n: number) => (n <= 20 ? 5 : 8);

/** A compact village: rows of houses, each pair of rows facing each other across a lane. */
export function houseLayout(n: number): Spot[] {
  const cols = columns(n);
  const rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    return { x: ((i % cols) - (cols - 1) / 2) * SPACING_X, z: (row - (rows - 1) / 2) * SPACING_Z, r: row % 2 ? Math.PI : 0 };
  });
}

function extent(n: number) {
  const cols = columns(Math.max(n, 1));
  const rows = Math.max(2, Math.ceil(n / cols));
  return { x: ((cols - 1) / 2) * SPACING_X, z: ((rows - 1) / 2) * SPACING_Z, rows };
}

/** A visitor walking the lanes: a rectangular loop, camera at the same height as in the town. */
export function walkCamera(seconds: number, n: number, speed = 7): Pose {
  const { x, z, rows } = extent(n);
  const edge = x + 8;
  const laneA = -z + SPACING_Z / 2;
  const laneB = rows >= 4 ? z - SPACING_Z / 2 : laneA + SPACING_Z;
  const corners: [number, number][] = [[-edge, laneA], [edge, laneA], [edge, laneB], [-edge, laneB]];
  const lengths = corners.map((c, i) => Math.hypot(corners[(i + 1) % 4][0] - c[0], corners[(i + 1) % 4][1] - c[1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const at = (distance: number): [number, number] => {
    let d = ((distance % total) + total) % total;
    let i = 0;
    while (d > lengths[i]) d -= lengths[i++];
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    const t = d / lengths[i];
    return [ax + (bx - ax) * t, az + (bz - az) * t];
  };
  const here = at(seconds * speed);
  const ahead = at(seconds * speed + 9);
  return { position: [here[0], 4, here[1]], target: [ahead[0], 2.6, ahead[1]] };
}

/** The tour view: circling high above the whole village. */
export function overviewCamera(seconds: number, n: number): Pose {
  const { x, z } = extent(n);
  const radius = Math.max(x, z) + 32;
  const angle = 0.9 + seconds * 0.15;
  return { position: [Math.cos(angle) * radius, 30, Math.sin(angle) * radius], target: [0, 0, 0] };
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

export function frameStats(frameMs: number[]) {
  const sorted = [...frameMs].sort((a, b) => a - b);
  const total = sorted.reduce((a, b) => a + b, 0);
  const worst = sorted.slice(Math.floor(sorted.length * 0.99));
  return {
    frames: sorted.length,
    averageFps: total ? (sorted.length * 1000) / total : 0,
    medianFrameMs: percentile(sorted, 0.5),
    p95FrameMs: percentile(sorted, 0.95),
    onePercentLowFps: worst.length ? 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length) : 0,
    shareOver20ms: sorted.length ? sorted.filter((v) => v > 20).length / sorted.length : 0,
  };
}

export const median = (values: number[]) => percentile([...values].sort((a, b) => a - b), 0.5);
