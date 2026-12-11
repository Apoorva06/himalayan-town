/**
 * Materials of the shared bonfire system. Everything solid is a MeshStandardMaterial with a small patch (so it takes the
 * town's lights, fog and tone mapping); the fire itself is custom shaders:
 *
 * - fireGlow: the fire's own warm light on its wood, stones, ground and blankets only, as an emissive term (a "baked warm
 *   pool" that moves with the flicker). It never touches anything else, so no building or tree outside flickers. The one
 *   real light the fire has is a data source in the town's light pool (light.ts).
 * - wood: bark (shared CC0 bark-deodar set), pale split faces (shared timber set), procedural end-grain rings, a burn
 *   gradient towards the fire end with glowing cracks.
 * - stone: triplanar rock (shared CC0 rock-surface), baked AO in vertex colours, soot on the fire side, snow on the outer
 *   tops, optional moss and wet sheen (spring).
 * - coals: charcoal with ash crust and slowly breathing cracks of red-orange light (the embers glow on their own).
 * - flames: instanced camera-facing tongues, each a noise flame that rises, bends with the wind, merges and tears off;
 *   no two moments alike (3D noise in time, slow per-tongue life).
 * - sparks / drifting embers: instanced streaks on a GPU timeline (no per-frame CPU), each cycle re-randomised.
 * - smoke: instanced soft wisps (noise, not discs), rising, bending downwind, spreading and thinning.
 */
import * as THREE from 'three';
import { NATURAL_GROUND_GLSL, naturalGroundUniforms, withSnowLight } from '../terrain/naturalGround';
import { animUniforms } from '../../anim/town';

const wrap = (t: THREE.Texture) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; };
const blank = (() => { const t = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); t.needsUpdate = true; return t; })();
const flatNormal = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();

/** Loads a shared library map; the caller passes the town's or the preview's loader. */
export type MapLoader = (set: string, role: 'color' | 'normal' | 'orm') => Promise<THREE.Texture>;

/* ---------- the fire's own glow (per fire) ---------- */

export interface FireGlow {
  uFirePos: { value: THREE.Vector3 }; uFireCol: { value: THREE.Color }; uFireGlow: { value: number }; uFireReach: { value: number };
}
export function fireGlowUniforms(pos: THREE.Vector3, colour: string, reach: number): FireGlow {
  return { uFirePos: { value: pos.clone() }, uFireCol: { value: new THREE.Color(colour) }, uFireGlow: { value: 1 }, uFireReach: { value: reach } };
}
const GLOW_VS_PARS = /* glsl */ `uniform vec3 uFirePos; varying vec3 vFireView; varying vec3 vWorld; varying vec3 vWorldN;`;
const GLOW_VS = /* glsl */ `vFireView = (viewMatrix * vec4(uFirePos, 1.0)).xyz - mvPosition.xyz;
#ifdef USE_INSTANCING
vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWorldN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);
#else
vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vWorldN = normalize(mat3(modelMatrix) * objectNormal);
#endif`;
const GLOW_FS_PARS = /* glsl */ `uniform vec3 uFirePos, uFireCol; uniform float uFireGlow, uFireReach; varying vec3 vFireView; varying vec3 vWorld; varying vec3 vWorldN;
float bfH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bfN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bfH(i), bfH(i + vec2(1, 0)), f.x), mix(bfH(i + vec2(0, 1)), bfH(i + vec2(1, 1)), f.x), f.y); }
float bfFbm(vec2 p) { return 0.5 * bfN(p) + 0.3 * bfN(p * 2.07 + 3.1) + 0.2 * bfN(p * 4.3 + 7.7); }
// the fire's warm light on this surface: falls off fast (strong within 2-3 m, gone by the reach), wraps a little round
vec3 fireLight(vec3 n, vec3 albedo) {
  float d = length(vFireView); vec3 l = vFireView / max(d, 1e-3);
  float fall = uFireGlow / (1.0 + d * d * 0.55) * (1.0 - smoothstep(uFireReach * 0.45, uFireReach, d));
  float lam = max(dot(n, l), 0.0) * 0.8 + 0.2;
  return albedo * uFireCol * fall * lam;
}`;

function addGlow(s: THREE.WebGLProgramParametersWithUniforms, glow: FireGlow) {
  Object.assign(s.uniforms, glow);
  // before <common>: each material's own code goes in after <common> and uses these helpers
  s.vertexShader = s.vertexShader.replace('#include <common>', `${GLOW_VS_PARS}\n#include <common>`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${GLOW_VS}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `${GLOW_FS_PARS}\n#include <common>`);
}

/* ---------- wood ---------- */

