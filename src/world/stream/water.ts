/**
 * The stream's water: one ShaderMaterial, one draw call per section.
 *
 * Flow follows the spline: each vertex carries its flow direction and speed (aFlow, bent around boulders), and the normal map
 * is scrolled along it with the two-phase flow-map trick (two copies half a cycle apart, cross-faded, so it never stretches).
 * Foam (aFoam) comes from the slope, the boulders and the cascade; depth (aDepth) tints the water from clear over the pebbles
 * to dark green-blue in the pool. Reflection is fresnel-weighted: a baked cube map (cheap, every tier) or, on mirror sections,
 * a real-time planar reflection texture (three's Reflector supplies tDiffuse and textureMatrix).
 *
 * Geometry convention (for the Reflector): positions are local (x, -z, y - plane) with the mesh rotated -90 deg about x.
 */
import * as THREE from 'three';

/** Tileable normal + foam-noise texture made at run time (own work, no download): rgb = normal, a = foam noise. */
export function makeWaterNormals(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  // periodic value noise, summed over octaves, then finite-difference normals
  const h = new Float32Array(size * size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [cells, amp] of [[4, 1], [8, 0.5], [16, 0.25], [32, 0.12]] as const) {
    const grid = Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const g = (i: number, j: number) => grid[((j % cells) * cells) + (i % cells)];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
      h[y * size + x] += v * amp;
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (i: number, j: number) => h[((j + size) % size) * size + ((i + size) % size)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1);
    const o = (y * size + x) * 4;
    data[o] = Math.round((-dx / l * 0.5 + 0.5) * 255);
    data[o + 1] = Math.round((-dy / l * 0.5 + 0.5) * 255);
    data[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
    data[o + 3] = Math.round(Math.min(1, h[y * size + x] / 1.6) * 255);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Up to four warm lights that glint on the water (lanterns, windows). */
export const MAX_GLINTS = 4;

export interface WaterLook {
  shallow: THREE.Color; deep: THREE.Color; sky: THREE.Color; foam: THREE.Color;
  sunDir: THREE.Vector3; sunColor: THREE.Color; ambient: number;
}

export function waterUniforms(normals: THREE.Texture): Record<string, THREE.IUniform> {
  return {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uTime: { value: 0 },
    uNormals: { value: normals },
    uEnv: { value: null as THREE.CubeTexture | null },
    uEnvMix: { value: 0 },
    // Reflector's names: tDiffuse (mirror image), textureMatrix, color (unused tint)
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: new THREE.Matrix4() },
    color: { value: new THREE.Color(1, 1, 1) },
    uMirror: { value: 0 },
    uStill: { value: 0 },
    uShallow: { value: new THREE.Color('#5d7a6a') },
    uDeep: { value: new THREE.Color('#0d2a2c') },
    uSky: { value: new THREE.Color('#9a8fa0') },
    uFoamColor: { value: new THREE.Color('#e9eef2') },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.35, -0.4).normalize() },
    uSunColor: { value: new THREE.Color('#ffb066') },
    uAmbient: { value: 0.6 },
    uGlintPos: { value: Array.from({ length: MAX_GLINTS }, () => new THREE.Vector3(0, -999, 0)) },
    uGlintColor: { value: Array.from({ length: MAX_GLINTS }, () => new THREE.Color(0, 0, 0)) },
    uOpacity: { value: 1 },
  };
}

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec2 aFlow;
attribute float aFoam;
attribute float aDepth;
uniform mat4 textureMatrix;
varying vec3 vWorld;
varying vec2 vFlow;
varying float vFoam;
varying float vDepth;
varying vec4 vMirrorUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vFlow = aFlow;
  vFoam = aFoam;
  vDepth = aDepth;
  vMirrorUv = textureMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform sampler2D uNormals;
uniform samplerCube uEnv;
uniform float uEnvMix;
uniform sampler2D tDiffuse;
uniform float uMirror;
uniform float uStill;
uniform vec3 uShallow, uDeep, uSky, uFoamColor, uSunColor;
uniform vec3 uSunDir;
uniform float uAmbient;
uniform vec3 uGlintPos[${MAX_GLINTS}];
uniform vec3 uGlintColor[${MAX_GLINTS}];
uniform float uOpacity;
varying vec3 vWorld;
varying vec2 vFlow;
varying float vFoam;
varying float vDepth;
varying vec4 vMirrorUv;

vec4 flowSample(vec2 uv, vec2 flow, float scale, float t) {
  // two phases of the flow map, half a cycle apart, cross-faded
  float p0 = fract(t), p1 = fract(t + 0.5);
  float w = abs(p0 * 2.0 - 1.0);
  vec4 a = texture2D(uNormals, uv * scale - flow * p0 * 1.2);
  vec4 b = texture2D(uNormals, uv * scale - flow * p1 * 1.2 + 0.37);
  return mix(a, b, w);
}

