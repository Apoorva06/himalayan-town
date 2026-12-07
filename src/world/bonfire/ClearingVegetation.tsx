/**
 * The deodars, mossy rocks, cones and grass of the two fire clearings, from the shared vegetation library (instanced, with
 * its close / medium / billboard versions and blob shadows). Town-wide vegetation is on hold: these placements are data in
 * bonfires.json and belong to the clearings only.
 */
import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { loadVegetation, type VegLibrary } from '../vegetation/library/loader';
import { VegetationField, type Placement } from '../vegetation/library/field';
import { vegUniforms } from '../vegetation/library/material';
import { animUniforms } from '../../anim/town';
import { groundHeight } from '../../physics/ground';
import type { FireLayout, Quality } from './config';

let shared: Promise<VegLibrary> | null = null;
export const clearingVegStats = { ready: false, plants: 0, billboards: 0, loadMs: 0 };
/** LOD distance scale per picture quality (1 = the library's own distances). */
export const CLEARING_LOD: Record<Quality, number> = { high: 0.45, medium: 0.4, low: 0.34 };

export function ClearingVegetation({ layouts, quality }: { layouts: FireLayout[]; quality: Quality }) {
  const { gl, scene } = useThree();
  const [lib, setLib] = useState<VegLibrary | null>(null);
  const [field, setField] = useState<VegetationField | null>(null);
  const [back, setBack] = useState<VegetationField | null>(null);
  useEffect(() => {
    let live = true;
    const species = [...new Set(layouts.flatMap((l) => l.vegetation.map((v) => v.item.split('_')[0])))];
    shared ??= loadVegetation(gl, species.length ? species : ['deodar']);
    shared.then((l) => { if (live) { clearingVegStats.loadMs = l.loadMs; setLib(l); } }).catch(() => {});
    return () => { live = false; };
  }, [gl, layouts]);
  useEffect(() => {
    if (!lib) return;
    vegUniforms.uSnow.value = 0.55;
    // the back row behind the fire as the library's baked pictures: OFF by default. The dusk A/B (docs/renders/bonfire/
    // ab_billboards) showed a visible change (the giant's trunk and roots) for about 15k triangles, so it waits for the
    // coordinator's decision; &bb=1 turns it on for review.
    const bb = new URLSearchParams(window.location.search).get('bb') === '1';
    const all = layouts.flatMap((l) => l.vegetation.map((v) => ({ item: v.item, x: v.x, y: groundHeight(v.x, v.z), z: v.z, rot: v.rot, scale: v.scale, billboard: bb && !!v.billboard })));
    const placements: Placement[] = all.filter((p) => !p.billboard);
    const pictures: Placement[] = all.filter((p) => p.billboard);
    // LOD (performance pass, 7 Dec 2026): the clearing's trees stand 9-15 m round the fire, so with the library's own
    // distances (close version within 35 m) every one of them was drawn in full detail, even from the square. Closer
    // switch-over for these placements only: close within ~19 m (high), medium to ~50 m, then the baked billboard.
    const scale = CLEARING_LOD[quality];
    const f = new VegetationField(lib, placements, { shadows: false, blobShadows: true, lodScale: scale,
      onFar: (id) => lib.ensureBaked(gl, id) });
    f.root.name = 'bonfire-vegetation';
    scene.add(f.root);
    const back = pictures.length ? new VegetationField(lib, pictures, { shadows: false, blobShadows: true, forceLod: 2, onFar: (id) => lib.ensureBaked(gl, id) }) : null;
    if (back) { back.root.name = 'bonfire-vegetation-back'; scene.add(back.root); for (const p of pictures) lib.ensureBaked(gl, p.item); }
    clearingVegStats.plants = all.length; clearingVegStats.billboards = pictures.length; clearingVegStats.ready = true;
    setField(f); setBack(back);
    return () => { scene.remove(f.root); f.dispose(); if (back) { scene.remove(back.root); back.dispose(); } clearingVegStats.ready = false; };
  }, [lib, layouts, scene, gl, quality]);
  useFrame(({ camera }) => {
    if (!field) return;
    vegUniforms.uTime.value = animUniforms.uTime.value;
    field.update(camera.position);
    back?.update(camera.position);
  });
  return null;
}
