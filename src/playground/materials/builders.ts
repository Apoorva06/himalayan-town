/**
 * Turns parameter values into three.js materials. Each kind has a small mapping function from its own
 * parameters to one shared "surface" description; the surface shader does the rest.
 * A new kind registers a mapping in SURFACE_MAPPERS (or, if it needs a different shader, its own builder).
 *
 * Per house instance: every material of one house shares one SnowUniforms object, so a house's snow
 * changes with one update, and two houses using the same look can have different snow.
 */
import * as THREE from 'three';
import type { ParamValues } from './schema';
import type { SnowSettings } from './snow';
import {
  FAR_AO, FAR_COLOUR, FAR_PARS, FAR_ROUGHNESS, NEAR_AO, SNOW_NORMAL, FAR_VERTEX, FAR_VERTEX_PARS, FRAGMENT_COLOUR, FRAGMENT_ROUGHNESS, NEAR_PARS,
  VERTEX_PARS, VERTEX_UV, VERTEX_WORLD,
} from './surfaceShader';
import { getTextureSet } from './textures';

export interface Surface {
  texture: string | null;
  color: string;
  brightness: number;
  saturation: number;
  tileMetres: number;
  angleDeg: number;
  roughness: number;
  polish: number;
  depth: number;
  age: number;
  cracks: number;
  knots: number;
  scratches: number;
  moss: number;
  moisture: number;
  fade: number;
  /** 1 = a roof: snow settles fully; 0 = snow only through the "ledges" setting. */
  roof: number;
}

const BASE: Surface = {
  texture: null, color: '#ffffff', brightness: 1, saturation: 1, tileMetres: 2, angleDeg: 0, roughness: 1, polish: 0,
  depth: 1, age: 0, cracks: 0, knots: 0, scratches: 0, moss: 0, moisture: 0, fade: 0, roof: 0,
};

const num = (v: ParamValues, k: string) => Number(v[k]);
const str = (v: ParamValues, k: string) => String(v[k]);

export const SURFACE_MAPPERS: Record<string, (v: ParamValues) => Surface> = {
  wood: (v) => ({
    ...BASE, texture: str(v, 'texture'), color: str(v, 'color'), brightness: num(v, 'brightness'), saturation: num(v, 'saturation'),
    tileMetres: num(v, 'grainScale'), angleDeg: num(v, 'grainAngle'), roughness: num(v, 'roughness'), polish: num(v, 'polish'),
    depth: num(v, 'depth'), age: num(v, 'ageing'), cracks: num(v, 'cracks'), knots: num(v, 'knots'), scratches: num(v, 'scratches'),
    moss: num(v, 'moss'), moisture: num(v, 'moisture'), fade: num(v, 'fade'),
  }),
  stone: (v) => ({
    ...BASE, texture: str(v, 'texture'), color: str(v, 'color'), brightness: num(v, 'brightness'), tileMetres: num(v, 'scale'),
    roughness: num(v, 'roughness'), depth: num(v, 'depth'), age: num(v, 'weathering') * 0.6,
    fade: num(v, 'weathering') * 0.4, moss: num(v, 'moss'), moisture: num(v, 'moisture'),
  }),
  slate: (v) => ({
    ...BASE, texture: str(v, 'texture'), color: str(v, 'color'), tileMetres: num(v, 'scale'), roughness: num(v, 'roughness'),
    depth: num(v, 'depth'), age: num(v, 'weathering') * 0.5, moss: num(v, 'weathering') * 0.25, roof: 1,
  }),
};

type Uniforms = Record<string, THREE.IUniform>;
export type SnowUniforms = Record<'pgSnowCoverage' | 'pgSnowThickness' | 'pgSnowDistribution' | 'pgSnowSoftness' | 'pgSnowLedges', THREE.IUniform<number>>;

export function createSnowUniforms(): SnowUniforms {
  return { pgSnowCoverage: { value: 0 }, pgSnowThickness: { value: 1 }, pgSnowDistribution: { value: 0.5 }, pgSnowSoftness: { value: 0.25 }, pgSnowLedges: { value: 0 } };
}

export function applySnow(u: SnowUniforms, s: SnowSettings): void {
  u.pgSnowCoverage.value = s.coverage;
  u.pgSnowThickness.value = s.thickness;
  u.pgSnowDistribution.value = s.distribution;
  u.pgSnowSoftness.value = s.softness;
  u.pgSnowLedges.value = s.ledges;
}

