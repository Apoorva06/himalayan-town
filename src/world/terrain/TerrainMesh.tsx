/**
 * The terrain's meshes (W01): a detailed core round the walkable town (four tiles, 0.5 m grid; 1 m on the low tier), a
 * coarser ring over the rest of the near map (2 m) and the far landscape (8 m: valley, ridges, mountains). Each inner
 * mesh hangs a skirt at its edge, so the change of detail never shows a crack. Six draw calls in all, one shared
 * material for the town ground and one for the far land.
 *
 * Ground material: the shared library's snow with a blend texture from the generator (splat: paved setts, trodden snow,
 * the square's flagstones, forest floor), rock where the slope is steep, and large-scale variation (thinner, wind-swept
 * snow in places) from the library's macro-variation map. All sampled in world space, so paths are draped on the slope.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { townMap } from '../town/houseAssets';
import { useSettings } from '../../app/settings/store';
import { TERRAIN_META, terrainField } from './terrain';
import { heightAt, normalAt, type Heightfield } from './heightfield';
import { streetSample } from '../landscape/sample';
import { NATURAL_GROUND_GLSL, naturalGroundUniforms, withSnowLight } from './naturalGround';

interface Rect { x0: number; z0: number; x1: number; z1: number }
const SAMPLE_BOX = [streetSample.section.x0, streetSample.section.z0, streetSample.section.x1, streetSample.section.z1];
const NATURAL_ON = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('ground') !== 'old';

const CORE: Rect = { x0: -64, z0: -88, x1: 64, z1: 64 };

/** A height grid as a mesh, skipping quads inside `hole`, with an optional skirt hanging from its outer edge (pure). */
export function gridGeometry(t: Heightfield, r: Rect, step: number, hole: Rect | null, skirt = 0): THREE.BufferGeometry {
  const nx = Math.round((r.x1 - r.x0) / step), nz = Math.round((r.z1 - r.z0) / step);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = r.x0 + i * step, z = r.z0 + j * step;
    pos.push(x, heightAt(t, x, z), z);
    nor.push(...normalAt(t, x, z, Math.max(0.5, step * 0.5)));
  }
  const v = (i: number, j: number) => j * (nx + 1) + i;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cx = r.x0 + (i + 0.5) * step, cz = r.z0 + (j + 0.5) * step;
    if (hole && cx > hole.x0 && cx < hole.x1 && cz > hole.z0 && cz < hole.z1) continue;
    idx.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1));
  }
  if (skirt > 0) {
    const ring: [number, number][] = [];
    for (let i = 0; i < nx; i++) ring.push([i, 0]);
    for (let j = 0; j < nz; j++) ring.push([nx, j]);
    for (let i = nx; i > 0; i--) ring.push([i, nz]);
    for (let j = nz; j > 0; j--) ring.push([0, j]);
    const base = pos.length / 3;
    ring.forEach(([i, j]) => {
      const k = v(i, j);
      pos.push(pos[k * 3], pos[k * 3 + 1] - skirt, pos[k * 3 + 2]);
      nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
    });
    for (let q = 0; q < ring.length; q++) {
      const a = v(...ring[q]), b = v(...ring[(q + 1) % ring.length]), a2 = base + q, b2 = base + ((q + 1) % ring.length);
      idx.push(a, b, a2, b, b2, a2, a, a2, b, b, a2, b2); // both windings: the skirt shows from either side
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

const wrap = (t: THREE.Texture) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; };

/** The town ground: snow, paths, square, forest floor and rock blended by the splat, the slope and the macro map. */
function groundMaterial(splat: THREE.Texture, low: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 });
  if (low) m.defines = { NG_LOW: '' };
  const meta = TERRAIN_META as unknown as { ground?: { file: string; classes: string }; splat: { file: string } };
  const ng = naturalGroundUniforms(maskTexture(meta.ground?.file ?? meta.splat.file), maskTexture(meta.ground?.classes ?? meta.splat.file),
    new THREE.Vector4(TERRAIN_META.near.x0, TERRAIN_META.near.z0, TERRAIN_META.near.size, TERRAIN_META.near.size));
  townMap('straw', 'color').then((t) => { ng.uStraw.value = wrap(t); }).catch(() => {});
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  const u = {
    uSplat: { value: splat }, uSnow: { value: blank as THREE.Texture }, uPaved: { value: blank as THREE.Texture }, uFlag: { value: blank as THREE.Texture },
    uForest: { value: blank as THREE.Texture }, uRock: { value: blank as THREE.Texture }, uMacro: { value: blank as THREE.Texture },
    uSplatBox: { value: new THREE.Vector4(TERRAIN_META.near.x0, TERRAIN_META.near.z0, TERRAIN_META.near.size, TERRAIN_META.near.size) },
    // the representative street section (landscape sample): the final road language is drawn inside this box only
    uSample: { value: new THREE.Vector4(SAMPLE_BOX[0], SAMPLE_BOX[1], SAMPLE_BOX[2], SAMPLE_BOX[3]) }, uSampleOn: { value: NATURAL_ON ? 1 : 0 },
  };
  const maps: [keyof typeof u, string, 'color' | 'orm'][] = [['uSnow', 'snow', 'color'], ['uPaved', 'rock-surface', 'color'], ['uFlag', 'stone-grey', 'color'],
    ['uForest', 'ground-forest', 'color'], ['uRock', 'stone-rustic', 'color'], ['uMacro', 'macro-variation', 'orm']];
  for (const [k, set, role] of maps) townMap(set, role).then((t) => { u[k].value = wrap(t); }).catch(() => {});
  // no tiled snow normal map: the snow's relief is procedural (naturalGround.ts ngSnowSlope), so it never repeats
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, ng);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainPos;\nvarying vec3 vTerrainNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvTerrainNormal = normal;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv = position.xz / 3.2;\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vTerrainPos; varying vec3 vTerrainNormal;
uniform sampler2D uSplat, uSnow, uPaved, uFlag, uForest, uRock, uMacro; uniform vec4 uSplatBox; uniform vec4 uSample; uniform float uSampleOn;
${NATURAL_GROUND_GLSL}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(roughnessFactor, ngRough);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(ngTilt.x, 0.0, ngTilt.y, 0.0)).xyz);')
      .replace('#include <map_fragment>', `
vec2 wp = vTerrainPos.xz;
vec2 suv = (wp - uSplatBox.xy) / uSplatBox.zw;
vec4 sp = (suv.x > 0.0 && suv.y > 0.0 && suv.x < 1.0 && suv.y < 1.0) ? texture2D(uSplat, suv) : vec4(0.0);
float macro = texture2D(uMacro, wp / 41.0).r * 0.6 + ngVN(mat2(0.8, -0.6, 0.6, 0.8) * wp / 9.0) * 0.4;
float slope = 1.0 - clamp(normalize(vTerrainNormal).y, 0.0, 1.0);
vec3 snow = texture2D(uSnow, wp / 3.2).rgb * vec3(0.97, 0.98, 1.03);
// wind-swept: thinner, greyer snow on exposed ground; drifts stay bright
snow *= mix(0.86, 1.04, smoothstep(0.25, 0.75, macro));
vec3 rock = texture2D(uRock, wp / 3.5).rgb * vec3(0.62, 0.62, 0.66);
vec3 earth = texture2D(uForest, wp / 2.6).rgb * vec3(0.8, 0.82, 0.76);
vec3 col = snow;
// forest floor: needles and dark earth showing through a thin, patchy snow
float forest = sp.a * smoothstep(0.2, 0.7, macro + sp.a * 0.4);
col = mix(col, mix(earth, snow * 0.9, 0.35), forest * 0.8);
// exposed rock on the steep banks (wall faces are covered by the walls themselves)
float rk = smoothstep(0.30, 0.52, slope + (macro - 0.5) * 0.25);
col = mix(col, rock, rk);
// trodden snow on lanes, stone setts under packed snow on the street and main routes, flagstones in the square
vec3 trod = mix(snow * vec3(0.8, 0.76, 0.74), earth * 1.05, 0.28 * smoothstep(0.35, 0.8, macro));
col = mix(col, trod, sp.g);
// stone setts under packed, trodden snow: darker and warmer than the field, snow only in the joints and at the edges
vec3 setts = texture2D(uPaved, wp / 1.8).rgb * vec3(0.62, 0.56, 0.52);
float packed = 0.12 + 0.18 * smoothstep(0.6, 0.95, macro) + 0.25 * (1.0 - smoothstep(0.55, 0.95, sp.r));
col = mix(col, mix(setts, snow * 0.88, packed), smoothstep(0.08, 0.6, sp.r));
vec3 flags = texture2D(uFlag, wp / 3.6).rgb * vec3(0.72, 0.7, 0.69);
col = mix(col, mix(flags, snow * 0.95, 0.22), sp.b);
// the final road language (landscape sample): irregular natural stone, laid not painted
// the natural ground everywhere on the near map (roads and ground roll-out, 7 Dec 2026); &ground=old shows the old look
float inSample = uSampleOn * smoothstep(0.0, 3.0, min(min(wp.x - uSplatBox.x, uSplatBox.x + uSplatBox.z - wp.x), min(wp.y - uSplatBox.y, uSplatBox.y + uSplatBox.w - wp.y)));
if (inSample > 0.001) { col = mix(col, naturalGround(wp, sp, macro, rock), inSample); ngSnowW *= inSample; }
diffuseColor.rgb *= col;`);
    s.fragmentShader = withSnowLight(s.fragmentShader, 'vTerrainPos');
  };
  m.customProgramCacheKey = () => `terrain-ground-v7-${NATURAL_ON ? 1 : 0}-${low ? 'low' : 'high'}`;
  return m;
}

