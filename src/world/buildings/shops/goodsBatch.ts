/**
 * Goods instancing across all shops: one InstancedMesh per goods kind for the whole scene (six shops' baubles are one draw
 * call). Each mounted Shop registers its goods in world space; a shop that switches to its far version (or unmounts)
 * removes its instances. Geometry per kind is built once.
 */
import * as THREE from 'three';
import { block, lathe, setBevel } from './kit';
import { atlasUV, hangingCloth } from './kit';
import { regionUV } from './signs';
import type { Inst } from './goods';
import { FLOWER_GEOMETRY, FLOWER_GEOMETRY_LITE, FLOWER_MAT } from './crochet';
import { roseCard } from './crochetGeo';
import { HERO_TRIS } from './heroRose';

interface KindDef { mat: string; geo: () => THREE.BufferGeometry }

const folded = () => { setBevel(0.018); const g = block(-0.22, 0.22, 0, 0.068, -0.16, 0.16); setBevel(0); return g; };
const pmUV = (g: THREE.BufferGeometry, k: number) => atlasUV(g, regionUV(`pm:${k}`, 3));
const sock = () => {
  const leg = new THREE.CapsuleGeometry(0.03, 0.12, 3, 8).translate(0, -0.09, 0);
  const foot = new THREE.CapsuleGeometry(0.028, 0.07, 3, 8).rotateZ(Math.PI / 2).translate(0.035, -0.19, 0);
  return merge([leg, foot]);
};
const mitten = () => {
  const hand = new THREE.SphereGeometry(0.055, 10, 8).scale(0.8, 1.25, 0.38).translate(0, -0.08, 0);
  const thumb = new THREE.CapsuleGeometry(0.016, 0.04, 2, 6).rotateZ(-0.6).translate(0.045, -0.07, 0);
  const cuff = new THREE.CylinderGeometry(0.042, 0.044, 0.05, 10).scale(1, 1, 0.5).translate(0, -0.005, 0);
  return merge([hand, thumb, cuff]);
};

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); return n; });
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const p of parts) { pos.push(...(p.getAttribute('position').array as Float32Array)); nor.push(...(p.getAttribute('normal').array as Float32Array)); uv.push(...(p.getAttribute('uv').array as Float32Array)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export const KINDS: Record<string, KindDef> = {
  'fold-kullu': { mat: 'kullu', geo: folded }, 'fold-sozni': { mat: 'sozni', geo: folded }, 'fold-wool': { mat: 'wool', geo: folded }, 'fold-blanket': { mat: 'blanket', geo: folded },
  'hang-kullu': { mat: 'kullu', geo: () => hangingCloth(0.46, 0.95, 0.62, 1) }, 'hang-sozni': { mat: 'sozni', geo: () => hangingCloth(0.48, 1.0, 0.55, 2) },
  'hang-wool': { mat: 'wool', geo: () => hangingCloth(0.44, 0.9, 0.6, 3) }, 'hang-blanket': { mat: 'blanket', geo: () => hangingCloth(0.5, 0.85, 0.5, 4) },
  cap: { mat: 'brass', geo: () => new THREE.CylinderGeometry(0.012, 0.016, 0.022, 8) },
  tinlid: { mat: 'brass', geo: () => new THREE.CylinderGeometry(0.057, 0.057, 0.018, 16).translate(0, 0.009, 0) },
  jar: { mat: 'glass', geo: () => new THREE.CylinderGeometry(0.026, 0.028, 0.06, 10).translate(0, 0.03, 0) },
  saffron: { mat: 'saffron', geo: () => new THREE.CylinderGeometry(0.021, 0.023, 0.03, 8).translate(0, 0.015, 0) },
  gift: { mat: 'giftCloth', geo: () => { setBevel(0.01); const g = block(-0.11, 0.11, 0, 0.12, -0.08, 0.08); setBevel(0); return g; } },
  topi: { mat: 'wool', geo: () => lathe([[0.0, 0.002], [0.098, 0.0], [0.103, 0.05], [0.1, 0.095], [0.06, 0.104], [0.0, 0.106]], 0, 0, 0, 16) },
  topiband: { mat: 'kullu', geo: () => new THREE.CylinderGeometry(0.106, 0.104, 0.046, 20, 1, true).translate(0, 0.025, 0) },
  sock: { mat: 'wool', geo: sock },
  mitten: { mat: 'wool', geo: mitten },
  muffler: { mat: 'blanket', geo: () => new THREE.CylinderGeometry(0.05, 0.05, 0.24, 12).rotateZ(Math.PI / 2) },
  cup: { mat: 'ceramic', geo: () => lathe([[0.0, 0], [0.025, 0], [0.034, 0.03], [0.038, 0.055], [0.035, 0.056], [0.03, 0.03], [0.0, 0.008]], 0, 0, 0, 12) },
  wbox: { mat: 'carved', geo: () => { setBevel(0.01); const g = block(-0.09, 0.09, 0, 0.08, -0.06, 0.06); setBevel(0); return g; } },
  wplate: { mat: 'carved', geo: () => lathe([[0.0, 0], [0.1, 0.0], [0.12, 0.018], [0.11, 0.022], [0.0, 0.01]], 0, 0, 0, 20) },
  pmplate: { mat: 'lacquer', geo: () => atlasUV(new THREE.CircleGeometry(0.13, 24), regionUV('plate:pm', 4)) },
};
for (let k = 0; k < 3; k++) {
  KINDS[`bauble-${k}`] = { mat: 'lacquer', geo: () => pmUV(new THREE.SphereGeometry(0.065, 16, 12), k) };
  KINDS[`pmbox-${k}`] = { mat: 'lacquer', geo: () => pmUV(new THREE.CylinderGeometry(0.07, 0.07, 0.085, 18).translate(0, 0.0425, 0), k) };
  KINDS[`pmbowl-${k}`] = { mat: 'lacquer', geo: () => pmUV(new THREE.LatheGeometry([[0.0, 0], [0.04, 0.0], [0.08, 0.03], [0.1, 0.07], [0.095, 0.072], [0.075, 0.035], [0.0, 0.012]].map(([a, b]) => new THREE.Vector2(a, b)), 18), k) };
}
// the hero rose: the crossed photo card until the model has loaded (Shop.tsx swaps it in)
KINDS['fl-hero'] = { mat: 'heroRose', geo: roseCard };
KINDS.bigjar = { mat: 'glass', geo: () => new THREE.CylinderGeometry(0.055, 0.058, 0.16, 14).translate(0, 0.08, 0) };
KINDS.jarfill = { mat: 'kraft', geo: () => new THREE.CylinderGeometry(0.048, 0.05, 0.15, 12).translate(0, 0.075, 0) };
// a bunch of dried herbs hung upside down: stems tied at the top, drooping and splaying, with leaf tufts along them
KINDS.herb = { mat: 'kraft', geo: () => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, spread = 0.18 + (i % 3) * 0.08, len = 0.2 + (i % 4) * 0.035;
    const stem = new THREE.CylinderGeometry(0.0025, 0.004, len, 3).translate(0, -len / 2, 0).rotateZ(spread).rotateY(a);
    parts.push(stem);
    for (let j = 1; j <= 3; j++) {
      const t = (j / 3.4) * len, dir = new THREE.Vector3(Math.sin(spread) * Math.cos(a), -Math.cos(spread), -Math.sin(spread) * Math.sin(a));
      parts.push(new THREE.SphereGeometry(0.012 + j * 0.003, 5, 3).scale(1, 1.6, 0.6).translate(dir.x * t, dir.y * t, dir.z * t));
    }
  }
  parts.push(new THREE.CylinderGeometry(0.012, 0.012, 0.025, 6).translate(0, -0.01, 0));
  return merge(parts);
} };
for (const t of ['kahwa', 'saffron', 'tea']) KINDS[`tin-${t}`] = { mat: 'label', geo: () => atlasUV(new THREE.CylinderGeometry(0.055, 0.055, 0.13, 18, 1, true).translate(0, 0.065, 0), regionUV(`label:${t}`, 3)) };

