/**
 * The representative artisan-street section, outdoors (landscape integration, 6 Dec 2026; behind `&street=1`):
 * vegetation from the approved shared library (instanced, three versions by distance, snow from the library's own
 * uniform), wooden benches at the two resting points (the junctions' fingerposts are the town's own), terracotta planters at two
 * shopfronts, and the low dry-stone walls (drawn with the terrain's walls). Everything stands on the terrain (groundY)
 * and comes from config/landscape/streetSample.json, so it stays editable. Lanterns, the stream and the shops are the
 * town's own. About 8 draw calls for the plants (per item and version), 4 for the street furniture.
 */
import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { loadVegetation, type VegLibrary } from '../vegetation/library/loader';
import { VegetationField, type Placement } from '../vegetation/library/field';
import { vegUniforms } from '../vegetation/library/material';
import { VEG_SETTINGS } from '../vegetation/library/catalogue';
import { createTownMaterial } from '../../materials';
import { groundY } from '../terrain/terrain';
import { streetSample } from './sample';
import { useSettings } from '../../app/settings/store';

/** Plants as library placements on the terrain; planters carry their plant at the pot's soil level (pure). */
export function samplePlacements(ground: (x: number, z: number) => number = groundY): Placement[] {
  const plants = streetSample.plants.map((p) => ({ item: p.item, x: p.x, z: p.z, y: ground(p.x, p.z) - 0.05, rot: p.rot, scale: p.scale }));
  const pots = streetSample.planters.map((p) => ({ item: p.plant, x: p.x, z: p.z, y: ground(p.x, p.z) + 0.46, rot: (p.x * 7.1) % 6.28, scale: 0.55 }));
  return [...plants, ...pots];
}
/** The low walls in the terrain walls' form: [x, z, bottom, top, nx, nz] (pure). */
export function sampleWalls(ground: (x: number, z: number) => number = groundY): { points: number[][] }[] {
  return streetSample.walls.map((w) => ({ points: w.points.map(([x, z, h, nx, nz]) => { const g = ground(x, z); return [x, z, g - 0.2, g + h, nx, nz]; }) }));
}

let libOnce: Promise<VegLibrary> | null = null;
// ?off=sampleveg: the sample without its plants (performance checks)
const OFF_VEG = typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('off') ?? '').split(',').includes('sampleveg');
/** For checks and the report (window.__street). */
export const sampleStats = { status: 'idle', loadMs: 0, placements: 0 };
let resolveVeg: () => void = () => {};
const vegReadyP = new Promise<void>((r) => { resolveVeg = r; });
/** Resolves when the plants are in the scene (the town waits for it before it shows; never later than `ms`). */
export const vegetationReady = (ms = 90000) => Promise.race([vegReadyP, new Promise<void>((r) => setTimeout(r, ms))]);
if (typeof window !== 'undefined') (window as unknown as { __street?: unknown }).__street = sampleStats;

/** Starts loading the library's models for these placements now (load time, 12 Dec 2026: the town asks before its first,
 * long render, so the downloads run during it). The same species list Vegetation computes; Vegetation then reuses it. */
export function prefetchVegetation(gl: THREE.WebGLRenderer, placements: () => Placement[]): void {
  libOnce ??= loadVegetation(gl, [...new Set(placements().map((p) => p.item.split('_')[0]))]);
}