export interface WoodUniforms { uEmber: { value: number }; uTime: { value: number } }
export function woodMaterial(load: MapLoader, glow: FireGlow, opts: { ember?: number; cheap?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0, map: blank, normalMap: flatNormal });
  if (opts.cheap) m.defines = { BF_CHEAP: '' };
  m.normalScale.setScalar(0.9);
  const u = { uWood: { value: blank as THREE.Texture }, uEmber: { value: opts.ember ?? 1 }, uTime: animUniforms.uTime };
  load('bark-deodar', 'color').then((t) => { m.map = wrap(t); m.needsUpdate = true; }).catch(() => {});
  load('bark-deodar', 'normal').then((t) => { m.normalMap = wrap(t); m.needsUpdate = true; }).catch(() => {});
  load('timber-weathered', 'color').then((t) => { u.uWood.value = wrap(t); }).catch(() => {});
  m.onBeforeCompile = (s) => {
    addGlow(s, glow);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; attribute float aChar; attribute vec2 aRing; varying float vPart; varying float vChar; varying vec2 vRing; varying vec2 vWUv;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPart = aPart; vChar = aChar; vRing = aRing; vWUv = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uWood; uniform float uEmber, uTime; varying float vPart; varying float vChar; varying vec2 vRing; varying vec2 vWUv;
float charAmt() { return clamp(vChar * 1.15 + (bfFbm(vWUv * 3.0 + vRing.y) - 0.5) * 0.45, 0.0, 1.0); }
// cracks of a burnt log: cells whose edges glow
float crackle(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(bfH(i + g), bfH(i + g + 9.1)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return 1.0 - smoothstep(0.0, 0.09, d2 - d1); }`)
      .replace('#include <map_fragment>', `
vec3 bark = texture2D(map, vMapUv).rgb * vec3(0.92, 0.88, 0.84);
// split and sawn faces: pale, slightly warm, grain running along the piece
vec3 wood = texture2D(uWood, vec2(vWUv.x * 0.6, vWUv.y * 0.25)).rgb;
wood = mix(vec3(0.62, 0.52, 0.4), wood * vec3(1.25, 1.12, 0.92), 0.55) * (0.88 + 0.2 * bfN(vec2(vWUv.x * 22.0, vWUv.y * 1.5)));
// end grain: growth rings round the heart, radial checks, a darker heartwood
float rr = vRing.x * 95.0 + bfN(vec2(vRing.x * 30.0, vWUv.x * 3.0)) * 2.5;
float rings = smoothstep(0.35, 0.65, abs(fract(rr) - 0.5) * 2.0);
vec3 endc = mix(vec3(0.66, 0.53, 0.38), vec3(0.52, 0.39, 0.26), rings * 0.6) * mix(0.78, 1.0, smoothstep(0.0, 0.05, vRing.x));
// sawn planks out in the weather for years: silver-grey brown, darker in the grain
vec3 plank = texture2D(uWood, vec2(vWUv.x * 0.5, vWUv.y * 0.5)).rgb * vec3(0.78, 0.74, 0.7) * (0.85 + 0.25 * bfN(vec2(vWUv.x * 30.0, vWUv.y * 2.0)));
vec3 woodCol = vPart < 0.5 ? bark : (vPart < 1.5 ? wood : (vPart < 2.5 ? endc : plank));
float ch = charAmt();
// burnt: brown scorch first, then matte black char with a faint grey sheen of ash on the very end
vec3 scorch = woodCol * vec3(0.45, 0.33, 0.25);
woodCol = mix(woodCol, scorch, smoothstep(0.05, 0.35, ch));
woodCol = mix(woodCol, vec3(0.03, 0.027, 0.025), smoothstep(0.3, 0.6, ch));
woodCol = mix(woodCol, vec3(0.32, 0.31, 0.3), smoothstep(0.85, 1.0, ch) * 0.35 * bfN(vWUv * 9.0));
diffuseColor.rgb *= woodCol;`)
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; mapN.xy *= normalScale * (vPart < 0.5 ? 1.0 : 0.2) * (1.0 - smoothstep(0.4, 0.7, charAmt()) * 0.6);
normal = normalize(tbn * mapN);
#endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.98, smoothstep(0.3, 0.6, charAmt()));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float chg = charAmt();
// glowing cracks on the burning ends, breathing slowly (never a strobe)
float breathe = 0.65 + 0.35 * bfN(vec2(uTime * 0.6 + vRing.y * 3.0, vWUv.x * 2.0));
vec2 cp = vec2(vWUv.x * 7.0, vWUv.y * 24.0); cp += vec2(bfN(cp * 0.6), bfN(cp * 0.6 + 5.0)) * 1.1; // alligator char: cracks across the grain
#ifdef BF_CHEAP
float cr = smoothstep(0.55, 0.9, bfN(cp * 1.7)) * smoothstep(0.62, 0.95, chg) * 0.6;
#else
float cr = crackle(cp) * smoothstep(0.62, 0.95, chg) * smoothstep(0.35, 0.65, bfN(vWUv * 4.0 + 2.0));
#endif
float hot = smoothstep(0.75, 1.0, chg) * (0.25 + 0.75 * bfN(vWUv * 6.0 + uTime * 0.15));
totalEmissiveRadiance += uEmber * breathe * (vec3(1.0, 0.3, 0.05) * cr * 1.3 + vec3(0.85, 0.16, 0.03) * hot * 0.7);
totalEmissiveRadiance += fireLight(normal, diffuseColor.rgb);`);
  };
  m.customProgramCacheKey = () => `bonfire-wood-v2-${opts.cheap ? 'cheap' : 'full'}`;
  m.name = 'bonfire-wood';
  return m;
}

/* ---------- stone ---------- */

