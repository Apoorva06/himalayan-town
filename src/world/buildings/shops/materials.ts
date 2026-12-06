/**
 * The shops' materials: all surfaces from the shared material library (src/materials), shared by every shop (one program
 * per material, built once). Lighting without lights: the inside surfaces and goods get a "baked lamp" self-light, the
 * albedo (texture x baked vertex light x tint) times a warm colour, so the inside glows with its own texture and the baked
 * pools; nothing here is a real light. Signs are lit the same way, a little, so they read at dusk from 20 m.
 */
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { createEmissiveMaterial, createTownMaterial, type TownMaterial } from '../../../materials';
import { ATLAS_SIZE, atlasFile, drawAtlas, loadShopFonts } from './signs';
import { laceTexture } from './crochet';
import { fringeTexture } from '../houseOfFortune/signs';
import { fringeAlphaMap } from './crochetGeo';
import { makeStoneMaterial } from './stoneTest';

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';

/** Local key -> library id (and override within the library's limits). */
export const SHOP_LIBRARY: Record<string, { id: string; override?: { tint?: string; roughness?: number; tileMetres?: number; brightness?: number }; side?: THREE.Side }> = {
  stone: { id: 'stone-wall', override: { tileMetres: 1.1 } },
  timber: { id: 'deodar-aged' },
  timberDark: { id: 'timber-structural-dark' },
  carved: { id: 'wood-polished-walnut', override: { roughness: 0.6 } },
  honey: { id: 'wood-polished-honey' },
  weathered: { id: 'wood-weathered-exterior' },
  crate: { id: 'wood-weathered-exterior' },
  slate: { id: 'slate-roof' },
  plaster: { id: 'plaster-lime' },
  floor: { id: 'floorboards' },
  iron: { id: 'iron-wrought' },
  brass: { id: 'brass-antique' },
  copper: { id: 'copper-aged' },
  cloth: { id: 'cotton-soft', side: THREE.DoubleSide },
  linen: { id: 'linen-natural', side: THREE.DoubleSide },
  dhurrie: { id: 'rug-dhurrie' },
  // goods
  kullu: { id: 'kullu-shawl-border', side: THREE.DoubleSide },
  sozni: { id: 'kashmiri-sozni', side: THREE.DoubleSide },
  wool: { id: 'wool-himalayan', side: THREE.DoubleSide },
  blanket: { id: 'blanket-wool', side: THREE.DoubleSide },
  giftCloth: { id: 'cushion-upholstery' },
  ceramic: { id: 'ceramic-glazed' },
  kraft: { id: 'parchment', side: THREE.DoubleSide },
};

/** Exterior wood: the library's weathered exterior wood, greyed per part (multiplies the material colour; shops-only instances). */
const OUTSIDE_WOOD: Record<string, { id: string; tint: string }> = {
  timber: { id: 'wood-weathered-exterior', tint: '#d8d6d2' },
  carved: { id: 'wood-weathered-exterior', tint: '#e6e0d6' },
  timberDark: { id: 'timber-structural-dark', tint: '#cfcac4' },
  crate: { id: 'wood-weathered-exterior', tint: '#dcd6cc' },
};

/** Light levels by time of day: the inside "lamp" self-light and the sign lighting (multipliers). */
export const SHOP_LIGHT = {
  // lowered (user review 6 Dec): the products' own colours show; the inside is lit, not glowing
  dusk: { inside: 0.36, sign: 0.16, outside: 0.5 }, twilight: { inside: 0.5, sign: 0.22, outside: 0.9 },
  night: { inside: 0.62, sign: 0.28, outside: 0.7 }, evening: { inside: 0.56, sign: 0.25, outside: 0.8 },
} as const;
export type ShopLight = keyof typeof SHOP_LIGHT;

type LitKind = 'inside' | 'sign' | 'outside';
const selfLit: { m: THREE.MeshStandardMaterial; base: number; kind: LitKind }[] = [];
let level: ShopLight = 'twilight';

/** Strength of the baked warm pools on the outside (lantern, sign lamp, the spill from the open front), by time of day. */
const WARM = { value: 0.62 };
const WARM_BY_LIGHT = { dusk: 0.32, twilight: 0.42, evening: 0.48, night: 0.52 } as const;

