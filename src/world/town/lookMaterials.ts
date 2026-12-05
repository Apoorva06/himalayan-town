/**
 * Lightweight look materials for the town (V04): the three house looks (materials/houses.json) drawn with stock
 * MeshStandardMaterial and the shared library's textures (one cache, KTX2), instead of the playground's procedural surface
 * shader (14 vs 56 fps indoors). What each look keeps: texture set, colour, brightness, saturation, grain scale and
 * direction, roughness and surface depth. The procedural wear (cracks, knots, moss, moisture) is left to the textures.
 *
 * Two small shader additions, both a few arithmetic operations:
 *  - snow dusting on upward faces, its amount per house from an instanced attribute (aSnow), so two houses with the same
 *    look can carry different snow and still share one material;
 *  - the distant versions' repaint: the weights atlas says which of the four materials each pixel is, and it is painted
 *    with the same textures and tints as the detailed house (one draw call per version).
 */
import * as THREE from 'three';
import houses from '../config/materials/houses.json';
import library from '../config/materials/library.json';
import snowConfig from '../config/materials/snow.json';
import { loadedTownMap, preloadTownMaps, townMap } from './houseAssets';
import { createEmissiveMaterial } from '../../materials';
import type { LookId, SnowPick } from './layout';
import type { HouseAsset } from './houseAssets';
import type { MapRole } from '../../materials/types';

/** Order = the weights atlas's channels (red timber, green carved wood, blue stone, alpha slate). */
export const SLOTS = [
  { id: 'timber', gltfName: 'deodar_dark' },
  { id: 'carved', gltfName: 'deodar_warm' },
  { id: 'stone', gltfName: 'stone' },
  { id: 'slate', gltfName: 'slate' },
] as const;
type SlotId = (typeof SLOTS)[number]['id'];

interface SlotLook { texture: string; color: string; brightness: number; saturation: number; tileMetres: number; angleDeg: number; roughness: number; depth: number }
type Look = { id: string; name: string; snow: { coverage: number }; materials: Record<SlotId, Record<string, number | string>> };
const LOOKS = houses.houses as unknown as Look[];

export const LOOK_NAMES: Record<string, string> = Object.fromEntries(LOOKS.map((l) => [l.id, l.name]));

export function slotLook(look: LookId, slot: SlotId): SlotLook {
  const v = (LOOKS.find((l) => l.id === look) ?? LOOKS[0]).materials[slot];
  const n = (k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : d);
  return {
    texture: String(v.texture), color: String(v.color), brightness: n('brightness', 1), saturation: n('saturation', 1),
    tileMetres: n('grainScale', n('scale', 2)), angleDeg: n('grainAngle', 0), roughness: Math.min(1, n('roughness', 1)), depth: n('depth', 1),
  };
}

/** The look's colour: tint x brightness, saturation applied in HSL (linear working space). */
export function lookColour(s: SlotLook, target = new THREE.Color()): THREE.Color {
  target.set(s.color);
  const hsl = { h: 0, s: 0, l: 0 };
  target.getHSL(hsl);
  target.setHSL(hsl.h, Math.min(1, hsl.s * s.saturation), hsl.l);
  return target.multiplyScalar(s.brightness);
}

/** Snow coverage for a house: its override, else its look's default. */
export function snowCoverage(look: LookId, pick: SnowPick | null): number {
  if (pick) return (snowConfig.picks as Record<string, number>)[pick];
  return (LOOKS.find((l) => l.id === look) ?? LOOKS[0]).snow.coverage;
}

/* ---------- textures: one GPU copy per map, clones carry each look's tiling ---------- */

type MapSlot = 'map' | 'normalMap' | 'roughnessMap' | 'aoMap';
/** Attaches a clone of the shared map (same GPU copy) with this look's tiling once it has loaded (no placeholder reaches the GPU). */
function attach(m: THREE.MeshStandardMaterial, slots: MapSlot[], set: string, role: MapRole, metres: number, angleDeg: number): void {
  const apply = (base: THREE.Texture) => {
    const t = base.clone();
    t.repeat.setScalar(1 / Math.max(0.05, metres));
    t.rotation = THREE.MathUtils.degToRad(angleDeg);
    t.needsUpdate = true;
    for (const k of slots) m[k] = t;
    m.needsUpdate = true;
  };
  const now = loadedTownMap(set, role);
  if (now) apply(now);
  else townMap(set, role).then(apply).catch(() => {});
}

const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;

/* ---------- snow dusting (shared by near and far) ---------- */