void main() {
  vec2 uv = vWorld.xz;
  float speed = length(vFlow);
  float t = uTime * 0.35;
  vec4 n1 = flowSample(uv, vFlow, 0.55, t);
  vec4 n2 = flowSample(uv * 1.9 + 11.3, vFlow * 1.3, 0.6, t * 1.37 + 0.21);
  vec2 slopeN = (n1.xy * 2.0 - 1.0) * 0.6 + (n2.xy * 2.0 - 1.0) * 0.4;
  // still water: tiny slow ripples only (the pool must still read as alive)
  float rough = mix(0.10 + 0.45 * clamp(speed, 0.0, 1.5), 0.035, uStill);
  vec3 normal = normalize(vec3(slopeN.x * rough, 1.0, slopeN.y * rough));

  vec3 view = normalize(cameraPosition - vWorld);
  float cosV = clamp(dot(normal, view), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - cosV, 5.0);
  // a still, dark spring pool mirrors more than clear running water does (and the ritual needs your face in it)
  fresnel = mix(fresnel, max(fresnel, 0.42), uStill * uMirror);

  // depth tint: clear over the pebbles at the edges, dark green-blue where deep
  float d = clamp(vDepth / 0.7, 0.0, 1.0);
  vec3 body = mix(uShallow, uDeep, sqrt(d)) * uAmbient;
  vec3 r = reflect(-view, normal);
  vec3 refl = mix(uSky, textureCube(uEnv, vec3(-r.x, r.y, r.z)).rgb, uEnvMix);
  if (uMirror > 0.5) {
    vec4 muv = vMirrorUv;
    muv.xy += normal.xz * mix(0.18, 0.04, uStill) * muv.w;
    refl = mix(refl, texture2DProj(tDiffuse, muv).rgb, uMirror);
  }
  // soft but present reflections: a small floor of sky/lantern reflection even when looking down into running water
  float reflAmt = clamp(max(fresnel, 0.08) * mix(0.85, 1.0, uStill), 0.0, 1.0);
  vec3 col = mix(body, refl, reflAmt);

  // sun / moon glint
  vec3 h = normalize(uSunDir + view);
  col += uSunColor * pow(max(dot(normal, h), 0.0), 180.0) * 1.4;
  // gentle sparkle: tiny, short-lived glints on ripples catching the low sun
  float tw = texture2D(uNormals, uv * 3.3 + vec2(uTime * 0.21, -uTime * 0.17)).a;
  float far = smoothstep(4.0, 14.0, length(cameraPosition - vWorld)); // close up the fine sparkle would shimmer (aliasing)
  col += uSunColor * pow(max(dot(normal, h), 0.0), 600.0) * smoothstep(0.6, 0.85, tw) * 3.5 * far * (1.0 - uStill * 0.6);
  // warm lantern and window glints: a streak of light on the moving water
  for (int i = 0; i < ${MAX_GLINTS}; i++) {
    vec3 L = uGlintPos[i] - vWorld;
    float dist = length(L);
    vec3 hl = normalize(L / dist + view);
    float spec = pow(max(dot(normal, hl), 0.0), mix(60.0, 400.0, uStill));
    col += uGlintColor[i] * spec * 3.0 / (1.0 + dist * dist * 0.08);
  }

  // white water: streaks stretched along the flow (sampled in flow-aligned coordinates), torn by a finer layer;
  // reads as moving foam, never as rings or a flat white sheet
  vec2 fdir = speed > 0.01 ? vFlow / speed : vec2(0.0, 1.0);
  vec2 fuv = vec2(dot(uv, fdir) * 0.45, dot(uv, vec2(-fdir.y, fdir.x)) * 1.3);
  float fn = texture2D(uNormals, fuv * 0.6 - vec2(uTime * 0.55 * (0.4 + speed), 0.0)).a;
  float fn2 = texture2D(uNormals, fuv * 1.7 + 0.31 - vec2(uTime * 0.8 * (0.4 + speed), 0.0)).a;
  float thr = mix(0.9, 0.3, clamp(vFoam, 0.0, 1.0));
  float foam = smoothstep(thr, thr + 0.22, fn * 0.6 + fn2 * 0.4) * clamp(vFoam * 2.0, 0.0, 1.0);
  col = mix(col, uFoamColor * (uAmbient * 0.85 + 0.03), foam * 0.8);

  // edges fade so the bank meets the water softly; deep water is nearly opaque, shallow shows the bed
  // clear in the shallows (the pebbles show), darker and denser in the deeps
  float alpha = mix(0.28, 0.95, smoothstep(0.03, 0.6, vDepth));
  alpha = max(alpha, foam * 0.9);
  alpha = max(alpha, fresnel);
  alpha *= smoothstep(0.0, 0.05, vDepth + foam * 0.05) * uOpacity;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export const WATER_SHADER = { name: 'StreamWater', vertexShader: VERT, fragmentShader: FRAG };

export function makeWaterMaterial(uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({ ...WATER_SHADER, uniforms, transparent: true, depthWrite: false, fog: true });
  return m;
}

/** Make a Reflector's material behave like the stream water (it builds a ShaderMaterial from WATER_SHADER for us). */
export function finishMirrorMaterial(m: THREE.ShaderMaterial): void {
  m.transparent = true;
  m.depthWrite = false;
  m.fog = true;
  m.uniforms.uMirror.value = 1;
}