export interface StoneOptions { soot?: number; snow?: number; moss?: number; wet?: { x: number; z: number; r: number } | null; ringRadius?: number; /** medium/low quality: one map sample, no relief */ cheap?: boolean }
export function stoneMaterial(load: MapLoader, glow: FireGlow, o: StoneOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0, vertexColors: true });
  if (o.cheap) m.defines = { BF_CHEAP: '' };
  const u = {
    uRock: { value: blank as THREE.Texture }, uSoot: { value: o.soot ?? 0 }, uSnowCap: { value: o.snow ?? 1 }, uMoss: { value: o.moss ?? 0 },
    uWet: { value: new THREE.Vector4(o.wet?.x ?? 0, o.wet?.z ?? 0, o.wet?.r ?? 0, o.wet ? 1 : 0) }, uRingR: { value: o.ringRadius ?? 0.8 },
  };
  load('rock-surface', 'color').then((t) => { u.uRock.value = wrap(t); }).catch(() => {});
  m.onBeforeCompile = (s) => {
    addGlow(s, glow);
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uRock; uniform float uSoot, uSnowCap, uMoss, uRingR; uniform vec4 uWet;
vec3 tri(sampler2D t, vec3 p, vec3 n, float s) {
#ifdef BF_CHEAP
  return texture2D(t, (p.xz + p.y * 0.5) / s).rgb;
#else
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  return texture2D(t, p.zy / s).rgb * w.x + texture2D(t, p.xz / s).rgb * w.y + texture2D(t, p.xy / s).rgb * w.z;
#endif
}
float wetAt() { return uWet.w * (1.0 - smoothstep(uWet.z * 0.6, uWet.z, length(vWorld.xz - uWet.xy))); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 wn = normalize(vWorldN);
// weathered local grey stone: the rock scan's grain and pits in its own light and dark (not its pale veins)
float rl = dot(tri(uRock, vWorld, wn, 0.32), vec3(0.3, 0.55, 0.15));
float grain = bfN(vWorld.xz * 23.0 + vWorld.y * 17.0);
float stoneH = clamp(rl - 0.3, -0.25, 0.25) * 2.0 + (grain - 0.5) * 0.6; // relief height (used for the bump below)
vec3 rock = vec3(0.17, 0.168, 0.165) * (0.65 + 0.7 * clamp(stoneH * 0.5 + 0.5, 0.0, 1.0));
// weathered local stone: mid grey, a little warm or cool per stone, lichen-pale on top
float big = bfFbm(vWorld.xz * 0.7 + vWorld.y);
rock *= mix(vec3(0.75, 0.75, 0.76), vec3(1.0, 0.99, 0.96), big) * mix(0.85, 1.15, bfN(vWorld.xz * 2.3 + vWorld.y * 3.0));
vec2 toF = uFirePos.xz - vWorld.xz; float fd = length(toF);
// soot: the side facing the fire, the lower part most
float facing = clamp(dot(normalize(vec3(toF.x, 0.0, toF.y)), wn) * 0.5 + 0.5, 0.0, 1.0);
// soot: the faces turned to the fire, blackest low down; uSoot above 1 reaches further round and up the stone
float soot = clamp(uSoot * smoothstep(0.45 - 0.15 * (uSoot - 1.0), 0.85, facing + (bfN(vWorld.xz * 7.0 + vWorld.y * 5.0) - 0.5) * 0.4), 0.0, 1.0) * (1.0 - smoothstep(uRingR * 1.3, uRingR * 2.2, fd));
rock = mix(rock, vec3(0.03, 0.028, 0.026), soot * 0.92);
// moss on the shaded tops and the north side (spring rocks)
float moss = uMoss * smoothstep(0.15, 0.6, wn.y * 0.6 - wn.z * 0.4 + (bfFbm(vWorld.xz * 3.0 + vWorld.y * 2.0) - 0.5) * 0.9);
rock = mix(rock, vec3(0.16, 0.22, 0.09) * (0.7 + 0.6 * bfN(vWorld.xz * 23.0)), moss);
// snow on the outer tops; melted near the flames
float melt = smoothstep(uRingR * 0.95, uRingR * 2.4, fd);
float outward = clamp(dot(normalize(vec3(-toF.x, 0.0, -toF.y)), wn) + 0.6, 0.0, 1.0);
float cap = uSnowCap * smoothstep(0.55, 0.82, wn.y + (bfFbm(vWorld.xz * 6.0) - 0.5) * 0.35) * mix(outward, 1.0, melt) * mix(0.55, 1.0, melt) * (1.0 - moss * 0.6) * (1.0 - wetAt());
rock = mix(rock, vec3(0.93, 0.95, 0.99), cap);
// weathering: pale lichen flecks, dark pits and seams
float lich = smoothstep(0.78, 0.84, bfN(vWorld.xz * 34.0 + vWorld.y * 21.0)) * (1.0 - soot) * (1.0 - cap);
rock = mix(rock, vec3(0.46, 0.47, 0.41), lich * 0.35);
rock *= 0.78 + 0.22 * smoothstep(0.2, 0.5, bfN(vec2(vWorld.x + vWorld.y, vWorld.z) * 16.0));
diffuseColor.rgb *= rock;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifndef BF_CHEAP
// relief from the rock scan itself (screen-space bump: the height's slope across the pixel tilts the normal)
{
  vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(stoneH), dFdy(stoneH)) * 0.03 * (1.0 - cap);
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
}
#endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, wetAt() * (1.0 - cap));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fireLight(normal, diffuseColor.rgb) * 0.6;');
  };
  m.customProgramCacheKey = () => `bonfire-stone-v2-${o.cheap ? 'cheap' : 'full'}`;
  m.name = 'bonfire-stone';
  return m;
}

/* ---------- the coal bed ---------- */

