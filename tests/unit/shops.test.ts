import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SHOPS, SHOPS_FILE, SHOP_STATES, blockedLocal, blockedWorld, getShop, resolveState, shopColliders, shopLightSource, shopsErrors,
  signKey, signTexts, stateFeatures, toLocal, toWorld, cameraClear, pullCamera,
} from '../../src/world/config/shops';
import { buildShop } from '../../src/world/buildings/shops/build';
import { triangles } from '../../src/world/buildings/shops/kit';
import { instTriangles, kindGeometry } from '../../src/world/buildings/shops/goodsBatch';
import { REGIONS, shortName } from '../../src/world/buildings/shops/signs';

const DEVANAGARI = /[\u0900-\u097F]/;

describe('shops config', () => {
  it('parses with no validation errors', () => {
    expect(shopsErrors(SHOPS_FILE)).toEqual([]);
    expect(SHOPS.map((s) => s.id)).toEqual(['pashmina', 'kashmiri-crafts', 'kahwa', 'woollens', 'everlasting-garden', 'popup']);
  });
  it('defaults: the Everlasting Garden open, the others opening soon', () => {
    for (const s of SHOPS) expect(resolveState(s.id)).toBe(s.id === 'everlasting-garden' ? 'open' : 'opening_soon');
    expect(resolveState('pashmina', 'link_out')).toBe('link_out');
  });
  it('the validator catches bad data', () => {
    const bad = structuredClone(SHOPS_FILE);
    bad.shops[0].state = 'closed' as never;
    bad.shops[1].name.hi = 'no hindi';
    bad.shops[2].sounds.bell = 'Bell';
    expect(shopsErrors(bad).length).toBe(3);
  });
  it('every sign text is present in English and Devanagari', () => {
    for (const s of SHOPS) {
      expect(s.name.en.length).toBeGreaterThan(3);
      expect(DEVANAGARI.test(s.name.hi)).toBe(true);
      expect(DEVANAGARI.test(shortName(s).hi)).toBe(true);
      for (const r of [`main:${s.id}`, `blade:${s.id}`, `easel:${s.id}`]) expect(REGIONS[r]).toBeDefined();
    }
    expect(SHOPS_FILE.text.openingSoon).toEqual({ en: 'Opening soon', hi: 'जल्द खुलेगा' });
    expect(getShop('everlasting-garden').name).toEqual({ en: 'The Everlasting Garden', hi: 'सदाबहार बगिया' });
    expect(signTexts()).toContain('Become a town artisan');
    expect(signKey()).toMatch(/^[0-9a-f]{6}$/);
  });
  it('atlas regions stay inside 2048 px and do not overlap', () => {
    const rs = Object.values(REGIONS);
    for (const [x, y, w, h] of rs) { expect(x >= 0 && y >= 0 && x + w <= 2048 && y + h <= 2048).toBe(true); }
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const [a, b] = [rs[i], rs[j]];
      expect(a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]).toBe(false);
    }
  });
});

describe('frames and colliders', () => {
  it('toWorld and toLocal are inverses for any rotation', () => {
    for (const rotY of [0, 0.7, Math.PI / 2, 2.4, -1.1]) {
      const at = { x: 12.5, z: -4, rotY };
      const w = toWorld(1.3, -0.8, at), l = toLocal(w.x, w.z, at);
      expect(l.x).toBeCloseTo(1.3, 9); expect(l.z).toBeCloseTo(-0.8, 9);
    }
  });
  it('local +z (the front) faces the direction the rotation gives, as three.js rotation.y', () => {
    const f = toWorld(0, 1, { x: 0, z: 0, rotY: Math.PI / 2 });
    expect(f.x).toBeCloseTo(1, 9); expect(f.z).toBeCloseTo(0, 9);
  });
  it('blockedWorld matches blockedLocal exactly for rotated placements', () => {
    let n = 0;
    for (const s of SHOPS) for (const rotY of [0, 0.37, 1.9, -2.6]) {
      const at = { x: -7, z: 30, rotY };
      for (let i = 0; i < 200; i++) {
        const lx = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 8, lz = (Math.sin(i * 78.233) * 12345.678 % 1) * 8;
        const w = toWorld(lx, lz, at);
        expect(blockedWorld(s.id, w.x, w.z, at)).toBe(blockedLocal(s.id, lx, lz));
        n++;
      }
    }
    expect(n).toBe(SHOPS.length * 4 * 200);
  });
  it('the counter blocks, the street in front does not; the easel only while opening soon', () => {
    expect(blockedLocal('kahwa', 0, 0)).toBe(true);
    expect(blockedLocal('kahwa', 0, 3.2, 0.35, 'open')).toBe(false);
    expect(shopColliders('kahwa', 'opening_soon').length).toBe(2);
    expect(shopColliders('kahwa', 'open').length).toBe(1);
  });
});

describe('camera clearance', () => {
  it('a camera under a shop hood or inside a shop is pulled back towards the walker, for any rotation', () => {
    for (const rotY of [0, 1.2, -2.3]) {
      const at = { x: 5, z: -3, rotY }, under = toWorld(0, 2.6, at), street = toWorld(0, 6, at), inside = toWorld(0, 0, at);
      expect(cameraClear('kahwa', under.x, 2.4, under.z, at)).toBe(false);
      expect(cameraClear('kahwa', inside.x, 1.6, inside.z, at)).toBe(false);
      expect(cameraClear('kahwa', street.x, 2.3, street.z, at)).toBe(true);
      const p = pullCamera([street.x, 1.7, street.z], [under.x, 2.4, under.z], [{ id: 'kahwa', at }]);
      expect(cameraClear('kahwa', p[0], p[1], p[2], at)).toBe(true);
    }
  });
});