// the Everlasting Garden's crochet kinds; 'name~snow' = the same geometry in the snow-dusted outdoor material
for (const [k, geo] of Object.entries(FLOWER_GEOMETRY)) KINDS[k] = { mat: FLOWER_MAT[k], geo };

/** Material key of a kind (the ~snow variants use the snow-dusted crochet). */
export function kindMaterial(kind: string): string {
  const [base, variant] = kind.split('~');
  if (base === 'fl-hero') return 'heroRose';   // the CC BY 4.0 Sketchfab crochet rose (heroRose.ts)
  if (base === 'fl-rose') return variant ? 'roseCard' : 'roseFace';   // the photo rose (CC0): crossed cards far, camera-facing close
  return variant === 'snow' ? 'crochetSnow' : KINDS[base].mat;   // '~lite': same material, lighter geometry
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const allBatches = new Set<GoodsBatch>();

/** Swap a kind's geometry when its model has loaded (the hero rose): the cache and every live batch's mesh. */
export function setKindGeometry(key: string, g: THREE.BufferGeometry): void {
  geoCache.set(key, g);
  for (const b of allBatches) b.replaceGeometry(key, g);
}
export function kindGeometry(kind: string): THREE.BufferGeometry {
  const [base, variant] = kind.split('~'), lite = !!variant && (!!FLOWER_GEOMETRY_LITE[base] || base === 'fl-hero'), key = lite ? `${base}~lite` : base;
  let g = geoCache.get(key);
  if (!g) {
    const def = KINDS[base];
    if (!def) throw new Error(`unknown goods kind ${kind}`);
    g = lite ? (FLOWER_GEOMETRY_LITE[base] ?? def.geo)() : def.geo();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'uv1', 'color'].includes(a)) g.deleteAttribute(a);
    g.computeBoundingSphere();
    geoCache.set(key, g);
  }
  return g;
}