export function coalMaterial(glow: FireGlow, heat: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
  const u = { uHeat: heat, uTime: animUniforms.uTime };
  m.onBeforeCompile = (s) => {
    addGlow(s, glow);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRing; varying vec2 vRingC;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRingC = aRing;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uHeat, uTime; varying vec2 vRingC;
float coalCells(vec2 p, out float edge) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; float id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(bfH(i + g), bfH(i + g + 4.7)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; id = bfH(i + g + 1.3); } else if (d < d2) d2 = d; }
  edge = d2 - d1; return id; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float edgeC; float cid = coalCells(vWorld.xz * 26.0, edgeC);
float t = vRingC.y;
// ash: grey-white crust, thicker towards the rim and on the tops of lumps
float ash = smoothstep(0.55, 1.0, t + (bfFbm(vWorld.xz * 11.0) - 0.5) * 0.8) * 0.8 + 0.3 * smoothstep(0.75, 0.95, cid) * smoothstep(0.2, 0.6, t);
vec3 coal = mix(vec3(0.02, 0.018, 0.017), vec3(0.05, 0.045, 0.042), cid);
vec3 col = mix(coal, vec3(0.2, 0.195, 0.19) * (0.75 + 0.35 * bfN(vWorld.xz * 40.0)), clamp(ash, 0.0, 1.0));
diffuseColor.rgb *= col;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// live coals: the cracks between lumps glow, hottest in the middle; each patch breathes slowly on its own
float breath = 0.55 + 0.45 * bfN(vec2(uTime * 0.45 + cid * 13.0, cid * 7.0));
float crack = 1.0 - smoothstep(0.0, 0.12, edgeC);
float core = (1.0 - smoothstep(0.1, 0.9, t)) * (1.0 - ash * 0.9);
float glowA = (crack * 0.9 + 0.35 * smoothstep(0.55, 0.95, cid)) * core * breath * uHeat;
vec3 hotC = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.38, 0.06), smoothstep(0.2, 0.8, glowA));
hotC = mix(hotC, vec3(1.0, 0.7, 0.3), smoothstep(0.8, 1.2, glowA * (1.2 - t)));
totalEmissiveRadiance += hotC * glowA * 2.4;
totalEmissiveRadiance += fireLight(normal, diffuseColor.rgb) * 0.25;`);
  };
  m.customProgramCacheKey = () => 'bonfire-coals-v1';
  m.name = 'bonfire-coals';
  return m;
}

/* ---------- blankets ---------- */

export function blanketMaterial(load: MapLoader, glow: FireGlow, kind: 'kullu' | 'gaddi'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, side: THREE.DoubleSide });
  const u = { uPat: { value: blank as THREE.Texture }, uKind: { value: kind === 'kullu' ? 0 : 1 } };
  load(kind === 'kullu' ? 'pattern-kullu' : 'pattern-blanket', 'color').then((t) => { u.uPat.value = wrap(t); }).catch(() => {});
  m.onBeforeCompile = (s) => {
    addGlow(s, glow);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvBUv = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uPat; uniform float uKind; varying vec2 vBUv;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 col;
if (uKind < 0.5) {
  // Kullu pattu: a plain charcoal wool field with the woven border band at both ends
  float e = min(vBUv.y, 1.0 - vBUv.y);
  vec3 field = vec3(0.12, 0.1, 0.1) * (0.9 + 0.2 * bfN(vBUv * vec2(80.0, 140.0)));
  vec3 band = texture2D(uPat, vec2(vBUv.x * 2.0, clamp(e / 0.16, 0.0, 1.0) * 0.82 + 0.09)).rgb;
  col = e < 0.16 ? band * 0.9 : field;
  col = mix(col, vec3(0.62, 0.12, 0.12), smoothstep(0.004, 0.0, abs(e - 0.17)) * 0.8);
} else {
  // Gaddi blanket: natural wool check
  col = texture2D(uPat, vBUv * vec2(1.6, 2.4)).rgb * 0.95;
}
// wool: fine fuzz and a little lint
col *= 0.9 + 0.16 * bfN(vBUv * vec2(240.0, 300.0));
diffuseColor.rgb *= col;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fireLight(normal, diffuseColor.rgb);');
  };
  m.customProgramCacheKey = () => 'bonfire-blanket-v1';
  m.name = `bonfire-blanket-${kind}`;
  return m;
}

/* ---------- ground ---------- */

export interface GroundSetup {
  box: THREE.Vector4; masks: THREE.Texture; classes: THREE.Texture; radius: number; bareRadius: number; ashRadius: number; coalRadius: number;
  trampledRadius: number; low: boolean; pool: { radius: number; strength: number };
}
/**
 * The clearing's ground: the town-wide natural snow and path material (naturalGround.ts, presets courtyard and trail,
 * unchanged), then the fire's own marks on top: melted-back snow, damp earth and needles near the fire, soot and grey ash,
 * the warm pool of firelight, and a soft edge that turns into the town's plain snow field.
 */
export function groundMaterial(load: MapLoader, glow: FireGlow, g: GroundSetup): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0, transparent: true, depthWrite: true });
  if (g.low) m.defines = { NG_LOW: '' };
  const ng = naturalGroundUniforms(g.masks, g.classes, g.box);
  const u = {
    uSnow: { value: blank as THREE.Texture }, uForest: { value: blank as THREE.Texture }, uRock: { value: blank as THREE.Texture },
    uMacro: { value: blank as THREE.Texture }, uPaved: { value: blank as THREE.Texture },
    uRadii: { value: new THREE.Vector4(g.radius, g.bareRadius, g.ashRadius, g.coalRadius) },
    uTrampled: { value: g.trampledRadius }, uPool: { value: new THREE.Vector2(g.pool.radius, g.pool.strength) },
  };
  const maps: [keyof typeof u, string, 'color' | 'orm'][] = [['uSnow', 'snow', 'color'], ['uForest', 'ground-forest', 'color'], ['uRock', 'stone-rustic', 'color'], ['uMacro', 'macro-variation', 'orm'], ['uPaved', 'rock-surface', 'color']];
  for (const [k, set, role] of maps) load(set, role).then((t) => { (u[k] as { value: THREE.Texture }).value = wrap(t); }).catch(() => {});
  load('straw', 'color').then((t) => { ng.uStraw.value = wrap(t); }).catch(() => {});
  // no tiled snow normal map: the snow's relief is procedural (naturalGround.ts ngSnowSlope), so it never repeats
  m.onBeforeCompile = (s) => {
    addGlow(s, glow);
    Object.assign(s.uniforms, u, ng);
    s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv = (modelMatrix * vec4(position, 1.0)).xz / 3.2;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uSnow, uForest, uRock, uMacro, uPaved; uniform vec4 uRadii; uniform float uTrampled; uniform vec2 uPool;
${NATURAL_GROUND_GLSL}`)
      .replace('#include <map_fragment>', `
vec2 wp = vWorld.xz;
float fd = length(wp - uFirePos.xz);
float wob = (bfFbm(wp * 1.3) - 0.5);
// performance (7 Dec 2026, measured in the town: this disc was the bonfires' main cost): the full natural-ground work
// only where it shows (the trodden ring round the fire and the trails); elsewhere the town's own plain snow formula,
// which is what the edge blends to anyway
vec2 guvE = (wp - uGroundBox.xy) / uGroundBox.zw;
vec4 gcls = texture2D(uClasses, guvE);
float edge = smoothstep(uRadii.x * 0.66, uRadii.x * 0.9, fd + wob * 1.2); // fully the town's field before the rim
vec3 town = ngSnowAlbedo(wp, 0.5, texture2D(uMacro, wp / 41.0).r); // the town field's shared lying snow (naturalGround.ts)
float townW = 1.0 - gcls.a;
if (gcls.a > 0.01) town = mix(town, texture2D(uPaved, wp / 2.2).rgb * vec3(0.584, 0.515, 0.462), gcls.a); // #c9beb5
vec3 col = town;
bool detail = edge < 0.999 && (fd < uTrampled + 2.0 || gcls.b > 0.01 || gcls.g > 0.01);
if (detail) {
  float macro = texture2D(uMacro, wp / 41.0).r * 0.6 + ngVN(mat2(0.8, -0.6, 0.6, 0.8) * wp / 9.0) * 0.4;
  vec3 rockT = texture2D(uRock, wp / 3.5).rgb * vec3(0.62, 0.62, 0.66);
  vec3 ng = naturalGround(wp, vec4(0.0), macro, rockT);
  // near the fire the snow has melted back: damp dark earth with needles and twigs, then soot and grey-white ash
  if (fd < uRadii.y * 2.0) {
    vec3 earth = texture2D(uForest, wp / 1.9).rgb;
    float eL = dot(earth, vec3(0.3, 0.55, 0.15));
    vec3 damp = mix(vec3(eL) * vec3(0.62, 0.55, 0.47), vec3(eL) * vec3(0.46, 0.4, 0.34), bfN(wp * 3.0));
    // fallen needles, twigs and bits of bark on the trodden earth (dry, matted)
    vec3 needles = texture2D(uStraw, wp / 0.9).rgb * vec3(0.42, 0.33, 0.24);
    damp = mix(damp, needles, smoothstep(0.45, 0.75, bfFbm(wp * 2.2 + 4.0)) * 0.7);
    // the melted ring: an uneven, soft-edged shape (never a circle), wider where people stand
    vec2 rel = wp - uFirePos.xz; float ang = atan(rel.y, rel.x);
    // snow tongues reaching in and earth spurs reaching out (trodden paths, drifts): never a circle
    float edgeN = (bfFbm(wp * 0.55 + 1.7) - 0.5) * uRadii.y * 1.0 + (bfN(wp * 2.5) - 0.5) * 0.35
      + (bfFbm(vec2(ang * 1.8, fd * 0.8) + 4.0) - 0.5) * uRadii.y * 0.7;
    float bare = 1.0 - smoothstep(uRadii.y * 0.8, uRadii.y * 1.15, fd + edgeN);
    ng = mix(ng, damp, bare);
    // wet ring where the melt runs off: darker, slushy snow
    ng *= 1.0 - 0.18 * smoothstep(0.0, 0.5, bare) * (1.0 - smoothstep(0.5, 1.0, bare));
    float sootA = 1.0 - smoothstep(uRadii.w, uRadii.z * 1.15 + wob * 0.25, fd);
    ng = mix(ng, vec3(0.07, 0.065, 0.06), sootA * 0.6);
    float ashA = (1.0 - smoothstep(uRadii.w * 0.8, uRadii.z + wob * 0.3, fd)) * smoothstep(0.35, 0.75, bfFbm(wp * 9.0) + 0.25);
    ng = mix(ng, vec3(0.17, 0.165, 0.16) * (0.75 + 0.35 * bfN(wp * 40.0)), ashA * 0.75);
    ngSnowW *= (1.0 - bare) * (1.0 - sootA) * (1.0 - ashA);
  }
  // the edge: becomes the town's plain snow field (same map, scale and tint), so the clearing has no outline
  col = mix(ng, town, edge);
  ngSnowW = mix(ngSnowW, townW, edge);
} else { ngSnowW = townW; ngTilt -= ngSnowSlope(wp, 0.0) * townW; }
// the very rim fades out over the town's own field (the two can never match exactly under every light)
diffuseColor.a *= 1.0 - smoothstep(uRadii.x * 0.88, uRadii.x * 0.995, fd + wob * 0.5);
float edgeK = 1.0 - edge;
diffuseColor.rgb *= col;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// the warm pool of firelight on the snow (moves with the flicker)
float poolK = uPool.y * uFireGlow * (1.0 - smoothstep(0.0, uPool.x, fd)) * (1.0 - smoothstep(0.0, uPool.x, fd));
totalEmissiveRadiance += (diffuseColor.rgb * mix(vec3(1.0), uFireCol, 0.7) * poolK * 0.5 + fireLight(normal, diffuseColor.rgb) * 0.3 * smoothstep(0.4, 1.4, fd)) * edgeK;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(ngTilt.x, 0.0, ngTilt.y, 0.0)).xyz);');
    s.fragmentShader = withSnowLight(s.fragmentShader, 'vWorld');
  };
  m.customProgramCacheKey = () => `bonfire-ground-v4-${g.low ? 'low' : 'high'}`;
  m.name = 'bonfire-ground';
  return m;
}

/* ---------- flames ---------- */

const NOISE_GLSL = /* glsl */ `
float fh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float ffbm(vec3 p) { return 0.5 * fn3(p) + 0.27 * fn3(p * 2.03 + 1.7) + 0.15 * fn3(p * 4.01 + 3.1) + 0.08 * fn3(p * 8.1 + 5.3); }
float h1(float n) { return fract(sin(n) * 43758.5453123); }`;

export interface FlameUniforms { uTime: { value: number }; uWind: { value: number }; uWindDir: { value: THREE.Vector2 }; uInt: { value: number }; uHeight: { value: number }; uWindK: { value: number } }

/**
 * Instanced flame tongues: a strip of quads, each turned to face the camera about the vertical (so the fire looks full
 * from every side, no crossed-card lines). Per instance: aOff (where it rises from, fire-local), aSize (width, height),
 * aSeed. Additive with a soft alpha-shaped core.
 */
export function flameMaterial(): THREE.ShaderMaterial & { uniforms: FlameUniforms } {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir,
      uInt: { value: 1 }, uHeight: { value: 1 }, uWindK: { value: 1 },
    },
    vertexShader: /* glsl */ `
uniform float uTime, uWind, uHeight, uWindK; uniform vec2 uWindDir;
attribute vec3 aOff; attribute vec2 aSize; attribute float aSeed;
varying vec2 vUv; varying float vSeed; varying float vLife; varying float vH;
${NOISE_GLSL}
#include <fog_pars_vertex>
void main() {
  vUv = uv; vSeed = aSeed;
  float t = uTime;
  // each tongue has its own slow life: it swells, shrinks, nearly vanishes, comes back (no shared rhythm)
  float life = smoothstep(0.15, 0.85, fn3(vec3(t * 0.42 + aSeed * 31.0, aSeed * 7.0, 0.0)));
  life = mix(life, 1.0, step(aSeed, 0.12)); // the core tongues always burn
  vLife = life;
  float h = aSize.y * mix(0.35, 0.95, life) * uHeight * (0.92 + 0.16 * fn3(vec3(t * 2.3, aSeed * 13.0, 1.0)));
  vH = h;
  float w = aSize.x * mix(0.75, 1.05, life);
  vec3 centre = (modelMatrix * vec4(aOff, 1.0)).xyz;
  vec3 toCam = cameraPosition - centre; toCam.y = 0.0;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(toCam + vec3(1e-4, 0.0, 0.0))));
  float y = uv.y, k = y * y;
  vec3 p = centre + right * (uv.x - 0.5) * w * (1.0 - 0.35 * y) + vec3(0.0, y * h, 0.0);
  // the tongue sways, curls and leans downwind, more at the top
  float sway = (fn3(vec3(t * 1.3 + aSeed * 9.0, y * 1.5 - t * 1.2, 2.0)) - 0.5) * 0.5;
  p += vec3(right.x, 0.0, right.z) * sway * k * h * 0.55;
  p.xz += uWindDir * uWind * uWindK * 0.45 * k * h;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform float uTime, uInt;
