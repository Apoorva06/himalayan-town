import * as THREE from 'three';
import cafeFile from '../../config/materials/cafe.json';
import cafeV4 from '../../config/materials/cafe-v4.json';
import { CAFE_LOOK, type CafeLook } from './look';
import library from '../../config/materials/library.json';
import { DEFAULT_HOUSE } from '../../../playground/materials/houses';
import { registry, SLOTS } from '../../../playground/materials/kinds';
import { applySnow, applySurface, createSnowUniforms, createSurfaceMaterial, SURFACE_MAPPERS } from '../../../playground/materials/builders';
import { slotSeed } from '../../../playground/rig';
import { getTextureSet } from '../../../playground/materials/textures';
import type { SlotValues } from '../../../playground/materials/presets';
import type { SnowSettings } from '../../../playground/materials/snow';

export type CafeExtras = typeof cafeFile.extras;
/** The look's defaults: v5 from cafe.json; v4 (?cafeLook=v4) is the pre-pass file, with the v5-only keys filled in but unused. */
export const DEFAULT_EXTRAS: CafeExtras = CAFE_LOOK === 'v4' ? { ...cafeFile.extras, ...cafeV4.extras } : cafeFile.extras;
/** The café's own snow: deeper than the houses' default, shown by the same snow shader on the slates and ledges. */
export const CAFE_SNOW: SnowSettings = { ...DEFAULT_HOUSE.snow, ...cafeFile.snow };

/** Material keys the café geometry refers to. Exterior slots use the playground's surface shader; the rest are plain. */
export type CafeMaterials = Record<string, THREE.Material>;
const SLOT_KEYS = ['timber', 'carved', 'stone', 'slate'] as const;

type Textured = { set: string | null; colorMap?: boolean; color?: string; brightness?: number; rough?: number; normal?: number; emissive?: string; emissiveIntensity?: number; vertexColors?: boolean };

function textured(name: string, o: Textured): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name, vertexColors: o.vertexColors ?? true, roughness: o.rough ?? 1, metalness: 0 });
  if (o.set) {
    const t = getTextureSet(o.set);
    if (o.colorMap !== false) m.map = t.color;
    m.normalMap = t.normal;
    m.normalScale.setScalar(o.normal ?? 1);
  }
  m.color.set(o.color ?? '#ffffff').multiplyScalar(o.brightness ?? 1);
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 0.3; }
  return m;
}

const WARM = '#3a2208'; // v4 only: a faint orange glow on interior surfaces (it tinted the whole room red-brown)

/**
 * v5: the town's sky and ambient light reach interior surfaces only partly (a real-time renderer cannot shade them with the
 * walls). The shader scales that light by uSkyIndoor before the baked lamp and fire light (the light map) is added, so the baked
 * light stays at full strength and the sky part still follows the town's lighting (dusk, twilight, night).
 */
export const skyIndoorUniform = { value: DEFAULT_EXTRAS.skyIndoor };
function indoor(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyIndoor = skyIndoorUniform;
    shader.fragmentShader = 'uniform float uSkyIndoor;\n' + shader.fragmentShader.replace('#include <lights_fragment_maps>',
      '#if defined( RE_IndirectDiffuse )\n\tirradiance *= uSkyIndoor;\n#endif\n#include <lights_fragment_maps>');
  };
  m.customProgramCacheKey = () => 'cafe-indoor-sky';
  return m;
}

/**
 * Creates every café material. The four exterior slots are the playground's surface materials, driven by `look`
 * (the default house look unless the playground passes its live values), so the café and the houses share one look.
 */