export function instTriangles(list: Inst[]): number {
  let n = 0;
  for (const i of list) {
    if (i.kind.startsWith('glb:')) continue;
    if (i.kind.startsWith('fl-hero')) { n += i.kind.includes('~') ? HERO_TRIS.jewel : HERO_TRIS.hero; continue; }
    const g = kindGeometry(i.kind); n += (g.index ? g.index.count : g.getAttribute('position').count) / 3; }
  return n;
}

const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), white = new THREE.Color('#ffffff');

/** Local instance matrix. */
export function instMatrix(i: Inst, out = new THREE.Matrix4()): THREE.Matrix4 {
  const s = i.s ?? 1;
  return out.compose(v.set(...i.p), q.setFromEuler(e.set(...(i.r ?? [0, 0, 0]))), typeof s === 'number' ? sc.setScalar(s) : sc.set(...s));
}

interface Entry { kind: string; matrix: THREE.Matrix4; color: THREE.Color }
/** Kinds dropped at mid distance. */
export const MID_HIDE = new Set(['fl-leaf', 'fl-leaf~snow', 'fl-sprig', 'fl-sprig~snow', 'fl-bud', 'fl-bud~snow', 'fl-leaf~lite', 'jcard', 'cap', 'tinlid', 'saffron']);

export class GoodsBatch {
  readonly root = new THREE.Group();
  private shops = new Map<string, { entries: Entry[]; visible: boolean; mid: boolean }>();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private dirty = new Set<string>();
  users = 0;
  private materials: Record<string, THREE.Material>;
  constructor(materials: Record<string, THREE.Material>) { this.materials = materials; this.root.name = 'shops-goods'; allBatches.add(this); }

