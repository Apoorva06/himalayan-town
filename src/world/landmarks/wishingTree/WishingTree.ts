/**
 * The square's wishing tree (imperative part): a mature Himalayan wild cherry (padam) from the vegetation library with
 * the whole wishing ritual on it (user decision 5 Dec 2026): cloth ribbons tied on the reachable boughs, light-flowers
 * (cherry blossoms, pink-amber glow) that drift up and bloom anywhere on the tree, the closing-ceremony wave, a stone
 * kerb and the carved "Wishing Tree · मन्नत का पेड़" board. The wishes are the ritual's own instanced layer
 * (src/ritual/wishes.ts: constant draw calls, no light per wish). No real point light.
 *
 * Plug-in points: `shape` (the ritual's TreeShape on the real cherry), `anchors()` (wishing_tree.arrival,
 * wishing_tree.tie_ring, wishes_board in world space), `tieHere()` (the ritual's "tie here" step for a visitor who arrived
 * with a ribbon; also triggered by the bus event 'ritual.tieHere'), events wish.tie / wish.bloom / closing.glow.
 */
import * as THREE from 'three';
import { createTownMaterial } from '../../../materials';
import { cleanWish, DRIFT_SECONDS, nearestFreeRibbon, placeRibbons, placeWishes, type Vec3, type WishSlot } from '../../../ritual/logic';
import { createWishLayer, MAX_WISHES, type WishLayer, wishUniforms } from '../../../ritual/wishes';
import type { VegLibrary } from '../../vegetation/library/loader';
import type { Lod } from '../../vegetation/library/lod';
import { loadSignTexture } from '../carvedSign';
import { refineCherry } from '../heroFoliage';
import { createDrifts, createGroundPatch, createStones, setStones, type SetStone } from '../treeGround';
import { createVegMaterial } from '../../vegetation/library/material';
import { treeBus } from '../treeEvents';
import { CHERRY_TOP, crowdGlow, namedAnchors, WISH, wishingLod, wishingShape, type NamedAnchor } from './layout';

export type WishElement = 'tree' | 'ribbons' | 'flowers' | 'board' | 'base';