export function createCafeMaterials(look: SlotValues = DEFAULT_HOUSE.slots, snow: SnowSettings = CAFE_SNOW, extras: CafeExtras = DEFAULT_EXTRAS, version: CafeLook = CAFE_LOOK): CafeMaterials {
  const uniforms = createSnowUniforms();
  applySnow(uniforms, snow);
  const m: CafeMaterials = {};
  for (const key of SLOT_KEYS) m[key] = createSurfaceMaterial(`cafe_${key}`, uniforms);
  applyCafeLook(m, look, extras);
  if (version === 'v5') {
    Object.assign(m, {
      plaster: indoor(textured('plaster', { set: 'plaster-lime', rough: 0.95, normal: 0.8 })),
      floor: indoor(textured('floor', { set: 'floor-walnut', normal: 1, rough: 0.7 })),
      wood: indoor(textured('wood', { set: 'carved-wood', rough: 0.6 })),
      walnut: indoor(textured('walnut', { set: 'carved-wood', color: '#9c8676', brightness: 0.78, rough: 0.55 })),
      ceilBoard: indoor(textured('ceiling_boards', { set: 'boards-whitewash', rough: 0.9, normal: 0.6 })),
      painted: indoor(textured('painted', { set: null, rough: 0.75 })),
      // the knitted wool gives the weave (normal map); the colour comes from each piece (sage, grey, oatmeal), as the texture is near black
      fabric: indoor(textured('fabric', { set: 'wool-knit', colorMap: false, rough: 1, normal: 0.9 })),
      dark: indoor(new THREE.MeshStandardMaterial({ name: 'iron', vertexColors: true, color: '#262321', roughness: 0.55, metalness: 0.45 })),
      lamp: new THREE.MeshStandardMaterial({ name: 'lamp', vertexColors: true, color: '#fff1dc', emissive: '#ffd6a6', emissiveIntensity: extras.lampGlow }),
    });
  }
  Object.assign(m, {
    snow: textured('snow', { set: 'snow', color: '#f4f7ff', brightness: 1.3, rough: 0.9, normal: 0.5, emissive: '#323847', emissiveIntensity: 0.7 }),
    deck: textured('deck', { set: 'timber-weathered', normal: 1.5 }),
    bank: textured('bank', { set: 'ground-forest', color: '#8d949c', brightness: 0.85, normal: 1, rough: 1 }),
    rock: textured('rock', { set: 'rock-surface', color: '#9a968f', normal: 1.2 }),
    paintedOut: textured('painted_outdoor', { set: null, rough: 0.85 }),
    leaf: textured('leaf', { set: null, rough: 1, brightness: 1.5 }),
    fire: new THREE.MeshStandardMaterial({ name: 'fire', vertexColors: true, color: '#ffffff', emissive: '#ff7a1c', emissiveIntensity: 2.6 }),
    gap: new THREE.MeshStandardMaterial({ name: 'shadow_gap', color: '#1b140f', roughness: 1 }),
    glowDim: new THREE.MeshStandardMaterial({ name: 'WINDOW_GLOW_DIM', vertexColors: true, color: '#b8742f', emissive: '#d88a3a', emissiveIntensity: 0.55 * extras.windowGlow, roughness: 0.7 }),
    foliage: new THREE.MeshStandardMaterial({ name: 'foliage', vertexColors: true, map: sprigTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }),
    fir: new THREE.MeshStandardMaterial({ name: 'fir', vertexColors: true, map: firTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }),
    glow: new THREE.MeshStandardMaterial({ name: 'WINDOW_GLOW', vertexColors: true, color: '#ffd9a0', emissive: library.emissive.glow.color, emissiveIntensity: library.emissive.glow.emissiveIntensity * extras.windowGlow, roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ name: 'window_pane', color: extras.glassColor, emissive: extras.glassColor, emissiveIntensity: extras.glassGlow, transparent: true, opacity: extras.glassOpacity, depthWrite: false, roughness: 0.3 }),
  });
  if (version === 'v4') {
    Object.assign(m, {
      plaster: textured('plaster', { set: 'plaster-clay', emissive: WARM, emissiveIntensity: 0.4, rough: 0.95 }),
      floor: textured('floor', { set: 'timber-honey', emissive: WARM, emissiveIntensity: 0.4, normal: 1.2 }),
      wood: textured('wood', { set: 'timber-honey', emissive: WARM, emissiveIntensity: 0.3 }),
      walnut: textured('walnut', { set: 'carved-wood', color: '#b08868', brightness: 0.8, emissive: WARM, emissiveIntensity: 0.3 }),
      painted: textured('painted', { set: null, rough: 0.85, emissive: WARM, emissiveIntensity: 0.25 }),
      fabric: textured('fabric', { set: null, rough: 1, emissive: WARM, emissiveIntensity: 0.2 }),
      dark: new THREE.MeshStandardMaterial({ name: 'iron', vertexColors: true, color: '#1b1613', roughness: 0.6, metalness: 0.3 }),
      lamp: new THREE.MeshStandardMaterial({ name: 'lamp', vertexColors: true, color: '#ffe2a8', emissive: '#ffb347', emissiveIntensity: extras.lampGlow }),
    });
    m.ceilBoard = m.timber; // v4: the ceiling boards were the same dark timber as the beams
  }
  applyCafeExtras(m, extras);
  return m;
}