/**
 * Emissive = albedo x emissive colour (the baked-lamp look); one shader variant shared by every patched material.
 * Outside materials also add albedo x a warm lamp colour x the vertex 'warm' attribute (the baked pools from kit.ts).
 */
function bakeLit<T extends THREE.MeshStandardMaterial>(m: T, colour: string, base: number, kind: LitKind): T {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    if (kind === 'outside') {
      shader.uniforms.uShopWarm = WARM;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float warm;\nvarying float vShopWarm;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvShopWarm = warm;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShopWarm;\nuniform float uShopWarm;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance = diffuseColor.rgb * (totalEmissiveRadiance + vec3(1.0, 0.9, 0.78) * vShopWarm * uShopWarm);');
    } else shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => `${prevKey()}|shopBakeLit${kind === 'outside' ? 'W' : ''}`;
  m.emissive.set(colour);
  m.emissiveIntensity = base * SHOP_LIGHT[level][kind];
  selfLit.push({ m, base, kind });
  m.needsUpdate = true;
  return m;
}

/** Camera-facing instanced quads: each instance's quad is laid out in view space around its centre (scale kept). */
function cameraFacing<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
#ifdef USE_INSTANCING
  vec4 shopCentre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.04, 0.0, 1.0);
  float shopScale = length(instanceMatrix[0].xyz);
#else
  vec4 shopCentre = modelViewMatrix * vec4(0.0, 0.04, 0.0, 1.0);
  float shopScale = 1.0;