export class WishingTree {
  readonly group = new THREE.Group();
  readonly shape = wishingShape();
  lod: 0 | 1 | 2 = 0;
  readonly elements: Record<WishElement, THREE.Object3D[]> = { tree: [], ribbons: [], flowers: [], board: [], base: [] };
  private lods: [THREE.Group, THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  private wishes: WishLayer = createWishLayer();
  private flowers: WishSlot[] = [];
  private ribbons: WishSlot[] = [];
  private births: number[] = [];
  private count = 0;
  private clock = 0;
  private hidden = new Set<WishElement>();
  private disposables: { dispose(): void }[] = [];
  private offBus: () => void;
  private blossom: THREE.MeshStandardMaterial;
  /** the set stones round the trunk (local metres): colliders for the town */
  stones: SetStone[] = [];

  private lib: VegLibrary;

  constructor(lib: VegLibrary) {
    this.lib = lib;
    const item = lib.items.get(WISH.item);
    if (!item) throw new Error(`vegetation item ${WISH.item} not loaded`);
    const scaled = new THREE.Group();
    scaled.scale.setScalar(WISH.scale);
    // the hero cherry's own blossom variety and thinner twigs (geometry refined once; the library's cherry is untouched)
    this.blossom = createVegMaterial('foliage', { map: lib.atlas, alphaTest: lib.foliage.alphaTest });
    this.blossom.vertexColors = true;
    item.lods.forEach((parts, k) => parts.forEach((p) => {
      const foliage = p.name === 'foliage';
      const geometry = foliage ? refineCherry(p.geometry, 31 + k) : p.geometry;
      if (foliage) this.disposables.push(geometry);
      const m = new THREE.Mesh(geometry, foliage ? this.blossom : p.material);
      m.castShadow = k === 0 && !foliage; m.receiveShadow = true; m.name = `wishcherry_lod${k}_${p.name}`;
      this.lods[k].add(m);
    }));
    if (item.billboard) this.lods[2].add(new THREE.Mesh(item.billboard.geometry, item.billboard.material));
    scaled.add(...this.lods);
    this.group.add(scaled);
    this.elements.tree.push(...this.lods);
    // the wish layer: ribbons [0], flowers [1], halos [2], sparks [3] (createWishLayer's order)
    const [ribbons, flowers, halos, sparks] = this.wishes.group.children;
    this.elements.ribbons.push(ribbons);
    this.elements.flowers.push(flowers, halos, sparks);
    this.group.add(this.wishes.group);
    this.buildBase();
    this.offBus = treeBus.on('ritual.tieHere', ({ visitor, text }) => { this.tieHere(visitor, text ?? ''); });
    this.setLod(0);
  }

  private buildBase() {
    // natural ground (user, 7 Dec 2026: no kerb or platform): the shared natural snow and path material round the trunk,
    // local stones set irregularly among the exposed roots, soft drifts on the shaded side
    const G = WISH.ground;
    const patch = createGroundPatch({ radius: G.patchRadius, crown: G.crown, ring: G.ring as [number, number], paveFrom: G.paveFrom, shade: G.shade, seed: 11 });
    this.stones = setStones(G.stones, G.stoneRing[0], G.stoneRing[1], 9);
    const rocks = createStones(this.stones, 9);
    const drifts = createDrifts(0.42, this.stones, G.shade, 13);
    const ring = rocks.mesh;
    // the carved board on two posts with a little snow roof (timber: one mesh; face: the baked sign)
    const [sx, , sz] = WISH.sign.position as Vec3, [bw, bh] = WISH.sign.size, y0 = 0.7, postH = y0 + bh;
    const parts = [
      ...[-bw / 2 - 0.04, bw / 2 + 0.04].map((dx) => new THREE.BoxGeometry(0.08, postH, 0.08).translate(sx + dx, postH / 2, sz)),
      new THREE.BoxGeometry(bw + 0.08, bh + 0.08, 0.05).translate(sx, y0 + bh / 2, sz - 0.03),
      new THREE.BoxGeometry(bw + 0.3, 0.05, 0.16).translate(sx, postH + 0.03, sz - 0.02),
    ];
    const wood = new THREE.Mesh(mergeIndexed(parts), createTownMaterial('deodar-aged'));
    wood.castShadow = true; wood.name = 'wishing-board-timber';
    const snow = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.26, 0.035, 0.14).translate(sx, postH + 0.07, sz - 0.02),
      new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.85 }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }));
    face.position.set(sx, y0 + bh / 2, sz - 0.002);
    face.name = 'wishing-board';
    void loadSignTexture(WISH.sign.texture, WISH.sign.lines).then((t) => {
      (face.material as THREE.MeshStandardMaterial).map = t; (face.material as THREE.Material).needsUpdate = true; this.disposables.push(t);
    });
    const board = new THREE.Group(); board.add(wood, snow, face);
    board.rotation.y = WISH.sign.facing;
    this.group.add(patch.mesh, ring, drifts.mesh, board);
    this.elements.base.push(patch.mesh, ring, drifts.mesh);
    this.disposables.push(patch, rocks, drifts);
    this.elements.board.push(board);
    this.disposables.push(wood.geometry, snow.geometry, snow.material as THREE.Material, face.geometry, face.material as THREE.Material);
  }

  /** Named anchors in world space (quick travel and the town's ritual flow). */
  anchors(): NamedAnchor[] {
    this.group.updateWorldMatrix(true, false);
    const p = this.group.getWorldPosition(new THREE.Vector3());
    const yaw = new THREE.Euler().setFromQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
    return namedAnchors([p.x, p.y, p.z], yaw);
  }

  /** Show `count` wishes already on the tree (fully bloomed). Visitors' own new wishes are added by tieHere(). */
  setWishes(count: number) {
    this.count = Math.min(count, MAX_WISHES - 1);
    this.flowers = placeWishes(this.count, this.shape, { spacing: WISH.flowerSpacing }).slots;
    wishUniforms.uCrowd.value = crowdGlow(this.count);
    this.ribbons = placeRibbons(this.count, this.shape).slots;
    this.births = new Array(this.count).fill(-1000);
    this.wishes.set(this.flowers, this.ribbons, this.births);
  }

  /**
   * The ritual's "tie here" step: the visitor (world position) ties a ribbon at the nearest free reachable bough; the
   * light-flower drifts up to a free spot anywhere on the tree and blooms. Emits wish.tie now and wish.bloom when the
   * flower opens. Returns the ribbon and flower positions in world space.
   */
  tieHere(visitor: Vec3, text = ''): { ribbon: Vec3; flower: Vec3; text: string } {
    const local = this.group.worldToLocal(new THREE.Vector3(...visitor));
    const ribbon = nearestFreeRibbon([local.x, local.y, local.z], this.ribbons, this.shape);
    const flower = placeWishes(this.flowers.length + 1, this.shape, { spacing: WISH.flowerSpacing }).slots.at(-1)!;
    wishUniforms.uCrowd.value = crowdGlow(this.flowers.length + 1);
    const at = this.clock + 0.1, index = this.flowers.length;
    this.ribbons.push(ribbon); this.flowers.push(flower); this.births.push(at);
    this.wishes.set(this.flowers, this.ribbons, this.births);
    const w = (p: Vec3): Vec3 => this.group.localToWorld(new THREE.Vector3(...p)).toArray() as Vec3;
    const out = { ribbon: w(ribbon.position), flower: w(flower.position), text: cleanWish(text) };
    treeBus.emit('wish.tie', { index, position: out.ribbon, at });
    window.setTimeout(() => treeBus.emit('wish.bloom', { index, position: out.flower, at: at + DRIFT_SECONDS }), DRIFT_SECONDS * 1000);
    return out;
  }

  setHidden(hidden: WishElement[]) {
    this.hidden = new Set(hidden);
    for (const [el, objs] of Object.entries(this.elements) as [WishElement, THREE.Object3D[]][]) {
      if (el !== 'tree') for (const o of objs) o.visible = !this.hidden.has(el);
    }
    this.setLod(this.lod, true);
  }

  setLod(lod: 0 | 1 | 2, force = false) {
    if (lod === this.lod && !force) return;
    this.lod = lod;
    this.lods.forEach((g, k) => { g.visible = k === lod && !this.hidden.has('tree'); });
  }

  update(camera: THREE.Camera, gl: THREE.WebGLRenderer, time: number, ceremonyStart: number | null) {
    this.clock = time;
    const d = camera.position.distanceTo(this.group.getWorldPosition(tmp).setY(tmp.y + CHERRY_TOP * 0.4));
    const next = wishingLod(d, this.lod as Lod);
    if (next === 2) this.lib.ensureBaked(gl, WISH.item);
    this.setLod(next);
    wishUniforms.uTime.value = time;
    wishUniforms.uTreeH.value = CHERRY_TOP;
    wishUniforms.uCeremony.value = ceremonyStart ?? -1;
  }

  dispose() {
    this.offBus();
    this.wishes.dispose();
    this.blossom.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
const tmp = new THREE.Vector3();

function mergeIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const o = pos.length / 3;
    pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); uv.push(...g.getAttribute('uv').array);
    for (let i = 0; i < g.index!.count; i++) idx.push(g.index!.getX(i) + o);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
