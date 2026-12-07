/**
 * A cat at the start of the town (the user, 8 Dec 2026): a second sleeping cat, curled on a folded blanket beside the
 * welcome path's lantern, seen on the walk in but off the route. The same split body as Chitthi Ghar's hearth cat
 * (cushion, body, head, two ears, tail; the same proportions) and the same animation (src/anim/town/cat.ts: breathing,
 * ear twitches, tail, a rare stretch) on the town's animation scheduler, with its own seed and phase and a slightly
 * different coat (a warmer cream, a darker ginger patch) so it is not an identical twin. Its collider: config WELCOME_CAT.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { catApplier, makeCat } from '../../anim/town/cat';
import { townScheduler } from '../../anim/town';
import { groundY } from '../terrain/terrain';

/** Where it sleeps (town metres; welcome garden, on the snow at the artisan street's right edge, by its lantern, 3.6 m off the street's centre line) and its small collider. */
export const WELCOME_CAT = { x: 0.35, z: 42.9, facing: -2.4, collider: 0.45 };

const COAT = { cream: '#e9dcc8', ginger: '#a9622a', dark: '#2b2420', blanket: '#6e2430' };

export function WelcomeCat() {
  const g = useRef<THREE.Group>(null);
  const parts = useMemo(() => {
    const mat = (c: string, rough = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    const m = { cream: mat(COAT.cream), ginger: mat(COAT.ginger), dark: mat(COAT.dark), blanket: mat(COAT.blanket, 0.95) };
    const mesh = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number) => { geo.translate(x, y, z); const o = new THREE.Mesh(geo, mt); o.castShadow = false; return o; };
    const group = (name: string, ...ms: THREE.Mesh[]) => { const o = new THREE.Group(); o.name = name; o.add(...ms); return o; };
    // a folded blanket (two layers, slightly offset) on the snow
    const blanket = group('welcome-cat-blanket',
      mesh(new THREE.BoxGeometry(0.52, 0.05, 0.42), m.blanket, 0, 0.025, 0),
      mesh(new THREE.BoxGeometry(0.48, 0.04, 0.38), m.blanket, 0.02, 0.07, -0.01));
    const body = group('cat-body',
      mesh(new THREE.SphereGeometry(0.12, 14, 10).scale(1.25, 0.6, 0.95), m.cream, 0, 0.11, 0),
      mesh(new THREE.SphereGeometry(0.07, 10, 8).scale(1.2, 0.6, 1), m.ginger, 0.05, 0.15, -0.04),
      mesh(new THREE.SphereGeometry(0.06, 10, 8).scale(1, 0.6, 1), m.dark, -0.07, 0.14, 0.04));
    const head = group('cat-head',
      mesh(new THREE.SphereGeometry(0.065, 12, 10), m.cream, 0.14, 0.12, 0.05),
      mesh(new THREE.SphereGeometry(0.04, 8, 6).scale(1, 0.7, 1), m.ginger, 0.16, 0.15, 0.03));
    const ear = (e: number) => { const geo = new THREE.ConeGeometry(0.022, 0.05, 4); geo.rotateZ(-0.3); return group(e < 0 ? 'cat-ear-l' : 'cat-ear-r', mesh(geo, m.ginger, 0.15 + e * 0.01, 0.19, 0.05 + e * 0.035)); };
    const tailGeo = new THREE.TorusGeometry(0.11, 0.02, 6, 16, Math.PI * 1.1).rotateX(Math.PI / 2);
    const tail = group('cat-tail', mesh(tailGeo, m.dark, -0.02, 0.07, 0.02));
    const cat = new THREE.Group(); cat.position.y = 0.04; // settled into the blanket (its belly 1 cm below the fold's top)
    const earL = ear(-1), earR = ear(1);
    cat.add(body, head, earL, earR, tail);
    return { blanket, cat, body, head, earL, earR, tail, mats: Object.values(m) };
  }, []);
  useEffect(() => {
    const root = g.current!;
    root.position.set(WELCOME_CAT.x, groundY(WELCOME_CAT.x, WELCOME_CAT.z), WELCOME_CAT.z);
    root.rotation.y = WELCOME_CAT.facing;
    const apply = catApplier({ body: parts.body, head: parts.head, earL: parts.earL, earR: parts.earR, tail: parts.tail });
    const pose = makeCat(11); // its own seed: its own ear flicks, tail and stretches
    const remove = townScheduler.add({
      id: 'welcome-cat', tier: 'distance', priority: 25, pos: new THREE.Vector3(WELCOME_CAT.x, 0.3, WELCOME_CAT.z),
      update: (_dt, t) => apply(pose(t + 1.7)), // and its own breathing phase
    });
    return () => { remove(); parts.mats.forEach((x) => x.dispose()); };
  }, [parts]);
  return <group ref={g} name="welcome-cat"><primitive object={parts.blanket} /><primitive object={parts.cat} /></group>;
}
