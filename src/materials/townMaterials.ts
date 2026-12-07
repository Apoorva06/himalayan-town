/**
 * Lightweight town materials from the library (ML1): MeshStandardMaterial for everything except glass
 * (MeshPhysicalMaterial without transmission, so no extra render pass).
 *
 * Two small, optional shader additions keep the cost close to a plain standard material (measured in the gallery):
 *  - anti-tiling: one extra lookup of a shared 256 px macro-variation map (large, soft brightness and saturation changes)
 *    and, where a material asks for it, a second lookup of its colour map at another scale, blended in by the macro field;
 *  - wax: a fake translucency, a warm glow that rises towards the silhouette (a few arithmetic operations, no extra pass).
 * Everything else is the stock three.js shader. Materials are cached: the same id, venue and override give the same instance.
 */
import * as THREE from 'three';
import { getEmissive, resolveMaterial, CATALOGUE, GLOW_BY_LIGHT } from './catalogue';
import { srgbToLinear } from './rules';
import { tiledMap } from './textureCache';
import type { MapRole, MaterialDef, Override } from './types';

export type TownMaterial = THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;

export interface TownMaterialOptions {
  /** Venue whose mapping and override to apply (venues.json). */
  venue?: string;
  /** The venue's local name, when it maps several locals to one library id with different overrides. */
  local?: string;
  /** Extra override on top of the venue's (same limits). */
  override?: Override;
  /** Replace the colour map (e.g. a venue's canvas lettering on parchment); normal and ORM stay the library's. */
  colorMap?: THREE.Texture;
  vertexColors?: boolean;
  side?: THREE.Side;
}

const materials = new Map<string, TownMaterial>();
const pending = new Set<Promise<unknown>>();
const ROTATING_KINDS = new Set(['stone', 'slate', 'plaster']);
/** Mid-grey 1x1 stand-in for the macro map until it loads (0.5 = no variation). */
const NEUTRAL_MACRO = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
NEUTRAL_MACRO.needsUpdate = true;

/** Resolves when every map requested so far has loaded (for screenshots and tests). */
export function libraryMaterialsReady(): Promise<void> {
  return Promise.all([...pending]).then(() => undefined);
}

function track<T>(p: Promise<T>): Promise<T> {
  pending.add(p);
  p.finally(() => pending.delete(p)).catch(() => {});
  return p;
}

function assign(material: THREE.Material, slot: 'map' | 'normalMap' | 'roughnessMap' | 'aoMap' | 'metalnessMap', set: string, role: MapRole, repeat: number | [number, number]): void {
  // the map is attached when it has loaded (the material renders untextured for that moment, never with an empty texture)
  track(tiledMap(set, role, repeat).then((texture) => {
    (material as unknown as Record<string, THREE.Texture | null>)[slot] = texture;
    material.needsUpdate = true;
  }));
}

