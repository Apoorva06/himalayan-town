import { describe, expect, it } from 'vitest';
import data from '../../src/world/config/townBuildings.json';
import finalLayout from '../../docs/layout/final_layout.json';
import {
  applyPlacements, chooseLod, layoutErrors, LOD_HYSTERESIS, LOD_SWITCH, lookFor, normaliseDeg, parseTownLayout, pushHistory,
  roundPlacement, seedFor, serialiseLayout, snap, toLocal, toWorld, venueDelta, type TownLayoutFile,
} from '../../src/world/town/layout';
import { buildTownCollision, footprintBox, placeVenue, roomAt } from '../../src/world/town/colliders';
import { clearTrees, distanceToPath, inPolygon, lanternSpots, ribbon, type Path } from '../../src/world/town/dressing';
import { hitsObb, obbDistance } from '../../src/physics/collision';
import ground from '../../src/world/config/townGround.json';

const file = data as unknown as TownLayoutFile;
const paths = ground.paths as Path[];

describe('town layout parsing (V04)', () => {
  it('the generated list is valid and matches the approved master layout', () => {
    expect(layoutErrors(file)).toEqual([]);
    const list = parseTownLayout(file);
    expect(list).toHaveLength(26); // the 25 of the master layout + the temple (approved 4 Dec 2026)
    for (const b of finalLayout.buildings) {
      const t = list.find((x) => x.id === b.id)!;
      expect(t, b.id).toBeDefined();
      if (!file.edited && b.id !== 'fortune_cabin') { // the House of Fortune's own design fixed its site (houseOfFortune.json)
        expect(t.x).toBeCloseTo(b.x, 2);
        expect(t.z).toBeCloseTo(b.z, 2);
        expect(t.rotationY).toBeCloseTo(b.rotation_y_deg, 1);
      }
      expect(t.model).toBe(b.variant);
    }
    expect(list.filter((b) => b.kind === 'house').map((b) => b.model).sort()).toEqual(
      ['cottage_a', 'cottage_a', 'farmhouse_garden', 'granary_a', 'granary_a', 'granary_a', 'granary_a', 'granary_a', 'house_2f_a', 'house_2f_a', 'tower_a']);
    expect(list.filter((b) => b.venue).map((b) => b.venue).sort()).toEqual(['chitthi_ghar', 'fortune_cabin', 'international_cafe', 'kashmiri_hall', 'mountain_table', 'temple']);
  });

  it('rejects broken entries with every problem listed', () => {
    const bad = { buildings: [
      { id: 'a', kind: 'house', model: 'castle', x: 0, z: 0, rotationY: 0, footprint: { w: 1, d: 1 }, look: 'pink', snow: 'blizzard' },
      { id: 'a', kind: 'tent', x: 'x', z: 0, rotationY: 0, footprint: { w: 0, d: 1 } },
    ] };
    const errors = layoutErrors(bad);
    expect(errors.join('\n')).toMatch(/unknown house model "castle"/);
    expect(errors.join('\n')).toMatch(/unknown look "pink"/);
    expect(errors.join('\n')).toMatch(/unknown snow "blizzard"/);
    expect(errors.join('\n')).toMatch(/duplicate id/);
    expect(errors.join('\n')).toMatch(/unknown kind "tent"/);
    expect(errors.join('\n')).toMatch(/footprint must be positive/);
    expect(() => parseTownLayout(bad)).toThrow(/townBuildings.json/);
    expect(layoutErrors(null)).toEqual(['expected { buildings: [...] }']);
  });

  it('looks: own look kept, missing looks alternate; seeds are stable', () => {
    const b = parseTownLayout(file)[0];
    expect(lookFor({ ...b, look: 'winter-cottage' }, 0)).toBe('winter-cottage');
    expect([0, 1, 2, 3].map((i) => lookFor({ ...b, look: null }, i))).toEqual(['heritage-house', 'warm-welcoming-house', 'winter-cottage', 'heritage-house']);
    expect(seedFor('granary_farm_1')).toBe(seedFor('granary_farm_1'));
    expect(seedFor('granary_farm_1')).not.toBe(seedFor('granary_farm_2'));
  });

  it('local and world coordinates follow three.js rotation.y (front faces +z at 0)', () => {
    const b = { x: 10, z: 5, rotationY: 90 };
    const front = toWorld(b, 0, 1); // the front at 90 degrees faces +x
    expect(front.x).toBeCloseTo(11); expect(front.z).toBeCloseTo(5);
    const back = toLocal(b, front.x, front.z);
    expect(back.x).toBeCloseTo(0); expect(back.z).toBeCloseTo(1);
  });

  it('venueDelta carries a venue from where it was built to its spot and back', () => {
    const d = venueDelta({ x: 0, z: 0, rotationY: 0 }, { x: 5, z: -3, rotationY: 90 });
    const p = d.apply(0, 2);
    expect(p.x).toBeCloseTo(7); expect(p.z).toBeCloseTo(-3);
    const q = d.invert(p.x, p.z);
    expect(q.x).toBeCloseTo(0); expect(q.z).toBeCloseTo(2);
    const same = venueDelta({ x: 14, z: 10, rotationY: -90 }, { x: 14, z: 10, rotationY: -90 }).apply(3, 4);
    expect(same).toEqual({ x: 3, z: 4 });
  });
});