/**
 * Re-applies slot values to the four surface materials (the playground calls this on every edit). The café's stone is the house
 * look's stone with the plain rock texture and the café's own colour, brightness and scale (its stones are modelled one by one).
 */
export function applyCafeLook(m: CafeMaterials, look: SlotValues, extras: CafeExtras = DEFAULT_EXTRAS): void {
  SLOT_KEYS.forEach((key) => {
    const slotIndex = SLOTS.findIndex((s) => s.id === key);
    const kind = registry.get(SLOTS[slotIndex].kind)!;
    const values = key === 'stone' ? { ...look.stone, texture: 'rock-surface', color: extras.stoneColor, brightness: extras.stoneBrightness, scale: extras.stoneScale } : look[key];
    applySurface(m[key] as THREE.MeshStandardMaterial, SURFACE_MAPPERS[kind.id](values), slotSeed(slotIndex, 0));
  });
}

/** The café's two real lights (the room light and the bukhari fire), read every frame by InternationalCafe.tsx. */
export const cafeLights = { room: new THREE.Color('#ffc98a'), roomIntensity: 11, fire: new THREE.Color('#ff8a3c'), fireIntensity: 16 };

/** Interior surfaces that carry the light baked in Blender (light maps, v5). */
export const BAKED = ['floor', 'plaster', 'ceilBoard'] as const;

/** Re-applies the non-slot values: glass, lamps, interior finishes. */
export function applyCafeExtras(m: CafeMaterials, e: CafeExtras): void {
  const tint = (mat: THREE.Material, colour: string, brightness: number) => (mat as THREE.MeshStandardMaterial).color.set(colour).multiplyScalar(brightness);
  tint(m.plaster, e.plasterTint, e.plasterBrightness);
  tint(m.floor, e.floorTint, e.floorBrightness);
  tint(m.wood, e.furnitureTint, e.furnitureBrightness);
  tint(m.deck, e.deckTint, e.deckBrightness);
  if (m.ceilBoard !== m.timber) tint(m.ceilBoard, e.ceilingTint, e.ceilingBrightness);
  skyIndoorUniform.value = e.skyIndoor;
  cafeLights.room.set(e.roomLightColor); cafeLights.roomIntensity = e.roomLightIntensity;
  cafeLights.fire.set(e.fireLightColor); cafeLights.fireIntensity = e.fireLightIntensity;
  for (const key of BAKED) { const mat = m[key] as THREE.MeshStandardMaterial | undefined; if (mat) mat.lightMapIntensity = e.bakedLight; }
  const glass = m.glass as THREE.MeshStandardMaterial;
  glass.color.set(e.glassColor); glass.emissive.set(e.glassColor); glass.emissiveIntensity = e.glassGlow; glass.opacity = e.glassOpacity;
  (m.lamp as THREE.MeshStandardMaterial).emissiveIntensity = e.lampGlow;
  (m.glow as THREE.MeshStandardMaterial).emissiveIntensity = library.emissive.glow.emissiveIntensity * e.windowGlow;
  if (m.glowDim) (m.glowDim as THREE.MeshStandardMaterial).emissiveIntensity = 0.55 * e.windowGlow;
}

/** Water: a calm blue surface whose ripple texture drifts along the flow (see InternationalCafe.tsx). */
export function createWaterMaterial(e: CafeExtras = DEFAULT_EXTRAS): { material: THREE.MeshStandardMaterial; ripples: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 256);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.strokeStyle = '#cfe6f2'; c.lineWidth = 2; c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 256, y = rnd() * 256, l = 14 + rnd() * 34;
    c.globalAlpha = 0.25 + rnd() * 0.5;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + (rnd() - 0.5) * 8, x + l, y); c.stroke();
    // wrap the strokes so the texture tiles
    c.beginPath(); c.moveTo(x - 256, y); c.quadraticCurveTo(x - 256 + l / 2, y, x - 256 + l, y); c.stroke();
  }
  const ripples = new THREE.CanvasTexture(canvas);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ name: 'stream_water', color: e.waterColor, map: ripples, transparent: true, opacity: e.waterOpacity,
    roughness: e.waterRoughness, metalness: 0.1, emissive: '#0e2c40', emissiveIntensity: 0.6, depthWrite: false });
  material.userData.flow = e.waterFlow;
  return { material, ripples };
}