/** GLSL for anti-tiling and wax; uniforms live on the material's userData so one program serves all materials. */
function patch(material: TownMaterial, def: MaterialDef): void {
  const at = def.antiTiling;
  const defines: Record<string, string> = {};
  const uniforms: Record<string, THREE.IUniform> = {};
  if (at && at.macro > 0 && def.maps.color) {
    defines.ML_ANTITILE = '';
    if (at.detail > 0) defines.ML_DETAIL = '';
    if (at.detail > 0 && ROTATING_KINDS.has(def.kind)) defines.ML_DETAIL_ROTATE = '';
    uniforms.mlMacroMap = { value: NEUTRAL_MACRO };
    track(tiledMap('macro-variation', 'orm', 1).then((t) => { uniforms.mlMacroMap.value = t; }));
    uniforms.mlMacro = { value: new THREE.Vector3((def.mapMetres?.color ?? def.tileMetres) / at.macroMetres, at.macro, at.detail) };
  }
  if (at?.micro && def.maps.normal) {
    defines.ML_MICRO = '';
    uniforms.mlMicro = { value: new THREE.Vector2(4.7, at.micro) };
  }
  if (def.textile?.sheen) {
    defines.ML_FUZZ = '';
    uniforms.mlFuzz = { value: def.textile.sheen * 0.6 };
  }
  if (def.wax) {
    defines.ML_WAX = '';
    uniforms.mlWax = { value: new THREE.Color(def.wax.glow).multiplyScalar(def.wax.strength) };
  }
  if (!Object.keys(defines).length) return;
  material.defines = { ...(material.defines ?? {}), ...defines };
  material.userData.mlUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
#ifdef ML_ANTITILE
uniform sampler2D mlMacroMap;
uniform vec3 mlMacro;
#endif
#ifdef ML_WAX
uniform vec3 mlWax;
#endif
#ifdef ML_MICRO
uniform vec2 mlMicro;
#endif
#ifdef ML_FUZZ
uniform float mlFuzz;
#endif`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;
#if defined(ML_MICRO) && defined(USE_NORMALMAP_TANGENTSPACE)
  mapN.xy += (texture2D(normalMap, vNormalMapUv * mlMicro.x + 0.31).xy * 2.0 - 1.0) * mlMicro.y;
#endif`))
      .replace('#include <map_fragment>', `#include <map_fragment>
#if defined(ML_ANTITILE) && defined(USE_MAP)
  vec3 mlM = texture2D(mlMacroMap, vMapUv * mlMacro.x).rgb;
  #ifdef ML_DETAIL
    #ifdef ML_DETAIL_ROTATE
      vec2 mlUv2 = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.71 + vec2(0.37, 0.61);
    #else
      vec2 mlUv2 = vMapUv * vec2(0.83, 0.61) + vec2(0.37, 0.61);
    #endif
    float mlT = smoothstep(0.42, 0.72, mlM.g) * mlMacro.z;
    diffuseColor.rgb = diffuse * mix(sampledDiffuseColor.rgb, texture2D(map, mlUv2).rgb, mlT);
  #endif
  diffuseColor.rgb *= 1.0 + (mlM.r - 0.5) * 2.0 * mlMacro.y;
  float mlLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(mlLum), clamp((mlM.b - 0.5) * 1.5 * mlMacro.y, -0.15, 0.3));
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#if defined(ML_ANTITILE) && defined(USE_MAP)
  roughnessFactor = clamp(roughnessFactor * (1.0 + (mlM.r - 0.5) * mlMacro.y), 0.0, 1.0);
#endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef ML_WAX
  float mlRim = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  totalEmissiveRadiance += mlWax * (0.35 + 0.65 * mlRim * mlRim);
#endif
#ifdef ML_FUZZ
  // fibres standing off the cloth catch light at grazing angles: brighten the diffuse colour towards the silhouette
  float mlEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  diffuseColor.rgb *= 1.0 + mlFuzz * mlEdge * mlEdge;
#endif`);
  };
  material.customProgramCacheKey = () => 'ml-town-v1';
}