varying vec2 vUv; varying float vSeed; varying float vLife; varying float vH;
${NOISE_GLSL}
#include <fog_pars_fragment>
void main() {
  float t = uTime;
  vec2 uv = vUv;
  // rising, folding noise (3D: the third axis is time, so the pattern never repeats)
  vec3 q = vec3(uv.x * 2.6 + vSeed * 17.0, uv.y * 2.2 * max(0.6, vH) - t * 2.1, t * 0.35 + vSeed * 5.0);
  float n1 = ffbm(q);
  float n2 = ffbm(q * 1.9 + vec3(n1 * 1.6, -t * 0.9, 0.0));
  float y = uv.y;
  float x = uv.x - 0.5 + (n1 - 0.5) * 0.5 * y;
  // body: wide at the root, narrowing and tearing into ragged tips
  float width = 0.4 * pow(max(0.0, 1.0 - y), 0.55) * (0.55 + 0.8 * n2);
  float body = smoothstep(width, width * 0.2, abs(x));
  float tear = smoothstep(0.0, 0.22, n2 * 1.1 - y * 1.1 + 0.2 * vLife) * (1.0 - smoothstep(0.7, 0.98, y));
  float root = smoothstep(0.0, 0.05, y);
  float m = body * tear * root;
  if (m < 0.003) discard;
  float heat = clamp((1.0 - y * 1.25) * (1.0 - abs(x) * 2.4) * 1.15 + (n2 - 0.5) * 0.35, 0.0, 1.0);
  vec3 col = mix(vec3(0.45, 0.04, 0.005), vec3(1.0, 0.3, 0.035), smoothstep(0.05, 0.4, heat));
  col = mix(col, vec3(1.0, 0.66, 0.24), smoothstep(0.45, 0.8, heat));
  col = mix(col, vec3(1.0, 0.9, 0.7), smoothstep(0.82, 1.0, heat) * 0.6);
  float a = m * (0.3 + 0.7 * heat) * mix(0.6, 1.0, vLife);
  gl_FragColor = vec4(col * a * uInt * 1.25, a);
  #include <fog_fragment>
}`,
    fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  m.name = 'bonfire-flames';
  return m as THREE.ShaderMaterial & { uniforms: FlameUniforms };
}

/** Instanced strip geometry for tongues (n instances). */
export function tongueGeometry(list: { off: [number, number, number]; size: [number, number]; seed: number }[]): THREE.InstancedBufferGeometry {
  const base = new THREE.PlaneGeometry(1, 1, 1, 10).translate(0.5, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.off)), 3));
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.size)), 2));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(list.map((t) => t.seed)), 1));
  g.instanceCount = list.length;
  return g;
}

/* ---------- glow halo (a soft light in the air round the flames; no post-processing) ---------- */

export function haloMaterial(colour: string): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uCol: { value: new THREE.Color(colour) }, uInt: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vUv;
#include <fog_pars_vertex>
void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mvPosition.xy += position.xy * s; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uInt; varying vec2 vUv;
#include <fog_pars_fragment>
void main() { vec2 d = vUv - 0.5; d.y *= 0.85; float r = length(d) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.4) * uInt;
  gl_FragColor = vec4(uCol * a, a);
  #include <fog_fragment>
}`,
    fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  m.name = 'bonfire-halo';
  return m;
}