describe('LOD choice', () => {
  it('switches at the distances, with hysteresis on the way back', () => {
    expect(chooseLod(10, 0)).toBe(0);
    expect(chooseLod(LOD_SWITCH[0], 0)).toBe(1);
    expect(chooseLod(LOD_SWITCH[1] + 1, 1)).toBe(2);
    // coming back: stays medium until clearly inside
    expect(chooseLod(LOD_SWITCH[0] - 1, 1)).toBe(1);
    expect(chooseLod(LOD_SWITCH[0] * (1 - LOD_HYSTERESIS) - 0.01, 1)).toBe(0);
    expect(chooseLod(LOD_SWITCH[1] - 1, 2)).toBe(2);
    // big buildings keep detail further away
    expect(chooseLod(30, 0, 1.6)).toBe(0);
    expect(chooseLod(30, 0, 0.7)).toBe(1);
  });
});

describe('placement tool save format', () => {
  it('rounds, normalises and writes only positions, rotations and house looks', () => {
    expect(roundPlacement({ x: 1.23456, z: -2.9999, rotationY: 370.04, look: null })).toEqual({ x: 1.23, z: -3, rotationY: 10, look: null });
    expect(normaliseDeg(-190)).toBe(170);
    expect(normaliseDeg(180)).toBe(180);
    expect(snap(1.13, 0.25)).toBe(1.25);
    expect(snap(1.13, 0)).toBe(1.13);
    const out = applyPlacements(file, {
      farmhouse: { x: 30.123, z: 15, rotationY: -95, look: 'winter-cottage' },
      chitthi_ghar: { x: 9, z: 37, rotationY: -70, look: 'winter-cottage' },
    });
    expect(out.edited).toBe(true);
    const farm = out.buildings.find((b) => b.id === 'farmhouse')!;
    expect([farm.x, farm.z, farm.rotationY, farm.look]).toEqual([30.12, 15, -95, 'winter-cottage']);
    const cg = out.buildings.find((b) => b.id === 'chitthi_ghar')!;
    expect(cg.look).toBeNull(); // venues have no house look
    expect(out.buildings.map((b) => b.id)).toEqual(file.buildings.map((b) => b.id));
    const text = serialiseLayout(out);
    expect(text.endsWith('}\n')).toBe(true);
    expect(layoutErrors(JSON.parse(text))).toEqual([]);
    expect(applyPlacements(file, {}).edited).toBe(!!file.edited);
  });

  it('undo history is bounded', () => {
    let h: number[] = [];
    for (let i = 0; i < 120; i++) h = pushHistory(h, i, 100);
    expect(h).toHaveLength(100);
    expect(h[0]).toBe(20);
  });
});

