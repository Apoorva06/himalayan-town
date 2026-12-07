// Shader-side ambient animation. Everything here runs on the GPU from the shared uniforms (uTime, wind), so a hundred
// lanterns or flags cost no CPU per frame. Each object's phase comes from its world position (instance or model), so
// neighbours never move in step. Motion fades out with distance (uAnimFar) and stops when uAnimOn = 0 (reduced motion).
// patchAmbient() adds sway / flicker / cloth flutter to a MeshStandardMaterial (lighting, fog, shadows unchanged).
import * as THREE from 'three'
import type { DriftDef, FlickerDef, FlutterDef, SwayDef } from './ambient'
import { animUniforms } from './town'

const COMMON = /* glsl */ `
uniform float uTime, uWind, uGust, uAnimFar, uAnimOn;
uniform vec2 uWindDir;
float aHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float aHash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float aNoise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(aHash1(i), aHash1(i + 1.0), f); }
`

const ORIGIN = /* glsl */ `
  #ifdef USE_INSTANCING
    mat4 aModel = modelMatrix * instanceMatrix;
  #else
    mat4 aModel = modelMatrix;
  #endif
  vec3 aOrig = (aModel * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float aPh = aHash(aOrig.xz + aOrig.y) * 6.2831; // reassigned below for pivot / vertex phase
  float aFade = uAnimOn * (1.0 - smoothstep(uAnimFar * 0.6, uAnimFar, distance(aOrig, cameraPosition)));
`

export interface AmbientPatch {
  sway?: SwayDef; flicker?: FlickerDef; cloth?: FlutterDef
  /** electric light: a steady glow with a rare, slow, uneven dip (fairy lights, bulbs); never a flame flicker */
  twinkle?: { depth: number; rate: number }
  /** sway pivot in the mesh's local (instance) space, e.g. the hook at the top of a lantern (default: the origin) */
  pivot?: [number, number, number]
  /** sway only where the pivot is at least this high (world y): hanging lanterns sway, ones standing on the boards don't */
  minY?: number
  /** what desynchronises neighbours: the instance/model origin (default), the pivot (all parts of one lantern move and
   *  flicker together), or each vertex's position (several flames merged into one mesh), or 'cluster': the geometry's
   *  aFlkPh attribute (0..1, one value per separate lamp in a merged mesh; written by the binder) */
  phase?: 'origin' | 'pivot' | 'vertex' | 'cluster'
  /** with flicker: the flame itself breathes and leans a little with its flicker (base = its root in local space) */
  flame?: { base: [number, number, number]; height: number; wobble: number }
  /** with flicker: dim the whole surface with the flame, not only its glow (a chimney lit mostly by its own lamp's
   *  light would otherwise hardly change; the light itself is never touched) */
  flickerWhole?: boolean
}