/** The far land: snow, dark forest on the slopes, rock on the steepest; fog held back a little so the ridges layer. */
function farMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96 });
  const u = { uMacro: { value: null as THREE.Texture | null } };
  townMap('macro-variation', 'orm').then((t) => { u.uMacro.value = wrap(t); }).catch(() => {});
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFarPos; varying vec3 vFarNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarPos = position; vFarNormal = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFarPos; varying vec3 vFarNormal; uniform sampler2D uMacro;')
      .replace('#include <map_fragment>', `
float macro = texture2D(uMacro, vFarPos.xz / 70.0).r * 0.6 + texture2D(uMacro, vFarPos.xz / 23.0).g * 0.4;
float slope = 1.0 - clamp(normalize(vFarNormal).y, 0.0, 1.0);
float forest = smoothstep(0.04, 0.14, slope) * smoothstep(0.32, 0.62, macro) * (1.0 - smoothstep(55.0, 120.0, vFarPos.y));
vec3 col = mix(vec3(0.93, 0.95, 1.0), vec3(0.13, 0.17, 0.15), forest * 0.85);
col = mix(col, vec3(0.42, 0.42, 0.46), smoothstep(0.45, 0.7, slope));
diffuseColor.rgb *= col;`)
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\nfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth ) * 0.86;\ngl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif');
  };
  m.customProgramCacheKey = () => 'terrain-far-v1';
  return m;
}

