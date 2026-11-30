import type { HouseProps } from '../buildings/House';

export const SHOPS = [
  { p: [-8.5, 0, 20], r: Math.PI / 2, name: 'Kutch embroidery', a: '#b8232f', g: '#e7b33a' },
  { p: [-8.5, 0, 28], r: Math.PI / 2, name: 'Channapatna toys', a: '#e0a21a', g: '#d9452b' },
  { p: [-8.5, 0, 36], r: Math.PI / 2, name: 'Jaipur blue pottery', a: '#2457a8', g: '#3f8fd1' },
  { p: [8.5, 0, 20], r: -Math.PI / 2, name: 'Madhubani art', a: '#d9622b', g: '#f2c14e' },
  { p: [8.5, 0, 28], r: -Math.PI / 2, name: 'Dhokra metalwork', a: '#8a5a2b', g: '#b07d3c' },
  { p: [8.5, 0, 36], r: -Math.PI / 2, name: 'Kashmiri papier-mâché', a: '#7a1f2b', g: '#2f6f6a' },
];

export const HOUSES: HouseProps[] = [
  { position: [-14, 0, -13], floors: 2 }, { position: [15, 0, -14] },
  { position: [-22, 0, 28], rotation: Math.PI / 2, floors: 2, sign: 'Pattachitra' },
  { position: [-22, 0, 18], rotation: Math.PI / 2, sign: 'Chikankari' },
  { position: [22, 0, 28], rotation: -Math.PI / 2, floors: 2, sign: 'Bamboo & cane' },
  { position: [22, 0, 18], rotation: -Math.PI / 2, sign: 'Winter bakery' },
  { position: [-30, 0, 1], rotation: Math.PI / 2, w: 7, floors: 2, sign: 'Art studio' },
  { position: [31, 0, -4], rotation: -Math.PI / 2, sign: 'Chess & carrom' },
  { position: [31, 0, 6], rotation: -Math.PI / 2, floors: 2, sign: 'Bookshop' },
  { position: [-30, 0, -19], rotation: Math.PI / 2, sign: 'Poems & letters' },
  { position: [-33, 0, -36], rotation: Math.PI / 2, w: 7 },
  { position: [-12, 0, 45], floors: 2 }, { position: [12, 0, 45] },
  { position: [25, 0, -22], w: 10, d: 7, floors: 2, sign: 'International Café' },
];

export const PLACES = [
  { name: 'Town entrance', x: 0, z: 48, r: 7 },
  { name: 'Artisan lane', x: 0, z: 28, r: 13 },
  { name: 'Central square', x: 0, z: 0, r: 16 },
  { name: 'Main stage', x: 13, z: -3, r: 6 },
  { name: 'Harsingar courtyard', x: 0, z: -23, r: 7 },
  { name: 'International café', x: 25, z: -16, r: 7 },
  { name: 'Hidden spring', x: 31, z: -38, r: 7 },
  { name: 'Small spring bonfire', x: 37, z: -42, r: 4 },
  { name: 'Main forest bonfire', x: -22, z: -53, r: 9 },
  { name: 'Community courtyard', x: -27, z: -36, r: 7 },
  { name: 'Art studio', x: -26, z: 1, r: 6 },
  { name: 'Café & bookshop lane', x: 27, z: 1, r: 7 },
  { name: 'Poetry lane', x: -25, z: -19, r: 6 },
  { name: 'Forest trail', x: 4, z: -60, r: 12 },
  { name: 'Stargazing terrace', x: 29, z: -56, r: 6 },
];