/** Adds the chosen ambient motions to a material (in place) and returns it. Safe to call once per material. */
export function patchAmbient<M extends THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>(mat: M, p: AmbientPatch): M {
  const own = {
    uSwayAmp: { value: p.sway ? (p.sway.amplitudeDeg * Math.PI) / 180 : 0 },
    uSwayW: { value: p.sway ? (2 * Math.PI) / p.sway.period : 1 },
    uSwayResp: { value: p.sway?.windResponse ?? 0 },
    uFlkDepth: { value: p.flicker?.depth ?? 0 },
    uFlkSpeed: { value: p.flicker?.speed ?? 1 },
    uFlkBase: { value: p.flicker?.base ?? 1 },
    uClothAmp: { value: p.cloth?.amplitude ?? 0 },
    uClothFreq: { value: p.cloth?.frequency ?? 1 },
    uClothRipple: { value: p.cloth?.ripple ?? 1 },
    uClothResp: { value: p.cloth?.windResponse ?? 0 },
    uPivot: { value: new THREE.Vector3(...(p.pivot ?? [0, 0, 0])) },
    uMinY: { value: p.minY ?? -1e6 },
    uTwDepth: { value: p.twinkle?.depth ?? 0 },
    uTwRate: { value: p.twinkle?.rate ?? 0.05 },
    uFlameBase: { value: new THREE.Vector3(...(p.flame?.base ?? [0, 0, 0])) },
    uFlameH: { value: p.flame?.height ?? 1 },
    uFlameWob: { value: p.flame?.wobble ?? 0 },
  }
  const phase = p.phase ?? 'origin'
  const key = `anim:${p.sway ? 's' : ''}${p.flicker ? 'f' : ''}${p.twinkle ? 't' : ''}${p.cloth ? 'c' + p.cloth.pin : ''}${p.flicker && p.flame ? 'w' : ''}${p.flicker && p.flickerWhole ? 'W' : ''}:${phase}`
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, r) => {
    prev?.call(mat, shader, r)
    Object.assign(shader.uniforms, animUniforms, own)
    let vs = shader.vertexShader.replace('#include <common>', `#include <common>
${COMMON}
uniform float uSwayAmp, uSwayW, uSwayResp, uFlkDepth, uFlkSpeed, uFlkBase, uClothAmp, uClothFreq, uClothRipple, uClothResp, uMinY, uTwDepth, uTwRate;
${phase === 'cluster' ? 'attribute float aFlkPh; attribute vec4 aFlkRoot;' : ''}
uniform vec3 uPivot, uFlameBase;
uniform float uFlameH, uFlameWob;
varying float vFlick;`)
    let normalChunk = ORIGIN + /* glsl */ `
  vec3 aPiv = (aModel * vec4(uPivot, 1.0)).xyz;
  ${phase === 'pivot' ? 'aPh = aHash(aPiv.xz + aPiv.y) * 6.2831;' : ''}
  ${phase === 'cluster' ? 'aPh = aFlkPh * 6.2831;' : ''}
  ${phase === 'vertex' ? 'vec3 aW = (aModel * vec4(position, 1.0)).xyz; aPh = aHash(floor(aW.xz * 3.0) + floor(aW.y * 3.0)) * 6.2831;' : ''}
  float aMask = step(uMinY, aPiv.y);
`
    let vertexChunk = ''
    if (p.cloth) {
      const along = p.cloth.pin === 'top' ? '(1.0 - uv.y)' : 'uv.x'
      const across = p.cloth.pin === 'top' ? 'position.x' : 'position.y'
      normalChunk += /* glsl */ `
  float cw = ${along};
  vec2 aLz = normalize((aModel * vec4(0.0, 0.0, 1.0, 0.0)).xz + 1e-4);
  float lean = dot(uWindDir, aLz);
  float front = 0.5 + 0.5 * sin(dot(aOrig.xz, uWindDir) * 0.35 - uTime * 1.7);
  float cStr = (0.35 + uWind * uClothResp * (0.6 + 0.8 * uGust * front)) * aFade;
  float cPh = aPh + ${across} * 1.3;
  float cArg1 = cw * uClothRipple - uTime * uClothFreq * 6.2831 + cPh;
  float cArg2 = cw * uClothRipple * 2.1 - uTime * uClothFreq * 9.7 + cPh * 1.9 + ${across} * 4.0;
  float cWave = sin(cArg1) + 0.4 * sin(cArg2);
  float cDisp = (cWave * uClothAmp + lean * uWind * uClothResp * 0.04 * cw) * cw * cStr;
  float cSlope = (cos(cArg1) * uClothRipple + 0.84 * cos(cArg2) * uClothRipple) * uClothAmp * cw * cStr;
  ${p.cloth.pin === 'top' ? 'objectNormal = normalize(objectNormal + vec3(0.0, -cSlope, 0.0));' : 'objectNormal = normalize(objectNormal + vec3(-cSlope, 0.0, 0.0));'}
`
      vertexChunk += '  transformed.z += cDisp;\n'
    }
    if (p.sway) {
      vertexChunk += /* glsl */ `
  float s1 = sin(uTime * uSwayW + aPh) + 0.35 * sin(uTime * uSwayW * 2.3 + aPh * 1.7);
  float s2 = cos(uTime * uSwayW * 0.83 + aPh * 1.3);
  float push = uWind * uSwayResp;
  // irregular: each lantern has its own slow gusts on top of the town's, so the swing grows and settles unevenly
  float gl = smoothstep(0.45, 0.9, aNoise(uTime * 0.12 + aPh * 3.7));
  float env = 0.55 + 0.25 * aNoise(uTime * 0.37 + aPh * 2.1) + 0.5 * max(uGust, gl);
  float ax = uSwayAmp * env * (0.5 * s2 + push * 0.6 * uWindDir.y * (0.6 + 0.4 * s1)) * aFade;
  float az = -uSwayAmp * env * (s1 * (0.6 + push) + push * 0.8 * uWindDir.x) * aFade;
  // far away a swing of a few centimetres moves an edge by under a pixel, which reads as a blink, not a sway: it settles
  // between 6 and 16 m (stabilisation, 7 Dec 2026: the road lanterns blinked at distance)
  vec4 swP = vec4(uPivot, 1.0);
#ifdef USE_INSTANCING
  swP = instanceMatrix * swP;
#endif
  float swNear = 1.0 - smoothstep(6.0, 16.0, -(modelViewMatrix * swP).z);
  ax *= aMask * swNear; az *= aMask * swNear;
  transformed -= uPivot;
  float cz = cos(az), sz = sin(az);
  transformed.xy = mat2(cz, sz, -sz, cz) * transformed.xy;
  float cx = cos(ax), sx = sin(ax);
  transformed.yz = mat2(cx, sx, -sx, cx) * transformed.yz;
  transformed += uPivot;
`
    }
    vertexChunk += p.flicker
      ? /* glsl */ `
  // a flame breathing, not blinking (stabilisation, 7 Dec 2026: the user saw the flames as blinks). Two slow noises (the
  // third, at 7x the speed, flashed the surface 20-30 times a second), a gentle, rare gutter, never darker than 55 %, and
  // calmer with distance: a few pixels of fast flicker far away reads as a blink, so from 6 to 16 m it settles to a steady glow
  // breathing, not blinking: however deep or fast a venue asks for, at most +-0.2 of brightness at under 2 cycles a second
  float flkSpd = min(uFlkSpeed, 2.0), flkDepth = min(uFlkDepth, 0.2);
  float fn = 0.7 * aNoise(uTime * flkSpd + aPh * 10.0) + 0.3 * aNoise(uTime * flkSpd * 2.3 + aPh * 20.0);
  float f = clamp((fn - 0.5) * 2.2, -1.0, 1.0);
  float gut = smoothstep(0.82, 0.97, aNoise(uTime * 0.23 + aPh));
  vec4 flkP = vec4(position, 1.0);
#ifdef USE_INSTANCING
  flkP = instanceMatrix * flkP;
#endif
  float flkNear = 1.0 - smoothstep(6.0, 16.0, -(modelViewMatrix * flkP).z);
  vFlick = mix(1.0, max(0.6, uFlkBase + flkDepth * flkNear * (f - 0.4 * gut)), uAnimOn);
${p.flame ? /* glsl */ `
  // the flame breathes with its flicker (taller when brighter) and leans a little, most at the tip
  {
    // merged flames (phase 'cluster'): each its own root and height from aFlkRoot; else the mesh's own
    vec3 fBase = ${phase === 'cluster' ? 'aFlkRoot.xyz' : 'uFlameBase'};
    float fH = ${phase === 'cluster' ? 'aFlkRoot.w' : 'uFlameH'};
    vec3 fp = transformed - fBase;
    float h = clamp(fp.y / fH, 0.0, 1.0);
    float br = (vFlick - 1.0) / max(flkDepth, 0.01);
    fp.y *= 1.0 + uFlameWob * 0.6 * br * uAnimOn * flkNear;
    fp.xz *= 1.0 - uFlameWob * 0.25 * br * uAnimOn * flkNear;
    float lean = uFlameWob * fH * h * h * uAnimOn * flkNear; // settles with distance too (7 Dec 2026)
    fp.x += lean * (0.6 * sin(uTime * 6.3 + aPh * 5.0) + 0.4 * sin(uTime * 13.7 + aPh * 3.0));
    fp.z += lean * (0.6 * cos(uTime * 5.1 + aPh * 4.0) + 0.4 * sin(uTime * 11.3 + aPh * 7.0));
    transformed = fp + fBase;
  }
` : ''}`
      : p.twinkle
        ? /* glsl */ `
  // electric: steady, then now and then a slow, shallow, uneven dip (never a flicker)
  float tw = smoothstep(0.8, 0.97, aNoise(uTime * uTwRate + aPh * 13.0)) * (0.6 + 0.4 * aNoise(uTime * 0.7 + aPh * 5.0));
  vFlick = mix(1.0, 1.0 - uTwDepth * tw, uAnimOn);
`
        : '  vFlick = 1.0;\n'
    // MeshBasicMaterial computes normals only with an env map: there, everything goes in after begin_vertex
    if ((mat as THREE.Material).type === 'MeshBasicMaterial') vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>\n${normalChunk}\n${vertexChunk}`)
    else {
      vs = vs.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normalChunk}`)
      vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexChunk}`)
    }
    shader.vertexShader = vs
    if (p.flicker || p.twinkle) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFlick;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vFlick;')
      if (p.flicker && p.flickerWhole) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= mix(1.0, vFlick, 0.5);\n#include <opaque_fragment>') // half the dim: a lit surface breathes with its flame, it does not blink (7 Dec 2026)
    }
  }
  mat.customProgramCacheKey = () => key
  return mat
}

// ---------------------------------------------------------------------------------------------------------------
// Drifting particles (embers, smoke, incense, steam): a looping GPU particle field. Each particle's age comes from
// uTime and its seed, so the CPU never touches it. Count changes with the quality tier through the draw range only.

const DRIFT_VS = /* glsl */ `
uniform float uTime, uWind, uLife, uRise, uSpread, uGrow, uSize, uCurl, uWindResp, uScale, uOpacity, uBoost;
uniform vec2 uWindDir;
attribute float aSeed;
#ifdef BASED
attribute vec3 aBase;
uniform float uFar;
#endif
varying float vA;
varying float vU;
#include <fog_pars_vertex>
void main() {
  float life = uLife * (0.75 + 0.5 * fract(aSeed * 7.13));
  float age = mod(uTime + aSeed * 37.0, life);
  float u = age / life;
  vec3 p = position * (1.0 + u * uSpread * 6.0);
  p.y += uRise * age * (1.0 + 0.6 * uBoost);
  float c = aSeed * 6.2831;
  p.x += sin(uTime * 0.9 + c + u * 3.0) * uCurl * u;
  p.z += cos(uTime * 0.7 + c * 1.3 + u * 2.5) * uCurl * u;
  p.xz += uWindDir * uWind * uWindResp * age * 0.5;
#ifdef BASED
  p += aBase;
#endif
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = uSize * max(0.08, 1.0 + uGrow * u) * uScale / max(0.1, -mvPosition.z);
  vA = uOpacity * smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.5, 1.0, u)) * (1.0 + uBoost);
