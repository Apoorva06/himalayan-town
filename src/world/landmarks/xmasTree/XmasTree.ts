/**
 * The town's Christmas tree (imperative part): the vegetation library's hero silver fir (xmasfir_hero) with its
 * hand-made ornaments, fairy lights, pierced brass topper, dry-stone and timber surround, gifts, ground lanterns and a
 * small carved "Christmas Tree" board. Decorative only: the wishing ritual lives on the separate WishingTree (user
 * decision 5 Dec 2026); in the closing ceremony (closing.glow) the fairy lights brighten in a gentle rising wave. A handful of draw calls and no real light; the town may add the one optional
 * pool light described in xmasTree.json (lightSource).
 *
 * Levels of detail: 0 close (full fir, ornaments, base, sign), 1 medium (lighter fir, same dressing), 2 far (one baked
 * impostor of the dressed tree). The glow layer (fairy lights, topper, lanterns) stays live at every level.
 */
import * as THREE from 'three';
import { createTownMaterial } from '../../../materials';
import type { Vec3 } from '../../../ritual/logic';
import type { VegLibrary } from '../../vegetation/library/loader';
import { createVegMaterial, setLanterns, vegUniforms } from '../../vegetation/library/material';
import type { Lod } from '../../vegetation/library/lod';
import { createCraftAtlas, type CellName, type CraftAtlas } from './craftAtlas';
import * as P from './craftPieces';
import {
  baseGifts, baseLanterns, baseStones, crownCentreAt, fairyLights, HERO, placeOrnaments, treeLod, XMAS, type Density, type Ornament,
} from './layout';
import { createGlowPoints, type GlowPoints, lightUniforms } from './lights';
import { loadSignTexture } from '../carvedSign';

export type Element = 'tree' | 'ornaments' | 'lights' | 'topper' | 'base' | 'sign';
export interface XmasTreeOptions { density?: Density; tier?: 'high' | 'low'; lodScale?: number }
export const TOPPER_Y = HERO.height + 0.35;
/** The topper sits on the leader, which leans a little off the base axis on an old fir. */
const [TX, TZ] = crownCentreAt(HERO.height - 0.6);
export const TOPPER_AT: Vec3 = [TX, TOPPER_Y, TZ];

/** One shared material for every craft piece: atlas colour, roughness (G) and metalness (B); lantern panes and the
 * topper's core glow; a faint warm bounce from the fairy lights on everything else. */