/* ---------- sparks and drifting embers ---------- */

export interface SparkParams {
  /** seconds per particle cycle */ period: number; /** share of cycles that emit (0..1) */ rate: number;
  rise: [number, number]; spread: number; drag: number; life: [number, number]; size: number; streak: number;
  radius: number; startY: [number, number]; windK: number; colour: [string, string]; brightness: number; turbulence: number;
}
export function sparkMaterial(p: SparkParams): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir,
      uPeriod: { value: p.period }, uRate: { value: p.rate }, uRise: { value: new THREE.Vector2(...p.rise) }, uSpread: { value: p.spread },
      uDrag: { value: p.drag }, uLife: { value: new THREE.Vector2(...p.life) }, uSize: { value: p.size }, uStreak: { value: p.streak },
      uRadius: { value: p.radius }, uStartY: { value: new THREE.Vector2(...p.startY) }, uWindK: { value: p.windK },
      uColA: { value: new THREE.Color(p.colour[0]) }, uColB: { value: new THREE.Color(p.colour[1]) }, uBright: { value: p.brightness }, uTurb: { value: p.turbulence },
    },
    vertexShader: /* glsl */ `
uniform float uTime, uWind, uPeriod, uRate, uSpread, uDrag, uSize, uStreak, uRadius, uWindK, uTurb; uniform vec2 uWindDir, uRise, uLife, uStartY;
attribute float aSeed;
varying float vFade; varying vec2 vUv; varying float vHot;
${NOISE_GLSL}
#include <fog_pars_vertex>
vec3 at(float tl, float c, float lifeS) {
  float a = h1(c * 1.31 + aSeed * 7.0) * 6.2832, r = sqrt(h1(c * 2.17 + aSeed * 3.0)) * uRadius;
  vec3 start = vec3(cos(a) * r, mix(uStartY.x, uStartY.y, h1(c * 3.7 + aSeed)), sin(a) * r);
  vec3 v0 = vec3((h1(c * 5.1 + aSeed) - 0.5) * uSpread, mix(uRise.x, uRise.y, h1(c * 6.3 + aSeed)), (h1(c * 7.9 + aSeed) - 0.5) * uSpread);
  float k = max(uDrag, 0.01);
  vec3 p = start + v0 * (1.0 - exp(-k * tl)) / k;
  // the town wind carries them; small eddies make each path its own
  p.xz += uWindDir * uWind * uWindK * tl * tl * 0.5;
  p.x += sin(tl * 4.0 + aSeed * 20.0 + c) * uTurb * tl; p.z += cos(tl * 3.3 + aSeed * 11.0 + c) * uTurb * tl;
  return p;
}
void main() {
  vUv = uv;
  float t = uTime / uPeriod + aSeed * 17.0;
  float c = floor(t), f = fract(t);
  float isOn = step(h1(c * 9.7 + aSeed * 13.0), uRate);
  float lifeS = mix(uLife.x, uLife.y, h1(c * 4.4 + aSeed));
  float tl = f * uPeriod;
  float lf = tl / lifeS;
  vFade = isOn * step(lf, 1.0) * pow(max(0.0, 1.0 - lf), 1.4) * (0.6 + 0.4 * fn3(vec3(tl * 9.0, aSeed * 5.0, c)));
  vHot = 1.0 - lf;
  vec3 p1 = (modelMatrix * vec4(at(tl, c, lifeS), 1.0)).xyz;
  vec3 p0 = (modelMatrix * vec4(at(max(0.0, tl - uStreak), c, lifeS), 1.0)).xyz;
  vec4 v1 = viewMatrix * vec4(p1, 1.0), v0 = viewMatrix * vec4(p0, 1.0);
  vec2 d = v1.xy - v0.xy; float len = length(d); vec2 dir = len > 1e-5 ? d / len : vec2(0.0, 1.0);
  vec2 side = vec2(-dir.y, dir.x);
  float sz = uSize * mix(0.6, 1.0, vHot);
  vec4 mvPosition = mix(v0, v1, uv.y);
  mvPosition.xy += side * (uv.x - 0.5) * sz + dir * (uv.y - 0.5) * sz;
  if (vFade <= 0.0) mvPosition = vec4(0.0, 0.0, 2.0, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uColA, uColB; uniform float uBright;
varying float vFade; varying vec2 vUv; varying float vHot;
#include <fog_pars_fragment>
void main() {
  if (vFade <= 0.001) discard;
  float x = abs(vUv.x - 0.5) * 2.0;
  float a = (1.0 - x * x) * smoothstep(0.0, 0.25, vUv.y) * vFade;
  vec3 col = mix(uColB, uColA, vHot) * uBright;
  gl_FragColor = vec4(col * a, a);
  #include <fog_fragment>
}`,
    fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  m.name = 'bonfire-sparks';
  return m;
}

