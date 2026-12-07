import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyOverride, checkOverride, colourAllowed, colourReport, COLOUR_SPACE, gpuBytes, MAX_RESOLUTION, mapFile, oklch, RESOLUTION_BUDGET, srgbToLinear,
  validateCatalogue, type Catalogue,
} from '../../src/materials/rules';
import { screenColour } from '../../src/materials/tone';
import { createRugFringe } from '../../src/materials/fringe';
import {
  CATALOGUE, GLOW_BY_LIGHT, catalogueErrors, getMaterial, resolveMaterial, texturesFor, venueGpuBytes, venueMaterialIds, venueTextureFiles,
} from '../../src/materials/catalogue';
import type { MapRole, MaterialDef, TextileDef } from '../../src/materials/types';
import textiles from '../../src/world/config/materials/catalogue/textiles.json';
import library from '../../src/world/config/materials/library.json';

const TEXTURES = resolve(__dirname, '../../public/assets/textures');
const clone = (): Catalogue => JSON.parse(JSON.stringify(CATALOGUE));

/** Width and height from a JPEG's SOF marker or a KTX2 header. */
function imageSize(data: Buffer): [number, number] {
  if (data.subarray(0, 12).equals(Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]))) return [data.readUInt32LE(20), data.readUInt32LE(24)];
  let i = 2;
  while (i < data.length) {
    const marker = data[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)];
    i += 2 + data.readUInt16BE(i + 2);
  }
  throw new Error('no size');
}

/** KTX2 transfer function from the basic data format descriptor: 1 = linear, 2 = sRGB. */
function ktx2Transfer(data: Buffer): number {
  const dfd = data.readUInt32LE(48);
  return data[dfd + 4 + 10];
}

