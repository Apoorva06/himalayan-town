/**
 * Natural ground under the square's two trees (user, 7 Dec 2026: no artificial circular platforms or kerbs). One irregular
 * patch per tree drawn with the town-wide natural snow and footpath material (src/world/terrain/naturalGround.ts, its
 * presets in config/groundPresets.json; used as is, not forked): the square's flagstones near the patch's ragged edge are
 * eaten stone by stone by snow towards the trunk; under the crown the snow thins (needles, earth and moss show), drifts
 * pile on the shaded side of the trunk and the set stones, and a trodden ring marks where visitors stand. The masks the
 * material needs are made here from the tree's own numbers (small data textures), the way the terrain makes its own.
 * Plus local stones set irregularly into the ground and soft, irregular snow drifts (no rings, no walls).
 */
import * as THREE from 'three';
import { townMap } from '../town/houseAssets';
import { createTownMaterial } from '../../materials';
import { rng, type Vec3 } from '../../ritual/logic';
import { NATURAL_GROUND_GLSL, naturalGroundUniforms, withSnowLight } from '../terrain/naturalGround';

export interface PatchSpec {
  /** outer radius of the patch (its edge is ragged, +/- 18 %) */
  radius: number;
  /** under-crown radius: thin snow, needles and earth */
  crown: number;
  /** where visitors stand round the tree: packed snow */
  ring: [number, number];
  /** flagstones of the square show from here outwards (fading in to the edge) */
  paveFrom: number;
  /** direction of the shade (drifts pile on this side), radians in the xz plane */
  shade: number;
  seed: number;
}

const MASK = 96;

/** The ground and class masks for one patch (pure numbers; tested). Ground: r usage, g drift, b canopy, a exposed. */
export function patchMasks(s: PatchSpec): { ground: Uint8Array; classes: Uint8Array } {
  const r = rng(s.seed);
  const ground = new Uint8Array(MASK * MASK * 4), classes = new Uint8Array(MASK * MASK * 4);
  const bumps = Array.from({ length: 9 }, () => ({ a: r() * Math.PI * 2, d: 0.6 + r() * (s.radius * 0.6), w: 0.5 + r() * 0.9, k: 0.4 + r() * 0.6 }));
  for (let j = 0; j < MASK; j++) for (let i = 0; i < MASK; i++) {
    const x = ((i + 0.5) / MASK - 0.5) * 2 * s.radius, z = ((j + 0.5) / MASK - 0.5) * 2 * s.radius;
    const d = Math.hypot(x, z), a = Math.atan2(z, x);
    const ringMid = (s.ring[0] + s.ring[1]) / 2, ringW = (s.ring[1] - s.ring[0]) / 2;
    const usage = 0.6 * Math.max(0, 1 - Math.abs(d - ringMid) / Math.max(0.3, ringW)) * (0.75 + 0.25 * Math.sin(a * 5 + s.seed));
    const shaded = 0.5 + 0.5 * Math.cos(a - s.shade);
    let drift = Math.max(0, 1 - Math.abs(d - 0.9) / 0.9) * shaded; // banked against the trunk's shaded side
    for (const b of bumps) drift += b.k * Math.max(0, 1 - Math.hypot(x - Math.cos(b.a) * b.d, z - Math.sin(b.a) * b.d) / b.w) * shaded;
    // under the crown the snow is thinner (needles and earth show in patches near the trunk), never a bare dark disc
    const canopy = 0.55 * Math.max(0, Math.min(1, (s.crown * 0.75 - d) / (s.crown * 0.5))) * (0.7 + 0.3 * Math.sin(a * 4 + s.seed));
    const exposed = canopy * 0.4 + 0.04 * Math.max(0, Math.sin(x * 1.7) * Math.cos(z * 1.3)); // (was 0.12: regular brown soil stains in the square)
    ground.set([usage, Math.min(1, drift), canopy, Math.min(1, exposed)].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)), (j * MASK + i) * 4);
  }
  return { ground, classes };
}