  replaceGeometry(key: string, g: THREE.BufferGeometry): void {
    for (const [kind, mesh] of this.meshes) { const [b, v] = kind.split('~'); if ((v ? `${b}~lite` : b) === key) { mesh.geometry = g; mesh.computeBoundingSphere(); } }
  }

  /** Registers (or replaces) a shop's goods; `world` = the shop root's world matrix. */
  /** Mid distance: small detail kinds (leaves, sprigs, tags, caps) are dropped (the garlands' medium level of detail). */
  setDetail(key: string, mid: boolean): void {
    const s = this.shops.get(key);
    if (!s || s.mid === mid) return;
    s.mid = mid;
    s.entries.forEach((en) => { if (MID_HIDE.has(en.kind)) this.dirty.add(en.kind); });
  }

  set(key: string, list: Inst[], world: THREE.Matrix4, tint?: string): void {
    const glow = tint ? new THREE.Color(tint) : null;
    const old = this.shops.get(key);
    old?.entries.forEach((en) => this.dirty.add(en.kind));
    const entries = list.filter((i) => !i.kind.startsWith('glb:')).map((i) => ({ kind: i.kind, matrix: instMatrix(i).premultiply(world), color: (i.c ? new THREE.Color(i.c) : white.clone()).multiply(glow ?? white) }));
    entries.forEach((en) => this.dirty.add(en.kind));
    this.shops.set(key, { entries, visible: old?.visible ?? true, mid: old?.mid ?? false });
  }

  setVisible(key: string, visible: boolean): void {
    const s = this.shops.get(key);
    if (!s || s.visible === visible) return;
    s.visible = visible;
    s.entries.forEach((en) => this.dirty.add(en.kind));
  }

  remove(key: string): void {
    this.shops.get(key)?.entries.forEach((en) => this.dirty.add(en.kind));
    this.shops.delete(key);
  }

  /** Rebuilds the instance buffers of the kinds that changed (cheap when nothing did). */
  flush(): void {
    if (!this.dirty.size) return;
    for (const kind of this.dirty) {
      const list: Entry[] = [];
      for (const s of this.shops.values()) if (s.visible && !(s.mid && MID_HIDE.has(kind))) for (const en of s.entries) if (en.kind === kind) list.push(en);
      let mesh = this.meshes.get(kind);
      if (!mesh || mesh.instanceMatrix.count < list.length) {
        if (mesh) { this.root.remove(mesh); mesh.dispose(); }
        mesh = new THREE.InstancedMesh(kindGeometry(kind), this.materials[kindMaterial(kind)], Math.max(16, Math.ceil(list.length * 1.5)));
        mesh.name = `goods:${kind}`;
        this.meshes.set(kind, mesh);
        this.root.add(mesh);
      }
      list.forEach((en, i) => { mesh!.setMatrixAt(i, en.matrix); mesh!.setColorAt(i, en.color); });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.visible = list.length > 0;
    }
    this.dirty.clear();
  }

  stats() { let calls = 0, instances = 0; for (const m of this.meshes.values()) if (m.visible) { calls++; instances += m.count; } return { kinds: this.meshes.size, calls, instances }; }

  dispose(): void { for (const m of this.meshes.values()) m.dispose(); this.meshes.clear(); this.shops.clear(); allBatches.delete(this); }
}

const batches = new WeakMap<THREE.Scene, GoodsBatch>();
/** The scene's goods batch (created on first use, added to the scene). */
export function goodsBatchFor(scene: THREE.Scene, materials: Record<string, THREE.Material>): GoodsBatch {
  let b = batches.get(scene);
  if (!b) { b = new GoodsBatch(materials); batches.set(scene, b); scene.add(b.root); }
  return b;
}
export function releaseGoodsBatch(scene: THREE.Scene): void {
  const b = batches.get(scene);
  if (b && --b.users <= 0) { scene.remove(b.root); b.dispose(); batches.delete(scene); }
}
export function peekGoodsBatch(scene: THREE.Scene): GoodsBatch | undefined { return batches.get(scene); }