/** Builds (or returns the cached) town material for a library id. */
export function createTownMaterial(id: string, options: TownMaterialOptions = {}): TownMaterial {
  const key = JSON.stringify([id, options.venue ?? '', options.local ?? '', options.override ?? {}, !!options.vertexColors, options.side ?? THREE.FrontSide]);
  const cached = !options.colorMap && materials.get(key);
  if (cached) return cached;
  const def = resolveMaterial(id, options.venue, options.local, options.override);
  // repeat per map: tileMetres, a per-map scale, or (colour of a fitted object such as a rug) once over its size
  const repeatFor = (role: MapRole): number | [number, number] => {
    if (role === 'color' && def.fit) return [1 / def.fit.sizeMetres[0], 1 / def.fit.sizeMetres[1]];
    return 1 / (def.mapMetres?.[role] ?? def.tileMetres);
  };
  const colour = new THREE.Color().setRGB(...srgbToLinear(def.tint), THREE.LinearSRGBColorSpace).multiplyScalar(def.brightness);
  let material: TownMaterial;
  if (def.glass) {
    material = new THREE.MeshPhysicalMaterial({
      name: `ml_${id}`, color: colour, metalness: 0, roughness: def.roughness, transparent: true, opacity: def.glass.opacity,
      ior: def.glass.ior, specularIntensity: def.glass.specularIntensity, envMapIntensity: def.glass.envMapIntensity, depthWrite: false, side: THREE.DoubleSide,
    });
  } else if (def.textile?.silk) {
    // silk embroidery only: the physical material's sheen lobe gives the thread its soft glint (no transmission, no clearcoat)
    material = new THREE.MeshPhysicalMaterial({ name: `ml_${id}`, color: colour, roughness: def.roughness, metalness: 0,
      sheen: 1, sheenColor: new THREE.Color(def.textile.silk.sheenColor), sheenRoughness: def.textile.silk.sheenRoughness,
      envMapIntensity: def.envMapIntensity ?? 1, aoMapIntensity: def.aoIntensity, side: options.side ?? THREE.FrontSide });
  } else {
    material = new THREE.MeshStandardMaterial({ name: `ml_${id}`, color: colour, roughness: def.roughness, metalness: def.metalness,
      envMapIntensity: def.envMapIntensity ?? 1, aoMapIntensity: def.aoIntensity, side: options.side ?? THREE.FrontSide });
  }
  material.vertexColors = !!options.vertexColors;
  material.normalScale.setScalar(def.normalScale);
  if (options.colorMap) material.map = options.colorMap;
  else if (def.maps.color) assign(material, 'map', def.maps.color, 'color', repeatFor('color'));
  if (def.maps.normal) assign(material, 'normalMap', def.maps.normal, 'normal', repeatFor('normal'));
  if (def.maps.orm) {
    assign(material, 'roughnessMap', def.maps.orm, 'orm', repeatFor('orm'));
    if (def.aoIntensity > 0) assign(material, 'aoMap', def.maps.orm, 'orm', repeatFor('orm'));
    if (def.metalness > 0) assign(material, 'metalnessMap', def.maps.orm, 'orm', repeatFor('orm'));
  }
  if (!options.colorMap) patch(material, def);
  material.userData.library = { id, venue: options.venue ?? null, kind: def.kind };
  if (!options.colorMap) materials.set(key, material);
  return material;
}

/* ---------- emissive standards ---------- */

const emissives = new Map<string, { material: THREE.MeshStandardMaterial; base: number }>();
let glowFactor = 1;

/** One shared material per emissive standard (and per extra scale), e.g. createEmissiveMaterial('window-glow'). */
export function createEmissiveMaterial(id: string, options: { scale?: number; vertexColors?: boolean } = {}): THREE.MeshStandardMaterial {
  const key = `${id}:${options.scale ?? 1}:${!!options.vertexColors}`;
  const hit = emissives.get(key);
  if (hit) return hit.material;
  const e = getEmissive(id);
  const base = e.intensity * (options.scale ?? 1);
  const material = new THREE.MeshStandardMaterial({
    name: e.gltfName ?? `ml_${id}`, color: e.color, emissive: e.emissive, emissiveIntensity: base * glowFactor, roughness: e.roughness ?? 0.6,
    vertexColors: !!options.vertexColors, transparent: e.opacity !== undefined, opacity: e.opacity ?? 1, depthWrite: e.opacity === undefined,
  });
  material.userData.library = { id, emissive: true };
  emissives.set(key, { material, base });
  return material;
}

/** A companion point light for an emissive standard that defines one (lamp, candle, fire). */
export function createEmissiveLight(id: string, scale = 1): THREE.PointLight | null {
  const l = getEmissive(id).light;
  if (!l) return null;
  const light = new THREE.PointLight(l.color, l.intensity * scale, l.distance, 2);
  light.userData.library = { id, base: l.intensity * scale };
  return light;
}

/** Sky-dependent glow (emissive.json byLight): window glow is quieter by day and stronger at night. */
export function setGlowForLight(light: keyof typeof GLOW_BY_LIGHT): void {
  glowFactor = GLOW_BY_LIGHT[light];
  for (const { material, base } of emissives.values()) material.emissiveIntensity = base * glowFactor;
}

/** Every material built so far (for the gallery's checks). */
export function builtMaterials(): TownMaterial[] {
  return [...materials.values()];
}

export const LIBRARY_SIZE = { materials: CATALOGUE.materials.length, emissive: CATALOGUE.emissive.length };