export const craftUniforms = { uPaneGlow: { value: 2.2 }, uWarm: { value: 0.12 } };
function craftMaterial(atlas: CraftAtlas): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: atlas.map, roughnessMap: atlas.orm, metalnessMap: atlas.orm, roughness: 1, metalness: 1,
    side: THREE.DoubleSide, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPaneGlow = craftUniforms.uPaneGlow;
    s.uniforms.uWarm = craftUniforms.uWarm;
    s.fragmentShader = 'uniform float uPaneGlow, uWarm;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec2 cellId = floor(vMapUv * 4.0);
      float pane = step(abs(cellId.x - 3.0), 0.1) * step(abs(cellId.y - 2.0), 0.1);
      totalEmissiveRadiance += pane * diffuseColor.rgb * uPaneGlow + diffuseColor.rgb * vec3(1.0, 0.7, 0.4) * uWarm * (1.0 - pane);`);
  };
  m.customProgramCacheKey = () => 'xmas-craft';
  m.name = 'xmas-craft';
  return m;
}

const ORNAMENT_CELLS: Record<string, CellName[]> = {
  bauble: ['baubleRed', 'baubleGreen', 'baubleGold'], bundle: ['kraft', 'cloth', 'clothIndigo'],
};
/** Muted instance tints per kind and variant (white = the atlas's own painted colour). */
const TINTS: Record<string, string[]> = {
  bauble: ['#ffffff', '#ffffff', '#f4ece0'],
  crochetFlower: ['#f6efe6', '#f2c9cf', '#e9a9b4'],
  crochetSnowflake: ['#ffffff', '#f6efe6', '#f5d9dc'],
  bell: ['#ffffff', '#f0e2c0', '#ffffff'],
  pompom: ['#b3242a', '#2f5d3a', '#d7a13a', '#efe6d6', '#c96a3a', '#2c3a5a'], // Kullu shawl border colours
  star: ['#ffffff', '#e8d6c0', '#ffffff'],
  bundle: ['#ffffff', '#ffffff', '#ffffff'],
};

export class XmasTree {
  readonly group = new THREE.Group();
  readonly elements: Record<Element, THREE.Object3D[]> = { tree: [], ornaments: [], lights: [], topper: [], base: [], sign: [] };
  lod: 0 | 1 | 2 = 0;
  private lodGroups: [THREE.Group, THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  private dressing = new THREE.Group(); // ornaments, topper, base, sign: close and medium only (baked into the impostor)
  private atlas = createCraftAtlas();
  private craft: THREE.MeshStandardMaterial;
  private foliage: THREE.MeshStandardMaterial;
  private batch: THREE.BatchedMesh | null = null;
  private glow: GlowPoints;
  private impostor: { mesh: THREE.Mesh; target: THREE.WebGLRenderTarget } | null = null;
  private disposables: { dispose(): void }[] = [];
  private density: Density;
  private lodScale: number;
  private hidden = new Set<Element>();
  private elementTo = new Map<THREE.Object3D, Element>();

  constructor(lib: VegLibrary, options: XmasTreeOptions = {}) {
    this.density = options.density ?? 'normal';
    this.lodScale = options.lodScale ?? 1;
    this.craft = craftMaterial(this.atlas);
    const item = lib.items.get(XMAS.item);
    if (!item) throw new Error(`vegetation item ${XMAS.item} not loaded`);
    // the hero fir's own needle material: the shared atlas, lifted to a rich deep green that reads at twilight and night
    // (the shared library's silver fir is untouched)
    this.foliage = createVegMaterial('foliage', { map: lib.atlas, alphaTest: lib.foliage.alphaTest });
    this.foliage.color.setRGB(...(XMAS.foliageLift as [number, number, number]));
    item.lods.forEach((parts, k) => parts.forEach((p) => {
      const mesh = new THREE.Mesh(p.geometry, p.name === 'foliage' ? this.foliage : p.material);
      mesh.castShadow = k === 0; mesh.receiveShadow = true; mesh.name = `xmasfir_lod${k}_${p.name}`;
      this.lodGroups[k].add(mesh);
    }));
    this.mark('tree', this.lodGroups[0], this.lodGroups[1], this.lodGroups[2]);
    this.group.add(...this.lodGroups, this.dressing);

    this.buildBatch();
    this.buildBase();
    const bulbs = fairyLights(options.tier === 'low' ? XMAS.lights.low : XMAS.lights.high);
    this.glow = createGlowPoints(bulbs, TOPPER_AT, baseLanterns(), XMAS.lights.colour, XMAS.lights.warmWhite, XMAS.lights.bulbSize);
    this.group.add(this.glow.points);
    this.mark('lights', this.glow.points);
    lightUniforms.uTreeH.value = HERO.height;
    this.setLod(0);
  }

  private mark(el: Element, ...objs: THREE.Object3D[]) {
    for (const o of objs) { this.elements[el].push(o); this.elementTo.set(o, el); }
  }

  /** Ornaments + topper + gifts + lanterns in one BatchedMesh (rebuilt when the density changes). */
  private buildBatch() {
    if (this.batch) { this.dressing.remove(this.batch); this.batch.dispose(); }
    const ornaments = placeOrnaments(XMAS.ornaments.density[this.density]);
    const gifts = baseGifts(), lanterns = baseLanterns();
    const geos = new Map<string, THREE.BufferGeometry>();
    const geo = (key: string, make: () => THREE.BufferGeometry) => { if (!geos.has(key)) geos.set(key, make()); return key; };
    const keyFor = (o: Ornament): string => {
      switch (o.kind) {
        case 'bauble': { const c = ORNAMENT_CELLS.bauble[o.variant % 3]; return geo(`bauble-${c}`, () => P.bauble(c)); }
        case 'bundle': { const c = ORNAMENT_CELLS.bundle[o.variant % 3]; return geo(`bundle-${c}`, () => P.bundle(c)); }
        case 'crochetFlower': return geo('flower', P.crochetFlower);
        case 'crochetSnowflake': return geo('snowflake', P.crochetSnowflake);
        case 'bell': return geo('bell', P.bell);
        case 'pompom': return geo(`pompom-${o.variant % 2}`, () => P.pompom(o.variant % 2 + 1));
        case 'star': return geo('star', P.woodStar);
      }
    };
    const keys = ornaments.map(keyFor);
    const giftKeys = gifts.map((g) => geo(`gift-${g.wrap}-${g.variant % 2}`, () => P.gift(g.wrap === 'kraft' ? (g.variant % 2 ? 'kraftDark' : 'kraft') : (g.variant % 2 ? 'clothIndigo' : 'cloth'))));
    geo('lantern', P.lantern); geo('topper', P.topperStar);
    let verts = 0, idx = 0;
    for (const g of geos.values()) { verts += g.getAttribute('position').count; idx += g.index!.count; }
    const instances = ornaments.length + gifts.length + lanterns.length + 1;
    const batch = new THREE.BatchedMesh(instances, verts, idx, this.craft);
    batch.name = 'xmas-craft-batch';
    const ids = new Map<string, number>();
    for (const [k, g] of geos) ids.set(k, batch.addGeometry(g));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
    const add = (key: string, pos: Vec3, rot: [number, number, number], scale: Vec3, tint: string) => {
      const id = batch.addInstance(ids.get(key)!);
      batch.setMatrixAt(id, m.compose(v.set(...pos), q.setFromEuler(e.set(...rot)), s.set(...scale)));
      batch.setColorAt(id, c.set(tint));
      return id;
    };
    this.ornamentIds = ornaments.map((o, i) => {
      const tints = TINTS[o.kind];
      return add(keys[i], o.position, [o.tilt * 0.3, o.yaw, o.tilt], [o.scale, o.scale, o.scale], tints[(o.variant + i) % tints.length]);
    });
    gifts.forEach((g, i) => add(giftKeys[i], g.position, [0, g.yaw, 0], g.size, '#ffffff'));
    lanterns.forEach((l, i) => add('lantern', l, [0, i * 0.7, 0], [1.25, 1.25, 1.25], '#ffffff'));
    add('topper', TOPPER_AT, [0, 0.25, 0], [1, 1, 1], '#ffffff');
    geos.forEach((g) => g.dispose());
    batch.castShadow = false; batch.receiveShadow = false;
    this.batch = batch;
    this.ornamentsShown = true;
    this.dressing.add(batch);
    this.elements.ornaments = [batch]; this.elements.topper = [batch];
    this.elementTo.set(batch, 'ornaments');
    this.counts = { ornaments: ornaments.length, gifts: gifts.length, lanterns: lanterns.length };
  }
  counts = { ornaments: 0, gifts: 0, lanterns: 0 };
  private ornamentIds: number[] = [];
  private ornamentsShown = true;

  /** Dry-stone ring (instanced stones), deodar cap, posts and sign frame (one mesh), snow on the cap, the sign face. */
  private buildBase() {
    const stones = baseStones();
    const stoneGeo = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1);
    { // round the stone corners a little and make each face uneven
      const p = stoneGeo.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const k = 1 - 0.12 * (Math.abs(x) > 0.49 && Math.abs(y) > 0.49 ? 1 : 0);
        p.setXYZ(i, x * k + Math.sin(y * 9 + z * 7) * 0.02, y * k, z * k + Math.sin(x * 11) * 0.03);
      }
      stoneGeo.computeVertexNormals();
    }
    const stoneMat = createTownMaterial('stone-wall');
    const ring = new THREE.InstancedMesh(stoneGeo, stoneMat, stones.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
    stones.forEach((st, i) => {
      q.setFromAxisAngle(up, st.yaw);
      ring.setMatrixAt(i, m.compose(v.set(...st.position), q, s.set(...st.size)));
      ring.setColorAt(i, new THREE.Color().setScalar(0.85 + 0.3 * st.seed));
    });
    ring.castShadow = true; ring.receiveShadow = true; ring.name = 'xmas-stone-ring';

    // deodar cap planks around the ring, the sign's posts and back frame: one mesh
    const { wallRadius: R, wallHeight: H, wallThickness: T } = XMAS.base;
    const wood: THREE.BufferGeometry[] = [];
    const planks = 22;
    for (let i = 0; i < planks; i++) {
      const a = ((i + 0.5) / planks) * Math.PI * 2, len = ((2 * Math.PI * R) / planks) * 1.02;
      wood.push(new THREE.BoxGeometry(len, 0.06, T + 0.08).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * R, H + 0.03 + (i % 3) * 0.004, Math.sin(a) * R));
    }
    const [sx, , sz] = XMAS.sign.position as Vec3, [bw, bh] = XMAS.sign.size;
    const postH = 0.62 + bh;
    for (const dx of [-bw / 2 - 0.04, bw / 2 + 0.04]) wood.push(new THREE.BoxGeometry(0.08, postH, 0.08).translate(sx + dx, postH / 2, sz));
    wood.push(new THREE.BoxGeometry(bw + 0.08, bh + 0.08, 0.05).translate(sx, 0.62 + bh / 2, sz - 0.03));
    wood.push(new THREE.BoxGeometry(bw + 0.3, 0.05, 0.16).translate(sx, postH + 0.03, sz - 0.02)); // little roof against snow
    const woodGeo = mergeAll(wood);
    const woodMesh = new THREE.Mesh(woodGeo, createTownMaterial('deodar-aged'));
    woodMesh.castShadow = true; woodMesh.receiveShadow = true; woodMesh.name = 'xmas-timber';

    // snow resting on the cap and the sign roof: a soft, lumpy band (same look as the venues' snow banks)
    const snow: THREE.BufferGeometry[] = [];
    const band = new THREE.TorusGeometry(R, (T + 0.06) / 2, 6, 96);
    band.rotateX(Math.PI / 2).scale(1, 0.18, 1).translate(0, H + 0.075, 0);
    const p = band.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x);
      p.setY(i, p.getY(i) + Math.max(0, Math.sin(a * 7) * 0.012 + Math.sin(a * 23) * 0.008));
    }
    snow.push(band);
    snow.push(new THREE.BoxGeometry(bw + 0.26, 0.035, 0.14).translate(sx, postH + 0.07, sz - 0.02));
    const snowGeo = mergeAll(snow);
    snowGeo.computeVertexNormals();
    const snowMesh = new THREE.Mesh(snowGeo, new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.85, name: 'xmas-snow' }));
    snowMesh.receiveShadow = true; snowMesh.name = 'xmas-snow';

    // the carved sign's face (baked texture)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }));
    face.position.set(sx, 0.62 + bh / 2, sz - 0.002);
    face.rotation.y = XMAS.sign.facing;
    face.name = 'xmas-sign';
    void loadSignTexture(XMAS.sign.texture, XMAS.sign.lines).then((t) => {
      const mat = face.material as THREE.MeshStandardMaterial;
      mat.map = t; mat.needsUpdate = true; this.disposables.push(t);
    });
    this.dressing.add(ring, woodMesh, snowMesh, face);
    this.mark('base', ring, snowMesh, woodMesh);
    this.mark('sign', face);
    this.disposables.push(stoneGeo, woodGeo, snowGeo, face.geometry, face.material as THREE.Material);
  }

  /** Bake the far impostor: the dressed tree from the front, plain albedo, alpha cut-out (vegetation billboard look). */
  bakeImpostor(gl: THREE.WebGLRenderer, px = 512) {
    const h = TOPPER_Y + 0.7, w = (Math.max(...HERO.tiers.map((t) => t.radius)) + 0.4) * 2;
    if (!this.impostor) {
      const geometry = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
      geometry.setAttribute('_veg', new THREE.BufferAttribute(new Uint8Array(geometry.getAttribute('position').count * 4).fill(255), 4, true));
      const target = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      const mesh = new THREE.Mesh(geometry, createVegMaterial('billboard', { map: target.texture, alphaTest: 0.4 }));
      mesh.name = 'xmas-impostor';
      this.lodGroups[2].add(mesh);
      this.impostor = { mesh, target };
    }
    const { target } = this.impostor;
    target.setSize(Math.round(px * w / h), px);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight('#ffffff', Math.PI));
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h, 0, -100, 100);
    cam.position.set(0, 0, 50); cam.updateProjectionMatrix();
    // render the real close version (no clones): borrow it into the bake scene, then put it back
    const tree = this.lodGroups[0], dressing = this.dressing, parent = this.group;
    const vis = [tree.visible, dressing.visible], shown = this.ornamentsShown;
    if (this.batch && !shown) for (const id of this.ornamentIds) this.batch.setVisibleAt(id, true);
    tree.visible = dressing.visible = true;
    scene.add(tree, dressing);
    const saved = { bake: vegUniforms.uBake.value, wind: vegUniforms.uWind.value };
    vegUniforms.uBake.value = 1; vegUniforms.uWind.value = 0;
    const prev = gl.getRenderTarget(), prevClear = gl.getClearColor(new THREE.Color()), prevAlpha = gl.getClearAlpha();
    gl.setRenderTarget(target); gl.setClearColor('#121c16', 0); gl.clear(); gl.render(scene, cam);
    gl.setRenderTarget(prev); gl.setClearColor(prevClear, prevAlpha);
    vegUniforms.uBake.value = saved.bake; vegUniforms.uWind.value = saved.wind;
    parent.add(tree, dressing);
    [tree.visible, dressing.visible] = vis;
    if (this.batch && !shown) for (const id of this.ornamentIds) this.batch.setVisibleAt(id, false);
  }

  setDensity(d: Density) { if (d !== this.density) { this.density = d; this.buildBatch(); this.applyHidden(); } }

  /** Show only some elements (the preview's review of each element). */
  setHidden(hidden: Element[]) { this.hidden = new Set(hidden); this.applyHidden(); }
  private applyHidden() {
    for (const [el, objs] of Object.entries(this.elements) as [Element, THREE.Object3D[]][]) {
      // the glow layer holds the lights: it is never hidden by LOD, only by this explicit review toggle
      for (const o of objs) if (o !== this.batch) o.visible = !this.hidden.has(el);
    }
    if (this.batch) this.batch.visible = !(this.hidden.has('ornaments') && this.hidden.has('topper'));
    this.setLod(this.lod, true);
  }

  setLod(lod: 0 | 1 | 2, force = false) {
    if (lod === this.lod && !force) return;
    this.lod = lod;
    this.lodGroups.forEach((g, k) => { g.visible = k === lod && !this.hidden.has('tree'); });
    this.dressing.visible = lod < 2;
    // medium distance: the small ornaments are sub-pixel, so only the topper, gifts and lanterns stay (same draw call)
    const show = lod === 0;
    if (this.batch && show !== this.ornamentsShown) { for (const id of this.ornamentIds) this.batch.setVisibleAt(id, show); this.ornamentsShown = show; }
  }

  /** Per frame: LOD from the camera distance, shader clocks, ceremony. */
  update(camera: THREE.Camera, gl: THREE.WebGLRenderer, time: number, ceremonyStart: number | null) {
    const world = this.group.getWorldPosition(tmp);
    const d = camera.position.distanceTo(world.setY(world.y + HERO.height * 0.4));
    const next = treeLod(d, this.lod as Lod, this.lodScale);
    if (next === 2 && !this.impostor) this.bakeImpostor(gl);
    this.setLod(next);
    lightUniforms.uTime.value = time;
    lightUniforms.uCeremony.value = ceremonyStart ?? -1;
  }

  /** Fairy-light bounce on the needles through the library's lantern uniforms (no real light). */
  applyFakeGlow(strength: number) {
    const o = this.group.getWorldPosition(tmp);
    setLanterns(XMAS.fakeGlow.points.map(([x, y, z, k]) => ({ x: o.x + x, y: o.y + y, z: o.z + z, intensity: k * strength })));
  }

  dispose() {
    this.batch?.dispose();
    this.glow.dispose();
    this.atlas.dispose();
    this.craft.dispose();
    this.foliage.dispose();
    if (this.impostor) { this.impostor.target.dispose(); this.impostor.mesh.geometry.dispose(); (this.impostor.mesh.material as THREE.Material).dispose(); }
    this.disposables.forEach((d) => d.dispose());
  }
}
const tmp = new THREE.Vector3();

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // plain concatenation (all parts are three.js primitives with position, normal, uv and an index)
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const o = pos.length / 3;
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    uv.push(...(g.getAttribute('uv').array as Float32Array));
    const ix = g.index!;
    for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + o);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

export { XMAS, HERO };
export { treeBus } from '../treeEvents';
