/**
 * The town-wide natural snow and footpath material (user priority, 6 Dec 2026): ONE shared shader chunk with
 * parameters (config/groundPresets.json), never hard-coded per venue. Any ground mesh can use it: the terrain uses it
 * now (inside the street sample until the rollout is approved); the Whispering Garden, courtyards and trails adopt it
 * by adding the chunk and its uniforms to their own MeshStandardMaterial (see `naturalGroundUniforms`).
 *
 * What it draws, from data made with the terrain (tools/terrain/ground_masks.py; regenerated when the placement changes):
 * - paths that appear and disappear under the snow: irregular matte stones (two sizes, subtle relief, grey-earthy) and
 *   compacted earth; snow takes whole stones at the path's edge, so the edge is uneven, never an outline;
 * - trodden, packed snow and worn bare stone where people walk most (usage mask from the path graph, not a band);
 * - drifts against buildings, walls, boulders, furniture and trunks (deeper on the shaded side), thin snow under crowns
 *   (needles and earth show), patches of grass, moss and soil;
 * - sparse, varied footprints (none on the low tier);
 * - anti-tiling: the snow, earth and grass maps are sampled twice (turned and rescaled) and blended by large-scale noise.
 * Walking is unaffected: the look only; navigation uses the terrain and the path graph.
 */
import * as THREE from 'three';
import presetsFile from '../config/groundPresets.json';

export const GROUND_PRESETS = presetsFile;
type Preset = (typeof presetsFile.presets)['street'];

/** Preset parameters as three vec4 arrays (order: open, street, square, lane, courtyard, garden, trail) (pure). */
export function presetUniforms(file = presetsFile): { NG0: THREE.Vector4[]; NG1: THREE.Vector4[]; NG2: THREE.Vector4[] } {
  const list = file.order.map((k) => (file.presets as Record<string, Preset>)[k]);
  return {
    NG0: list.map((p) => new THREE.Vector4(p.stoneScale, p.paved, p.snow, p.jointSnow)),
    NG1: list.map((p) => new THREE.Vector4(p.trodden, p.prints, p.exposed, p.ragged)),
    NG2: list.map((p) => new THREE.Vector4(p.tint[0], p.tint[1], p.tint[2], p.relief)),
  };
}

/**
 * The snow's light pass in a MeshStandardMaterial fragment shader that already has the chunk: the snow map's twig grooves
 * are taken out of the normal map where the colour lost them, and after lighting the snow is shaded (cool shade, warm
 * lamp glow, sparkle). Apply after the caller's own replacements. wpos: a vec3 expression of the world position.
 */
export function withSnowLight(fragmentShader: string, wpos: string): string {
  return fragmentShader
    .replace('#include <normal_fragment_maps>', 'vec3 ngN0 = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(ngN0, normal, ngGroove));')
    .replace('#include <opaque_fragment>', `outgoingLight = ngSnowLight(outgoingLight, reflectedLight.directDiffuse, reflectedLight.indirectDiffuse, diffuseColor.rgb, ${wpos}, ngSnowW);\n#include <opaque_fragment>`);
}

/** Uniforms a material needs for the chunk (textures are filled in when they load). */
export function naturalGroundUniforms(ground: THREE.Texture, classes: THREE.Texture, box: THREE.Vector4) {
  const p = presetUniforms();
  return { uGround: { value: ground }, uClasses: { value: classes }, uGroundBox: { value: box }, uStraw: { value: null as THREE.Texture | null },
    uNG0: { value: p.NG0 }, uNG1: { value: p.NG1 }, uNG2: { value: p.NG2 } };
}

/**
 * GLSL (fragment, after `#include <common>`): the lying-snow look shared by the natural ground and the venues' own snow
 * (no samplers needed). Define NG_LOW for the low tier (no sparkle, one relief octave).
 */