/** A MeshStandardMaterial with the surface shader attached. Uniforms are shared with the compiled program. */
export function createSurfaceMaterial(name: string, snow: SnowUniforms = createSnowUniforms()): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ name, metalness: 0 });
  const uniforms: Uniforms = {
    ...snow,
    pgUvMatrix: { value: new THREE.Matrix3() },
    pgBrightness: { value: 1 }, pgSaturation: { value: 1 }, pgAge: { value: 0 }, pgCracks: { value: 0 }, pgKnots: { value: 0 },
    pgScratches: { value: 0 }, pgMoss: { value: 0 }, pgMoisture: { value: 0 }, pgFade: { value: 0 }, pgRoof: { value: 0 },
    pgPolish: { value: 0 }, pgSeed: { value: 0 },
  };
  material.userData.pgUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${VERTEX_UV}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_WORLD}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NEAR_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\npgS = pgSeed;\n${FRAGMENT_COLOUR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAGMENT_ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SNOW_NORMAL}`)
      .replace('#include <aomap_fragment>', NEAR_AO);
  };
  // every surface material shares one program; uniforms differ per material
  material.customProgramCacheKey = () => 'pg-surface-v4';
  return material;
}

function uvMatrix(target: THREE.Matrix3, s: Surface): THREE.Matrix3 {
  const scale = 1 / Math.max(0.05, s.tileMetres);
  return target.setUvTransform(0, 0, scale, scale, THREE.MathUtils.degToRad(s.angleDeg), 0, 0);
}

export function applySurface(material: THREE.MeshStandardMaterial, s: Surface, seed = 0): void {
  const u = material.userData.pgUniforms as Uniforms;
  const set = s.texture ? getTextureSet(s.texture) : null;
  const hadMap = !!material.map;
  material.map = set?.color ?? null;
  material.normalMap = set?.normal ?? null;
  material.roughnessMap = set?.orm ?? null;
  material.aoMap = set?.orm ?? null;
  if (hadMap !== !!material.map) material.needsUpdate = true;
  material.color.set(s.color);
  material.roughness = s.roughness;
  material.normalScale.setScalar(s.depth);
  material.aoMapIntensity = Math.min(1, s.depth);
  material.envMapIntensity = 0.25 + 1.2 * s.polish;
  uvMatrix(u.pgUvMatrix.value as THREE.Matrix3, s);
  u.pgBrightness.value = s.brightness;
  u.pgSaturation.value = s.saturation;
  u.pgAge.value = s.age;
  u.pgCracks.value = s.cracks;
  u.pgKnots.value = s.knots;
  u.pgScratches.value = s.scratches;
  u.pgMoss.value = s.moss;
  u.pgMoisture.value = s.moisture;
  u.pgFade.value = s.fade;
  u.pgRoof.value = s.roof;
  u.pgPolish.value = s.polish;
  u.pgSeed.value = seed;
}

/* ---------- medium and distant houses ---------- */

/** The V02 plain colours the distant bake was made with (tools/blender/kathkuni/export.py), in slot order. */
const BAKE_PALETTE = ['#4a2c18', '#80522f', '#8f8a80', '#545b63'];

/**
 * Material for the medium and distant houses: keeps the GLB's baked atlas and window glow, and repaints the
 * pixels of the four editable materials using the weights atlas, the same textures and the same settings.
 */
export function createFarMaterial(source: THREE.MeshStandardMaterial, weights: THREE.Texture, snow: SnowUniforms): THREE.MeshStandardMaterial {
  const material = source.clone();
  material.name = 'house_far';
  const blank = new THREE.Texture();
  const uniforms: Uniforms = {
    ...snow,
    pgSeed: { value: 0 },
    fWeights: { value: weights },
    fTex0: { value: blank }, fTex1: { value: blank }, fTex2: { value: blank }, fTex3: { value: blank },
    fOrm0: { value: blank }, fOrm1: { value: blank }, fOrm2: { value: blank }, fOrm3: { value: blank },
    fAoStrength: { value: new THREE.Vector4() },
    fUv0: { value: new THREE.Matrix3() }, fUv1: { value: new THREE.Matrix3() }, fUv2: { value: new THREE.Matrix3() }, fUv3: { value: new THREE.Matrix3() },
    fTint0: { value: new THREE.Color() }, fTint1: { value: new THREE.Color() }, fTint2: { value: new THREE.Color() }, fTint3: { value: new THREE.Color() },
    fPal0: { value: new THREE.Color(BAKE_PALETTE[0]) }, fPal1: { value: new THREE.Color(BAKE_PALETTE[1]) },
    fPal2: { value: new THREE.Color(BAKE_PALETTE[2]) }, fPal3: { value: new THREE.Color(BAKE_PALETTE[3]) },
    fSat: { value: new THREE.Vector4() }, fAge: { value: new THREE.Vector4() }, fFade: { value: new THREE.Vector4() },
    fMoss: { value: new THREE.Vector4() }, fMoist: { value: new THREE.Vector4() }, fRough: { value: new THREE.Vector4() },
    fPolish: { value: new THREE.Vector4() }, fSeeds: { value: new THREE.Vector4() },
  };
  material.userData.pgUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FAR_VERTEX_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${FAR_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FAR_PARS}`)
      .replace('#include <map_fragment>', FAR_COLOUR)
      .replace('#include <roughnessmap_fragment>', FAR_ROUGHNESS)
      .replace('#include <aomap_fragment>', FAR_AO);
  };
  material.customProgramCacheKey = () => 'pg-far-v3';
  material.needsUpdate = true;
  return material;
}

/** surfaces: the four slots in weights order (timber, carved, stone, slate); seeds: their noise seeds. */
export function applyFar(material: THREE.MeshStandardMaterial, surfaces: Surface[], seeds: number[]): void {
  const u = material.userData.pgUniforms as Uniforms;
  const vec = (pick: (s: Surface) => number) => new THREE.Vector4(...(surfaces.map(pick) as [number, number, number, number]));
  surfaces.forEach((s, i) => {
    if (s.texture) {
      u[`fTex${i}`].value = getTextureSet(s.texture).color;
      u[`fOrm${i}`].value = getTextureSet(s.texture).orm;
    }
    uvMatrix(u[`fUv${i}`].value as THREE.Matrix3, s);
    (u[`fTint${i}`].value as THREE.Color).set(s.color).multiplyScalar(s.brightness);
  });
  u.fSat.value = vec((s) => s.saturation);
  u.fAge.value = vec((s) => s.age);
  u.fFade.value = vec((s) => s.fade);
  u.fMoss.value = vec((s) => s.moss);
  u.fMoist.value = vec((s) => s.moisture);
  u.fRough.value = vec((s) => s.roughness * (1 - 0.8 * s.polish));
  u.fAoStrength.value = vec((s) => Math.min(1, s.depth));
  u.fPolish.value = vec(() => 0); // already folded into fRough above
  u.fSeeds.value = new THREE.Vector4(seeds[0], seeds[1], seeds[2], seeds[3]);
}