export function applyWaterExtras(material: THREE.MeshStandardMaterial, e: CafeExtras): void {
  material.color.set(e.waterColor); material.opacity = e.waterOpacity; material.roughness = e.waterRoughness; material.userData.flow = e.waterFlow;
}

/* ---------- small hand-made textures drawn on canvas (own work, no files) ---------- */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/**
 * The café's signboard face (the carved board itself is part of the shell). Option A, chosen 5 Dec 2026: a deep bottle-green
 * painted panel with a thin gilt border, gilt letters with a dark cut shadow, and the small line in cream. The classic
 * European café sign; the green answers the sage inside and stands apart from the timber facade (the earlier gilt-on-wood
 * letters disappeared into the board). Outside the panel the texture is transparent, so the carved frame shows round it.
 */
export function signTexture(): THREE.CanvasTexture {
  const t = canvasTexture(1024, 176, (c) => {
    c.clearRect(0, 0, 1024, 176);
    // the painted panel: bottle green, a little lighter at the top (old paint catching the sky), and its gilt line
    const paint = c.createLinearGradient(0, 14, 0, 162);
    paint.addColorStop(0, '#24443a'); paint.addColorStop(1, '#1a3129');
    c.fillStyle = paint; c.beginPath(); c.roundRect(22, 14, 980, 148, 10); c.fill();
    c.strokeStyle = '#c9a55a'; c.lineWidth = 4; c.beginPath(); c.roundRect(34, 24, 956, 128, 7); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'italic 600 88px Georgia, "Palatino Linotype", "Book Antiqua", serif';
    c.fillStyle = 'rgba(0, 0, 0, 0.6)'; c.fillText('International Café', 515, 80);
    const gold = c.createLinearGradient(0, 40, 0, 115);
    gold.addColorStop(0, '#fff1c4'); gold.addColorStop(0.45, '#e9bf62'); gold.addColorStop(1, '#b8842f');
    c.fillStyle = gold; c.fillText('International Café', 512, 77);
    c.font = '600 24px Georgia, serif'; c.fillStyle = '#efe3cc';
    c.fillText('COFFEE  ·  CAKE  ·  STORIES', 512, 140);
  });
  t.premultiplyAlpha = false;
  return t;
}

/** A sprig of evergreen with frosted tips (for the planters and the garland). Own work, drawn on canvas. */
export function sprigTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    c.clearRect(0, 0, 256, 256);
    c.lineCap = 'round';
    for (let stem = 0; stem < 5; stem++) {
      const x0 = 128 + (rnd() - 0.5) * 60, a = -Math.PI / 2 + (rnd() - 0.5) * 1.3, len = 120 + rnd() * 90;
      const x1 = x0 + Math.cos(a) * len, y1 = 250 + Math.sin(a) * len;
      c.strokeStyle = '#4a3324'; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, 250); c.lineTo(x1, y1); c.stroke();
      for (let t = 0.12; t < 1; t += 0.035) {
        const px = x0 + (x1 - x0) * t, py = 250 + (y1 - 250) * t;
        for (const side of [-1, 1]) {
          const na = a + side * (0.9 + rnd() * 0.35), nl = 18 + rnd() * 14 * (1 - t * 0.5);
          c.strokeStyle = ['#1f3f2c', '#2a5238', '#2f5d3e', '#3a6b47'][Math.floor(rnd() * 4)]; c.lineWidth = 2.4;
          c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); c.stroke();
          if (rnd() > 0.72) { c.strokeStyle = 'rgba(242,246,252,0.95)'; c.lineWidth = 2; c.beginPath(); c.moveTo(px + Math.cos(na) * nl * 0.55, py + Math.sin(na) * nl * 0.55); c.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); c.stroke(); }
        }
      }
    }
  });
}

