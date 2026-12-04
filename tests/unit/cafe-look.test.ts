import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCafe } from '../../src/world/buildings/internationalCafe/build';
import { CAFE_LOOK } from '../../src/world/buildings/internationalCafe/look';
import { EXTRA_PARAMS, sanitiseExtras } from '../../src/playground/materials/cafeExtras';
import cafe from '../../src/world/config/materials/cafe.json';
import cafeV4 from '../../src/world/config/materials/cafe-v4.json';

const uvRange = (g: THREE.BufferGeometry) => {
  const a = g.getAttribute('uv1');
  let min = Infinity, max = -Infinity, minU = Infinity, maxU = -Infinity;
  for (let i = 0; i < a.count; i++) {
    min = Math.min(min, a.getX(i), a.getY(i)); max = Math.max(max, a.getX(i), a.getY(i));
    minU = Math.min(minU, a.getX(i)); maxU = Math.max(maxU, a.getX(i));
  }
  return { min, max, minU, maxU };
};

describe('International café visual pass (v5)', () => {
  it('shows the v5 look unless ?cafeLook=v4 asks for the old one', () => {
    expect(CAFE_LOOK).toBe('v5');
  });

  it('gives every baked surface light-map coordinates inside the texture', () => {
    const { parts } = buildCafe('v5');
    const surfaces = [['floor', 'floor'], ['ceil', 'ceilBoard'], ['wallN', 'plaster'], ['wallE', 'plaster'], ['wallS', 'plaster'], ['wallW', 'plaster']];
    for (const [group, mat] of surfaces) {
      const g = parts.get(group)?.get(mat);
      expect(g, `${group}/${mat}`).toBeDefined();
      const r = uvRange(g!);
      expect(r.min).toBeGreaterThanOrEqual(-0.01);
      expect(r.max).toBeLessThanOrEqual(1.01);
    }
  });

  it('unrolls the four walls in order round the room, without overlapping on the strip', () => {
    const { parts } = buildCafe('v5');
    const ranges = ['wallN', 'wallE', 'wallS', 'wallW'].map((w) => uvRange(parts.get(w)!.get('plaster')!));
    for (let i = 1; i < 4; i++) expect(ranges[i].minU).toBeGreaterThanOrEqual(ranges[i - 1].maxU - 0.01);
  });

  it('builds exactly the same pieces in both looks, so the layout and collision are unchanged', () => {
    const a = buildCafe('v4'), b = buildCafe('v5');
    expect(b.pieceCount).toBe(a.pieceCount);
    expect([...b.parts.keys()].sort()).toEqual([...a.parts.keys()].sort());
    expect(b.pendants).toEqual(a.pendants);
  });

  it('keeps the old look file complete, so ?cafeLook=v4 is the look from before the pass', () => {
    for (const key of Object.keys(cafe.extras)) expect(cafeV4.extras, key).toHaveProperty(key);
    expect(cafeV4.extras.roomLightColor).toBe('#ffc98a');
    expect(cafeV4.extras.bakedLight).toBe(0);
  });

  it('has a playground control for every new setting, and clamps bad values', () => {
    for (const key of ['ceilingTint', 'roomLightColor', 'roomLightIntensity', 'fireLightColor', 'fireLightIntensity', 'bakedLight', 'skyIndoor']) {
      expect(EXTRA_PARAMS.some((p) => p.key === key), key).toBe(true);
    }
    const clean = sanitiseExtras({ skyIndoor: 9, bakedLight: -3, roomLightColor: 'red' });
    expect(clean.skyIndoor).toBe(1);
    expect(clean.bakedLight).toBe(0);
    expect(clean.roomLightColor).toBe(cafe.extras.roomLightColor);
  });
});
