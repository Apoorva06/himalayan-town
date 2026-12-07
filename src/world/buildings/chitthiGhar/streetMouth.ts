import * as THREE from 'three';
import { Kit } from '../mountainTable/kit';
import { snowPad, turnedPost } from '../mountainTable/shapes';
import { STREET_MOUTH, facing } from '../../config/chitthiGhar';
import type { Plane, Spot } from './build';

/**
 * Where the artisan street meets the square: a carved signpost with an arrow plank toward The Letter House, a lantern,
 * and a red Indian pillar postbox. Built in a frame centred on the signpost with world axes (x east, z south).
 * The plank faces people walking up the street (from the south); its arrow points west, toward the square and the house.
 */
export function buildStreetMouth() {
  const k = new Kit();
  const planes: Plane[] = [], halos: Spot[] = [];
  // the plank faces the square; its arrow points left, down the artisan street towards The Letter House
  const ry = facing(STREET_MOUTH.faces.x - STREET_MOUTH.signpost.x, STREET_MOUTH.faces.z - STREET_MOUTH.signpost.z);
  k.group = 'static';
  // the post, on a stone footing, with the arrow plank and a lantern on a bracket
  k.box('stone', 0, 0.15, 0, 0.36, 0.3, 0.36, { tile: 1 });
  k.geometry('carved', turnedPost(2.55, 0.07), 0, 0.3, 0, { tile: 0.6 });
  k.geometry('snow', snowPad(0.36, 0.05, 0.36, 3), 0, 0.31, 0, { tile: 2 });
  k.at(0, 2.05, 0, ry, () => {
    k.box('wood', -0.45, 0, 0.1, 1.62, 0.48, 0.05, { tile: 0.8, color: '#5a3a22' });   // nailed to the front of the post
    k.geometry('snow', snowPad(1.5, 0.04, 0.06, 4), -0.5, 0.26, 0.1, { tile: 2 });
    for (const e of [-0.12, 0.12]) k.sphere('iron', 0, e, 0.13, 0.014);
    k.box('iron', 0.32, 0.48, 0.0, 0.56, 0.025, 0.025);
    k.box('iron', 0.58, 0.36, 0.0, 0.008, 0.22, 0.008);
  });
  const along = { x: Math.cos(ry), z: -Math.sin(ry) }, out = { x: Math.sin(ry), z: Math.cos(ry) };
  planes.push({ tex: 'signpost', x: -0.45 * along.x + 0.128 * out.x, y: 2.05, z: -0.45 * along.z + 0.128 * out.z, w: 1.6, h: 0.47, rot: [0, ry, 0], glow: 0.16 });
  halos.push({ x: 0.58 * along.x, y: 2.15, z: 0.58 * along.z, size: 1.4, strength: 0.7 });
  // a lantern glow (simple glass box with a flame; the full lantern model lives on the house)
  k.box('iron', 0.58 * along.x, 2.12, 0.58 * along.z, 0.13, 0.02, 0.13);
  k.box('glow', 0.58 * along.x, 2.03, 0.58 * along.z, 0.1, 0.16, 0.1, { color: '#ffd08a' });
  k.box('iron', 0.58 * along.x, 1.94, 0.58 * along.z, 0.12, 0.02, 0.12);

  // red pillar postbox: black plinth, fluted cylinder, crown band, domed cap with a knob, slot under the cap
  const pb = { x: STREET_MOUTH.postbox.x - STREET_MOUTH.signpost.x, z: STREET_MOUTH.postbox.z - STREET_MOUTH.signpost.z };
  k.at(pb.x, 0, pb.z, ry, () => {
    k.cyl('iron', 0, 0.08, 0, 0.3, 0.32, 0.16, {}, 24);
    k.cyl('paint_out', 0, 0.72, 0, 0.26, 0.27, 1.12, { color: '#a3201b' }, 28);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; k.box('paint_out', Math.cos(a) * 0.265, 0.62, Math.sin(a) * 0.265, 0.012, 0.8, 0.012, { color: '#8e1b16' }); }
    k.cyl('paint_out', 0, 1.3, 0, 0.3, 0.29, 0.08, { color: '#8e1b16' }, 28);
    k.geometry('paint_out', new THREE.SphereGeometry(0.3, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), 0, 1.34, 0, { color: '#a3201b' });
    k.sphere('paint_out', 0, 1.53, 0, 0.045, { color: '#8e1b16' });
    k.box('dark', 0, 1.16, 0.262, 0.22, 0.035, 0.02, { color: '#1a1210' });
    k.box('paint_out', 0, 1.205, 0.27, 0.27, 0.03, 0.04, { color: '#8e1b16' });
    k.geometry('snow', new THREE.SphereGeometry(0.29, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), 0, 1.42, 0, { tile: 2 });
  });
  planes.push({ tex: 'postbox', x: pb.x + out.x * 0.272, y: 0.82, z: pb.z + out.z * 0.272, w: 0.34, h: 0.34, rot: [0, ry, 0], glow: 0.1 });
  return { parts: k.build(), planes, halos, ry: 0 };
}
