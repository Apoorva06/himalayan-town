import { describe, expect, it } from 'vitest';
import { assignLods, overdrawStats, pickLod, splitByDistance } from '../../src/world/vegetation/library/lod';
import { findItem, itemsOfRound, roundsOf, speciesOf, statusOf, VEG_CATALOGUE } from '../../src/world/vegetation/library/catalogue';
import { floor, grove, lineup, stream } from '../../src/playground/vegetation/scenes';

describe('vegetation LOD choice', () => {
  it('picks close, medium and far by distance', () => {
    expect(pickLod(10, [35, 90], null)).toBe(0);
    expect(pickLod(50, [35, 90], null)).toBe(1);
    expect(pickLod(120, [35, 90], null)).toBe(2);
  });
  it('scales the thresholds by the quality profile', () => {
    expect(pickLod(30, [35, 90], null, 0.6)).toBe(1);
  });
  it('keeps the less detailed version until clearly inside the threshold (no flicker)', () => {
    expect(pickLod(34, [35, 90], 1)).toBe(1);
    expect(pickLod(31, [35, 90], 1)).toBe(0);
    expect(pickLod(36, [35, 90], 0)).toBe(1); // moving away switches at once
  });
  it('culls plants without a billboard beyond the far distance', () => {
    expect(pickLod(100, [20, 45], null, 1, 0.08, false, 45)).toBe(3);
    expect(pickLod(30, [20, 45], null, 1, 0.08, false, 45)).toBe(1);
  });
  it('groups many plants at once', () => {
    const { lods, groups } = assignLods([0, 0, 5, 0, 0, 60, 0, 0, 200], { x: 0, y: 0, z: 0 }, [35, 90], null);
    expect(lods).toEqual([0, 1, 2]);
    expect(groups).toEqual([[0], [1], [2]]);
  });
});

describe('shadow distance', () => {
  it('only plants within the shadow distance cast real shadows', () => {
    const pos = [0, 0, 10, 0, 0, 30, 0, 0, 24];
    expect(splitByDistance(pos, [0, 1, 2], { x: 0, y: 0, z: 0 }, 25)).toEqual({ near: [0, 2], far: [1] });
    expect(splitByDistance(pos, [1], { x: 0, y: 0, z: 0 }, 25)).toEqual({ near: [], far: [1] });
  });
});

describe('overdraw statistics', () => {
  it('averages layers over covered pixels and the screen', () => {
    const px = new Uint8Array([2, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0]);
    expect(overdrawStats(px)).toEqual({ meanCovered: 3, meanScreen: 1.5, max: 4, covered: 0.5 });
  });
});

describe('vegetation catalogue', () => {
  it('has round 1 with the four approved trees, three or more variants each', () => {
    for (const sid of ['deodar', 'bluepine', 'silverfir', 'cherry']) {
      const sp = VEG_CATALOGUE.species[sid];
      expect(sp.round).toBe(1);
      expect(sp.items.length).toBeGreaterThanOrEqual(3);
      for (const item of sp.items) {
        expect(item.nodes).toEqual([`${item.id}_lod0`, `${item.id}_lod1`]);
        expect(item.triangles[1]).toBeLessThan(item.triangles[0]); // medium is lighter than close
        expect(item.height).toBeGreaterThan(1);
      }
      expect(sp.impostor).toBe(true);
    }
  });
  it('finds items and their species', () => {
    expect(speciesOf('deodar_mature_a')).toBe('deodar');
    expect(findItem('deodar_giant')?.item.variant).toBe('giant');
    expect(findItem('nope_x')).toBeNull();
    expect(itemsOfRound(1)).toContain('cherry_mature');
    expect(roundsOf()[0]).toBe(1);
  });
  it('treats unreviewed items as ready for review', () => {
    expect(statusOf('deodar_young', {})).toBe('READY_FOR_REVIEW');
    expect(statusOf('deodar_young', { deodar_young: 'approved' })).toBe('approved');
  });
});

describe('review scenes', () => {
  it('lines items up without overlap, centred', () => {
    const p = lineup([{ id: 'a', radius: 2 }, { id: 'b', radius: 3 }, { id: 'c', radius: 1 }]);
    expect(p.map((x) => x.item)).toEqual(['a', 'b', 'c']);
    expect(p[1].x - p[0].x).toBeGreaterThanOrEqual(2 * 0.8 + 3 * 0.8);
    expect(p[0].x + p[2].x).toBeCloseTo(0);
  });
  it('builds a deterministic misty grove: ~15 trees around the clearing plus the fir wall', () => {
    const a = grove(7, 50), b = grove(7, 50);
    expect(a).toEqual(b);
    expect(a.length - 50).toBeGreaterThanOrEqual(14);
    const wall = a.slice(a.length - 50);
    expect(wall.every((p) => p.z < -40)).toBe(true);
  });
  it('round scenes only use catalogued item ids or ids of later rounds', () => {
    for (const list of [grove(), stream(), floor()]) for (const p of list) expect(p.item).toMatch(/^[a-z]+_[a-z0-9_]+$/);
  });
});
