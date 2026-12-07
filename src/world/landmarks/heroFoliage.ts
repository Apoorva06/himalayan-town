/**
 * Small, hero-only refinements of the two square trees' foliage (user, 7 Dec 2026: geometry and concept approved, minor
 * refinements only). Nothing here touches the shared vegetation library's species, atlas or materials:
 * - the Christmas fir keeps natural forest-green needles in every light (no blue-grey or black-green drift, not washed out);
 * - the wishing cherry's blossom cards get variety (some smaller; buds and half-open flowers; near-white to soft blush) and
 *   its finest twig cards are thinned where they crowd.
 * The cherry work is done once on the loaded geometry (cards found by connectivity, their atlas cell from their UVs), so
 * the limbs and the crown's shape stay exactly as approved.
 */
import * as THREE from 'three';
import { rng } from '../../ritual/logic';
import { VEG_CATALOGUE } from '../vegetation/library/catalogue';

const GRID = VEG_CATALOGUE.atlas.grid;
const CELL = (name: string) => VEG_CATALOGUE.atlas.cells.indexOf(name);

/** Groups a card mesh's vertices into cards (connected by triangles). Returns the card id per vertex and the count. */
export function cardIds(index: ArrayLike<number>, vertexCount: number): { id: Int32Array; count: number } {
  const parent = new Int32Array(vertexCount).map((_, i) => i);
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let t = 0; t < index.length; t += 3) {
    const a = find(index[t]), b = find(index[t + 1]), c = find(index[t + 2]);
    parent[b] = a; parent[c] = a;
  }
  const id = new Int32Array(vertexCount), map = new Map<number, number>();
  for (let v = 0; v < vertexCount; v++) { const r = find(v); if (!map.has(r)) map.set(r, map.size); id[v] = map.get(r)!; }
  return { id, count: map.size };
}

export interface CherryRefine { twigThin: number; twigDense: number; bud: number; half: number; small: number }
export const CHERRY_REFINE: CherryRefine = { twigThin: 0.4, twigDense: 9, bud: 0.22, half: 0.28, small: 0.3 };
/** Blush range for open flowers (near-white to soft pink), half-open (a little deeper) and buds (deeper rose). */
const OPEN = ['#fbf3f1', '#f9e9ea', '#f6dde1', '#f3d2d8'], HALF = ['#f1c6cf', '#eebac5'], BUD = ['#e2a0b2', '#d98ea3'];

/**
 * The wishing cherry's card mesh with blossom variety and thinner twigs (returns a new geometry with a vertex colour).
 * - twig cards whose centre has more than `twigDense` other twig cards within 0.7 m: `twigThin` of them dropped;
 * - blossom cards: `bud` become buds (0.35x, deeper rose), `half` half-open (0.6x, mid blush), `small` of the rest are
 *   smaller flowers (0.7x); open flowers vary from near-white to soft pink. Each card shrinks towards where it attaches.
 */