#endif
  vec4 mvPosition = shopCentre + vec4(position.xy * shopScale, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPosition;`).replace('#include <fog_vertex>', '#include <fog_vertex>\n\tvNormal = vec3(0.0, 0.0, 1.0);');
  };
  m.customProgramCacheKey = () => 'shopFacing';
  return m;
}

/** Yarn sheen: a soft, light rim where the surface turns away from the eye (fibres catching light), matte elsewhere. */
function fibreSheen<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\tfloat shopRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);\n\ttotalEmissiveRadiance += diffuseColor.rgb * shopRim * 0.18;');
  };
  m.customProgramCacheKey = () => 'shopFibre';
  return m;
}

/** Snow dusting: upward-facing parts (world normal) mixed towards snow white. */
function snowDusted<T extends THREE.MeshStandardMaterial>(m: T): T {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n#ifdef USE_INSTANCING\n\tvSnowN = normalize((modelMatrix * instanceMatrix * vec4(objectNormal, 0.0)).xyz);\n#else\n\tvSnowN = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.99), smoothstep(0.5, 0.92, vSnowN.y) * 0.8);');
  };
  m.customProgramCacheKey = () => `${prevKey()}|shopSnowDust`;
  return m;
}

export function setShopLight(l: ShopLight): void {
  level = l;
  WARM.value = WARM_BY_LIGHT[l];
  for (const e of selfLit) e.m.emissiveIntensity = e.base * SHOP_LIGHT[l][e.kind];
}

let cache: { outside: Record<string, THREE.Material>; inside: Record<string, THREE.Material>; goods: Record<string, THREE.Material> } | null = null;

function lib(key: string, venue: string, vertexColors: boolean, id?: string): TownMaterial {
  const d = SHOP_LIBRARY[key];
  return createTownMaterial(id ?? d.id, { venue, local: key, override: id ? undefined : d.override, vertexColors, side: d.side });
}

/** Every material the shops use (built once, shared). */
export function shopMaterials(gl: THREE.WebGLRenderer) {
  if (cache) return cache;
  const outside: Record<string, THREE.Material> = {}, inside: Record<string, THREE.Material> = {}, goods: Record<string, THREE.Material> = {};
  for (const key of ['stone', 'timber', 'timberDark', 'carved', 'honey', 'weathered', 'crate', 'slate', 'plaster', 'floor', 'iron', 'brass', 'copper', 'cloth', 'linen', 'dhurrie']) {
    // outside: a faint cool snow-bounce light (snow lights façades from below at blue hour) plus the baked warm pools
    const out = bakeLit(lib(key, 'shops', true, OUTSIDE_WOOD[key]?.id) as THREE.MeshStandardMaterial, '#9aa8c8', 0.24, 'outside');
    // outside timber is weathered, silvered deodar (cooler grey-brown); warm walnut stays inside
    if (OUTSIDE_WOOD[key]) out.color.multiply(new THREE.Color(OUTSIDE_WOOD[key].tint));
    outside[key] = out;
    // inside: separate instances (own venue key) with the warm baked-lamp self-light
    inside[key] = bakeLit(lib(key, 'shops-interior', true) as THREE.MeshStandardMaterial, '#ffe6cc', 0.62, 'inside');
  }
  for (const key of ['kullu', 'sozni', 'wool', 'blanket', 'giftCloth', 'ceramic', 'brass', 'carved', 'copper', 'kraft']) goods[key] = bakeLit(lib(key, 'shops-goods', false) as THREE.MeshStandardMaterial, '#ffe6cc', 0.6, 'inside');
  // the wall stones chosen by the user (stone study B, C, D), with the shops' outside light like every exterior material
  for (const v of ['B', 'C', 'D'] as const) outside[`stone-${v}`] = bakeLit(makeStoneMaterial(v), '#9aa8c8', 0.24, 'outside');
  outside.snow = new THREE.MeshStandardMaterial({ name: 'shops_snow', color: '#eef2f8', roughness: 0.88, emissive: '#1a2230', emissiveIntensity: 0.12, vertexColors: true });
  inside.snow = outside.snow;
  const glow = createEmissiveMaterial('window-glow');
  outside.glow = glow; inside.glow = glow;
  // the far version's open front: lamp-lit inside, a warm gradient (no texture)
  // shop-window glass: plain transparency, a faint cool sheen (no transmission: no extra render pass)
  goods.fringe = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_fringe', map: fringeTexture(), roughness: 0.95, alphaTest: 0.45, side: THREE.DoubleSide }), '#ffe6cc', 0.5, 'inside');
  goods.ribbon = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_ribbon', color: '#ffffff', roughness: 0.45, metalness: 0.05 }), '#ffe6cc', 0.5, 'inside');
  inside.glass = new THREE.MeshStandardMaterial({ name: 'shops_window_glass', color: '#dfe8ee', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
  outside.glowFar = new THREE.MeshBasicMaterial({ name: 'shops_front_far', color: '#d89a5a', vertexColors: true, toneMapped: true });
  // lantern and lamp glass: warm emissive, no transmission (no extra render pass)
  const lamp = new THREE.MeshStandardMaterial({ name: 'shops_lamp_glass', color: '#fff0d8', emissive: '#ffdcb0', emissiveIntensity: 1.3, roughness: 0.3, vertexColors: true });
  outside.lamp = lamp; inside.lamp = lamp;
  // the atlas (signs, prints, labels, papier-mâché lacquer): one texture for all
  const atlas = atlasTexture(gl);
  const signs = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_signs', map: atlas, roughness: 0.72, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1 }), '#fff0dc', 1, 'sign');
  outside.atlas = signs;
  inside.atlas = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_signs_in', map: atlas, roughness: 0.7, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1 }), '#ffe6cc', 0.7, 'inside');
  goods.lacquer = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_lacquer', map: atlas, roughness: 0.32, metalness: 0.05 }), '#ffe6cc', 0.65, 'inside');
  goods.label = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_tin_label', map: atlas, roughness: 0.4, metalness: 0.3 }), '#ffe6cc', 0.6, 'inside');
  goods.glass = new THREE.MeshStandardMaterial({ name: 'shops_jar_glass', color: '#e8f0ec', roughness: 0.08, transparent: true, opacity: 0.35, depthWrite: false, emissive: '#ffd8a0', emissiveIntensity: 0.15 });
  goods.saffron = new THREE.MeshStandardMaterial({ name: 'shops_saffron', color: '#a8281a', roughness: 0.85, emissive: '#c83a14', emissiveIntensity: 0.35 });
  // the Everlasting Garden: crochet (own stitch normal map, instance colour x vertex colour), and the same with a snow
  // dusting on upward faces for the outdoor garlands; jewellery boxes and cards; string-light bulbs; the lace curtain
  // the stitch tile from a CC BY 2.0 photo (tools/shops/make_crochet_textures.mjs): greyscale colour + derived normal
  const tex = (f: string, srgb: boolean) => { const t = new THREE.TextureLoader().load(`${BASE}assets/textures/crochet/${f}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const stitch = tex('stitch_normal.png', false), stitchColour = tex('stitch_color.png', true), fringe = fringeAlphaMap();
  // matte cotton yarn: the stitch relief, an alpha-tested fibre fringe on the petal edges, a soft fibre rim sheen
  const crochet = () => fibreSheen(new THREE.MeshStandardMaterial({ name: 'shops_crochet', color: '#ffffff', vertexColors: true, map: stitchColour, normalMap: stitch, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.96, alphaMap: fringe, alphaTest: 0.5, side: THREE.DoubleSide }));
  goods.crochet = bakeLit(crochet(), '#ffe6cc', 0.8, 'inside');
  goods.crochetSnow = bakeLit(snowDusted(crochet()), '#ffe6cc', 0.4, 'inside');
  const roseMap = tex('rose_card.png', true);
  goods.roseCard = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_rose_card', map: roseMap, vertexColors: true, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }), '#ffe6cc', 0.85, 'inside');
  const fiveMap = tex('five_card.png', true);
  goods.fiveCard = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_five_card', map: fiveMap, vertexColors: true, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }), '#ffe6cc', 0.85, 'inside');
  goods.fiveFace = bakeLit(cameraFacing(new THREE.MeshStandardMaterial({ name: 'shops_five_face', map: fiveMap, vertexColors: true, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide })), '#ffe6cc', 0.85, 'inside');
  goods.roseFace = bakeLit(cameraFacing(new THREE.MeshStandardMaterial({ name: 'shops_rose_face', map: roseMap, vertexColors: true, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide })), '#ffe6cc', 0.85, 'inside');
  goods.jbox = bakeLit(new THREE.MeshStandardMaterial({ name: 'shops_jewellery_box', color: '#ffffff', roughness: 0.75 }), '#ffe6cc', 0.6, 'inside');
  goods.bulb = new THREE.MeshStandardMaterial({ name: 'shops_string_bulb', color: '#fff2d8', emissive: '#ffdcb0', emissiveIntensity: 1.5, roughness: 0.3 });
  inside.lace = new THREE.MeshBasicMaterial({ name: 'shops_lace', map: laceTexture(), color: '#f8e8d2', alphaTest: 0.4, side: THREE.DoubleSide });
  cache = { outside, inside, goods };
  return cache;
}