const SNOW_VERTEX_PARS = /* glsl */ `
attribute float aSnow;
varying float vSnowUp;
varying float vSnowAmount;`;
const SNOW_VERTEX = /* glsl */ `
{
  vec3 sn = objectNormal;
  #ifdef USE_INSTANCING
    sn = mat3(instanceMatrix) * sn;
  #endif
  vSnowUp = normalize(mat3(modelMatrix) * sn).y;
  vSnowAmount = aSnow;
}`;
const SNOW_FRAGMENT_PARS = /* glsl */ `
varying float vSnowUp;
varying float vSnowAmount;
uniform float uSnowGain;`;
/** Snow settles where faces point up and in the brighter (raised) parts of the texture, more with more coverage. */
const SNOW_FRAGMENT = /* glsl */ `
{
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float cover = clamp(vSnowAmount * uSnowGain, 0.0, 1.0);
  float s = smoothstep(0.45, 0.9, vSnowUp) * smoothstep(1.0 - cover * 1.6, 1.15 - cover, 0.55 + lum * 1.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.95), s * 0.85);
  snowRough = s;
}`;

function addSnow(shader: THREE.WebGLProgramParametersWithUniforms, gain: number): void {
  shader.uniforms.uSnowGain = { value: gain };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${SNOW_VERTEX_PARS}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${SNOW_VERTEX}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${SNOW_FRAGMENT_PARS}\nfloat snowRough = 0.0;`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${SNOW_FRAGMENT}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, snowRough);');
}

/* ---------- detailed version: one material per look and slot, shared by every house ---------- */

const near = new Map<string, THREE.MeshStandardMaterial>();
/** Snow gain per slot: roofs take it fully, stone and timber only on their tops. */
const SNOW_GAIN: Record<string, number> = { slate: 2.2, stone: 0.9, timber: 0.35, carved: 0.25 };

export function nearMaterial(look: LookId, materialName: string): THREE.Material {
  const slot = SLOTS.find((s) => s.gltfName === materialName);
  const key = slot ? `${look}:${slot.id}` : materialName;
  const hit = near.get(key);
  if (hit) return hit;
  let m: THREE.MeshStandardMaterial;
  if (slot) {
    const s = slotLook(look, slot.id);
    m = new THREE.MeshStandardMaterial({ name: `look_${key}`, color: lookColour(s), roughness: s.roughness, metalness: 0 });
    attach(m, ['map'], s.texture, 'color', s.tileMetres, s.angleDeg);
    attach(m, ['normalMap'], s.texture, 'normal', s.tileMetres, s.angleDeg);
    attach(m, ['roughnessMap', 'aoMap'], s.texture, 'orm', s.tileMetres, s.angleDeg);
    m.normalScale.setScalar(Math.min(2, s.depth * 0.7));
    m.aoMapIntensity = Math.min(1, s.depth);
    m.envMapIntensity = 0.35;
    const gain = SNOW_GAIN[slot.id];
    m.onBeforeCompile = (shader) => addSnow(shader, gain);
    m.customProgramCacheKey = () => 'town-look-snow'; // the gain is a uniform: one program for every look and slot
  } else if (materialName === library.emissive.glow.gltfName) {
    return createEmissiveMaterial('window-glow');
  } else {
    const spec = Object.values(library.shared).find((v) => v.gltfName === materialName);
    m = new THREE.MeshStandardMaterial({ name: `kit_${materialName}`, color: spec?.tint ?? '#888888', roughness: Math.min(1, spec?.roughness ?? 1), metalness: 0 });
    m.color.multiplyScalar(spec?.brightness ?? 1);
    if (spec?.texture) {
      attach(m, ['map'], spec.texture, 'color', spec.tileMetres, 0);
      attach(m, ['normalMap'], spec.texture, 'normal', spec.tileMetres, 0);
      attach(m, ['roughnessMap'], spec.texture, 'orm', spec.tileMetres, 0);
      m.normalScale.setScalar(Math.min(2, spec.normalScale));
    }
    if (materialName === 'produce') {
      // farm produce: the GLB's own atlas x vertex colours, alpha cut-out (set from the GLB part by the caller)
      m.vertexColors = true;
      m.alphaTest = 0.5;
      m.side = THREE.DoubleSide;
    }
  }
  near.set(key, m);
  return m;
}

/** The produce part keeps the model's own atlas (own work); copied onto the shared produce material once. */
export function adoptProduceMap(source: THREE.Material | undefined): void {
  const m = near.get('produce');
  const src = source as THREE.MeshStandardMaterial | undefined;
  if (m && src?.map && !m.map) { m.map = src.map; m.color.set('#ffffff'); m.needsUpdate = true; }
}

/* ---------- medium and distant versions: the weights-atlas repaint ---------- */

/** The plain colours the distant bake was made with (tools/blender/kathkuni/export.py), in slot order. */
const BAKE_PALETTE = ['#4a2c18', '#80522f', '#8f8a80', '#545b63'];
const far = new Map<string, THREE.MeshStandardMaterial>();
let glowFactor = 1;
const GLOW_COLOUR = new THREE.Color('#ff7f1e');

const FAR_VERTEX_PARS = /* glsl */ `
attribute vec2 pgWorldUv;
attribute vec2 pgGrain;
varying vec2 vFarUv;
varying float vFarGrain;`;
const FAR_PARS = /* glsl */ `
varying vec2 vFarUv;
varying float vFarGrain;
uniform sampler2D fWeights, fTex0, fTex1, fTex2, fTex3;
uniform mat3 fUv0, fUv1, fUv2, fUv3;
uniform vec3 fTint0, fTint1, fTint2, fTint3, fPal0, fPal1, fPal2, fPal3;`;
const FAR_COLOUR = /* glsl */ `
#include <map_fragment>
{
  vec4 fw = texture2D(fWeights, vMapUv);
  float fsum = clamp(fw.r + fw.g + fw.b + fw.a, 0.0, 1.0);
  fw = fsum > 0.0 ? fw * (fsum / max(fw.r + fw.g + fw.b + fw.a, 1e-4)) : fw;
  vec3 baked = diffuseColor.rgb;
  vec3 pal = fw.r * fPal0 + fw.g * fPal1 + fw.b * fPal2 + fw.a * fPal3 + (1.0 - fsum) * baked;
  // the bake holds the even-light shading (crevices, gaps): keep it, change only the material colour
  float shade = clamp(dot(baked, vec3(0.2126, 0.7152, 0.0722)) / max(dot(pal, vec3(0.2126, 0.7152, 0.0722)), 1e-3), 0.0, 1.5);
  vec2 g = vFarGrain > 0.5 ? vFarUv.yx : vFarUv;
  vec3 col = fw.r * texture2D(fTex0, (fUv0 * vec3(g, 1.0)).xy).rgb * fTint0
    + fw.g * texture2D(fTex1, (fUv1 * vec3(g, 1.0)).xy).rgb * fTint1
    + fw.b * texture2D(fTex2, (fUv2 * vec3(vFarUv, 1.0)).xy).rgb * fTint2
    + fw.a * texture2D(fTex3, (fUv3 * vec3(vFarUv, 1.0)).xy).rgb * fTint3;
  diffuseColor.rgb = col * shade + (1.0 - fsum) * baked;
}`;

/** One material per model and look: the model's baked atlas and weights, the look's textures and tints. */
export function farMaterial(asset: HouseAsset, look: LookId): THREE.MeshStandardMaterial {
  const key = `${asset.model}:${look}`;
  const hit = far.get(key);
  if (hit) return hit;
  const m = asset.atlas.clone();
  m.name = `far_${key}`;
  const uniforms: Record<string, THREE.IUniform> = { fWeights: { value: asset.weights } };
  SLOTS.forEach((slot, i) => {
    const s = slotLook(look, slot.id);
    uniforms[`fTex${i}`] = { value: loadedTownMap(s.texture, 'color') ?? WHITE };
    townMap(s.texture, 'color').then((t) => { uniforms[`fTex${i}`].value = t; }).catch(() => {});
    uniforms[`fUv${i}`] = { value: new THREE.Matrix3().setUvTransform(0, 0, 1 / Math.max(0.05, s.tileMetres), 1 / Math.max(0.05, s.tileMetres), THREE.MathUtils.degToRad(s.angleDeg), 0, 0) };
    uniforms[`fTint${i}`] = { value: lookColour(s) };
    uniforms[`fPal${i}`] = { value: new THREE.Color(BAKE_PALETTE[i]) };
  });
  if (m.emissiveMap) m.emissive.copy(GLOW_COLOUR);
  m.userData.baseEmissive = 1.1;
  m.emissiveIntensity = 1.1 * glowFactor;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    addSnow(shader, 1.6);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FAR_VERTEX_PARS}`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFarUv = pgWorldUv;\nvFarGrain = pgGrain.x;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FAR_PARS}`)
      .replace('#include <map_fragment>', FAR_COLOUR);
  };
  m.customProgramCacheKey = () => 'town-far-v1';
  m.needsUpdate = true;
  far.set(key, m);
  return m;
}

/** Sky-dependent window glow of the medium and distant versions (the detailed ones use the library's window-glow). */
export function setFarGlow(factor: number): void {
  glowFactor = factor;
  for (const m of far.values()) m.emissiveIntensity = (m.userData.baseEmissive as number) * factor;
}

/** Every texture the three looks and the kit use, loaded before the houses are first drawn (one shader compile each). */
export function preloadLooks(): Promise<void> {
  const sets = new Set<string>();
  for (const l of LOOKS) for (const slot of SLOTS) sets.add(String(l.materials[slot.id].texture));
  for (const v of Object.values(library.shared)) if (v.texture) sets.add(v.texture);
  return preloadTownMaps([...sets]);
}

export const SNOW_MATERIAL_NAME = library.shared.snow.gltfName;
