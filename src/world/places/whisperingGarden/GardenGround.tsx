/**
 * The garden's ground drawn with the SHARED natural snow and footpath material (src/world/terrain/naturalGround.ts,
 * presets in config/groundPresets.json): the walking route as trails that appear and disappear under the snow, trodden
 * where people walk, drifts against the stone edge, seats, stones and trunks, thin snow with needles and earth under the
 * crowns, patches of grass, moss and soil. Masks come from the shared generator (tools/garden/ground_masks_garden.py
 * calls tools/terrain/ground_masks.build_masks). Nothing here is a garden-only copy of the material.
 *
 * In the town the terrain mesh already draws this material; this patch is for the garden preview (and for V04 if the
 * garden sits outside the terrain's near map). Local frame, flat (the garden is level).
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { initHouseLoaders, townMap } from '../../town/houseAssets';
import { NATURAL_GROUND_GLSL, naturalGroundUniforms, withSnowLight } from '../../terrain/naturalGround';
import { GARDEN } from '../../config/whisperingGarden';

const box = GARDEN.groundMasks;

const BASE = import.meta.env.BASE_URL;
const wrap = (t: THREE.Texture) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; };

function mask(file: string): THREE.Texture {
  const t = new THREE.TextureLoader().load(`${BASE}assets/textures/whispering-garden/${file}`);
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  return t;
}

export function groundMaterial(gl: THREE.WebGLRenderer, low = false): THREE.MeshStandardMaterial {
  initHouseLoaders(gl);
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 });
  if (low) m.defines = { NG_LOW: '' };
  const ng = naturalGroundUniforms(mask('ground.png'), mask('classes.png'), new THREE.Vector4(box.x0, box.z0, box.size, box.size));
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  const u = { uSnow: { value: blank as THREE.Texture }, uForest: { value: blank as THREE.Texture }, uRock: { value: blank as THREE.Texture }, uMacro: { value: blank as THREE.Texture } };
  const maps: [keyof typeof u | 'uStraw', string, 'color' | 'orm'][] = [['uSnow', 'snow', 'color'], ['uForest', 'ground-forest', 'color'],
    ['uRock', 'stone-rustic', 'color'], ['uMacro', 'macro-variation', 'orm'], ['uStraw', 'straw', 'color']];
  // the town's shared maps (library cache when catalogued, else the kit's KTX2), as the terrain loads them
  for (const [k, set, role] of maps) townMap(set, role).then((t) => { (k === 'uStraw' ? ng.uStraw : u[k]).value = wrap(t); m.needsUpdate = true; }).catch(() => {});
  // no tiled snow normal map: the snow's relief is procedural (naturalGround.ts ngSnowSlope), so it never repeats
  m.userData.groundUniforms = { ...u, ...ng }; // for diagnostics (which maps have loaded)
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, ng);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundPos; varying vec3 vGroundW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundPos = position; vGroundW = (modelMatrix * vec4(position, 1.0)).xyz;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv = position.xz / 3.2;\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGroundPos; varying vec3 vGroundW;\nuniform sampler2D uSnow, uForest, uRock, uMacro;\n${NATURAL_GROUND_GLSL}`)
      .replace('#include <map_fragment>', `
vec2 wp = vGroundPos.xz;
float macro = texture2D(uMacro, wp / 41.0).r * 0.6 + ngVN(mat2(0.8, -0.6, 0.6, 0.8) * wp / 9.0) * 0.4;
vec3 rock = texture2D(uRock, wp / 3.5).rgb * vec3(0.62, 0.62, 0.66);
diffuseColor.rgb *= naturalGround(wp, vec4(0.0), macro, rock);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(ngTilt.x, 0.0, ngTilt.y, 0.0)).xyz);');
    s.fragmentShader = withSnowLight(s.fragmentShader, 'vGroundW');
  };
  m.customProgramCacheKey = () => `garden-natural-ground-v3-${low ? 'low' : 'high'}`;
  return m;
}

/** A level patch of the shared natural ground over the garden's mask box (local frame; positions are local metres). */
export function GardenGround({ low = false }: { low?: boolean }) {
  const gl = useThree((s) => s.gl);
  const mat = useMemo(() => groundMaterial(gl, low), [gl, low]);
  const geo = useMemo(() => {
    // a grid (not two triangles) so the vertex position carries the local coordinates the masks are drawn in
    const g = new THREE.PlaneGeometry(box.size, box.size, 64, 64).rotateX(-Math.PI / 2);
    g.translate(box.x0 + box.size / 2, 0, box.z0 + box.size / 2);
    return g;
  }, []);
  return <mesh name="garden-natural-ground" geometry={geo} material={mat} receiveShadow />;
}