describe('catalogue schema and validation (ML1)', () => {
  it('the shipped catalogue is valid', () => {
    expect(catalogueErrors()).toEqual([]);
  });

  it('covers the phase 1 scope', () => {
    const ids = CATALOGUE.materials.map((m) => m.id);
    for (const id of ['deodar-aged', 'timber-structural-dark', 'wood-polished-walnut', 'wood-weathered-exterior', 'stone-wall', 'slate-roof', 'floorboards',
      'plaster-mud', 'plaster-lime', 'brass-antique', 'copper-aged', 'iron-wrought', 'parchment', 'ceramic-glazed', 'glass-clear', 'glass-frosted',
      'candle-wax', 'leather-aged']) expect(ids).toContain(id);
    // ML1 review fix (3 Dec 2026): the deodar woods use the weathered deodar set, not the furniture veneers
    expect(getMaterial('deodar-aged').maps.color).toBe('deodar-weathered');
    expect(getMaterial('timber-structural-dark').maps.color).toBe('deodar-weathered');
    for (const id of ['window-glow', 'lamp-flame', 'fairy-lights', 'fire', 'candle-flame']) expect(CATALOGUE.emissive.map((e) => e.id)).toContain(id);
  });

  it('rejects unknown sets, maps a set does not have, duplicates and missing notes', () => {
    const cat = clone();
    cat.materials[0].maps.color = 'nope';
    cat.materials[1].maps.color = 'glass-old';
    cat.materials.push({ ...cat.materials[2] });
    cat.materials[3].dusk = '';
    const errors = validateCatalogue(cat).join('\n');
    expect(errors).toMatch(/unknown set nope/);
    expect(errors).toMatch(/glass-old has no color map/);
    expect(errors).toMatch(/duplicate id/);
    expect(errors).toMatch(/dusk and twilight/);
  });

  it('asks for a scale note when a material is far from the real-world scan size', () => {
    const cat = clone();
    const m = cat.materials.find((x) => x.id === 'floorboards')!;
    m.tileMetres = 12;
    expect(validateCatalogue(cat).join()).toMatch(/floorboards: tileMetres 12 is 4.0x/);
  });

  it('only metals are metallic', () => {
    const cat = clone();
    cat.materials.find((x) => x.id === 'parchment')!.metalness = 1;
    expect(validateCatalogue(cat).join()).toMatch(/only metals/);
  });

  it('anti-tiling must be macro-scale and moderate', () => {
    const cat = clone();
    cat.materials.find((x) => x.id === 'floorboards')!.antiTiling = { macroMetres: 1, macro: 0.5, detail: 0 };
    expect(validateCatalogue(cat).join()).toMatch(/antiTiling/);
  });

  it('textiles (phase 2): every textile has a valid textile block, real thread scale and in-band colourways', () => {
    const tex = CATALOGUE.materials.filter((m) => m.kind === 'textile') as TextileDef[];
    expect(tex.map((m) => m.id).sort()).toEqual(['blanket-wool', 'cotton-soft', 'cushion-upholstery', 'kashmiri-sozni', 'kashmiri-sozni-charcoal', 'kashmiri-sozni-maroon', 'kullu-shawl-border',
      'linen-natural', 'rug-dhurrie', 'rug-dhurrie-large', 'rug-dhurrie-runner', 'rug-fringe', 'rug-kashmiri-pile', 'rug-kashmiri-pile-large',
      'rug-kashmiri-pile-runner', 'wool-himalayan']);
    for (const m of tex) {
      expect(m.textile.threadMetres).toBeLessThan(0.01);
      expect(Object.keys(textiles.textiles[0])).toEqual(expect.arrayContaining(['id', 'maps', 'tileMetres', 'textile', 'dusk', 'twilight']));
      for (const hex of Object.values(m.textile.palette ?? {})) expect(colourAllowed({ ...m, tint: hex }, CATALOGUE.stats, CATALOGUE.exceptions), `${m.id} ${hex}`).toBe(true);
    }
    // a too-bright dye in a palette is rejected
    const cat = clone();
    (cat.materials.find((x) => x.id === 'wool-himalayan') as TextileDef).textile.palette = { neon: '#ff00a0' };
    expect(validateCatalogue(cat).join()).toMatch(/palette neon/);
  });

  it('named band exception crimson-dark (4 Dec 2026): allowed only for its material and tint, within its own limit', () => {
    const e = CATALOGUE.exceptions!.find((x) => x.name === 'crimson-dark')!;
    expect(e).toMatchObject({ material: 'wool-himalayan', tint: '#5a0d1b' });
    expect(e.reason.length).toBeGreaterThan(40);
    const wool = getMaterial('wool-himalayan');
    // the hall's crimson_dark is allowed on the wool, as a palette colourway and as a venue override
    expect(colourAllowed({ ...wool, tint: '#5a0d1b' }, CATALOGUE.stats, CATALOGUE.exceptions)).toBe(true);
    expect(checkOverride(wool, { tint: '#5a0d1b', brightness: 0.6 }, CATALOGUE.stats, CATALOGUE.exceptions)).toEqual([]);
    // the mechanism: an out-of-band tint passes only when named, only for its material and exact tint, within its own limit
    const loud = { ...e, name: 'test-loud', tint: '#c0001a', limit: { c: 0.25, s: 0.7 } };
    expect(colourAllowed({ ...wool, tint: '#c0001a' }, CATALOGUE.stats, [])).toBe(false);
    expect(colourAllowed({ ...wool, tint: '#c0001a' }, CATALOGUE.stats, [loud])).toBe(true);
    expect(colourAllowed({ ...wool, tint: '#c0001b' }, CATALOGUE.stats, [loud])).toBe(false);
    expect(colourAllowed({ ...getMaterial('cotton-soft'), tint: '#c0001a' }, CATALOGUE.stats, [loud])).toBe(false);
    expect(colourAllowed({ ...wool, tint: '#c0001a' }, CATALOGUE.stats, [{ ...loud, limit: { c: 0.1, s: 0.3 } }])).toBe(false);
    // an exception without a reason is invalid
    const cat = clone();
    cat.exceptions = [{ ...e, reason: '' }];
    expect(validateCatalogue(cat).join()).toMatch(/needs a reason/);
  });

  it('rugs come in three sizes with their own drawings, all fringed by the shared fringe', () => {
    const sizes = (prefix: string) => CATALOGUE.materials.filter((m) => m.id.startsWith(prefix) && m.fit).map((m) => m.fit!.sizeMetres.join('x')).sort();
    expect(sizes('rug-dhurrie')).toEqual(['2.6x0.8', '2x1.4', '3.6x2.6']);
    expect(sizes('rug-kashmiri-pile')).toEqual(['2.6x0.8', '2x1.4', '3.6x2.6']);
    const colourSets = CATALOGUE.materials.filter((m) => m.fit).map((m) => m.maps.color);
    expect(new Set(colourSets).size).toBe(colourSets.length); // no size reuses another's stretched drawing
    for (const m of CATALOGUE.materials.filter((x) => x.fit)) expect((m as TextileDef).textile.fringe).toBe(true);
  });

  it('fringe geometry: tassels at both short ends, outside the rug, lying near the floor, one merged mesh', () => {
    const g = createRugFringe([2.0, 1.4], { spacing: 0.012, length: 0.07 });
    const p = g.attributes.position;
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity, inside = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); maxY = Math.max(maxY, p.getY(i));
      if (x > 0.001 && x < 1.999) inside++;
    }
    expect(inside).toBe(0);
    expect(minX).toBeLessThan(-0.05);
    expect(maxX).toBeGreaterThan(2.05);
    expect(maxY).toBeLessThan(0.016);
    expect(g.attributes.uv).toBeDefined();
    // about 1.4 / 0.012 = 116 tassels per end, two ribbons each
    expect(p.count / 6 / 5).toBeCloseTo(2 * 2 * 116, -1);
  });

  it('silk embroidery is the only textile on MeshPhysical (sheen); sozni at a stitch-resolving scale', () => {
    const silk = CATALOGUE.materials.filter((m) => (m as TextileDef).textile?.silk).map((m) => m.id);
    expect(silk).toEqual(['kashmiri-sozni', 'kashmiri-sozni-charcoal', 'kashmiri-sozni-maroon']);
    const set = CATALOGUE.sets[getMaterial('kashmiri-sozni').maps.color!];
    expect((getMaterial('kashmiri-sozni').tileMetres / set.size) * 1000).toBeLessThan(0.3); // mm per pixel: a 0.8 mm stitch spans 3 px or more
  });

  it('textile scale rules: pattern scale, fitted rugs and missing textile blocks', () => {
    const cat = clone();
    const rug = cat.materials.find((x) => x.id === 'rug-kashmiri-pile')!;
    rug.fit = { sizeMetres: [8, 1.4] };
    const wool = cat.materials.find((x) => x.id === 'wool-himalayan')!;
    delete (wool as Partial<TextileDef>).textile;
    const kullu = cat.materials.find((x) => x.id === 'kullu-shawl-border')!;
    kullu.mapMetres = { color: 2 };
    const errors = validateCatalogue(cat).join('\n');
    expect(errors).toMatch(/rug-kashmiri-pile: tileMetres 8 is 4.0x/);
    expect(errors).toMatch(/wool-himalayan: textiles \(and only textiles\) need a textile block/);
    expect(errors).toMatch(/kullu-shawl-border: tileMetres 2 is 8.0x/);
  });
});