/** The library's plants as one instanced field (placements: the town's or the sample's). */
export function Vegetation({ placements, name = 'street-sample-vegetation' }: { placements: () => Placement[]; name?: string }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [lib, setLib] = useState<VegLibrary | null>(null);
  useEffect(() => {
    let live = true;
    const species = [...new Set(placements().map((p) => p.item.split('_')[0]))];
    libOnce ??= loadVegetation(gl, species);
    sampleStats.status = 'loading';
    libOnce.then((l) => { sampleStats.status = 'loaded'; sampleStats.loadMs = Math.round(l.loadMs); if (live) setLib(l); })
      .catch((e) => { sampleStats.status = `failed: ${(e as Error).message}`; console.warn('vegetation library failed', e); });
    return () => { live = false; };
  }, [gl]);
  const field = useMemo(() => {
    if (!lib) return null;
    vegUniforms.uSnow.value = 0.3; // December: snow caught on the upper branches, the needles still dark beneath
    const prof = VEG_SETTINGS.profiles[useSettings.getState().quality === 'low' ? 'low' : 'high'];
    const list = placements();
    sampleStats.placements = list.length;
    // the town-wide field draws close and medium versions only near the camera, billboards beyond (budget, 8 Dec 2026)
    const lodScale = prof.lodScale * (name === 'town-vegetation' ? 0.25 : 1);
    return new VegetationField(lib, list, { shadows: false, lodScale, blobShadows: false, onFar: (id) => lib.ensureBaked(gl, id) });
  }, [lib, gl]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!field) return;
    field.root.name = name;
    scene.add(field.root);
    resolveVeg();
    return () => { scene.remove(field.root); field.dispose(); };
  }, [field, scene, name]);
  useFrame(({ camera }) => { field?.update(camera.position); });
  return null;
}

/** A plain wooden bench: two slatted seat boards, a back rail on two posts, worn timber (library material). */
function Benches() {
  const mesh = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => parts.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z));
    box(1.7, 0.05, 0.17, 0, 0.45, 0.1); box(1.7, 0.05, 0.17, 0, 0.45, -0.1);       // seat slats
    box(1.7, 0.14, 0.04, 0, 0.82, -0.24, -0.18);                                 // back rail
    for (const x of [-0.72, 0.72]) { box(0.09, 0.45, 0.4, x, 0.22, 0); box(0.08, 0.6, 0.07, x, 0.67, -0.24, -0.18); }
    const geo = mergeGeometries(parts);
    const mat = createTownMaterial('wood-weathered-exterior');
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, streetSample.benches.length));
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    streetSample.benches.forEach((b, i) => m.setMatrixAt(i, mtx.compose(p.set(b.x, groundY(b.x, b.z), b.z), q.setFromAxisAngle(up, b.rot), one)));
    m.count = streetSample.benches.length;
    m.computeBoundingSphere();
    m.name = 'street-sample-benches';
    return m;
  }, []);
  return <primitive object={mesh} />;
}

/** Terracotta planters: slightly irregular tapered pots (one instanced mesh). */
function Planters() {
  const mesh = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.5, 0.36, 0.5, 14, 2).translate(0, 0.25, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#9a5a3c', roughness: 0.9 });
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, streetSample.planters.length));
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    streetSample.planters.forEach((pl, i) => {
      m.setMatrixAt(i, mtx.compose(p.set(pl.x, groundY(pl.x, pl.z), pl.z), q.identity(), s.set(pl.r * 2, pl.r * 2.1, pl.r * 2)));
      m.setColorAt(i, new THREE.Color(i % 2 ? '#8f5236' : '#a8664a'));
    });
    m.count = streetSample.planters.length;
    m.computeBoundingSphere();
    m.name = 'street-sample-planters';
    return m;
  }, []);
  return <primitive object={mesh} />;
}

function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g of parts) {
    const ng = g;
    pos.push(...(ng.attributes.position.array as Float32Array)); nor.push(...(ng.attributes.normal.array as Float32Array)); uv.push(...(ng.attributes.uv.array as Float32Array));
    for (const i of ng.index!.array as ArrayLike<number> as number[]) idx.push(i + base);
    base += ng.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

/** withPlants: false when the town-wide vegetation is on (it covers the street too). */
export function StreetSample({ withPlants = true }: { withPlants?: boolean } = {}) {
  return (
    <group name="street-sample">
      {!OFF_VEG && withPlants && <Vegetation placements={samplePlacements} />}
      <Benches />
      <Planters />
    </group>
  );
}
