// Signage (fix 10): named places follow the layout, fingerposts point at them from beside the road, prompts are found.
import { describe, it, expect } from 'vitest';
import { placeAt, placesAround, townPlaces } from '../../src/world/signage/places';
import { postArms, postSpot } from '../../src/world/signage/Fingerpost';
import { promptAt } from '../../src/world/signage/prompts';
import ground from '../../src/world/config/townGround.proposal.json';
import buildingsFile from '../../src/world/config/townBuildings.proposal.json';
import { parseTownLayout, type TownLayoutFile } from '../../src/world/town/layout';
import type { TownGroundData } from '../../src/world/town/ground';

const g = ground as unknown as TownGroundData, buildings = parseTownLayout(buildingsFile as unknown as TownLayoutFile);
const places = townPlaces(buildings, g);

describe('town places', () => {
  it('names every finished venue at its live spot, the street and the square', () => {
    for (const id of ['fortune_cabin', 'chitthi_ghar', 'mountain_table', 'international_cafe', 'kashmiri_hall', 'temple', 'shops', 'square']) expect(places.some((p) => p.id === id), id).toBe(true);
    const hof = buildings.find((b) => b.venue === 'fortune_cabin')!;
    expect(placeAt(places, hof.x, hof.z)?.en).toBe('The House of Fortune');
  });
  it('describes what is around in words', () => {
    const hof = buildings.find((b) => b.venue === 'fortune_cabin')!;
    expect(placesAround(places, hof.x + 10, hof.z, -Math.PI / 2, null)).toContain('The House of Fortune (ahead');
  });
});

describe('fingerposts', () => {
  it('stand off the road and clear of things', () => {
    const s = postSpot([0, 0], (x) => Math.abs(x) < 2.5, (x, z) => z > 2)!;
    expect(Math.abs(s[0])).toBeGreaterThanOrEqual(2.5);
    expect(s[1]).toBeLessThanOrEqual(2);
  });
  it('point at the places listed, with distances, leaving out very near ones', () => {
    const arms = postArms(0, 0, ['a', 'b', 'missing'], [{ id: 'a', en: 'A', hi: '', purpose: '', x: 0, z: 40, r: 3 }, { id: 'b', en: 'B', hi: '', purpose: '', x: 3, z: 0, r: 3 }]);
    expect(arms).toHaveLength(1);
    expect(arms[0].metres).toBe(40);
    expect(arms[0].bearing).toBeCloseTo(0);
  });
});

describe('prompts', () => {
  it('shows the nearest prompt the visitor stands in', () => {
    const list = [{ id: 'a', x: 0, z: 0, r: 1, en: 'A', hi: '' }, { id: 'b', x: 1.5, z: 0, r: 1, en: 'B', hi: '' }];
    expect(promptAt(list, 0.9, 0)?.id).toBe('b');
    expect(promptAt(list, 5, 5)).toBeNull();
  });
});