/** n instanced quads with a seed each (sparks, embers, smoke). */
export function particleGeometry(n: number, seed: number, radius: number, height: number): THREE.InstancedBufferGeometry {
  const base = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = ((i * 0.6180339 + seed * 0.137) % 1);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 1));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), Math.max(radius, height));
  return g;
}

/* ---------- smoke ---------- */

export interface SmokeParams { period: number; rise: number; spread: number; size: [number, number]; opacity: number; windK: number; colour: string; lit: string; startY: number }
export function smokeMaterial(p: SmokeParams): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir,
      uPeriod: { value: p.period }, uRiseS: { value: p.rise }, uSpread: { value: p.spread }, uSize: { value: new THREE.Vector2(...p.size) },
      uOpacity: { value: p.opacity }, uWindK: { value: p.windK }, uCol: { value: new THREE.Color(p.colour) }, uLit: { value: new THREE.Color(p.lit) },
      uStart: { value: p.startY }, uLitK: { value: 1 },
    },
    vertexShader: /* glsl */ `
uniform float uTime, uWind, uPeriod, uRiseS, uSpread, uWindK, uStart; uniform vec2 uWindDir, uSize;
attribute float aSeed;
varying vec2 vUv; varying float vAge; varying float vSeed; varying float vA;
${NOISE_GLSL}
#include <fog_pars_vertex>
void main() {
  vUv = uv; vSeed = aSeed;
  float t = uTime / uPeriod + aSeed;
  float c = floor(t), age = fract(t);
  vAge = age;
  float tl = age * uPeriod;
  // a narrow column first, then bending downwind and spreading out
  vec3 p = vec3((h1(c * 3.1 + aSeed * 9.0) - 0.5) * 0.15, uStart + uRiseS * tl * (1.0 - age * 0.35), (h1(c * 5.3 + aSeed * 4.0) - 0.5) * 0.15);
  p.xz += uWindDir * uWind * uWindK * pow(tl, 1.35) * 0.55;
  p.x += (fn3(vec3(tl * 0.35, aSeed * 9.0, c)) - 0.5) * uSpread * age * 2.0;
  p.z += (fn3(vec3(aSeed * 5.0, tl * 0.3, c + 2.0)) - 0.5) * uSpread * age * 2.0;
  vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(world, 1.0);
  float size = mix(uSize.x, uSize.y, pow(age, 0.7));
  float rot = (h1(c + aSeed * 3.0) - 0.5) * 3.0 + tl * 0.15 * (h1(aSeed * 11.0) - 0.5);
  vec2 q = (uv - 0.5) * size; q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * q;
  mvPosition.xy += q * vec2(1.0, 1.25);
  vA = smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.7);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform float uTime, uOpacity, uLitK; uniform vec3 uCol, uLit;
varying vec2 vUv; varying float vAge; varying float vSeed; varying float vA;
${NOISE_GLSL}
#include <fog_pars_fragment>
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  // wisps: stretched, folding noise with a soft, broken edge (never a disc)
  float n = ffbm(vec3(vUv * vec2(2.2, 3.0) + vSeed * 9.0, uTime * 0.08 + vSeed * 3.0));
  float n2 = ffbm(vec3(vUv * 5.0 - vec2(0.0, uTime * 0.05) + n, vSeed));
  float shape = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * smoothstep(0.25, 0.75, n2 * 0.6 + n * 0.6);
  float a = shape * vA * uOpacity;
  if (a < 0.002) discard;
  vec3 col = mix(uLit, uCol, smoothstep(0.0, 0.35, vAge) * (1.0 - 0.0)) ;
  col = mix(uCol, col, uLitK);
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`,
    fog: true, transparent: true, depthWrite: false,
  });
  m.name = 'bonfire-smoke';
  return m;
}

/* ---------- contact shadows ---------- */

let blobTex: THREE.DataTexture | null = null;
/** A soft round shadow picture (made once in code). */
export function blobTexture(): THREE.DataTexture {
  if (blobTex) return blobTex;
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
    data.set([0, 0, 0, Math.round(Math.max(0, 1 - d) ** 1.8 * 255)], (y * n + x) * 4);
  }
  blobTex = new THREE.DataTexture(data, n, n);
  blobTex.needsUpdate = true;
  return blobTex;
}
