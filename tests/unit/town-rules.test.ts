import { describe, expect, it } from 'vitest';
import current from '../../src/world/config/townBuildings.json';
import suggested from '../../src/world/config/townBuildings.proposal.json';
import ground from '../../src/world/config/townGround.json';
import groundRev2 from '../../src/world/config/townGround.proposal.json';
import { musicAllowanceAt, type TownGroundData } from '../../src/world/town/ground';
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

  it('layout revision 2 (the suggested arrangement) keeps every rule on its own ground', () => {
    const now = parseTownLayout(current), next = parseTownLayout(suggested);
    const g = groundRev2 as unknown as TownGroundData;
    // the art studio left the town; every other building is there
    expect(next.map((b) => b.id).sort()).toEqual(now.map((b) => b.id).filter((id) => id !== 'art_studio').sort());
    const roads = g.paths.filter((p) => !p.name.endsWith('door path')); // door paths start at a front by design
    expect(overlaps(next, roads).pairs).toEqual([]);
    expect(overlaps(next, roads).onRoad).toEqual([]);
    expect(Object.values(corridorIntrusions(next, g.corridors)).flat()).toEqual([]);
    expect(offValley(next)).toEqual([]);
    // kept on their built spots: the International café (and with it the spring at 31, -38); the Mountain Table only moves
    const at = (list: TownBuilding[], id: string) => list.find((b) => b.id === id)!;
    expect([at(next, 'international_cafe').x, at(next, 'international_cafe').z, at(next, 'international_cafe').rotationY]).toEqual([25, -22, -90]);
    expect(g.areas.find((a) => a.name === 'Secret spring')!.centre).toEqual([31, -38]);
    expect(at(next, 'mountain_table').rotationY).toBe(at(now, 'mountain_table').rotationY);
    // the Whispering Garden: a quiet zone 30 m or more from the stage
    const wg = g.whisperingGarden!, st = at(next, 'main_stage');
    expect(Math.hypot(wg.centre[0] - st.x, wg.centre[1] - st.z)).toBeGreaterThanOrEqual(30);
    expect(musicAllowanceAt(g, wg.centre[0], wg.centre[1])).toBe(0);
    expect(wg.slots.filter((s) => s.kind === 'storyteller_chair')).toHaveLength(1);
    // the wishing tree: on the square's rim beside the stage, its ring clear of the stage
    const wt = g.wishingTree!;
    expect(Math.hypot(wt.slot.x, wt.slot.z)).toBeLessThanOrEqual(14);
    expect(Math.hypot(wt.slot.x - g.square.tree[0], wt.slot.z - g.square.tree[1])).toBeGreaterThan(wt.ring.r + 3.6);
  });
});
