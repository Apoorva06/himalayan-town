/**
 * GLSL added to three.js's MeshStandardMaterial through onBeforeCompile.
 * The downloaded textures give the base surface; ageing, cracks, knots, scratches, moss, moisture,
 * sun-bleaching and snow are generated here from noise, so no extra texture maps are downloaded.
 * World position is in metres (y up); vPgUv is the material's tiled UV (grain runs along v).
 *
 * Two users of the same code: the detailed house (one material per kit material, scalar uniforms)
 * and the medium/distant houses (one material, values mixed per pixel by the baked weights atlas).
 */

export const VERTEX_PARS = /* glsl */ `
uniform mat3 pgUvMatrix;
varying vec2 vPgUv;
varying vec3 vPgPos;
varying vec3 vPgNormal;
`;

export const VERTEX_UV = /* glsl */ `
vPgUv = (pgUvMatrix * vec3(uv, 1.0)).xy;
#ifdef USE_MAP
  vMapUv = vPgUv;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv = vPgUv;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = vPgUv;
#endif
#ifdef USE_METALNESSMAP
  vMetalnessMapUv = vPgUv;
#endif
#ifdef USE_AOMAP
  vAoMapUv = vPgUv;
#endif
`;

export const VERTEX_WORLD = /* glsl */ `
vPgPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vPgNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

/** Noise, varyings and snow settings shared by both materials. pgS is the seed in use for this pixel. */
export const SHARED_PARS = /* glsl */ `
uniform float pgSeed;
uniform float pgSnowCoverage, pgSnowThickness, pgSnowDistribution, pgSnowSoftness, pgSnowLedges;
varying vec2 vPgUv;
varying vec3 vPgPos;
varying vec3 vPgNormal;
float pgS;

float pgHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + pgS) * 43758.5453); }
float pgHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7)) + pgS) * 43758.5453); }
float pgNoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(pgHash2(i), pgHash2(i + vec2(1, 0)), u.x), mix(pgHash2(i + vec2(0, 1)), pgHash2(i + vec2(1, 1)), u.x), u.y);
}
float pgNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pgHash3(i), pgHash3(i + vec3(1, 0, 0)), u.x), mix(pgHash3(i + vec3(0, 1, 0)), pgHash3(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(pgHash3(i + vec3(0, 0, 1)), pgHash3(i + vec3(1, 0, 1)), u.x), mix(pgHash3(i + vec3(0, 1, 1)), pgHash3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float pgFbm(vec3 p) { return 0.5 * pgNoise3(p) + 0.3 * pgNoise3(p * 2.03) + 0.2 * pgNoise3(p * 4.11); }
`;

/** The detailed house: one value per material. pgRoof = 1 on slate (snow settles fully), 0 elsewhere (ledges setting). */
export const NEAR_PARS = /* glsl */ `
uniform float pgBrightness, pgSaturation, pgAge, pgCracks, pgKnots, pgScratches;
uniform float pgMoss, pgMoisture, pgFade, pgPolish, pgRoof;
${SHARED_PARS}
`;

/** Runs after the colour texture is sampled. Leaves masks for the roughness step below. */
export const FRAGMENT_COLOUR = /* glsl */ `
vec3 pgN = normalize(vPgNormal);
float pgUp = pgN.y;
float pgLarge = pgFbm(vPgPos * 0.8);
float pgSmall = pgFbm(vPgPos * 3.7 + 11.0);
vec3 pgCol = diffuseColor.rgb * pgBrightness;
float pgLum = dot(pgCol, vec3(0.2126, 0.7152, 0.0722));
pgCol = mix(vec3(pgLum), pgCol, pgSaturation);

// ageing: weathered timber and stone turn silver-grey in broad patches
float pgAgeMask = clamp(pgAge * (0.45 + 0.75 * pgLarge), 0.0, 1.0);
pgCol = mix(pgCol, vec3(pgLum * 0.75 + 0.1) * vec3(0.97, 0.98, 1.02), pgAgeMask);

// sun-bleaching: exposed, upward and outward surfaces fade first
float pgFadeMask = clamp(pgFade * (0.35 + 0.45 * max(pgUp, 0.0) + 0.5 * (pgSmall - 0.4)), 0.0, 1.0);
pgCol = mix(pgCol, pgCol * 0.6 + vec3(0.16, 0.14, 0.12), pgFadeMask);

// cracks: thin dark splits along the grain (v), broken into segments
float pgRidge = 1.0 - abs(pgNoise2(vec2(vPgUv.x * 28.0, vPgUv.y * 1.6)) * 2.0 - 1.0);
float pgSegment = smoothstep(0.45, 0.7, pgNoise2(vec2(vPgUv.x * 9.0, vPgUv.y * 2.2) + 4.0));
float pgCrack = pgCracks * smoothstep(0.93, 0.985, pgRidge) * pgSegment;
pgCol *= 1.0 - 0.75 * pgCrack;

// knots: sparse dark ellipses with a lighter ring, stretched along the grain
vec2 pgKp = vec2(vPgUv.x * 4.0, vPgUv.y * 1.6);
vec2 pgCell = floor(pgKp);
vec2 pgCentre = vec2(pgHash2(pgCell + 3.1), pgHash2(pgCell + 7.7)) * 0.6 + 0.2;
float pgR = length((fract(pgKp) - pgCentre) * vec2(1.0, 2.6));
float pgHas = step(1.0 - pgKnots * 0.55, pgHash2(pgCell));
float pgKnot = pgHas * (1.0 - smoothstep(0.05, 0.11, pgR));
float pgRing = pgHas * (smoothstep(0.1, 0.13, pgR) - smoothstep(0.15, 0.24, pgR));
pgCol = mix(pgCol, pgCol * 0.3, pgKnot);
pgCol *= 1.0 - 0.25 * pgRing;

// scratches: short light strokes at random angles
vec2 pgSp = vPgUv * 9.0;
vec2 pgSc = floor(pgSp);
vec2 pgSf = fract(pgSp) - 0.5;
float pgA = pgHash2(pgSc + 1.7) * 6.2831;
vec2 pgDir = vec2(cos(pgA), sin(pgA));
float pgAcross = abs(dot(pgSf, vec2(-pgDir.y, pgDir.x)));
float pgScratch = step(pgHash2(pgSc + 5.3), pgScratches * 0.8) * (1.0 - smoothstep(0.004, 0.014, pgAcross)) * step(abs(dot(pgSf, pgDir)), 0.33);
pgCol = mix(pgCol, pgCol * 1.5 + 0.06, 0.65 * pgScratch);

// moisture: darker, glossier near the ground and in vertical run-off streaks
float pgStreak = smoothstep(0.55, 0.8, pgFbm(vec3(vPgPos.x * 3.0, vPgPos.y * 0.35, vPgPos.z * 3.0)));
float pgWet = clamp(pgMoisture * ((1.0 - smoothstep(0.0, 1.8, vPgPos.y)) * (0.6 + 0.5 * pgSmall) + 0.45 * pgStreak), 0.0, 1.0);
pgCol *= 1.0 - 0.45 * pgWet;

// moss: on upward faces, low and damp places, in patches
float pgMossField = pgLarge * 0.6 + pgSmall * 0.4 + 0.35 * max(pgUp, 0.0) + 0.25 * (1.0 - smoothstep(0.0, 2.5, vPgPos.y));
float pgMossMask = pgMoss > 0.001 ? smoothstep(1.05 - pgMoss * 0.75, 1.2 - pgMoss * 0.75, pgMossField) : 0.0;
pgCol = mix(pgCol, mix(vec3(0.10, 0.15, 0.04), vec3(0.24, 0.28, 0.08), pgSmall), pgMossMask * 0.9);

// snow: settles on faces that point up, plus noise. With distribution 0.5, softness 0.25 and thickness 1
// this is exactly the slate snow of the first playground (coverage = the old slate "snow" value).
float pgSnowField = pgUp * (0.5 + pgSnowDistribution) + (pgLarge - 0.5) * 1.4 * (1.0 - pgSnowDistribution)
  + pgSnowCoverage * 1.1 - 0.95;
float pgSnowMask = pgSnowCoverage > 0.001
  ? smoothstep(0.0, pgSnowSoftness, pgSnowField) * pgSnowThickness * mix(pgSnowLedges, 1.0, pgRoof) : 0.0;
pgCol = mix(pgCol, vec3(0.92, 0.94, 0.98), pgSnowMask);

diffuseColor.rgb = pgCol;
`;

export const FRAGMENT_ROUGHNESS = /* glsl */ `
roughnessFactor = clamp(roughnessFactor * (1.0 - 0.8 * pgPolish) + 0.25 * pgMossMask + 0.2 * pgCrack + 0.1 * pgAgeMask
  - 0.5 * pgWet - 0.15 * pgSnowMask, 0.04, 1.0);
`;

/* ---------- medium and distant houses ---------- */

export const FAR_VERTEX_PARS = /* glsl */ `
attribute vec2 pgWorldUv;
attribute vec2 pgGrain;
varying vec2 vPgUv;
varying vec3 vPgPos;
varying vec3 vPgNormal;
varying float vPgGrain;
`;

export const FAR_VERTEX = /* glsl */ `
vPgUv = pgWorldUv;
vPgGrain = pgGrain.x;
vPgPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vPgNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

/** Per-slot values as vec4 (x timber, y carved wood, z stone, w slate), the weights atlas channel order. */
export const FAR_PARS = /* glsl */ `
uniform sampler2D fWeights, fTex0, fTex1, fTex2, fTex3, fOrm0, fOrm1, fOrm2, fOrm3;
uniform vec4 fAoStrength;
uniform mat3 fUv0, fUv1, fUv2, fUv3;
uniform vec3 fTint0, fTint1, fTint2, fTint3, fPal0, fPal1, fPal2, fPal3;
uniform vec4 fSat, fAge, fFade, fMoss, fMoist, fRough, fPolish, fSeeds;
varying float vPgGrain;
${SHARED_PARS}

vec3 fSlot(sampler2D t, vec3 tint, float sat, vec2 uv) {
  vec3 c = texture2D(t, uv).rgb * tint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), c, sat);
}
`;

/** Replaces the colour step: repaint slot pixels with the live slot textures, keep the rest of the bake. */
export const FAR_COLOUR = /* glsl */ `
#include <map_fragment>
vec4 fw = texture2D(fWeights, vMapUv);
float fsum = clamp(fw.r + fw.g + fw.b + fw.a, 0.0, 1.0);
fw = fsum > 0.0 ? fw * (fsum / max(fw.r + fw.g + fw.b + fw.a, 1e-4)) : fw;
vec3 fBaked = diffuseColor.rgb;
vec3 fPal = fw.r * fPal0 + fw.g * fPal1 + fw.b * fPal2 + fw.a * fPal3 + (1.0 - fsum) * fBaked;
// the bake holds even-light shading (crevices, gaps); keep it, change only the material colour
float fShade = clamp(dot(fBaked, vec3(0.2126, 0.7152, 0.0722)) / max(dot(fPal, vec3(0.2126, 0.7152, 0.0722)), 1e-3), 0.0, 1.5);
vec2 fGrainUv = vPgGrain > 0.5 ? vPgUv.yx : vPgUv;
vec2 fU0 = (fUv0 * vec3(fGrainUv, 1.0)).xy, fU1 = (fUv1 * vec3(fGrainUv, 1.0)).xy;
vec2 fU2 = (fUv2 * vec3(vPgUv, 1.0)).xy, fU3 = (fUv3 * vec3(vPgUv, 1.0)).xy;
vec3 fCol = fw.r * fSlot(fTex0, fTint0, fSat.x, fU0) + fw.g * fSlot(fTex1, fTint1, fSat.y, fU1)
  + fw.b * fSlot(fTex2, fTint2, fSat.z, fU2) + fw.a * fSlot(fTex3, fTint3, fSat.w, fU3);
diffuseColor.rgb = fCol * fShade + (1.0 - fsum) * fBaked;
// the same ORM maps as the detailed house: ambient occlusion (red) and roughness (green)
vec4 fO = vec4(texture2D(fOrm0, fU0).r, texture2D(fOrm1, fU1).r, texture2D(fOrm2, fU2).r, texture2D(fOrm3, fU3).r);
vec4 fG = vec4(texture2D(fOrm0, fU0).g, texture2D(fOrm1, fU1).g, texture2D(fOrm2, fU2).g, texture2D(fOrm3, fU3).g);
float fAo = dot(fw, (fO - 1.0) * fAoStrength + 1.0) + (1.0 - fsum);

// the same wear as the detailed house, mixed by material; fine details are below a pixel at this distance
float pgBrightness = 1.0, pgSaturation = 1.0, pgCracks = 0.0, pgKnots = 0.0, pgScratches = 0.0;
float pgAge = dot(fw, fAge), pgFade = dot(fw, fFade), pgMoss = dot(fw, fMoss), pgMoisture = dot(fw, fMoist);
float pgPolish = dot(fw, fPolish), pgRoof = fw.a;
// each material has its own noise seed on the detailed house; use the main material's here
pgS = fw.r >= max(fw.g, max(fw.b, fw.a)) ? fSeeds.x : fw.g >= max(fw.b, fw.a) ? fSeeds.y : fw.b >= fw.a ? fSeeds.z : fSeeds.w;
${FRAGMENT_COLOUR}
`;

export const FAR_ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, dot(fw, fRough * fG) / max(fsum, 1e-3), fsum);
${FRAGMENT_ROUGHNESS}
`;

/** Ambient occlusion for the far version, applied exactly as three.js applies an aoMap. */
export const FAR_AO = /* glsl */ `
fAo = mix(fAo, 1.0, pgSnowMask); // snow fills the crevices
reflectedLight.indirectDiffuse *= fAo;
#if defined( USE_ENVMAP ) && defined( STANDARD )
  float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, fAo, material.roughness );
#endif
`;

/** Snow covers the surface relief: the normal map fades out under it (detailed house). */
export const SNOW_NORMAL = /* glsl */ `
normal = normalize(mix(normal, nonPerturbedNormal, pgSnowMask));
`;

/** The detailed house's ambient occlusion (three.js aoMap step) with snow filling the crevices. */
export const NEAR_AO = /* glsl */ `
#ifdef USE_AOMAP
  float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity * ( 1.0 - pgSnowMask ) + 1.0;
  reflectedLight.indirectDiffuse *= ambientOcclusion;
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
    reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
  #endif
#endif
`;