const masks = new Map<string, THREE.Texture>();
/** A data mask (no colour space, no flip), loaded once. */
function maskTexture(file: string): THREE.Texture {
  let t = masks.get(file);
  if (!t) {
    t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${file}`);
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
    masks.set(file, t);
  }
  return t;
}
let splatTexture: THREE.Texture | null = null;
function splat(): THREE.Texture {
  if (splatTexture) return splatTexture;
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${TERRAIN_META.splat.file}`);
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  splatTexture = t;
  return t;
}

export function TerrainMesh() {
  const low = useSettings((s) => s.quality === 'low');
  const field = terrainField();
  const parts = useMemo(() => {
    if (!field) return null;
    const n = TERRAIN_META.near, f = TERRAIN_META.far;
    const step = low ? 1 : 0.5;
    const midX = 0, midZ = -12;
    const tiles = [
      { x0: CORE.x0, z0: CORE.z0, x1: midX, z1: midZ }, { x0: midX, z0: CORE.z0, x1: CORE.x1, z1: midZ },
      { x0: CORE.x0, z0: midZ, x1: midX, z1: CORE.z1 }, { x0: midX, z0: midZ, x1: CORE.x1, z1: CORE.z1 },
    ].map((r) => gridGeometry(field, r, step, null, 1.2));
    const nearRect = { x0: n.x0, z0: n.z0, x1: n.x0 + n.size, z1: n.z0 + n.size };
    const ring = gridGeometry(field, nearRect, 2, CORE, 2.5);
    const far = gridGeometry(field, { x0: f.x0, z0: f.z0, x1: f.x0 + f.size, z1: f.z0 + f.size }, 8, nearRect, 0);
    return { tiles, ring, far, ground: groundMaterial(splat(), low), farMat: farMaterial() };
  }, [field, low]);
  useEffect(() => () => { if (parts) for (const g of [...parts.tiles, parts.ring, parts.far]) g.dispose(); }, [parts]);
  if (!parts) return null;
  return (
    <group name="terrain">
      {parts.tiles.map((g, i) => <mesh key={i} geometry={g} material={parts.ground} receiveShadow name={`terrain-core-${i}`} />)}
      <mesh geometry={parts.ring} material={parts.ground} receiveShadow name="terrain-ring" />
      <mesh geometry={parts.far} material={parts.farMat} name="terrain-far" />
    </group>
  );
}
