/**
 * Stone material study (user review 6 Dec 2026: the shop stone was rejected as embossed, yellow-brown, repetitive and
 * over-processed). Four candidates for the Kath-Kuni stone courses, shown side by side under neutral light by the
 * preview (?venue=shops&stonetest=1); nothing here is applied to the shops until the user chooses.
 *   A previous: the shops' current stone (library stone-wall = Poly Haven castle_wall_slates, scaled to 1.1 m per repeat,
 *               normal 1.4 + micro detail 0.4, warm beige course tints), here without the self-light.
 *   B grey masonry: the same CC0 set at its true scale (2.5 m), normal 0.55, no micro detail, desaturated, neutral tints.
 *   C dry-stacked: the library's stone-rustic set (Poly Haven rustic_stone_wall_02, CC0) at true scale (1.5 m), normal
 *               0.55, desaturated towards grey-earth.
 *   D dry-stacked, greyer: stone-rustic at 1.8 m, softer relief (normal 0.4), more grey.
 * B-D also break the repetition: each course samples a different part of the texture (build option courseUV).
 */
import * as THREE from 'three';
import { createTownMaterial } from '../../../materials';
import { tiledMap } from '../../../materials/textureCache';

export type StoneVariant = 'A' | 'B' | 'C' | 'D';
export const STONE_VARIANTS: Record<Exclude<StoneVariant, 'A'>, { set: string; metres: number; normal: number; sat: number; tint: string; label: string }> = {
  B: { set: 'stone-grey', metres: 2.5, normal: 0.55, sat: 0.5, tint: '#c8c9ca', label: 'B grey masonry, true scale, soft relief' },
  C: { set: 'stone-rustic', metres: 1.5, normal: 0.55, sat: 0.55, tint: '#c6c2bc', label: 'C dry-stacked flat stones, grey-earth' },
  D: { set: 'stone-rustic', metres: 1.8, normal: 0.4, sat: 0.35, tint: '#c0bebb', label: 'D dry-stacked, greyer, softer relief' },
};

const cache = new Map<StoneVariant, THREE.Material>();

/** The panel material for a variant (no self-light: the comparison is under neutral light). */
export function stoneVariantMaterial(v: StoneVariant): THREE.Material {
  let m = cache.get(v);
  if (m) return m;
  m = makeStoneMaterial(v);
  cache.set(v, m);
  return m;
}

/** A new stone material for a variant (the shops wrap it with their outside light, materials.ts). */
export function makeStoneMaterial(v: StoneVariant): THREE.MeshStandardMaterial {
  let m: THREE.MeshStandardMaterial;
  if (v === 'A') {
    // the shipped settings (venue mapping: stone-wall at 1.1 m), plain: no shop self-light
    m = createTownMaterial('stone-wall', { venue: 'shops-stone-study', local: 'stone', override: { tileMetres: 1.1 }, vertexColors: true }) as THREE.MeshStandardMaterial;
  } else {
    const d = STONE_VARIANTS[v];
    const s = new THREE.MeshStandardMaterial({ name: `shops_stone_${v}`, color: d.tint, roughness: 1, vertexColors: true, normalScale: new THREE.Vector2(d.normal, d.normal), aoMapIntensity: 0.5 });
    const rep = 1 / d.metres;
    tiledMap(d.set, 'color', rep).then((t) => { s.map = t; s.needsUpdate = true; });
    tiledMap(d.set, 'normal', rep).then((t) => { s.normalMap = t; s.needsUpdate = true; });
    // the stone-grey set's roughness channel reads wet on some stones once its normals are clean: B stays fully matte
    tiledMap(d.set, 'orm', rep).then((t) => { if (d.set !== 'stone-grey') s.roughnessMap = t; s.aoMap = t; s.needsUpdate = true; });
    // grey-earth balance: pull the albedo towards its luminance (removes the yellow-brown cast, keeps the stone pattern)
    s.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n\tdiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, ${d.sat.toFixed(2)});`);
    };
    s.customProgramCacheKey = () => `shopsStone${v}`;
    m = s;
  }
  return m;
}