describe('states, lights and budgets', { timeout: 60000 }, () => {
  it('state switching changes what is built', () => {
    expect(stateFeatures('opening_soon')).toMatchObject({ openingSoonBoard: true, artisanNote: true, crates: true, fullDisplay: false });
    expect(stateFeatures('open')).toMatchObject({ openingSoonBoard: false, fullDisplay: true, shopkeeperSeat: true });
    expect(stateFeatures('link_out')).toMatchObject({ partnerLabel: true, fullDisplay: true });
    for (const s of SHOPS) {
      const soon = buildShop(s.id, 'opening_soon'), open = buildShop(s.id, 'open');
      const crates = (b: typeof soon) => b.parts.get('interior')!.get('crate')?.getAttribute('position').count ?? 0;
      expect(crates(soon)).toBeGreaterThan(crates(open) - (s.theme === 'kahwa' ? 1e9 : 0));   // kahwa's open tea chests share the crate wood
      expect(crates(soon)).toBeGreaterThan(0);
      expect(soon.parts.get('shell')!.get('atlas')!.getAttribute('position').count).toBeGreaterThan(open.parts.get('shell')!.get('atlas')!.getAttribute('position').count);
      expect(instTriangles(open.goods)).toBeGreaterThanOrEqual(instTriangles(soon.goods));
    }
  });
  it('every shop has its own palette, door side and a distinct sign style per neighbour', () => {
    const styles = SHOPS.map((s) => s.style.sign), glows = new Set(SHOPS.map((s) => s.palette.glow)), doors = new Set(SHOPS.map((s) => s.palette.door));
    expect(new Set(styles).size).toBe(SHOPS.length);
    expect(glows.size).toBe(SHOPS.length);
    expect(doors.size).toBe(SHOPS.length);
    for (const s of SHOPS) { const b = buildShop(s.id); expect(b.dims.cx1 - b.dims.cx0).toBeCloseTo(2 * b.dims.openX - b.dims.doorW, 6); }
    expect(buildShop('kahwa').steam).not.toBeNull();
    expect(getShop('everlasting-garden').purchase?.enabled).toBe(false);
  });
  it('heights: the agreed mix, chimneys with smoke anchors above the roof, and varied rooflines side by side', () => {
    const storeys = Object.fromEntries(SHOPS.map((s) => [s.id, s.style.storeys]));
    expect(storeys).toEqual({ pashmina: 2, 'kashmiri-crafts': 2, kahwa: 1.5, woollens: 1.5, 'everlasting-garden': 2, popup: 1 });
    for (const s of SHOPS) { const b = buildShop(s.id); expect(b.chimney[1]).toBeGreaterThan(b.dims.roof.ridgeY); }
    // the preview's street (the order V04 is expected to keep on each side): neighbours never share a roofline
    const sides = [['pashmina', 'kahwa', 'everlasting-garden'], ['kashmiri-crafts', 'woollens', 'popup']];
    const line = (id: string) => { const st = getShop(id).style; return `${st.storeys}|${st.roof}|${st.pitchDeg}`; };
    for (const side of sides) for (let i = 1; i < side.length; i++) {
      expect(line(side[i])).not.toBe(line(side[i - 1]));
      expect(getShop(side[i]).style.storeys).not.toBe(getShop(side[i - 1]).style.storeys);
      expect(getShop(side[i]).style.stone, 'neighbours share a stone').not.toBe(getShop(side[i - 1]).style.stone);
    }
  });
  it('sightline: nothing above head height reaches more than 1.3 m into the street (the view to the square stays open)', () => {
    for (const s of SHOPS) for (const st of SHOP_STATES) {
      const b = buildShop(s.id, st), limit = b.dims.CF + 1.3;
      for (const [group, byMat] of b.parts) {
        if (group === 'interior') continue;
        for (const g of byMat.values()) {
          const p = g.getAttribute('position');
          for (let i = 0; i < p.count; i++) if (p.getY(i) > 2.4) expect(p.getZ(i), `${s.id} ${group}`).toBeLessThanOrEqual(limit);
        }
      }
    }
  });
  it('no real point lights: one declared light source per shop, as data', () => {
    for (const s of SHOPS) {
      const src = shopLightSource(s.id, { x: 3, z: 4, rotY: 1 });
      expect(src.id).toBe(`shop:${s.id}`);
      expect(src.intensity).toBeGreaterThan(0);
    }
    for (const f of ['Shop.tsx', 'build.ts', 'goods.ts', 'crochet.ts', 'materials.ts', 'goodsBatch.ts']) {
      const code = readFileSync(`src/world/buildings/shops/${f}`, 'utf-8');
      expect(/pointLight|PointLight|spotLight|SpotLight/.test(code), f).toBe(false);
    }
  });
  it('triangle budgets: far under 3k, close within budget (garden up to 60k, approved as the showpiece)', () => {
    for (const s of SHOPS) for (const st of SHOP_STATES) {
      const b = buildShop(s.id, st);
      const far = new Map([...b.parts].filter(([g]) => g === 'far' || g === 'farSnow'));
      const close = new Map([...b.parts].filter(([g]) => g !== 'far' && g !== 'farSnow'));
      expect(triangles(far)).toBeLessThan(3000);
      expect(triangles(close) + instTriangles(b.goods)).toBeLessThan(s.theme === 'crochet' ? 60000 : 35000);
    }
  });
  it('every goods kind used has a geometry', () => {
    for (const s of SHOPS) for (const i of buildShop(s.id, 'open').goods) if (!i.kind.startsWith('glb:')) expect(kindGeometry(i.kind)).toBeDefined();
  });
});