export const SNOW_LIGHT_GLSL = /* glsl */ `
vec2 ngTilt = vec2(0.0); float ngRough = 0.95; // set by naturalGround(), used by the normal and roughness chunks
// set by naturalGround(): how much of this pixel is fresh lying snow (blue shade, sparkle) and how much of the snow map's
// normal to keep (its dark twig marks are taken out of both colour and relief)
float ngSnowW = 0.0, ngGroove = 1.0, ngHum = 0.5; // ngHum: the hummock height (0..1) from ngSnowSlope
float ngH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// smooth value noise (bilinear between hashed corners): no hard-edged cells anywhere
float ngVN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ngH(i), ngH(i + vec2(1.0, 0.0)), f.x), mix(ngH(i + vec2(0.0, 1.0)), ngH(i + vec2(1.0, 1.0)), f.x), f.y); }
// a sine-free hash (stable at large world coordinates: the sparkle cells are 3.5 cm)
vec3 ngH33(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
// value noise with its analytic gradient (x: value, yz: d/dx, d/dy): soft relief without extra texture reads
vec3 ngVNd(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = ngH(i), b = ngH(i + vec2(1.0, 0.0)), c = ngH(i + vec2(0.0, 1.0)), d = ngH(i + vec2(1.0, 1.0)), k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * vec2(b - a + k * u.y, c - a + k * u.x)); }
/*
 * The one lying-snow look (snow-on-the-ground realism pass, 11 Dec 2026), shared by the ground and the venues' own snow:
 * - one snow white for the whole town (NG_SNOW, linear albedo; the venues' pads used to be a brighter flat white);
 * - the library snow map only as a fine grain: its dark twig squiggles are lifted out (colour) and its grooves are
 *   taken out of the normal map where they are (ngGroove), so no ink-like scribbles or contour streaks;
 * - soft relief: wind-rounded hummocks (2-3 m), smaller lumps and faint wind ripples, as a normal tilt, so the light
 *   shades the snow (no flat single tone);
 * - after lighting (ngSnowLight): shade turns cool blue, lamp-lit snow keeps its warmth with a soft glow, and a sparse
 *   sparkle of crystals that only changes when the camera moves (fixed per world cell, faded before it gets sub-pixel).
 */
const vec3 NG_SNOW = vec3(0.52, 0.54, 0.575);
// the snow's relief as a world-space slope (dh/dx, dh/dz); drift: the drift mask (rounder, fuller shapes)
vec2 ngSnowSlope(vec2 wp, float drift) {
  // pillows: rounded (smoothstep-shaped) mounds 2 m across on broad 5 m swells, fuller in drifts
  vec3 a = ngVNd(wp / 1.9) * vec3(1.0, 1.0 / 1.9, 1.0 / 1.9);
  vec3 m = ngVNd(mat2(0.8, -0.6, 0.6, 0.8) * wp / 4.7 + 3.1) * vec3(1.0, 1.0 / 4.7, 1.0 / 4.7);
  float pa = 6.0 * a.x * (1.0 - a.x);
  ngHum = (a.x * a.x * (3.0 - 2.0 * a.x)) * 0.6 + m.x * 0.4;
  vec2 g = a.yz * pa * (0.2 + 0.3 * drift) + m.yz * 0.55;
#ifndef NG_LOW
  vec3 b = ngVNd(wp / 0.75 + 7.3) * vec3(1.0, 1.0 / 0.75, 1.0 / 0.75);
  g += b.yz * 0.05;
  // soft crumbly lumps a few cm across (instead of the tiled snow normal map)
  vec3 c = ngVNd(mat2(0.6, 0.8, -0.8, 0.6) * wp / 0.21 + 1.7) * vec3(1.0, 1.0 / 0.21, 1.0 / 0.21);
  g += c.yz * 0.011;
  // faint wind ripples across the prevailing wind, broken up by the hummocks
  vec2 wd = vec2(0.8, 0.6); float ph = dot(wp, wd) * 5.5 + a.x * 6.0;
  g += wd * cos(ph) * 5.5 * 0.006 * smoothstep(0.35, 0.75, a.x);
#endif
  return g;
}
// after lighting: cool shade, warm lamp-lit glow, sparse sparkle. w: lying-snow weight; wpos: world (or local) position
vec3 ngSnowLight(vec3 col, vec3 direct, vec3 indirect, vec3 albedo, vec3 wpos, float w) {
#ifndef NG_LOW
  vec2 sc = wpos.xz / 0.035;
  float fp = length(fwidth(sc)); // (derivatives before any branch)
#endif
  if (w < 0.01) return col;
  float dl = dot(direct, vec3(0.2126, 0.7152, 0.0722)), il = dot(indirect, vec3(0.2126, 0.7152, 0.0722));
  float lit = dl / (dl + il + 1e-4);
  // in shade the snow takes the sky's blue (a touch stronger than the ambient alone gives)
  vec3 shade = mix(vec3(0.86, 0.93, 1.12), vec3(1.0), smoothstep(0.08, 0.6, lit));
  col *= mix(vec3(1.0), shade, w);
  // fluffy snow scatters light into its own shade: softer, lighter shading than a hard surface
  col += albedo * indirect * vec3(0.1, 0.11, 0.13) * w;
  // light scatters inside the snow: warm lamplight blooms softly round its pool
  col += direct * vec3(0.10, 0.06, 0.02) * w;
#ifndef NG_LOW
  if (fp < 0.6) {
    vec3 h = ngH33(floor(sc));
    // one crystal per cell at its own spot, drawn about a pixel wide whatever the distance
    float r = clamp(fp * 0.75, 0.08, 0.4);
    float spot = 1.0 - smoothstep(r * 0.4, r, length(fract(sc) - (0.2 + 0.6 * h.xy)));
    // its facet flashes for some view directions only: fixed while the camera is still, it twinkles as the view moves
    vec3 V = normalize(cameraPosition - wpos);
    float phase = dot(V, normalize(h - 0.5)) * 60.0 + h.z * 40.0;
    float glint = smoothstep(0.9, 1.0, sin(phase) * 0.5 + 0.5) * step(0.6, h.z) * spot;
    float irr = (dl + il) / max(dot(albedo, vec3(0.333)), 0.05);              // how much light reaches the snow here
    col += vec3(0.95, 0.97, 1.0) * glint * min(irr, 2.5) * 0.8 * w * (1.0 - smoothstep(0.3, 0.6, fp));
  }
#endif
  return col;
}
`;