/** A small snowy fir seen from the side: tiers of branches with snow on top, and a short trunk. Own work, drawn on canvas. */
export function firTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 512, (c) => {
    let seed = 9;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    c.clearRect(0, 0, 256, 512);
    c.fillStyle = '#4a3020'; c.fillRect(122, 440, 12, 72);
    const tiers = 7;
    for (let i = 0; i < tiers; i++) {
      const top = 30 + i * 58, bottom = top + 90, half = 22 + i * 15;
      for (let n = 0; n < 160; n++) {
        const t = rnd();
        const y = top + (bottom - top) * t, w = half * (0.25 + 0.75 * t);
        const x = 128 + (rnd() * 2 - 1) * w;
        c.strokeStyle = ['#1c3a29', '#244a34', '#2c573d', '#335f44'][Math.floor(rnd() * 4)]; c.lineWidth = 2.6; c.lineCap = 'round';
        const a = Math.PI / 2 + (x < 128 ? 0.6 : -0.6) + (rnd() - 0.5) * 0.5;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 10); c.stroke();
      }
      // snow lying on the tier
      c.fillStyle = 'rgba(240,244,250,0.95)';
      c.beginPath(); c.moveTo(128 - half * 0.75, top + 70); c.quadraticCurveTo(128, top + 30, 128 + half * 0.75, top + 70); c.quadraticCurveTo(128, top + 58, 128 - half * 0.75, top + 70); c.fill();
    }
  });
}

/** The small sign the host hangs on the balcony gate. Its words are not decided yet, so it shows blank lines. */
export function closedSignTexture(text: string | null): THREE.CanvasTexture {
  return canvasTexture(128, 192, (c) => {
    c.fillStyle = '#f2e7cc'; c.fillRect(0, 0, 128, 192);
    c.strokeStyle = '#5a3a1a'; c.lineWidth = 5; c.strokeRect(4, 4, 120, 184);
    c.fillStyle = '#3b2414'; c.font = '18px Kalam, "Segoe Print", cursive'; c.textAlign = 'center';
    if (text) text.split('\n').slice(0, 5).forEach((line, i) => c.fillText(line, 64, 40 + i * 28));
    else { c.strokeStyle = '#a89874'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(24, 38 + i * 28); c.lineTo(104, 38 + i * 28); c.stroke(); } }
  });
}

/** A wooden world map: continents as dark walnut on a pale board, no borders and no flags (own work, simplified shapes). */
export function worldMapTexture(): THREE.CanvasTexture {
  const land: [number, number][][] = [
    [[6, 10], [18, 6], [28, 9], [34, 16], [30, 24], [24, 28], [20, 34], [14, 28], [8, 20]],
    [[24, 36], [32, 34], [36, 42], [32, 50], [28, 56], [24, 48]],
    [[44, 12], [54, 8], [62, 10], [58, 18], [54, 24], [48, 20]],
    [[48, 26], [58, 26], [62, 36], [58, 48], [52, 50], [48, 40]],
    [[60, 8], [78, 6], [92, 10], [96, 20], [86, 26], [74, 24], [66, 20]],
    [[80, 40], [90, 40], [92, 48], [84, 50]],
  ];
  return canvasTexture(512, 300, (c) => {
    c.fillStyle = '#e8d8b8'; c.fillRect(0, 0, 512, 300);
    c.fillStyle = '#6b3f26';
    for (const poly of land) {
      c.beginPath();
      poly.forEach(([x, y], i) => (i ? c.lineTo(x * 5, y * 5) : c.moveTo(x * 5, y * 5)));
      c.closePath(); c.fill();
    }
    c.strokeStyle = '#5a3a1a'; c.lineWidth = 6; c.strokeRect(3, 3, 506, 294);
  });
}

export function glowTexture(version: CafeLook = CAFE_LOOK): THREE.CanvasTexture {
  return canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (version === 'v5') { g.addColorStop(0, 'rgba(255,236,206,1)'); g.addColorStop(0.35, 'rgba(255,206,150,0.45)'); g.addColorStop(1, 'rgba(255,190,120,0)'); }
    else { g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(0.35, 'rgba(255,170,70,0.5)'); g.addColorStop(1, 'rgba(255,150,40,0)'); }
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
}
