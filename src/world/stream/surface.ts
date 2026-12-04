/**
 * Stream surface layer: wet darkening at the waterline, a moss band just above it, and snow on upward faces, added to any
 * MeshStandardMaterial (library materials included) through onBeforeCompile. One set of uniforms drives every stream
 * material, so the snow slider moves banks, boulders, steps and railings together, like the houses' and trees' snow.
 *
 * Each mesh supplies `aWater` (float attribute, per vertex or per instance): the local water level. Meshes far from the
 * water use -100. Snow settings follow src/world/config/materials/snow.json (coverage, thickness, distribution, softness).
 */
import * as THREE from 'three';
import snowConfig from '../config/materials/snow.json';

export interface SurfaceSettings { coverage: number; thickness: number; distribution: number; softness: number; moss: number; wet: number }

export const SURFACE_DEFAULTS: SurfaceSettings = { ...snowConfig.defaults, coverage: snowConfig.picks.moderate, moss: 0.6, wet: 1 } as SurfaceSettings;

/** Shared uniforms: x coverage, y thickness, z distribution, w softness; moss and wet amounts. */
export const surfaceUniforms = {
  sfSnow: { value: new THREE.Vector4(SURFACE_DEFAULTS.coverage, SURFACE_DEFAULTS.thickness, SURFACE_DEFAULTS.distribution, SURFACE_DEFAULTS.softness) },
  sfMoss: { value: SURFACE_DEFAULTS.moss },
  sfWet: { value: SURFACE_DEFAULTS.wet },
};

export function setSurface(s: Partial<SurfaceSettings>): void {
  const v = surfaceUniforms.sfSnow.value;
  if (s.coverage !== undefined) v.x = s.coverage;
  if (s.thickness !== undefined) v.y = s.thickness;
  if (s.distribution !== undefined) v.z = s.distribution;
  if (s.softness !== undefined) v.w = s.softness;
  if (s.moss !== undefined) surfaceUniforms.sfMoss.value = s.moss;
  if (s.wet !== undefined) surfaceUniforms.sfWet.value = s.wet;
}

const NOISE = /* glsl */ `
float sfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sfNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sfHash(i), sfHash(i + vec2(1.0, 0.0)), u.x), mix(sfHash(i + vec2(0.0, 1.0)), sfHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float sfFbm(vec2 p) { return sfNoise(p) * 0.55 + sfNoise(p * 2.13 + 7.1) * 0.3 + sfNoise(p * 4.7 + 3.3) * 0.15; }
`;

/**
 * Add the layer to a material. `kind` tunes it: 'stone' gets moss, 'timber' gets snow on rails and no moss,
 * 'ground' gets patchy snow with dry grass showing through.
 */
export function addSurface(material: THREE.MeshStandardMaterial, kind: 'stone' | 'timber' | 'ground' | 'bank'): THREE.MeshStandardMaterial {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, surfaceUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aWater;
varying vec3 sfWorld;
varying vec3 sfNormalW;
varying float sfWaterLevel;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{
  vec4 sfw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    sfw = instanceMatrix * sfw;
  #endif
  sfw = modelMatrix * sfw;
  sfWorld = sfw.xyz;
  vec3 sfn = objectNormal;
  #ifdef USE_INSTANCING
    sfn = mat3(instanceMatrix) * sfn;
  #endif
  sfNormalW = normalize(mat3(modelMatrix) * sfn);
  sfWaterLevel = aWater;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec4 sfSnow;
uniform float sfMoss;
uniform float sfWet;
varying vec3 sfWorld;
varying vec3 sfNormalW;
varying float sfWaterLevel;
float sfSnowMask;
${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float above = sfWorld.y - sfWaterLevel;
  float up = normalize(sfNormalW).y;
  float n = sfFbm(sfWorld.xz * 1.7 + sfWorld.y * 0.9);
  // wet: dark and glossy at and just above the waterline (splashes reach higher on rough water)
  float wet = (1.0 - smoothstep(0.02, 0.3 + 0.15 * n, above)) * step(-50.0, sfWaterLevel) * sfWet;
  ${kind === 'stone' || kind === 'bank' ? `// moss: a broken green band above the wet line, on sides more than tops
  float moss = smoothstep(0.08, 0.2, above) * (1.0 - smoothstep(0.45, 0.9 + 0.4 * n, above)) * smoothstep(0.35, 0.7, n) * (1.0 - up * 0.6) * sfMoss;
  moss *= step(-50.0, sfWaterLevel);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.15, 0.06) * (0.8 + 0.4 * n), clamp(moss, 0.0, 0.85));` : ''}
  diffuseColor.rgb *= 1.0 - 0.45 * wet;
  // snow: favours upward faces (distribution), patchy with noise, never in or right at the water
  float bias = mix(0.25, 0.75, sfSnow.z);
  float upness = smoothstep(bias - sfSnow.w * 0.5, bias + sfSnow.w * 0.5, up + (n - 0.5) * 0.5);
  float cover = smoothstep(1.0 - sfSnow.x * ${kind === 'ground' ? '1.35' : '1.6'}, 1.0 - sfSnow.x * ${kind === 'ground' ? '1.35' : '1.6'} + 0.25 * sfSnow.w + 0.02, n * 0.6 + upness * 0.55);
  // uneven snow: thin and broken just above the water (melted, dark and wet), thicker further up the bank
  float dry = above + step(sfWaterLevel, -50.0) * 10.0;
  float lift = smoothstep(0.08, 0.3, dry) * mix(0.55, 1.0, smoothstep(0.3, 1.3, dry));
  sfSnowMask = cover * upness * lift * step(0.001, sfSnow.x);
  ${kind === 'ground' ? `// dry grass pokes through thin snow
  float grass = smoothstep(0.62, 0.8, sfNoise(sfWorld.xz * 9.0)) * (1.0 - sfSnow.x * 0.7);
  sfSnowMask *= 1.0 - grass * 0.8;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.27, 0.16), grass * 0.5);` : ''}
  vec3 snowCol = vec3(0.86, 0.9, 0.97) * (0.93 + 0.07 * sfNoise(sfWorld.xz * 23.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, clamp(sfSnowMask * sfSnow.y, 0.0, 1.0));
}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
{
  float above2 = sfWorld.y - sfWaterLevel;
  float wet2 = (1.0 - smoothstep(0.02, 0.25, above2)) * step(-50.0, sfWaterLevel) * sfWet;
  roughnessFactor = mix(roughnessFactor, 0.28, wet2 * 0.8);
  roughnessFactor = mix(roughnessFactor, 0.85, sfSnowMask);
}`);
  };
  material.customProgramCacheKey = () => `${previousKey()}|stream-surface-${kind}`;
  material.needsUpdate = true;
  return material;
}

/** A float attribute of one value per vertex (for meshes that need a constant aWater). */
export function constantWater(geometry: THREE.BufferGeometry, level: number): THREE.BufferGeometry {
  const n = geometry.getAttribute('position').count;
  geometry.setAttribute('aWater', new THREE.Float32BufferAttribute(new Float32Array(n).fill(level), 1));
  return geometry;
}