export function refineCherry(src: THREE.BufferGeometry, seed = 31, o: CherryRefine = CHERRY_REFINE): THREE.BufferGeometry {
  const g = src.index ? src.clone() : src.clone();
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), index = g.index!;
  const { id, count } = cardIds(index.array, pos.count);
  // per card: centre, uv centre, attach point (vertices nearest the cell's top edge = smallest v within the cell)
  const c = new Float64Array(count * 3), u = new Float64Array(count * 2), n = new Int32Array(count);
  for (let v = 0; v < pos.count; v++) {
    const k = id[v]; n[k]++;
    c[k * 3] += pos.getX(v); c[k * 3 + 1] += pos.getY(v); c[k * 3 + 2] += pos.getZ(v);
    u[k * 2] += uv.getX(v); u[k * 2 + 1] += uv.getY(v);
  }
  const cell = new Int32Array(count), minV = new Float64Array(count).fill(Infinity);
  for (let k = 0; k < count; k++) {
    c[k * 3] /= n[k]; c[k * 3 + 1] /= n[k]; c[k * 3 + 2] /= n[k]; u[k * 2] /= n[k]; u[k * 2 + 1] /= n[k];
    cell[k] = Math.floor(u[k * 2] * GRID) + Math.floor(u[k * 2 + 1] * GRID) * GRID;
  }
  for (let v = 0; v < pos.count; v++) minV[id[v]] = Math.min(minV[id[v]], uv.getY(v) - Math.floor(uv.getY(v) * GRID) / GRID);
  const pivot = new Float64Array(count * 3), pn = new Int32Array(count);
  for (let v = 0; v < pos.count; v++) {
    const k = id[v], local = uv.getY(v) - Math.floor(uv.getY(v) * GRID) / GRID;
    if (local - minV[k] < 0.02) { pivot[k * 3] += pos.getX(v); pivot[k * 3 + 1] += pos.getY(v); pivot[k * 3 + 2] += pos.getZ(v); pn[k]++; }
  }
  const twig = CELL('twig'), cherry = CELL('cherry');
  const r = rng(seed);
  const twigs = [...Array(count).keys()].filter((k) => cell[k] === twig);
  const drop = new Uint8Array(count), scale = new Float32Array(count).fill(1), colour: THREE.Color[] = Array.from({ length: count }, () => new THREE.Color(1, 1, 1));
  for (const k of twigs) {
    let near = 0;
    for (const j of twigs) if (j !== k && Math.hypot(c[j * 3] - c[k * 3], c[j * 3 + 1] - c[k * 3 + 1], c[j * 3 + 2] - c[k * 3 + 2]) < 0.7) near++;
    if (near > o.twigDense && r() < o.twigThin) drop[k] = 1;
  }
  const pick = (list: string[]) => new THREE.Color(list[Math.floor(r() * list.length)]);
  for (let k = 0; k < count; k++) {
    if (cell[k] !== cherry) continue;
    const x = r();
    if (x < o.bud) { scale[k] = 0.35; colour[k] = pick(BUD); }
    else if (x < o.bud + o.half) { scale[k] = 0.6; colour[k] = pick(HALF); }
    else { scale[k] = r() < o.small ? 0.7 : 0.85 + 0.15 * r(); colour[k] = pick(OPEN); }
  }
  const col = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v++) {
    const k = id[v], s = scale[k];
    if (s !== 1 && pn[k]) {
      const px = pivot[k * 3] / pn[k], py = pivot[k * 3 + 1] / pn[k], pz = pivot[k * 3 + 2] / pn[k];
      pos.setXYZ(v, px + (pos.getX(v) - px) * s, py + (pos.getY(v) - py) * s, pz + (pos.getZ(v) - pz) * s);
    }
    col.set([colour[k].r, colour[k].g, colour[k].b], v * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const kept: number[] = [];
  const ia = index.array;
  for (let t = 0; t < ia.length; t += 3) if (!drop[id[ia[t]]]) kept.push(ia[t], ia[t + 1], ia[t + 2]);
  g.setIndex(kept);
  g.computeBoundingSphere();
  return g;
}

/** Shares for the report and the tests. */
export function cardStats(g: THREE.BufferGeometry): { cards: number; twig: number; cherry: number } {
  const { id, count } = cardIds(g.index!.array, g.getAttribute('position').count);
  const uv = g.getAttribute('uv'), seen = new Map<number, number>();
  for (let v = 0; v < uv.count; v++) if (!seen.has(id[v])) seen.set(id[v], Math.floor(uv.getX(v) * GRID) + Math.floor(uv.getY(v) * GRID) * GRID);
  let twig = 0, cherry = 0;
  const used = new Set<number>();
  const ia = g.index!.array;
  for (let t = 0; t < ia.length; t++) used.add(id[ia[t]]);
  for (const k of used) { const cl = seen.get(k); if (cl === CELL('twig')) twig++; else if (cl === CELL('cherry')) cherry++; }
  return { cards: Math.min(count, used.size), twig, cherry };
}

/**
 * Keeps the fir's needles a natural forest green in every light: after the lighting and tone mapping, the colour of
 * non-snow needle pixels is pulled towards green at the same brightness, with a small lift so the darkest needles never go
 * black-green. Snow (bright, low saturation) is left alone. `strength` 0..1.
 */
export const forestUniforms = { uForestKeep: { value: 0.45 }, uForestLift: { value: 0.035 } };
export function keepForestGreen(m: THREE.Material, key: string): void {
  const prev = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev(s, r);
    s.uniforms.uForestKeep = forestUniforms.uForestKeep;
    s.uniforms.uForestLift = forestUniforms.uForestLift;
    s.fragmentShader = 'uniform float uForestKeep, uForestLift;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      {
        vec3 c = gl_FragColor.rgb;
        float l = dot(c, vec3(0.3, 0.59, 0.11));
        float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        float needle = 1.0 - smoothstep(0.3, 0.55, l - sat); // snow (bright, grey-white) is left alone
        vec3 green = (l + uForestLift) * vec3(0.74, 1.16, 0.8);
        gl_FragColor.rgb = mix(c, green, uForestKeep * needle);
      }`);
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${prevKey()}-${key}`;
  m.needsUpdate = true;
}