describe('colour-space rules', () => {
  it('colour is sRGB, normal and ORM are linear', () => {
    expect(COLOUR_SPACE).toEqual({ color: 'srgb', normal: 'linear', orm: 'linear' });
  });

  it('every shipped KTX2 file is tagged with the transfer function of its role', () => {
    for (const [id, set] of Object.entries(CATALOGUE.sets)) for (const role of set.maps) {
      const data = readFileSync(resolve(TEXTURES, mapFile(id, role, set.size, 'ktx2')));
      expect([id, role, ktx2Transfer(data)]).toEqual([id, role, COLOUR_SPACE[role] === 'srgb' ? 2 : 1]);
    }
  });
});

describe('resolution budget', () => {
  it('declared sizes fit the budget for their use and nothing exceeds 1024', () => {
    for (const [id, set] of Object.entries(CATALOGUE.sets)) {
      expect(set.size, id).toBeLessThanOrEqual(RESOLUTION_BUDGET[set.use]);
      expect(set.size, id).toBeLessThanOrEqual(MAX_RESOLUTION);
    }
  });

  it('the files on disk (JPEG and KTX2) are the declared size, square', () => {
    for (const [id, set] of Object.entries(CATALOGUE.sets)) for (const role of set.maps) for (const ext of ['jpg', 'ktx2'] as const) {
      const file = resolve(TEXTURES, mapFile(id, role, set.size, ext));
      expect(existsSync(file), file).toBe(true);
      expect([file, ...imageSize(readFileSync(file))]).toEqual([file, set.size, set.size]);
    }
  });

  it('decor sets are 512 or smaller', () => {
    for (const set of Object.values(CATALOGUE.sets)) if (set.use !== 'large') expect(set.size).toBeLessThanOrEqual(512);
  });
});