let atlasTex: THREE.Texture | null = null;
let loader: KTX2Loader | null = null;
/**
 * The atlas: the baked KTX2 (fonts and art in the pixels, 5.6 MB of GPU memory instead of a 22 MB canvas); if the bake is
 * missing or stale (texts changed: the file name carries their hash), the same atlas painted on a canvas at runtime.
 */
function atlasTexture(gl: THREE.WebGLRenderer): THREE.Texture {
  if (atlasTex) return atlasTex;
  // a placeholder texture whose image is swapped when the real one arrives (materials keep the same map object)
  const holder = new THREE.Texture();
  holder.colorSpace = THREE.SRGBColorSpace;
  atlasTex = holder;
  const useCanvas = () => {
    const c = document.createElement('canvas'); c.width = c.height = ATLAS_SIZE;
    drawAtlas(c);
    const t = new THREE.CanvasTexture(c);
    swap(t);
    loadShopFonts().then(() => { drawAtlas(c); t.needsUpdate = true; });
    shopAtlasInfo.source = 'canvas';
  };
  loader ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
  loader.load(`${BASE}assets/${atlasFile()}`, (t) => { swap(t); shopAtlasInfo.source = 'ktx2'; }, undefined, useCanvas);
  return holder;
}

/** Point every atlas material at the loaded texture. */
function swap(t: THREE.Texture) {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (!cache) { queueMicrotask(() => swap(t)); return; }
  for (const set of [cache.outside, cache.inside, cache.goods]) for (const m of Object.values(set)) {
    const s = m as THREE.MeshStandardMaterial;
    if (s.map === atlasTex) { s.map = t; s.needsUpdate = true; }
  }
  atlasTex = t;
}

export const shopAtlasInfo = { source: 'pending' as 'pending' | 'ktx2' | 'canvas' };
