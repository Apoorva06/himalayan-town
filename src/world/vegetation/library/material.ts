/**
 * Shared vegetation materials: MeshStandardMaterial plus a few shader lines (onBeforeCompile), the same for every
 * plant, so all trees share three programs (wood, foliage, billboard) and one set of uniforms.
 *
 *  - Snow: separate and adjustable (uniform uSnow 0..1), never baked: upward faces whose sky is open (vertex data g =
 *    "snow catch", from the generator) turn white first, with a little world-space noise so edges are soft.
 *  - Wind: optional shared sway in the vertex shader (uWind 0 = off, the default). Weight = vertex data r.
 *  - Ambient occlusion (vertex b) darkens the inner crown; each instance gets a small tint variation from its position.
 *  - Lantern glow: up to four warm lantern positions shared by all plants, added as cheap emissive light (no dynamic
 *    lights per tree, no shadows), matching the library's lamp-flame emissive standard.
 *  - Foliage: alpha-tested picture cards (alpha-to-coverage optional); alpha is boosted on distant mip levels so
 *    needles do not thin out with distance; a soft backlight glow when looking towards the sun.
 */
import * as THREE from 'three';

export type VegKind = 'wood' | 'foliage' | 'billboard';

export const vegUniforms = {
  uSnow: { value: 0.55 },
  uSnowColor: { value: new THREE.Color('#eef3f8') },
  uWind: { value: 0 },
  uTime: { value: 0 },
  uLanterns: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -100, 0, 0)) },
  uLanternColor: { value: new THREE.Color('#ffb066') },
  uSunDir: { value: new THREE.Vector3(-0.8, 0.3, -0.5).normalize() },
  uSunColor: { value: new THREE.Color('#ffb066') },
  uTranslucency: { value: 0.8 },
  uRim: { value: 0.45 },
  uMipBoost: { value: 0.25 },
  uNearFade: { value: 1.5 },
  uBake: { value: 0 },
};

const NOISE = /* glsl */ `
float vegHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// a hash without sines: the sine one loses its precision at screen-pixel sizes and draws a regular dotted crosshatch
float vegDither(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vegNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(vegHash(i), vegHash(i + vec2(1, 0)), u.x), mix(vegHash(i + vec2(0, 1)), vegHash(i + vec2(1, 1)), u.x), u.y);
}`;

const VERTEX_HEAD = /* glsl */ `
attribute vec4 _veg;
uniform float uTime, uWind;
varying vec4 vVeg;
varying vec3 vVegWorld, vVegNormal;
varying float vVegTint;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uSnow, uTranslucency, uRim, uMipBoost, uBake, uNearFade;
uniform vec3 uSnowColor, uLanternColor, uSunDir, uSunColor;
uniform vec4 uLanterns[4];
varying vec4 vVeg;
varying vec3 vVegWorld, vVegNormal;
varying float vVegTint;
${NOISE}
`;

/** Instance origin and a stable 0..1 hash from it (per-tree variation without extra data). */
const INSTANCE = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 vegOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float vegScale = length(instanceMatrix[0].xyz);
#else
  vec3 vegOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float vegScale = length(modelMatrix[0].xyz);
#endif
  float vegPhase = dot(vegOrigin.xz, vec2(0.37, 0.71));
  vVegTint = fract(sin(vegPhase * 12.9898) * 43758.5453);
  vVeg = _veg;
`;

const WIND = /* glsl */ `
  if (uWind > 0.0) {
    float w = _veg.r * _veg.r * uWind;
    float s = sin(uTime * 0.9 + vegPhase + position.y * 0.12) + 0.4 * sin(uTime * 2.1 + vegPhase * 1.7 + position.x * 0.5);
    transformed.x += s * w * 0.10;
    transformed.z += cos(uTime * 0.7 + vegPhase) * w * 0.07;
    transformed.y += sin(uTime * 3.3 + position.x * 3.0 + position.z * 2.0) * w * 0.02 * _veg.a;
  }
`;

const WORLD = /* glsl */ `
  vec4 vegW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  vegW = instanceMatrix * vegW;
#endif
  vVegWorld = (modelMatrix * vegW).xyz;
`;

const WORLD_NORMAL = /* glsl */ `
  vec3 vegN = objectNormal;
#ifdef USE_INSTANCING
  vegN = mat3(instanceMatrix) * vegN;
#endif
  vVegNormal = normalize(mat3(modelMatrix) * vegN);