describe('chroma band', () => {
  it('OKLCH maths: white has no chroma, a saturated orange does', () => {
    expect(oklch([1, 1, 1]).c).toBeLessThan(1e-4);
    expect(oklch([1, 1, 1]).l).toBeCloseTo(1, 3);
    expect(oklch(srgbToLinear('#c86414')).c).toBeGreaterThan(0.12);
  });

  it('every library material sits in its kind band', () => {
    for (const m of CATALOGUE.materials) {
      const r = colourReport(m, CATALOGUE.stats);
      expect({ id: m.id, ok: r.ok }, `C ${r.c.toFixed(3)} s ${r.s.toFixed(2)} Y ${r.y.toFixed(3)}`).toEqual({ id: m.id, ok: true });
    }
  });

  it('the pre-library venue woods were outside the band (the reason for it)', () => {
    // The Mountain Table and café walnut: carved-wood tinted #b58a66 x 0.95; honey: timber-honey #caa77f x 0.85
    const walnut = { ...getMaterial('wood-polished-walnut'), tint: '#b58a66', brightness: 0.95 };
    const honey = { ...getMaterial('wood-polished-honey'), tint: '#caa77f', brightness: 0.85 };
    expect(colourReport(walnut, CATALOGUE.stats).ok).toBe(false);
    expect(colourReport(honey, CATALOGUE.stats).ok).toBe(false);
  });

  it('venue overrides stay in the band and within the limits', () => {
    const m = getMaterial('wood-polished-walnut');
    expect(checkOverride(m, { brightness: 0.4 }, CATALOGUE.stats).join()).toMatch(/brightness/);
    expect(checkOverride(m, { tint: '#d07030' }, CATALOGUE.stats).join()).toMatch(/out of band/);
    expect(checkOverride(m, { brightness: 1.0, roughness: 0.6 }, CATALOGUE.stats)).toEqual([]);
  });
});

describe('venues and loading', () => {
  it('resolves a venue override without changing the library material', () => {
    const before = JSON.stringify(getMaterial('deodar-aged'));
    expect(resolveMaterial('deodar-aged', 'mountain-table', 'ceiling').tileMetres).toBe(2.4);
    expect(resolveMaterial('deodar-aged', 'mountain-table', 'timber').tileMetres).toBe(getMaterial('deodar-aged').tileMetres);
    expect(JSON.stringify(getMaterial('deodar-aged'))).toBe(before);
    expect(applyOverride(getMaterial('floorboards'), { tint: '#eeeeee' }).tint).toBe('#eeeeee');
  });

  it('every venue load list points at shipped files, shared maps once', () => {
    for (const venue of Object.keys(CATALOGUE.venues)) {
      const files = venueTextureFiles(venue);
      expect(new Set(files).size).toBe(files.length);
      for (const f of files) expect(existsSync(resolve(TEXTURES, f)), f).toBe(true);
    }
    // brass and iron share one set: three maps, not six
    expect(texturesFor(['brass-antique', 'iron-wrought']).length).toBe(3);
  });

  it('the gallery loads everything and a venue loads only its own sets', () => {
    expect(venueMaterialIds('gallery').length).toBe(CATALOGUE.materials.length);
    expect(venueMaterialIds('chitthi-ghar')).not.toContain('slate-roof');
    expect(venueGpuBytes('chitthi-ghar')).toBeLessThan(venueGpuBytes('gallery'));
  });

  it('GPU estimate per set: 1 byte per pixel plus mipmaps, per map', () => {
    expect(gpuBytes({ size: 1024, maps: ['color', 'normal', 'orm'] as MapRole[], source: '', sourceMetres: 1, licence: 'CC0-1.0', use: 'large' })).toBe(3 * Math.round(1024 * 1024 * 4 / 3));
  });

  it('window glow stays warm amber on screen at dusk, twilight and night (after ACES tone mapping)', () => {
    const glow = CATALOGUE.emissive.find((e) => e.id === 'window-glow')!;
    for (const sky of ['dusk', 'twilight', 'night'] as const) {
      const c = screenColour(glow.emissive, glow.intensity * GLOW_BY_LIGHT[sky]);
      expect({ sky, amber: c.h >= 25 && c.h <= 42 && c.s >= 0.55 }, `hue ${c.h.toFixed(1)} sat ${c.s.toFixed(2)}`).toEqual({ sky, amber: true });
    }
    // the kit's value (kept on the houses until V04) renders cream: the reason for the change
    expect(screenColour(library.emissive.glow.color, library.emissive.glow.emissiveIntensity * GLOW_BY_LIGHT.twilight).s).toBeLessThan(0.35);
    expect(screenColour('#d88a3a', 0.55 * GLOW_BY_LIGHT.night).s).toBeGreaterThan(0.55); // the dim variant too
    // fire reads orange, not white (the venues' #ff7a1c x 2.6 rendered pale yellow-white)
    const fire = CATALOGUE.emissive.find((e) => e.id === 'fire')!;
    for (const sky of ['dusk', 'twilight', 'night'] as const) expect(screenColour(fire.emissive, fire.intensity * GLOW_BY_LIGHT[sky]).s).toBeGreaterThan(0.6);
  });

  it('every material declares where its look comes from (no silent defaults)', () => {
    for (const m of CATALOGUE.materials as MaterialDef[]) {
      expect(m.use.length).toBeGreaterThan(10);
      expect(m.tileMetres).toBeGreaterThan(0);
    }
  });
});