/**
 * GLSL (fragment, after `#include <common>`). Needs the caller's samplers uSnow, uForest, uRock, uMacro too.
 * Define NG_LOW for the low tier (one map sample, no footprints).
 */
export const NATURAL_GROUND_GLSL = /* glsl */ `
${SNOW_LIGHT_GLSL}
uniform sampler2D uGround, uClasses, uStraw; uniform vec4 uGroundBox; uniform vec4 uNG0[7], uNG1[7], uNG2[7];
vec3 ngSnowAlbedo(vec2 wp, float big, float macro) {
  // only the map's fine grain (high-passed: its blotches and twig marks would show its 3.2 m tiling from above), in a
  // turned frame that drifts with a slow noise so no two tiles line up
  vec2 uv = mat2(0.8, -0.6, 0.6, 0.8) * wp / 3.2 + vec2(ngVN(wp / 23.0), ngVN(wp / 19.0 + 4.0)) * 0.9;
  float l = dot(texture2D(uSnow, uv).rgb, vec3(0.333)), lb = dot(texture2D(uSnow, uv, 5.0).rgb, vec3(0.333));
  ngGroove = 1.0;
  float grain = clamp((l - lb) * 0.8, -0.03, 0.05);
  // mid-scale tone from noise (aperiodic), with the large-scale macro
  float tone = ngVN(wp / 6.3) * 0.6 + ngVN(mat2(0.6, 0.8, -0.8, 0.6) * wp / 2.1) * 0.4;
  return NG_SNOW * (1.0 + grain) * mix(0.95, 1.03, tone) * mix(0.94, 1.03, smoothstep(0.25, 0.75, macro));
}
vec3 ngHash3(vec2 p) { vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9))); return fract(sin(q) * 43758.5453); }
// x: distance to the stone's edge (cell units), y, z: the stone's own random values
vec3 ngStones(vec2 x) {
  vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0); float md = 8.0; vec3 id = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec3 h = ngHash3(n + g); vec2 r = g + 0.15 + 0.7 * h.xy - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; id = h; }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j)); vec2 r = g + 0.15 + 0.7 * ngHash3(n + g).xy - f;
    if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(md, id.z, id.x);
}
// anti-tiling: the map twice, the second turned and rescaled, blended by large-scale noise
vec3 ngStoch(sampler2D t, vec2 uv, float w) {
#ifdef NG_LOW
  return texture2D(t, uv).rgb;
#else
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.71 + vec2(0.37, 0.61);
  return mix(texture2D(t, uv).rgb, texture2D(t, uv2).rgb, smoothstep(0.3, 0.7, w));
#endif
}
// sparse footprints, each its own size and turn (never a repeated pattern)
float ngPrints(vec2 wp, float density) {
#ifdef NG_LOW
  return 0.0;
#else
  if (density < 0.01) return 0.0;
  vec2 c = floor(wp / 0.8); vec3 h = ngHash3(c + 5.3);
  if (h.x > density) return 0.0;
  vec2 d = wp / 0.8 - c - (0.15 + 0.7 * h.yz);
  float a = ngH(c + 11.0) * 6.283; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
  float e = length(d / vec2(0.075 + 0.02 * h.y, 0.16 + 0.03 * h.z));
  return (1.0 - smoothstep(0.6, 1.0, e)) * (0.6 + 0.4 * h.z);
#endif
}
vec3 naturalGround(vec2 wp, vec4 sp, float macro, vec3 rockTex) {
  vec2 guv = (wp - uGroundBox.xy) / uGroundBox.zw;
  bool inMap = guv.x > 0.0 && guv.y > 0.0 && guv.x < 1.0 && guv.y < 1.0;
  vec4 gm = inMap ? texture2D(uGround, guv) : vec4(0.0);
  vec4 gc = inMap ? texture2D(uClasses, guv) : vec4(0.0);
  // class weights; the parameters blend between them (one stone pattern, no seams between classes)
  float paveCut = 1.0 - max(sp.r, sp.b);
  float w1 = sp.r, w2 = sp.b, w3 = sp.g * (1.0 - gc.b), w6 = gc.b, w4 = gc.g * paveCut * (1.0 - w3), w5 = gc.r * paveCut * (1.0 - w3);
  float wsum = w1 + w2 + w3 + w4 + w5 + w6, w0 = max(0.0, 1.0 - wsum), wt = w0 + wsum;
  vec4 P0 = (uNG0[0] * w0 + uNG0[1] * w1 + uNG0[2] * w2 + uNG0[3] * w3 + uNG0[4] * w4 + uNG0[5] * w5 + uNG0[6] * w6) / wt;
  vec4 P1 = (uNG1[0] * w0 + uNG1[1] * w1 + uNG1[2] * w2 + uNG1[3] * w3 + uNG1[4] * w4 + uNG1[5] * w5 + uNG1[6] * w6) / wt;
  vec4 P2 = (uNG2[0] * w0 + uNG2[1] * w1 + uNG2[2] * w2 + uNG2[3] * w3 + uNG2[4] * w4 + uNG2[5] * w5 + uNG2[6] * w6) / wt;
  float usage = gm.r, drift = gm.g, canopy = gm.b, exposed = gm.a, pathness = clamp(wsum, 0.0, 1.0);
  float big = texture2D(uMacro, wp / 53.0).r;
  // snow: fresh, and packed where people walk (greyer, smoother, a little dirty), with sparse footprints
  vec3 fresh = ngSnowAlbedo(wp, big, macro);
  float trod = clamp(usage * P1.x, 0.0, 1.0);
  vec3 earth = ngStoch(uForest, wp / 2.6, big);
  // packed snow: greyer and a little bluish (compressed, icy), only lightly soiled
  vec3 packed = mix(fresh * vec3(0.8, 0.82, 0.87), earth * 0.75, 0.08);
  vec3 snowCol = mix(fresh, packed, smoothstep(0.08, 0.75, trod));
  snowCol *= 1.0 - 0.1 * ngPrints(wp, clamp(usage * P1.y * 2.0, 0.0, 0.5));
  // what shows where the snow is thin: needles and earth under crowns; grass, moss or soil in open patches
  vec3 litter = mix(earth * vec3(0.55, 0.5, 0.42), earth * vec3(0.42, 0.36, 0.3), macro);
  vec3 grass = ngStoch(uStraw, wp / 1.7, big) * vec3(0.6, 0.55, 0.42);
  vec3 moss = earth * vec3(0.42, 0.52, 0.32), soil = earth * vec3(0.45, 0.41, 0.37);
  float n1 = ngVN(mat2(0.8, -0.6, 0.6, 0.8) * wp / 3.1), n2 = ngVN(wp / 1.9 + 5.3);
  vec3 patchCol = mix(mix(grass, moss, smoothstep(0.35, 0.65, n1)), soil, smoothstep(0.55, 0.8, n2) * 0.7);
  vec3 bare = mix(patchCol, litter, canopy);
  // a soil and needle ring right under the trunk (canopy mask strongest at the trunk)
  bare = mix(bare, litter * 0.8, smoothstep(0.75, 0.95, canopy) * 0.6);
  float snowAmt = 1.0 - canopy * 0.42 - smoothstep(0.8, 0.97, canopy) * 0.5 - exposed * P1.z * 0.5 - trod * (1.0 - P0.y) * 0.75 + drift * 0.45 + (big - 0.5) * 0.2;
  // thin snow first lets the ground through in specks, then in patches: no hard outlines
  float snowCover = smoothstep(0.15, 0.7, snowAmt + (macro - 0.5) * 0.35 + (ngVN(wp * 9.0) - 0.5) * 0.12);
  vec3 col = mix(bare, snowCol, snowCover);
  // the shoulder: gravel and earth fill the road's edge, broken up by noise (no border between snow, soil and stone);
  // mostly snow-dusted, so it reads as a soft margin, not a brown smear
  float shoulder = smoothstep(0.02, 0.22, pathness) * (1.0 - smoothstep(0.4, 0.85, pathness));
  float grit = ngVN(mat2(0.6, 0.8, -0.8, 0.6) * wp * 1.3) * 0.7 + ngVN(wp * 18.0) * 0.3;
  vec3 gravel = mix(earth * vec3(0.62, 0.57, 0.5), rockTex * 0.55, step(0.55, ngVN(wp * 11.0)));
  float shoulderW = shoulder * smoothstep(0.42, 0.62, grit) * (1.0 - drift) * 0.55;
  col = mix(col, mix(gravel, snowCol, 0.4), shoulderW);
  // lying snow: what the light pass shades blue and makes sparkle (fresh snow, not the packed walking line)
  ngSnowW = snowCover * (1.0 - smoothstep(0.1, 0.8, trod) * 0.7) * (1.0 - shoulderW);
  // stones: mostly 25-50 cm with a few larger flags; snow eats them stone by stone away from the walking line
  if (P0.y > 0.01 && pathness > 0.01) {
    vec2 warp = (vec2(texture2D(uMacro, wp / 3.1).r, texture2D(uMacro, wp / 2.7 + 0.5).g) - 0.5) * 0.45 * P0.x;
    vec3 sa = ngStones((wp + warp) / P0.x), sb = ngStones((wp + warp * 1.6) / (P0.x * 2.4));
    vec3 s = (sb.y > 0.86 && sb.x > 0.05) ? sb : sa;                // an occasional larger flag
    float edge = s.x + (texture2D(uMacro, wp * 1.7).b - 0.5) * 0.06;  // chipped, irregular edges
    vec3 stoneCol = P2.rgb * (0.76 + 0.44 * rockTex.r) * mix(0.88, 1.08, s.y);
    stoneCol *= mix(vec3(1.0), vec3(1.03, 1.0, 0.95), step(0.78, s.z)) * mix(vec3(1.0), vec3(0.95, 0.98, 1.02), step(s.z, 0.18));
    stoneCol *= mix(1.0 - P2.a, 1.0, smoothstep(0.0, 0.2, edge));      // soft ambient occlusion at the edges
    float damp = smoothstep(0.58, 0.8, ngVN(wp / 2.4 + 9.1));
    stoneCol *= (1.0 - 0.16 * damp) * (0.95 + 0.1 * ngVN(wp * 40.0));  // damp patches, grit
    float polish = trod * smoothstep(0.06, 0.18, edge);                  // the polished walking line
    stoneCol = mix(stoneCol, stoneCol * 1.07 + 0.015, polish * 0.45);
    float cover = clamp(P0.z + drift * 0.8 - trod * 0.95 + (1.0 - pathness) * P1.w + (big - 0.5) * 0.3, 0.0, 1.0);
    // snow lies in the joints and along the stones' edges first and melts off their crowns; its margin on a stone is
    // ragged (never the stone's polygon outline)
    float crown = s.y * 0.32 + smoothstep(0.0, 0.2, edge) * 0.3 + (ngVN(wp * 2.3) - 0.5) * 0.55 + (ngVN(wp * 9.0) - 0.5) * 0.16 + 0.07;
    float shows = pathness * step(s.z, P0.y + 0.001) * smoothstep(cover - 0.16, cover + 0.16, crown);
    // scattered stones (trails, gardens: little paving) are partly buried: only their soft-edged crowns show, mid-grey,
    // dusted with snow, never dark flat shards
    float buried = 1.0 - P0.y;
    shows *= mix(1.0, smoothstep(0.05, 0.2, edge), buried);
    stoneCol = mix(stoneCol, stoneCol * 1.45 + 0.03, buried * 0.6);
    stoneCol = mix(stoneCol, snowCol, buried * 0.22 * smoothstep(0.1, 0.25, edge));
    // thin, soft joints filled with earth, moss and snow (not dark lines)
    float earthL = dot(earth, vec3(0.333));
    vec3 jfill = mix(vec3(earthL) * vec3(0.62, 0.58, 0.53), vec3(earthL) * vec3(0.5, 0.56, 0.44), smoothstep(0.4, 0.7, texture2D(uMacro, wp / 1.9).g)); // grey-brown earth, a little moss
    jfill = mix(jfill, snowCol, P0.w * (1.0 - 0.7 * trod) * smoothstep(0.35, 0.65, ngVN(wp * 5.0)));
    vec3 paved = mix(stoneCol, jfill, (1.0 - smoothstep(0.0, 0.06, edge)) * 0.4);
    // a thin, broken dusting where the snow thins out over a stone (feathered, never a cut-out polygon)
    float dust = smoothstep(0.55, 0.9, ngVN(wp * 47.0) * 0.5 + ngVN(wp * 4.5) * 0.5);
    paved = mix(paved, snowCol, (0.24 + dust * 0.3) * (1.0 - trod * 0.6));
    col = mix(col, paved, shows);
    // each stone sits a little differently (normal), polished stone is less rough, damp stone darker and smoother
    ngTilt = (vec2(s.y, s.z) - 0.5) * 0.18 * shows + vec2(dFdx(edge), dFdy(edge)) * 0.0;
    ngRough = mix(0.95, 0.72, max(polish * 0.8, damp * 0.6) * shows);
    ngSnowW *= 1.0 - shows;
  }
  // fresh drifts on top, brightest against the shaded side
  float driftW = smoothstep(0.0, 0.7, drift) * 0.6 * (1.0 - trod);
  col = mix(col, fresh * 1.05, driftW);
  col *= mix(vec3(1.0), vec3(0.93, 0.95, 1.0), smoothstep(0.1, 0.35, drift) * (1.0 - smoothstep(0.35, 0.7, drift)) * 0.8);
  ngSnowW = max(ngSnowW, driftW);
  // the snow's soft relief (hummocks, lumps, wind ripples) where it lies; the map's grooves go with its twig marks
  ngTilt -= ngSnowSlope(wp, drift) * ngSnowW;
  // wind-packed crests a little brighter, hollows a little greyer-blue: the relief reads even in flat ambient light
  col *= mix(vec3(1.0), mix(vec3(0.86, 0.9, 0.97), vec3(1.05), ngHum), ngSnowW);
  ngGroove = mix(1.0, ngGroove, ngSnowW);
  return col;
}`;