`;

/** Billboard (far version): a picture standing on the ground that turns about its vertical axis to face the camera. */
const BILLBOARD_VERTEX = /* glsl */ `
  vec3 camRight = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float flip = vVegTint > 0.5 ? -1.0 : 1.0; // half of the trees mirrored: less repetition
  vec3 bbWorld = vegOrigin + camRight * position.x * vegScale * flip + vec3(0.0, position.y * vegScale, 0.0);
  vVegWorld = bbWorld;
  vec3 toCam = normalize(vec3(cameraPosition.x - bbWorld.x, 0.0, cameraPosition.z - bbWorld.z));
  vVegNormal = normalize(toCam * 0.65 + vec3(0.0, 0.75, 0.0));
  vec4 mvPosition = viewMatrix * vec4(bbWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
`;

const SNOW_AND_SHADE = /* glsl */ `
  vec3 vegNormalW = normalize(vVegNormal) * (gl_FrontFacing ? 1.0 : -1.0);
#ifdef VEG_BILLBOARD
  diffuseColor.rgb *= 0.95 + 0.1 * vVegTint;
#else
  diffuseColor.rgb *= mix(1.0, vVeg.b, 0.7) * (0.93 + 0.14 * vVegTint);
  float up = vegNormalW.y;
  // soft pillows: large-scale noise and a wide transition, so snow lies in rounded drifts across overlapping sprays
  float n1 = vegNoise(vVegWorld.xz * 1.1 + vVegWorld.y * 0.6);
  float n2 = vegNoise(vVegWorld.xz * 0.3 - vVegWorld.y * 0.2);
  float snowField = uSnow * 1.35 - (1.0 - vVeg.g) * 0.75 - (1.0 - up) * (0.9 + 0.3 * vVeg.a) + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.35;
  float snowMask = smoothstep(0.0, 0.45, snowField) * step(0.001, uSnow);
  vec3 snowCol = uSnowColor;
#ifdef VEG_FOLIAGE
  snowMask *= smoothstep(0.55, 1.0, diffuseColor.a); // thinner at the feathered edge of a spray
  snowCol *= 0.86 + 0.14 * clamp(dot(diffuseColor.rgb, vec3(1.6)), 0.0, 1.0); // needle texture faintly through the snow
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, snowMask);
#endif
`;

/** Foliage cards right in front of the camera (walking under a crown) fade out with a dither and are discarded before
 * any texture work: dozens of large cards filling the screen made the GPU time out (device reset) on the Dell. */
const NEAR_FADE = /* glsl */ `
#ifdef VEG_FOLIAGE
  {
    float camDist = length(vVegWorld - cameraPosition);
    // a short fade (from two thirds of the distance): a wide one left whole branches half see-through, a screen of dots
    if (camDist < uNearFade && vegDither(gl_FragCoord.xy) > (camDist / uNearFade - 0.65) / 0.35) discard;
  }
#endif
`;

const FOLIAGE_ALPHA = /* glsl */ `
#if defined( VEG_FOLIAGE ) && defined( USE_MAP )
  {
    vec2 texel = vMapUv * vec2(textureSize(map, 0));
    float mip = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
    diffuseColor.a *= 1.0 + mip * uMipBoost;
  }
#endif
`;

const EMISSIVE = /* glsl */ `
  if (uBake < 0.5) {
    vec3 vegGlow = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec3 d = uLanterns[i].xyz - vVegWorld;
      float wrap = dot(vegNormalW, normalize(d)) * 0.5 + 0.5;
      vegGlow += uLanterns[i].w * (0.25 + 0.75 * wrap) / (1.0 + dot(d, d) * 0.45);
    }
    totalEmissiveRadiance += uLanternColor * vegGlow * diffuseColor.rgb;
#ifdef VEG_FOLIAGE
    // warm light through and around the needles: backlight towards the sun, and a soft rim on silhouettes
    float back = pow(max(dot(normalize(vVegWorld - cameraPosition), uSunDir), 0.0), 3.0);
    float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
    totalEmissiveRadiance += diffuseColor.rgb * uSunColor * (back * uTranslucency + rim * uRim);
#endif
  }
`;

function patch(material: THREE.MeshStandardMaterial, kind: VegKind) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, vegUniforms);
    let vs = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`);
    vs = vs.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${INSTANCE}`);
    if (kind === 'billboard') {
      vs = vs.replace('#include <project_vertex>', BILLBOARD_VERTEX)
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>')
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(bbWorld, 1.0);')
        .replace('#include <normal_vertex>', '#include <normal_vertex>');
      // view-space normal for lighting = the billboard's world normal
      vs = vs.replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition;\n#ifndef FLAT_SHADED\n  vNormal = normalize((viewMatrix * vec4(vVegNormal, 0.0)).xyz);\n#endif');
    } else {
      vs = vs.replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\n${WORLD_NORMAL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND}\n${WORLD}`);
    }
    shader.vertexShader = vs;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
${NEAR_FADE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FOLIAGE_ALPHA}\n${SNOW_AND_SHADE}`)
      // foliage cards: both faces lit with the same bent normal (not flipped on the back face), as leaves scatter light
      .replace('#include <normal_fragment_begin>', kind === 'foliage' ? '#include <normal_fragment_begin>\n  normal = normalize(vNormal);' : '#include <normal_fragment_begin>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${EMISSIVE}`);
  };
  material.customProgramCacheKey = () => `veg-${kind}`;
}

export function createVegMaterial(kind: VegKind, options: { map?: THREE.Texture | null; normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null; color?: THREE.ColorRepresentation; alphaTest?: number; alphaToCoverage?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: options.color ?? '#ffffff', map: options.map ?? null, normalMap: options.normalMap ?? null, roughnessMap: options.roughnessMap ?? null,
    roughness: kind === 'wood' ? 1 : 0.82, metalness: 0,
    side: kind === 'foliage' ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: kind === 'wood' ? 0 : options.alphaTest ?? 0.5,
  });
  m.alphaToCoverage = kind !== 'wood' && !!options.alphaToCoverage;
  m.defines = { ...(m.defines ?? {}), [kind === 'foliage' ? 'VEG_FOLIAGE' : kind === 'billboard' ? 'VEG_BILLBOARD' : 'VEG_WOOD']: '' };
  patch(m, kind);
  m.name = `veg-${kind}`;
  return m;
}

/** Depth material for shadows from alpha-tested cards (three copies map/alphaTest itself; wind is ignored in shadows). */
export function setLanterns(lanterns: { x: number; y: number; z: number; intensity: number }[]) {
  vegUniforms.uLanterns.value.forEach((v, i) => {
    const l = lanterns[i];
    if (l) v.set(l.x, l.y, l.z, l.intensity);
    else v.set(0, -100, 0, 0);
  });
}