describe('town colliders and rooms', () => {
  const list = parseTownLayout(file);

  it('oriented boxes block at the building angle', () => {
    const b = { x: 0, z: 0, hw: 2, hd: 1, rot: Math.PI / 4 };
    expect(hitsObb(b, 0, 0, 0.3)).toBe(true);
    expect(hitsObb(b, 1.3, -1.3, 0.1)).toBe(true);  // along the rotated long side
    expect(hitsObb(b, 1.3, 1.3, 0.1)).toBe(false); // across it
    expect(obbDistance(b, 0, 0)).toBe(0);
    expect(obbDistance({ ...b, rot: 0 }, 5, 0)).toBeCloseTo(3);
    expect(hitsObb({ ...b, rot: 0, rounded: true }, 2.25, 1.25, 0.3)).toBe(false); // rounded corner lets the player slide past
    expect(hitsObb({ ...b, rot: 0 }, 2.25, 1.25, 0.3)).toBe(true);
  });

  it('every building blocks its footprint; nothing blocks the middle of the street', () => {
    const { world } = buildTownCollision(list, {}, []);
    expect(world.boxes).toHaveLength(26);
    for (const b of list) expect(world.boxes.some((o) => hitsObb(o, b.x, b.z, 0.3)), b.id).toBe(true);
    const street = paths.find((p) => p.kind === 'street')!;
    const clear = street.points.filter(([x, z]) => !world.boxes.some((o) => hitsObb(o, x, z, 0.3)));
    expect(clear.length / street.points.length).toBeGreaterThan(0.95);
  });

  it('a venue brings its own walls (with a door gap) and room, carried to its spot', () => {
    const native = { x: 0, z: 0, rotationY: 0 };
    const venue = { native, boxes: [{ minX: -3, maxX: -1, minZ: 1.8, maxZ: 2 }, { minX: 1, maxX: 3, minZ: 1.8, maxZ: 2 }], rooms: [{ box: { x: 0, z: 0, hw: 3, hd: 2, rot: 0 }, ceiling: 2.7 }] };
    const placed = placeVenue(venue, { x: 10, z: 10, rotationY: 90 }, 'v');
    // the door gap (native 0, 1.9) lands at (11.9, 10) after a quarter turn
    expect(placed.boxes.some((o) => hitsObb(o, 11.9, 10, 0.3))).toBe(false);
    expect(placed.boxes.some((o) => hitsObb(o, 11.9, 8, 0.1))).toBe(true);
    expect(roomAt(placed.rooms, 10, 10)?.venue).toBe('v');
    expect(roomAt(placed.rooms, 20, 10)).toBeNull();
    const all = buildTownCollision(list.map((b) => (b.id === 'mountain_table' ? { ...b, venue: 'v' } : b)), { v: venue }, []);
    expect(all.rooms).toHaveLength(1);
    expect(footprintBox(list[0]).hw).toBeCloseTo(list[0].footprint.w / 2 + 0.2);
  });
});

describe('dressing', () => {
  const list = parseTownLayout(file);

  it('lanterns line the visible roads, clear of buildings and of each other', () => {
    const spots = lanternSpots(paths, list);
    expect(spots.length).toBeGreaterThan(25);
    for (const s of spots) {
      expect(list.every((b) => obbDistance(footprintBox(b, 0), s.x, s.z) > 0.8)).toBe(true);
      const near = Math.min(...paths.filter((p) => !p.hidden && p.kind !== 'trail').map((p) => distanceToPath(p.points, s.x, s.z) - p.width / 2));
      expect(near).toBeLessThan(1.2);
    }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z)).toBeGreaterThan(3);
  });

  it('keeps the existing trees except those on buildings, roads and the square', () => {
    const trees = [{ x: list[0].x, z: list[0].z, s: 1 }, { x: 0, z: 30, s: 1 }, { x: -50, z: 0, s: 1 }, { x: -5, z: -3, s: 1 }];
    expect(clearTrees(trees, list, paths, ground.square.outline as [number, number][])).toEqual([{ x: -50, z: 0, s: 1 }]);
    expect(inPolygon([[0, 0], [2, 0], [2, 2], [0, 2]], 1, 1)).toBe(true);
  });

  it('road ribbons have two vertices per point and metre UVs', () => {
    const r = ribbon([[0, 0], [0, 10]], 4, 0.03);
    expect(r.positions).toHaveLength(12);
    expect(r.index).toHaveLength(6);
    expect(r.uvs.slice(-2)).toEqual([4, 10]);
    // both triangles face up (counter-clockwise seen from above), so the road is lit from the sky, not from below
    for (let t = 0; t < r.index.length; t += 3) {
      const [a, b, c] = r.index.slice(t, t + 3).map((i) => r.positions.slice(i * 3, i * 3 + 3));
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      expect(e1[2] * e2[0] - e1[0] * e2[2]).toBeGreaterThan(0);
    }
  });
});