/** Venue and prop snow that should read as the same lying snow as the ground (material names). */
export const LYING_SNOW_MATERIALS = new Set(['snow', 'hof_snow', 'shops_snow', 'garden_snow']);
const SNOW_ALBEDO = new THREE.Color().setRGB(0.52, 0.54, 0.575); // NG_SNOW (linear)

/**
 * The venues' own snow (porch and site pads, path edges, roof snow) as the town's one lying snow: the same white, the
 * same soft relief on the flat parts, the same cool shade, lamp glow and sparkle. Patches each material once, in place
 * (no new meshes or draw calls); call before the venue's shaders are compiled. Returns how many materials changed.
 */
export function matchLyingSnow(root: THREE.Object3D, low = false): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const m = mat as THREE.MeshStandardMaterial;
      if (!m?.isMeshStandardMaterial || m.userData.lyingSnow || !LYING_SNOW_MATERIALS.has(m.name)) continue;
      m.userData.lyingSnow = true; n++;
      m.color.copy(SNOW_ALBEDO);
      if (low) m.defines = { ...m.defines, NG_LOW: '' };
      const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = (s, r) => {
        prev(s, r);
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vNgSW;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_INSTANCING\nvNgSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvNgSW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
        s.fragmentShader = withSnowLight(s.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vNgSW;\n${SNOW_LIGHT_GLSL}`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float up = smoothstep(0.55, 0.9, (vec4(normal, 0.0) * viewMatrix).y); ngSnowW = 1.0;
  vec2 t = -ngSnowSlope(vNgSW.xz, 0.0) * up; normal = normalize(normal + (viewMatrix * vec4(t.x, 0.0, t.y, 0.0)).xyz); }`), 'vNgSW');
      };
      m.customProgramCacheKey = () => `${prevKey()}|lying-snow-v1${low ? '-low' : ''}`;
      m.needsUpdate = true;
    }
  });
  return n;
}