const VERT_HEAD = 'varying vec3 vNgWorld;\n';
/** One patch mesh: a ragged disc slightly above the square, its edge dithered away so it blends into the flagstones. */
export function createGroundPatch(s: PatchSpec): { mesh: THREE.Mesh; dispose(): void } {
  const { ground, classes } = patchMasks(s);
  const tex = (data: Uint8Array) => { const t = new THREE.DataTexture(data, MASK, MASK); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const gTex = tex(ground), cTex = tex(classes);
  const box = new THREE.Vector4(-s.radius, -s.radius, 2 * s.radius, 2 * s.radius); // local: the patch is centred on the trunk
  const uniforms = { ...naturalGroundUniforms(gTex, cTex, box), uSnow: { value: null as THREE.Texture | null }, uForest: { value: null as THREE.Texture | null },
    uRock: { value: null as THREE.Texture | null }, uMacro: { value: null as THREE.Texture | null }, uPatch: { value: new THREE.Vector4(s.radius, s.paveFrom, s.seed, 0) } };
  // the town's ground maps (library sets or the town's own ground textures), the same ones the town's ground uses
  const repeat = (set: string, slot: keyof typeof uniforms, role: 'color' | 'orm' = 'color') => townMap(set, role).then((t) => {
    const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; (uniforms[slot] as { value: THREE.Texture | null }).value = c;
  }).catch(() => { /* the patch stays plain until its maps exist */ });
  void Promise.all([repeat('snow', 'uSnow'), repeat('ground-forest', 'uForest'), repeat('rock-surface', 'uRock'), repeat('macro-variation', 'uMacro', 'orm') /* the macro map exists only as orm (it was asked for as colour, never loaded: bare brown stains) */, repeat('straw', 'uStraw')]);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, name: 'tree-natural-ground', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vNgWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uSnow, uForest, uRock, uMacro; uniform vec4 uPatch; varying vec3 vNgWorld; varying vec2 vLocal;\n${NATURAL_GROUND_GLSL}`)
      .replace('#include <map_fragment>', `
        vec2 lp = vLocal;
        float d = length(lp), ang = atan(lp.y, lp.x);
        float rag = 1.0 + 0.08 * sin(ang * 3.0 + uPatch.z) + 0.04 * sin(ang * 7.0 + uPatch.z * 2.0); // ragged, but always past any paved ring under it
        float edge = uPatch.x * 0.82 * rag;
        float hash = fract(sin(dot(floor(vNgWorld.xz * 3.3), vec2(127.1, 311.7))) * 43758.5453);
        if (d > edge + (hash - 0.5) * 0.9) discard; // a ragged, stone-by-stone edge into the square's flagstones
        float pave = smoothstep(uPatch.y, edge, d + (hash - 0.5) * 0.6);
        float macro = texture2D(uMacro, vNgWorld.xz / 23.0).r;
        vec3 rockTex = texture2D(uRock, vNgWorld.xz / 2.0).rgb;
        // the masks are made round the trunk; uGroundBox follows the patch's world position (onBeforeRender)
        diffuseColor.rgb = naturalGround(vNgWorld.xz, vec4(0.0, 0.0, pave, 0.0), macro, rockTex);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(ngTilt.x, 0.0, ngTilt.y, 0.0)).xyz);');
    sh.fragmentShader = withSnowLight(sh.fragmentShader, 'vNgWorld');
    sh.vertexShader = 'varying vec2 vLocal;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vLocal = position.xz;');
  };
  m.defines = { NG_LOW: '' }; // one map sample, no footprints: the patch sits in the square, where every pixel counts
  m.customProgramCacheKey = () => 'tree-natural-ground-low-v2';
  const geo = new THREE.CircleGeometry(s.radius * 1.05, 72).rotateX(-Math.PI / 2);
  geo.translate(0, 0.045, 0);
  const mesh = new THREE.Mesh(geo, m);
  mesh.receiveShadow = true;
  mesh.name = 'tree-natural-ground';
  // the masks are local to the trunk: keep the chunk's box in world space by following the mesh
  mesh.onBeforeRender = () => {
    const p = mesh.getWorldPosition(tmp);
    uniforms.uGroundBox.value.set(p.x - s.radius, p.z - s.radius, 2 * s.radius, 2 * s.radius);
  };
  return { mesh, dispose() { geo.dispose(); m.dispose(); gTex.dispose(); cTex.dispose(); } };
}
const tmp = new THREE.Vector3();

export interface SetStone { position: Vec3; size: Vec3; yaw: number; tilt: number }
/**
 * Local stones set irregularly into the ground round a trunk: a loose, uneven scatter (clusters and gaps, mostly on the
 * outer side of the crown's drip line), each sunk well into the snow, never a ring.
 */
export function setStones(count: number, inner: number, outer: number, seed: number): SetStone[] {
  const r = rng(seed), out: SetStone[] = [];
  let a = r() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    a += 0.25 + r() * 1.1 * (r() < 0.25 ? 2.2 : 1); // clusters and gaps
    const d = inner + (outer - inner) * Math.pow(r(), 0.7);
    const s = 0.28 + r() * 0.55;
    out.push({ position: [Math.cos(a) * d, -s * 0.12, Math.sin(a) * d], size: [s * (1.1 + r() * 0.6), s * (0.55 + r() * 0.3), s * (0.8 + r() * 0.5)], yaw: r() * Math.PI, tilt: (r() - 0.5) * 0.35 });
  }
  return out;
}

