import type { Location } from './types';

type Entry = Omit<Location, 'elevation' | 'pathNodes' | 'activityIds'>;

/** Every place in PRODUCT_SPEC section 3. IDs are stable: other config refers to them. */
const ENTRIES: Entry[] = [
  { id: 'entrance', name: 'Town entrance', position: { x: 0, z: 50 }, orientation: 0, bounds: { kind: 'circle', r: 7 }, soundZone: 'lanes', status: 'built', visibility: 'public', phase: 'A',
    readout: { name: 'Town entrance', x: 0, z: 48, r: 7 } },
  { id: 'square', name: 'Central square', position: { x: 0, z: 0 }, orientation: 0, bounds: { kind: 'circle', r: 16 }, soundZone: 'square', status: 'built', visibility: 'public', phase: 'A',
    readout: { name: 'Central square', x: 0, z: 0, r: 16 },
    label: { text: 'Central square', position: [-5, 14, -5] } },
  { id: 'stage', name: 'Main stage', position: { x: 13, z: -3 }, orientation: -Math.PI / 2, bounds: { kind: 'circle', r: 6 }, soundZone: 'square', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'Main stage', x: 13, z: -3, r: 6 } },
  { id: 'community', name: 'Kashmiri community hall', position: { x: -27, z: -36 }, orientation: 0, bounds: { kind: 'circle', r: 7 }, soundZone: 'hall', status: 'reserved', visibility: 'public', phase: 'B',
    readout: { name: 'Kashmiri community hall', x: -27, z: -36, r: 7 },
    label: { text: 'Kashmiri community hall', position: [-33, 8, -36], comingSoon: true } },
  { id: 'fire_main', name: 'Main forest bonfire', position: { x: -22, z: -53 }, orientation: 0, bounds: { kind: 'circle', r: 9 }, soundZone: 'fire_main', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'Main forest bonfire', x: -22, z: -53, r: 9 },
    label: { text: 'Main forest bonfire', position: [-22, 7, -53] } },
  { id: 'cafe_main', name: 'International café', position: { x: 25, z: -22 }, orientation: 0, bounds: { kind: 'circle', r: 7 }, soundZone: 'cafe', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'International café', x: 25, z: -16, r: 7 },
    label: { text: 'International café', position: [25, 11, -22] } },
  { id: 'cafes', name: 'The Mountain Table', position: { x: 14, z: 10 }, orientation: -Math.PI / 2, bounds: { kind: 'circle', r: 7 }, soundZone: 'cafe', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'The Mountain Table', x: 13, z: 10, r: 8 },
    label: { text: 'The Mountain Table', position: [12, 8.5, 10] } },
  { id: 'market', name: 'Artisan lane / market loop', position: { x: 0, z: 28 }, orientation: 0, bounds: { kind: 'circle', r: 13 }, soundZone: 'lanes', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'Artisan lane', x: 0, z: 28, r: 13 },
    label: { text: 'Artisan lane', position: [0, 8, 28] } },
  { id: 'art', name: 'Art studio', position: { x: -30, z: 1 }, orientation: 0, bounds: { kind: 'circle', r: 6 }, soundZone: 'lanes', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'Art studio', x: -26, z: 1, r: 6 } },
  { id: 'poetry', name: 'Poetry and letter shop', position: { x: -30, z: -19 }, orientation: 0, bounds: { kind: 'circle', r: 6 }, soundZone: 'lanes', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'Poetry lane', x: -25, z: -19, r: 6 } },
  { id: 'books', name: 'Bookshop / reading corner', position: { x: 31, z: 6 }, orientation: 0, bounds: { kind: 'circle', r: 6 }, soundZone: 'quiet', status: 'placeholder', visibility: 'public', phase: 'A',
    readout: { name: 'Café & bookshop lane', x: 27, z: 1, r: 7 } },
  { id: 'gifts', name: 'Gift shops', position: { x: -14, z: 10 }, orientation: 0, bounds: { kind: 'circle', r: 5 }, soundZone: 'lanes', status: 'reserved', visibility: 'public', phase: 'B',
    label: { text: 'Gift shops', position: [-14, 6, 10], comingSoon: true } },
  { id: 'flowers', name: 'Harsingar courtyard', position: { x: 0, z: -23 }, orientation: 0, bounds: { kind: 'circle', r: 7 }, soundZone: 'lanes', status: 'reserved', visibility: 'public', phase: 'B',
    readout: { name: 'Harsingar courtyard', x: 0, z: -23, r: 7 },
    label: { text: 'Harsingar courtyard', position: [0, 7, -23], comingSoon: true } },
  { id: 'trail', name: 'Forest trail', position: { x: 4, z: -60 }, orientation: 0, bounds: { kind: 'circle', r: 12 }, soundZone: 'quiet', status: 'reserved', visibility: 'public', phase: 'B',
    readout: { name: 'Forest trail', x: 4, z: -60, r: 12 },
    label: { text: 'Forest trail', position: [2, 6, -62], comingSoon: true } },
  { id: 'spring', name: 'Hidden spring', position: { x: 31, z: -38 }, orientation: 0, bounds: { kind: 'circle', r: 7 }, soundZone: 'quiet', status: 'placeholder', visibility: 'hidden', phase: 'A',
    readout: { name: 'Hidden spring', x: 31, z: -38, r: 7 },
    label: { text: 'Hidden spring', position: [31, 6, -38] } },
  { id: 'fire_small', name: 'Small spring bonfire', position: { x: 37, z: -42 }, orientation: 0, bounds: { kind: 'circle', r: 4 }, soundZone: 'quiet', status: 'placeholder', visibility: 'hidden', phase: 'A',
    readout: { name: 'Small spring bonfire', x: 37, z: -42, r: 4 } },
  { id: 'stars', name: 'Stargazing terrace', position: { x: 29, z: -56 }, orientation: 0, bounds: { kind: 'circle', r: 6 }, soundZone: 'quiet', status: 'reserved', visibility: 'public', phase: 'B',
    readout: { name: 'Stargazing terrace', x: 29, z: -56, r: 6 },
    label: { text: 'Stargazing terrace', position: [29, 8, -56], comingSoon: true } },
];

export const LOCATIONS: Location[] = ENTRIES.map((e) => ({ elevation: 0, pathNodes: [], activityIds: [], ...e }));

export function getLocation(id: string): Location {
  const found = LOCATIONS.find((l) => l.id === id);
  if (!found) throw new Error(`Unknown location: ${id}`);
  return found;
}