#ifdef BASED
  vA *= 1.0 - smoothstep(uFar * 0.6, uFar, distance((modelMatrix * vec4(p, 1.0)).xyz, cameraPosition)); // distance LOD
#endif
  vU = u;
  #include <fog_vertex>
}`

const DRIFT_FS = /* glsl */ `
uniform vec3 uColor;
uniform float uHot;
varying float vA;
varying float vU;
#include <fog_pars_fragment>
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float soft = uHot > 0.5 ? pow(1.0 - r, 1.5) : (1.0 - r * r) * (1.0 - r * r);
  vec3 col = uHot > 0.5 ? mix(uColor * 1.8 + vec3(0.25, 0.2, 0.0), uColor * 0.5, vU) : uColor;
  gl_FragColor = vec4(col, soft * vA);
  #include <fog_fragment>
}`

export function driftMaterial(def: DriftDef, based = false, far = 25): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: based ? { BASED: '' } : {},
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir,
      uLife: { value: def.life }, uRise: { value: def.rise }, uSpread: { value: def.spread }, uGrow: { value: def.grow },
      uSize: { value: def.size }, uCurl: { value: def.curl }, uWindResp: { value: def.windResponse },
      uScale: { value: 800 }, uOpacity: { value: def.opacity }, uBoost: { value: 0 },
      uColor: { value: new THREE.Color(def.color) }, uHot: { value: def.blending === 'add' ? 1 : 0 }, uFar: { value: far },
    },
    vertexShader: DRIFT_VS, fragmentShader: DRIFT_FS, fog: true,
    transparent: true, depthWrite: false,
    blending: def.blending === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
}

/** Particle seeds and start offsets in a small disc (radius from def.spread). Built once; count = max for the tier. */
export function driftGeometry(count: number, radius: number, seed = 1): THREE.BufferGeometry {
  const pos = new Float32Array(count * 3), s = new Float32Array(count)
  let h = seed * 9301 + 49297
  const rnd = () => ((h = (h * 9301 + 49297) % 233280) / 233280)
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rnd() * radius * 0.3; pos[i * 3 + 2] = Math.sin(a) * r
    s[i] = rnd()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 4)
  return g
}

// ---------------------------------------------------------------------------------------------------------------
// Flames: crossed quads with a noise flame in the fragment shader, additive. uInt > 1 flares (fire.stoke).

const FLAME_VS = /* glsl */ `
uniform float uTime, uWind, uSeed;
uniform vec2 uWindDir;
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec3 p = position;
  float k = uv.y * uv.y;
  p.x += sin(uTime * 3.1 + uSeed) * 0.04 * k + uWindDir.x * uWind * 0.12 * k;
  p.z += uWindDir.y * uWind * 0.12 * k;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

