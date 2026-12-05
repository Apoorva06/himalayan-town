import { describe, expect, it } from 'vitest';
import current from '../../src/world/config/townBuildings.json';
import suggested from '../../src/world/config/townBuildings.proposal.json';
import ground from '../../src/world/config/townGround.json';
import { parseTownLayout, type TownBuilding } from '../../src/world/town/layout';
import {
  RULES, alignToLane, blockedFronts, corridorIntrusions, faceValley, gapBetween, offValley, overlaps, polygonsOverlap, samplePoints, visibilityScores,
} from '../../src/world/town/rules';
import type { Path } from '../../src/world/town/dressing';

const paths = ground.paths as Path[];
const square = ground.square.outline as [number, number][];
const house = (over: Partial<TownBuilding>): TownBuilding => ({ id: 'h', name: 'h', kind: 'house', model: 'cottage_a', venue: null, x: 0, z: 0, rotationY: 0,
  footprint: { w: 7, d: 4.6 }, elevation: 0, look: null, snow: null, ...over });

describe('town rules (5 Dec 2026)', () => {
  it('face the valley: south, leaning towards the lane by at most 15 degrees', () => {
    const lane: Path[] = [{ name: 'l', kind: 'main', width: 3, hidden: false, points: [[10, -5], [10, 5]] }];
    expect(faceValley(house({ x: 0, z: 0 }), lane)).toBe(15); // lane to the east: turns 15 towards it
    expect(faceValley(house({ x: 20, z: 0 }), lane)).toBe(-15);
    expect(faceValley(house({ x: 0, z: -20 }), [{ ...lane[0], points: [[-5, 0], [5, 0]] }])).toBe(0); // lane straight downhill
    expect(alignToLane(house({}), lane)).toBe(90);
    expect(alignToLane(house({ rotationY: 0 }), lane, true)).toBe(90);
  });

  it('corridors catch a building standing in a view, not the one the view is of', () => {
    const inView = house({ id: 'blocker', x: 6, z: -1.5 }); // on the square -> stage line
    expect(corridorIntrusions([inView]).square_stage).toEqual(['blocker']);
    expect(corridorIntrusions([{ ...inView, id: 'main_stage' }]).square_stage).toEqual([]);
  });

  it('overlap and gap measures', () => {
    const a = house({ id: 'a' }), b = house({ id: 'b', x: 11.4 });
    expect(gapBetween(a, b)).toBeCloseTo(3, 1); // 4.2 + 4.2 half extents, 3 m between
    expect(overlaps([a, house({ id: 'c', x: 7 })]).pairs).toEqual([['a', 'c']]);
    expect(polygonsOverlap([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 1 }], [{ x: 2, z: 2 }, { x: 3, z: 2 }, { x: 3, z: 3 }, { x: 2, z: 3 }])).toBe(false);
  });

  it('the suggested arrangement keeps every rule and sees every shopfront at least as well as the current town', () => {
    const now = parseTownLayout(current), next = parseTownLayout(suggested);
    expect(next.map((b) => b.id).sort()).toEqual(now.map((b) => b.id).sort());
    expect(overlaps(next, paths).pairs).toEqual([]);
    expect(Object.values(corridorIntrusions(next)).flat()).toEqual([]);
    expect(offValley(next)).toEqual([]);
    expect(blockedFronts(next)).toEqual({});
    for (const id of ['mountain_table', 'international_cafe', 'kashmiri_hall', 'fortune_cabin']) { // venues kept on their approved spots
      const a = now.find((b) => b.id === id)!, b = next.find((x) => x.id === id)!;
      expect([b.x, b.z, b.rotationY]).toEqual([a.x, a.z, a.rotationY]);
    }
    const pts = samplePoints(paths, square);
    const before = visibilityScores(now, pts), after = visibilityScores(next, pts);
    for (const id of RULES.commercial) expect(after[id], id).toBeGreaterThanOrEqual(before[id] - 1e-9);
    const sum = (v: Record<string, number>) => Object.values(v).reduce((s, x) => s + x, 0);
    expect(sum(after)).toBeGreaterThan(sum(before) * 1.3);
  });
});
