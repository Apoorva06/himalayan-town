import { seeded } from '../seeded';

export const TREES: { x: number; z: number; s: number }[] = (() => {
  const r = seeded(42);
  const list: { x: number; z: number; s: number }[] = [];
  const clear = (x: number, z: number, cx: number, cz: number, rad: number) => (x - cx) ** 2 + (z - cz) ** 2 < rad * rad;
  for (let i = 0; i < 700 && list.length < 170; i++) {
    const x = (r() - 0.5) * 150;
    const z = -95 + r() * 165;
    const inTown = Math.abs(x) < 38 && z > -46 && z < 54;
    if (inTown || clear(x, z, -22, -53, 10) || clear(x, z, 31, -38, 8) || clear(x, z, 37, -42, 5) || clear(x, z, 29, -56, 7)) continue;
    if (Math.abs(z + 60) < 2.5 && x > -24 && x < 32) continue;
    if (Math.abs(x - 32) < 3 && z < -16 && z > -40) continue;
    if (Math.abs(x + 25) < 3 && z < -30 && z > -50) continue;
    if (Math.abs(x - 30) < 3.5 && z < -36 && z > -60) continue;
    if (x > -26 && x < -6 && z < -48 && z > -64) continue;
    list.push({ x, z, s: 0.8 + r() * 0.7 });
  }
  // International café: keep the stream, its banks and the path to the spring clear, and keep a view east from the balcony
  // and the tall glass towards the mountains clear of trees
  const inStreamCorridor = (t: { x: number; z: number }) => t.x > 30 && t.x < 46 && t.z > -42 && t.z < -4;
  const inMountainView = (t: { x: number; z: number }) => t.x >= 38 && t.x < 80 && t.z > -30 && t.z < -10;
  return list.filter((t) => !inStreamCorridor(t) && !inMountainView(t));
})();