const FLAME_FS = /* glsl */ `
uniform float uTime, uSeed, uInt;
varying vec2 vUv;
#include <fog_pars_fragment>
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return 0.55 * n2(p) + 0.3 * n2(p * 2.1) + 0.15 * n2(p * 4.3); }
void main() {
  float t = uTime * 1.5 + uSeed;
  float n = fbm(vec2(vUv.x * 3.0 + uSeed, vUv.y * 2.2 - t * 1.7));
  float y = vUv.y;
  float width = 0.48 * pow(max(0.0, 1.0 - y), 0.75) * (0.75 + 0.5 * n);
  float dx = abs(vUv.x - 0.5 + (n - 0.5) * 0.3 * y);
  float m = smoothstep(width, width * 0.25, dx) * smoothstep(0.0, 0.06, y) * (1.0 - smoothstep(0.35 + 0.45 * n, 1.0, y));
  vec3 col = mix(vec3(0.9, 0.22, 0.04), vec3(1.0, 0.72, 0.32), m * m * m);
  gl_FragColor = vec4(col * m * uInt * 1.05, m);
  #include <fog_fragment>
}`

export function flameMaterial(seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir,
      uSeed: { value: seed }, uInt: { value: 1 },
    },
    vertexShader: FLAME_VS, fragmentShader: FLAME_FS, fog: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  })
}

/** Steam over many cups in one draw call: `per` particles per cup, each with the cup's rim as its base. */
export function steamGeometry(cups: [number, number, number][], per: number, radius: number, seed = 1): THREE.BufferGeometry {
  const n = cups.length * per
  const pos = new Float32Array(n * 3), base = new Float32Array(n * 3), s = new Float32Array(n)
  let h = seed * 9301 + 49297
  const rnd = () => ((h = (h * 9301 + 49297) % 233280) / 233280)
  for (let c = 0; c < cups.length; c++) for (let k = 0; k < per; k++) {
    const i = c * per + k, a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = Math.sin(a) * r
    base.set(cups[c], i * 3)
    s[i] = rnd()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1))
  g.computeBoundingSphere()
  const b = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(base, 3))
  g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 0.6
  return g
}