/** Stones as one instanced mesh of rounded, uneven boulders (the shared rock material). */
export function createStones(stones: SetStone[], seed: number): { mesh: THREE.InstancedMesh; dispose(): void } {
  const geo = new THREE.IcosahedronGeometry(0.5, 2);
  const p = geo.getAttribute('position'), r = rng(seed), v = new THREE.Vector3();
  const bumps = Array.from({ length: 6 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const k = 1 + bumps.reduce((acc, b, j) => acc + (j % 2 ? -0.08 : 0.1) * Math.max(0, n.dot(b)) ** 3, 0);
    p.setXYZ(i, v.x * k, v.y * k * (v.y < 0 ? 0.7 : 1), v.z * k); // flatter underneath, as set into the ground
  }
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, createTownMaterial('stone-wall'), stones.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  stones.forEach((s, i) => mesh.setMatrixAt(i, m.compose(pos.set(...s.position), q.setFromEuler(e.set(s.tilt, s.yaw, s.tilt * 0.5)), sc.set(...s.size))));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'tree-set-stones';
  return { mesh, dispose() { geo.dispose(); } };
}

/**
 * Soft, irregular snow drifts banked against the trunk's shaded side and the set stones (a few lumpy mounds, one mesh):
 * the same soft-bank idea as the venues' snow banks, never a ring.
 */
export function createDrifts(trunkR: number, stones: SetStone[], shade: number, seed: number): { mesh: THREE.Mesh; dispose(): void } {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  const mound = (x: number, z: number, w: number, d: number, h: number, yaw: number) => {
    const g = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const pp = g.getAttribute('position');
    for (let i = 0; i < pp.count; i++) {
      const px = pp.getX(i), py = pp.getY(i), pz = pp.getZ(i);
      const n = 1 + 0.12 * Math.sin(px * 5 + seed) * Math.cos(pz * 4 + seed);
      const lift = Math.pow(Math.max(0, py), 1.6); // a soft, low crown that runs out flat into the ground
      pp.setXYZ(i, px * n, lift * (0.85 + 0.3 * Math.max(0, Math.sin(px * 3 + pz * 2))), pz * n);
    }
    g.scale(w, h, d).rotateY(yaw).translate(x, -h * 0.25, z);
    g.computeVertexNormals();
    parts.push(g);
  };
  // against the trunk, on the shaded side: three overlapping mounds of different sizes
  for (let k = 0; k < 3; k++) {
    const a = shade + (k - 1) * 0.6 + (r() - 0.5) * 0.3, d = trunkR + 0.25 + r() * 0.3;
    mound(Math.cos(a) * d, Math.sin(a) * d, 0.8 + r() * 0.5, 0.55 + r() * 0.3, 0.26 + r() * 0.16, a + Math.PI / 2);
  }
  // against some stones, on their shaded side
  for (const s of stones) {
    if (r() < 0.45) continue;
    const off = s.size[0] * 0.55;
    mound(s.position[0] + Math.cos(shade) * off, s.position[2] + Math.sin(shade) * off, s.size[0] * (0.8 + r() * 0.4), s.size[2] * 0.7, 0.12 + r() * 0.1, shade + Math.PI / 2);
  }
  const merged = mergeAll(parts);
  // the town's snow map, a little grey so the drifts sit in the ground's snow rather than glowing on it
  const mat = new THREE.MeshStandardMaterial({ color: '#dfe4ec', roughness: 0.95, name: 'tree-drifts' });
  townMap('snow', 'color').then((t) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(0.5, 0.5); c.needsUpdate = true; mat.map = c; mat.needsUpdate = true; }).catch(() => {});
  townMap('snow', 'normal').then((t) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(0.5, 0.5); c.needsUpdate = true; mat.normalMap = c; mat.needsUpdate = true; }).catch(() => {});
  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = true;
  mesh.name = 'tree-drifts';
  return { mesh, dispose() { merged.dispose(); (mesh.material as THREE.Material).dispose(); } };
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const o = pos.length / 3;
    const gp = g.getAttribute('position');
    for (let i = 0; i < gp.count; i++) uv.push(gp.getX(i) * 0.5, gp.getZ(i) * 0.5); // planar, in metres
    pos.push(...(gp.array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    for (let i = 0; i < g.index!.count; i++) idx.push(g.index!.getX(i) + o);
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
