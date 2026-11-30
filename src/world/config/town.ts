import type { HouseProps } from '../buildings/House';
import { CAFE } from './landmarks';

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
  { position: [CAFE.x, 0, CAFE.z], rotation: CAFE.rotation, w: 10, d: 7, floors: 2, sign: 'International Café' },
];
