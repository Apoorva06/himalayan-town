/**
 * One bonfire with its clearing, from the shared system (config.ts): the fire (coal bed, burning split logs, flame
 * tongues, halo, sparks, drifting embers, smoke), the stone ring, the seating (benches, logs, stones) with blankets, the
 * firewood stack, fallen branches, approach lanterns, the ground and the deodars, rocks and cones from the shared
 * vegetation library. Each part is a few draw calls (merged static wood and stone, instanced particles and cones).
 *
 * The fire's light is one data source in the town's light pool (no new point light); its glow on its own clearing is an
 * emissive term (materials.ts). Effects thin out with distance and stop off-screen; the quality tier sets the counts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clearingPaths, hash01, type FireLayout, type Tier } from './config';
import { blanketGeometry, coalBedGeometry, logGeometry, placed, plankGeometry, rng, stoneGeometry } from './geometry';
import {
  blanketMaterial, blobTexture, coalMaterial, fireGlowUniforms, flameMaterial, groundMaterial, haloMaterial, particleGeometry,
  smokeMaterial, sparkMaterial, stoneMaterial, tongueGeometry, woodMaterial, type MapLoader,
} from './materials';
import { clearingMasks } from './masks';
import { fireFlicker, fireSource, type FireSource } from './light';
import { HangingLanterns } from '../../anim/life/Lanterns';
import { glowTexture } from '../town/TownDressing';
import { groundHeight } from '../../physics/ground';
import { animUniforms } from '../../anim/town';

/** Live numbers per fire, for the tests and the report (window.__bonfire). */
export interface FireStats { flicker: number; intensity: number; distance: number; effects: boolean; sparks: number; embers: number; smoke: number; tongues: number; visible: boolean }
export const bonfireStats: Record<string, FireStats> = {};

export interface BonfireProps {
  layout: FireLayout; tier: Tier; load: MapLoader;
  /** the town's paths (the clearing's trails join them; its edge blends into the paved ones) */
  townPaths: { points: [number, number][]; width: number; kind?: string }[];
  /** register / unregister the fire's light source with the light pool */
  onLight?: (id: string, s: FireSource | null) => void;
  /** effects (flames, particles, smoke) on or off, for the performance comparison */
  effects?: boolean;
  /** the vegetation for this clearing is drawn by the caller (shared field) */
  children?: React.ReactNode;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Merge pieces into one geometry, keeping only the attributes they all share. */
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const keep = Object.keys(list[0].attributes).filter((k) => list.every((g) => g.attributes[k]));
  for (const g of list) for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
  const indexed = list.map((g) => (g.index ? g : g));
  const m = mergeGeometries(indexed, false);
  list.forEach((g) => g.dispose());
  m?.computeBoundingSphere();
  return m;
}

export function Bonfire({ layout: l, tier, load, townPaths, onLight, effects = true }: BonfireProps) {
  const f = l.def.fire, big = l.def.purpose === 'gather';
  const gy = useMemo(() => groundHeight(l.x, l.z), [l.x, l.z]);
  const centre = useMemo(() => new THREE.Vector3(l.x, gy, l.z), [l.x, gy, l.z]);
  const glow = useMemo(() => fireGlowUniforms(new THREE.Vector3(l.x, gy + l.def.light.height * 0.7, l.z), '#ff8a3a', l.def.light.range * 0.8), [l, gy]);
  const heat = useMemo(() => ({ value: 1 }), []);
  const source = useMemo(() => fireSource(l.x, gy, l.z, l.def.light), [l, gy]);
  const seed = l.def.id.length * 7.3 + l.x * 0.01;

  /* ---- materials (one set per fire: they carry its glow uniforms) ---- */
  const mats = useMemo(() => {
    const wet = l.def.purpose === 'stay' ? { x: l.x + Math.sin(l.yaw + 1.9) * 5, z: l.z + Math.cos(l.yaw + 1.9) * 5, r: 4 } : null;
    return {
      wood: woodMaterial(load, glow, { cheap: tier.groundDetail === 'low' || tier.flameSheets < 1 }),
      ring: stoneMaterial(load, glow, { soot: f.sootStrength ?? 1, snow: 0.12, ringRadius: l.ring.r, cheap: tier.flameSheets < 1 }),
      seatStone: stoneMaterial(load, glow, { soot: 0, snow: 0.45, moss: l.def.purpose === 'stay' ? 0.45 : 0.1, ringRadius: l.ring.r, wet, cheap: tier.flameSheets < 1 }),
      coals: coalMaterial(glow, heat),
      kullu: blanketMaterial(load, glow, 'kullu'),
      gaddi: blanketMaterial(load, glow, 'gaddi'),
      flames: flameMaterial(),
      halo: haloMaterial('#ff9a4a'),
      sparks: sparkMaterial({ period: 1.6, rate: Math.min(1, 0.08 * f.sparkRate), rise: [1.6, 3.2], spread: 0.9, drag: 1.2, life: [0.7, 1.5], size: 0.016, streak: 0.045,
        radius: f.coalRadius * 0.6, startY: [0.2, f.flameHeight * 0.6], windK: 1.6 * f.windInfluence, colour: ['#ffe2a0', '#ff5a10'], brightness: 2.2, turbulence: 0.25 }),
      embers: sparkMaterial({ period: 2.4, rate: 0.35 * f.emberDensity, rise: [0.25, 0.7], spread: 0.35, drag: 1.8, life: [0.8, 2.0], size: big ? 0.011 : 0.009, streak: 0.012,
        radius: f.coalRadius * 0.9, startY: [0.04, 0.2], windK: 0.6 * f.windInfluence, colour: ['#ffb060', '#c22a05'], brightness: 1.6, turbulence: 0.12 }),
      smoke: smokeMaterial({ period: big ? 9 : 7, rise: big ? 0.6 : 0.4, spread: big ? 0.9 : 0.5, size: big ? [0.5, 3.4] : [0.25, 1.8], opacity: 0.12 * f.smokeDensity,
        windK: 0.9 * f.windInfluence, colour: '#7d8698', lit: '#a0705a', startY: f.flameHeight * 0.85 }),
      blob: new THREE.MeshBasicMaterial({ map: blobTexture(), color: '#0e0f1c', transparent: true, opacity: 0.55, depthWrite: false }),
    };
  }, [load, glow, heat, l, f, big]);
  useEffect(() => () => { for (const m of Object.values(mats)) (m as THREE.Material).dispose(); }, [mats]);

  /* ---- geometry ---- */
  const geo = useMemo(() => {
    const r = rng(seed);
    const wood: THREE.BufferGeometry[] = [], ringStones: THREE.BufferGeometry[] = [], seatStones: THREE.BufferGeometry[] = [];
    const blankets: { kind: 'kullu' | 'gaddi'; g: THREE.BufferGeometry }[] = [];
    const local = (x: number, z: number): [number, number] => [x - l.x, z - l.z];
    // each thing stands on the ground where it is (the mesh's origin is the ground at the fire's centre)
    const lift = (x: number, z: number) => groundHeight(x, z) - gy;
    // burning logs: a loose leaning stack of split pieces, burnt ends in the middle, some half consumed
    const nLogs = f.logs + (f.extraLogs ?? 0);
    for (let i = 0; i < nLogs; i++) {
      const extra = i >= f.logs; // thick logs thrown on later: longer or shorter, flatter, not aimed at the middle
      const b = (i / nLogs) * Math.PI * 2 + (r() - 0.5) * (extra ? 1.4 : 0.6);
      const L = extra ? f.logLength[0] * 0.85 + r() * (f.logLength[1] * 1.15 - f.logLength[0] * 0.85) : f.logLength[0] + r() * (f.logLength[1] - f.logLength[0]);
      const R = extra ? f.logRadius[1] * (0.95 + r() * 0.35) : f.logRadius[0] + r() * (f.logRadius[1] - f.logRadius[0]);
      const split = (['round', 'half', 'third', 'quarter', 'half', 'third', 'round'] as const)[i % 7];
      const g = logGeometry({ length: L, radius: R, split, seed: seed + i * 3.1, charPlus: 1, charMinus: 0.25 + r() * 0.35, charReach: 0.75, eaten: i % 3 === 1 ? 0.25 : 0.1 });
      const pitch = extra ? 0.04 + r() * 0.16 : (big ? 0.16 : 0.14) + r() * 0.2;
      const yaw = Math.atan2(Math.cos(b), -Math.sin(b)) + (r() - 0.5) * (extra ? 0.9 : 0.35);
      const rr = L * (extra ? 0.22 : 0.3) + r() * 0.06;
      const roll = split === 'round' ? r() * 6 : Math.PI * (0.25 + r() * 1.5); // split faces turned every way
      wood.push(placed(g, [Math.sin(b) * rr, R * 0.8 + Math.sin(pitch) * L * 0.42 + (extra ? 0.05 + r() * 0.08 : 0), Math.cos(b) * rr], yaw, pitch, roll));
    }
    // a couple lying across the bed, nearly burnt through
    for (let i = 0; i < (f.underLogs ?? (big ? 2 : 1)); i++) {
      const L = f.logLength[0] * (0.7 + r() * 0.5), R = f.logRadius[1] * (0.8 + r() * 0.3);
      const g = logGeometry({ length: L, radius: R, split: 'round', seed: seed + 50 + i, charPlus: 1, charMinus: 1, charReach: 0.7 });
      wood.push(placed(g, [(r() - 0.5) * f.coalRadius * 0.7, R * 0.55, (r() - 0.5) * f.coalRadius * 0.7], r() * Math.PI, (r() - 0.5) * 0.08, r()));
    }
    const fireWoodCount = wood.length; // the logs in the fire (the rest: seats, stack, branches)
    // ring stones
    for (let i = 0; i < f.ringStones; i++) {
      const a = (i / f.ringStones) * Math.PI * 2 + (r() - 0.5) * 0.25;
      const s = f.stoneSize[0] + r() * (f.stoneSize[1] - f.stoneSize[0]);
      const rr = l.ring.r + (r() - 0.5) * 0.08 * (big ? 1 : 0.5);
      const g = stoneGeometry({ size: [s * (0.9 + r() * 0.6), s * (0.5 + r() * 0.45), s * (0.7 + r() * 0.35)], seed: seed + 100 + i, detail: 3, roughness: 1.35 });
      // each stone set by hand: tipped a little, turned any way, some sunk deeper
      g.rotateX((r() - 0.5) * 0.45); g.rotateZ((r() - 0.5) * 0.45);
      g.rotateY(-a + (r() - 0.5) * 1.4);
      g.translate(Math.cos(a) * rr, -0.015 - r() * 0.025 * (big ? 1 : 0.6), Math.sin(a) * rr);
      ringStones.push(g);
    }
    // seating
    for (const p of l.props) {
      const [px, pz] = local(p.x, p.z);
      const k = p.def.kind, h = p.def.height, up = lift(p.x, p.z);
      if (k === 'bench') {
        const plank = plankGeometry(p.length, 0.34, 0.075, seed + px);
        const parts = [plank.translate(0, h, 0)];
        for (const sx of [-1, 1]) {
          const st = logGeometry({ length: h - 0.07, radius: 0.13, split: 'round', seed: seed + px + sx, segments: 3 });
          st.rotateZ(Math.PI / 2); st.translate(sx * (p.length / 2 - 0.25), (h - 0.07) / 2, 0);
          parts.push(st);
        }
        const g = merge(parts)!;
        g.rotateY(p.yaw); g.translate(px, up, pz);
        wood.push(g);
      } else if (k === 'log') {
        const R = h / 2 + 0.02;
        const g = logGeometry({ length: p.length, radius: R, split: 'round', seed: seed + px * 3, straight: true });
        g.translate(0, R * 0.88, 0);
        g.rotateY(p.yaw); g.translate(px, up, pz);
        wood.push(g);
      } else if (k === 'halfLog') {
        // a split half log, flat face up, on two short stumps (the usual village log bench)
        // a thick log with its top split off flat (pale wood up, bark below)
        const R = 0.21, cut = R * 0.3;
        const top = logGeometry({ length: p.length, radius: R, split: 'round', seed: seed + px * 3, straight: true, segments: 10 });
        const tp = top.attributes.position as THREE.BufferAttribute, part = top.attributes.aPart as THREE.BufferAttribute;
        for (let i = 0; i < tp.count; i++) if (tp.getY(i) > cut) { tp.setY(i, cut + (tp.getY(i) - cut) * 0.04); if (part.getX(i) === 0) part.setX(i, 1); }
        top.computeVertexNormals();
        top.translate(0, h - cut, 0);
        const parts = [top];
        for (const sx of [-1, 1]) {
          const sh = h - cut - R * 0.8;
          const st = logGeometry({ length: sh, radius: 0.12, split: 'round', seed: seed + px + sx * 5, segments: 3 });
          st.rotateZ(Math.PI / 2); st.translate(sx * (p.length / 2 - 0.22), sh / 2, 0);
          parts.push(st);
        }
        const g = merge(parts)!;
        g.rotateY(p.yaw); g.translate(px, up, pz);
        wood.push(g);
      } else {
        const g = stoneGeometry({ size: [0.27, h, 0.24], seed: seed + px * 7, flatBottom: 0.35, roughness: 0.55, detail: 3 });
        // a flat top to sit on
        const pos = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) if (pos.getY(i) > h * 0.82) pos.setY(i, h * 0.82 + (pos.getY(i) - h * 0.82) * 0.25);
        g.computeVertexNormals();
        g.rotateY(p.yaw); g.translate(px, up - 0.03, pz);
        seatStones.push(g);
      }
      if (p.def.blanket) {
        const along = (hash01(px * 9) - 0.5) * (p.length * 0.5);
        const top = k === 'stone' ? h * 0.82 : h + 0.005;
        const g = blanketGeometry(0.66, 1.1, (z) => top - (k === 'log' ? (z * z) / 0.46 : 0), seed + px, p.depth / 2);
        g.rotateY(0.12 * (hash01(pz) - 0.5));
        g.translate(along, 0, 0);
        g.rotateY(p.yaw); g.translate(px, up, pz);
        blankets.push({ kind: p.def.blanket, g });
      }
    }
    // the firewood stack: split rounds stacked in rows between two stakes
    if (l.stack) {
      const [sx, sz] = local(l.stack.x, l.stack.z);
      const parts: THREE.BufferGeometry[] = [];
      const rows = l.def.stack!.rows, len = l.def.stack!.length;
      for (let row = 0; row < rows; row++) {
        const n = Math.round(len / 0.2) - (row % 2);
        for (let i = 0; i < n; i++) {
          const split = (['third', 'quarter', 'half', 'third'] as const)[(i + row) % 4];
          const g = logGeometry({ length: 0.42 + r() * 0.08, radius: 0.09 + r() * 0.03, split, seed: seed + row * 31 + i, segments: 3 });
          g.rotateY(Math.PI / 2 + (r() - 0.5) * 0.12);
          g.rotateZ((r() - 0.5) * 0.08);
          g.translate(-len / 2 + 0.1 + i * 0.2 + (row % 2) * 0.1, 0.08 + row * 0.17, (r() - 0.5) * 0.04);
          parts.push(g);
        }
      }
      for (const sx2 of [-1, 1]) { const st = logGeometry({ length: 0.95, radius: 0.035, seed: seed + sx2, segments: 3 }); st.rotateZ(Math.PI / 2); st.translate(sx2 * (len / 2 + 0.05), 0.45, 0); parts.push(st); }
      const g = merge(parts)!; g.rotateY(l.stack.yaw); g.translate(sx, lift(l.stack.x, l.stack.z), sz); wood.push(g);
    }
    // fallen branches with a few twigs
    for (const [i, b] of l.branches.entries()) {
      const [bx, bz] = local(b.x, b.z);
      const parts = [logGeometry({ length: b.length, radius: 0.045 + r() * 0.02, seed: seed + 200 + i, segments: 6 })];
      for (let k = 0; k < 3; k++) {
        const t = logGeometry({ length: 0.35 + r() * 0.3, radius: 0.015, seed: seed + 210 + i * 5 + k, segments: 3 });
        t.translate(0.2, 0, 0); t.rotateY((r() - 0.5) * 2.2); t.translate((r() - 0.5) * b.length * 0.7, 0.01, 0);
        parts.push(t);
      }
      const g = merge(parts)!; g.translate(0, 0.04, 0); g.rotateY(b.yaw); g.translate(bx, lift(b.x, b.z), bz); wood.push(g);
    }
    const coal = coalBedGeometry(f.coalRadius, seed, big ? 0.1 : 0.07);
    return {
      wood: merge(wood.slice(0, fireWoodCount)), propWood: merge(wood.slice(fireWoodCount)), ring: merge(ringStones), seatStones: merge(seatStones), coal,
      kullu: merge(blankets.filter((b) => b.kind === 'kullu').map((b) => b.g)), gaddi: merge(blankets.filter((b) => b.kind === 'gaddi').map((b) => b.g)),
    };
  }, [l, f, seed, big, gy]);
  useEffect(() => () => { for (const g of Object.values(geo)) g?.dispose(); }, [geo]);

  /* ---- charcoal chunks (instanced) ---- */
  const chunks = useMemo(() => {
    const cs = f.coalRadius / 0.55; // smaller pieces in the small fire
    const g = stoneGeometry({ size: [0.04 * cs, 0.026 * cs, 0.035 * cs], seed: seed + 7, detail: 1, roughness: 1.6 });
    g.setAttribute('aRing', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 2).fill(0).map((_, i) => (i % 2 ? 0.55 : 0.1)), 2));
    const n = big ? 70 : 34, r = rng(seed + 9);
    const m = new THREE.InstancedMesh(g, mats.coals, n);
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * f.coalRadius * 1.05, s = 0.6 + r() * 1.3;
      mat.compose(new THREE.Vector3(Math.cos(a) * rr, 0.02 + (1 - rr / f.coalRadius) * 0.05, Math.sin(a) * rr), q.setFromEuler(e.set(r() * 3, r() * 6, r() * 3)), new THREE.Vector3(s, s * 0.8, s));
      m.setMatrixAt(i, mat);
    }
    m.computeBoundingSphere();
    m.name = `bonfire-${l.def.id}-charcoal`;
    return m;
  }, [mats.coals, seed, big, f.coalRadius, l.def.id]);

  /* ---- loose charcoal bits and ash flakes round the firewood (one instanced mesh, one draw call) ---- */
  const scatter = useMemo(() => {
    const k = Math.max(0.5, f.coalRadius / 0.55); // smaller bits round the small fire
    const g = stoneGeometry({ size: [0.03 * k, 0.012 * k, 0.025 * k], seed: seed + 17, detail: 1, roughness: 1.6 });
    g.deleteAttribute('color');
    const n = big ? 90 : 40, r = rng(seed + 23);
    const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 }), n);
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    const inner = f.coalRadius * 0.85, outer = l.ring.r * 1.05;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rr = inner + Math.pow(r(), 1.6) * (outer - inner) * (i % 5 === 0 ? 1.5 : 1);
      const ash = r() < 0.4, s = (ash ? 0.5 : 0.5) + r() * (ash ? 0.8 : 1.2);
      mat.compose(new THREE.Vector3(Math.cos(a) * rr, 0.04, Math.sin(a) * rr), q.setFromEuler(e.set((r() - 0.5) * 0.6, r() * 6.3, (r() - 0.5) * 0.6)), new THREE.Vector3(s * (ash ? 1.4 : 1), s * (ash ? 0.35 : 1), s * (ash ? 1.3 : 1)));
      m.setMatrixAt(i, mat);
      m.setColorAt(i, ash ? c.setRGB(0.12 + r() * 0.07, 0.115 + r() * 0.065, 0.11 + r() * 0.06) : c.setRGB(0.025, 0.022, 0.02));
    }
    m.computeBoundingSphere();
    m.name = `bonfire-${l.def.id}-scatter`;
    return m;
  }, [seed, big, f.coalRadius, l.ring.r, l.def.id]);
  useEffect(() => () => { scatter.geometry.dispose(); (scatter.material as THREE.Material).dispose(); }, [scatter]);

  /* ---- flames, sparks, embers, smoke ---- */
  const fx = useMemo(() => {
    const r = rng(seed + 33);
    const tongues: { off: [number, number, number]; size: [number, number]; seed: number }[] = [];
    // two core tongues always burn (seed < 0.12), the rest come and go
    tongues.push({ off: [0, 0.02, 0], size: [f.flameWidth * 0.85, f.flameHeight * 1.0], seed: 0.03 });
    tongues.push({ off: [0.05, 0.02, -0.04], size: [f.flameWidth * 0.7, f.flameHeight * 0.85], seed: 0.09 });
    tongues.push({ off: [-0.06, 0.02, 0.05], size: [f.flameWidth * 0.6, f.flameHeight * 0.7], seed: 0.11 });
    const n = Math.max(2, Math.round(f.tongues * tier.flameSheets));
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * f.coalRadius * 0.55;
      tongues.push({ off: [Math.cos(a) * rr, 0.03 + r() * 0.06, Math.sin(a) * rr], size: [f.flameWidth * (0.4 + r() * 0.35), f.flameHeight * (0.6 + r() * 0.5)], seed: 0.15 + r() * 0.85 });
    }
    // small licks from between the logs, low
    for (let i = 0; i < Math.round(n * 0.8); i++) {
      const a = r() * Math.PI * 2, rr = f.coalRadius * (0.35 + r() * 0.45);
      tongues.push({ off: [Math.cos(a) * rr, 0.02, Math.sin(a) * rr], size: [f.flameWidth * (0.15 + r() * 0.15), f.flameHeight * (0.2 + r() * 0.25)], seed: 0.15 + r() * 0.85 });
    }
    const flames = tongueGeometry(tongues);
    flames.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, f.flameHeight * 0.6, 0), f.flameHeight * 1.6);
    const sparkMax = Math.round((big ? 70 : 24) * tier.sparks), emberMax = Math.round((big ? 90 : 60) * tier.embers * f.emberDensity), smokeMax = Math.round((big ? 26 : 14) * tier.smoke * Math.max(0.3, f.smokeDensity));
    return {
      flames, tongueCount: tongues.length,
      sparks: particleGeometry(sparkMax, seed, 2.5, 6), sparkMax,
      embers: particleGeometry(emberMax, seed + 1, 1.2, 2), emberMax,
      smoke: particleGeometry(smokeMax, seed + 2, 4, 9), smokeMax,
    };
  }, [f, tier, seed, big]);
  useEffect(() => () => { fx.flames.dispose(); fx.sparks.dispose(); fx.embers.dispose(); fx.smoke.dispose(); }, [fx]);

  /* ---- ground ---- */
  const ground = useMemo(() => {
    const paths = clearingPaths(l, townPaths.filter((p) => p.width > 0));
    const paved = townPaths.filter((p) => p.kind === 'main' || p.kind === 'street');
    const m = clearingMasks(l, paths, paved);
    const tex = (data: Uint8Array) => { const t = new THREE.DataTexture(data, m.size, m.size); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    const R = l.def.ground.radius;
    // rings every 0.25 m, so the disc lies on the ground everywhere (a plain circle only has a centre and a rim: where
    // the terrain rose at the rim, the disc cut across the clearing's flat terrace, up to 0.7 m over the seats)
    const g = new THREE.RingGeometry(0, R, 96, Math.ceil(R / 0.25));
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(l.x + pos.getX(i), l.z + pos.getZ(i)) - gy + 0.012);
    g.computeVertexNormals();
    const mat = groundMaterial(load, glow, {
      box: new THREE.Vector4(m.box[0], m.box[1], m.box[2], m.box[2]), masks: tex(m.ground), classes: tex(m.classes), radius: R,
      bareRadius: l.def.ground.bareRadius, ashRadius: f.ashRadius, coalRadius: f.coalRadius, trampledRadius: l.def.ground.trampledRadius,
      low: tier.groundDetail === 'low', pool: { radius: l.def.light.poolRadius, strength: l.def.light.poolStrength },
    });
    // just above the terrain without lifting it into people's shoes
    mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
    return { g, mat, paths };
  }, [l, townPaths, gy, load, glow, f, tier.groundDetail]);
  useEffect(() => () => { ground.g.dispose(); ground.mat.dispose(); }, [ground]);

  /* ---- contact shadows: soft blobs under every seat, stone and the stack, pushed away from the fire ---- */
  const blobs = useMemo(() => {
    const list: { x: number; z: number; sx: number; sz: number; rot: number }[] = [];
    for (const p of l.props) {
      const ox = p.x - l.x, oz = p.z - l.z, ol = Math.hypot(ox, oz) || 1;
      list.push({ x: p.x - l.x + (ox / ol) * 0.12, z: p.z - l.z + (oz / ol) * 0.12, sx: p.length + 0.5, sz: p.depth + 0.55, rot: p.yaw });
    }
    if (l.stack) list.push({ x: l.stack.x - l.x, z: l.stack.z - l.z, sx: l.def.stack!.length + 0.6, sz: 0.9, rot: l.stack.yaw });
    for (let i = 0; i < f.ringStones; i++) { const a = (i / f.ringStones) * Math.PI * 2; list.push({ x: Math.cos(a) * l.ring.r * 1.05, z: Math.sin(a) * l.ring.r * 1.05, sx: 0.5 * f.stoneSize[1] * 2.4, sz: 0.5 * f.stoneSize[1] * 2.4, rot: 0 }); }
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mats.blob, list.length);
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion();
    list.forEach((b, i) => { m.setMatrixAt(i, mat.compose(new THREE.Vector3(b.x, groundHeight(l.x + b.x, l.z + b.z) - gy + 0.02, b.z), q.setFromAxisAngle(UP, b.rot), new THREE.Vector3(b.sx, 1, b.sz))); });
    m.renderOrder = 1;
    m.computeBoundingSphere();
    m.name = `bonfire-${l.def.id}-contact`;
    return m;
  }, [l, f, mats.blob, gy]);

  /* ---- approach lanterns ---- */
  const lanterns = useMemo(() => l.lanterns.map((p) => ({ x: p.x - l.x + 0.32, y: 1.12, z: p.z - l.z, rotY: hash01(p.x) * 6 })), [l]);
  const lanternPosts = useMemo(() => {
    if (!l.lanterns.length) return null;
    const parts = l.lanterns.flatMap((p) => {
      const x = p.x - l.x, z = p.z - l.z;
      const post = new THREE.CylinderGeometry(0.018, 0.024, 1.25, 6).translate(x, 0.6, z);
      const arm = new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5).rotateZ(Math.PI / 2).translate(x + 0.16, 1.2, z);
      return [post, arm];
    });
    const g = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }))!;
    return g;
  }, [l]);
  const glowPts = useMemo(() => {
    if (!l.lanterns.length) return null;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lanterns.flatMap((p) => [p.x, p.y - 0.44, p.z]), 3));
    const m = new THREE.PointsMaterial({ map: glowTexture(), size: 0.9, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffbf75' });
    return new THREE.Points(g, m);
  }, [l, lanterns]);
  const iron = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2620', roughness: 0.6, metalness: 0.5 }), []);

  /* ---- light registration ---- */
  useEffect(() => {
    onLight?.(l.def.id, source);
    return () => onLight?.(l.def.id, null);
  }, [onLight, l.def.id, source]);

  /* ---- per frame: flicker, distance LOD, off-screen ---- */
  const fxGroup = useRef<THREE.Group>(null), propsGroup = useRef<THREE.Group>(null), rootGroup = useRef<THREE.Group>(null);
  const flameMesh = useRef<THREE.Mesh>(null), sparkMesh = useRef<THREE.Mesh>(null), emberMesh = useRef<THREE.Mesh>(null), smokeMesh = useRef<THREE.Mesh>(null), haloMesh = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const pv = useMemo(() => new THREE.Matrix4(), []);
  const sphere = useMemo(() => new THREE.Sphere(centre.clone().add(new THREE.Vector3(0, 1.5, 0)), big ? 4 : 2), [centre, big]);
  useFrame(() => {
    const t = animUniforms.uTime.value;
    const k = fireFlicker(t, seed, l.def.light.flicker);
    source.intensity = l.def.light.intensity * k;
    glow.uFireGlow.value = (big ? 1.25 : 0.9) * k;
    heat.value = 0.85 + 0.25 * (k - 1) / Math.max(0.01, l.def.light.flicker) * 0.5 + 0.15;
    mats.flames.uniforms.uInt.value = f.flameIntensity * (0.9 + 0.25 * (k - 1));
    (mats.halo.uniforms.uInt as { value: number }).value = (big ? 0.32 : 0.22) * k;
    const d = camera.position.distanceTo(centre);
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    const onScreen = frustum.intersectsSphere(sphere);
    // distance culling (budget check, 8 Dec 2026): the whole fire beyond its draw distance, the seating and small props
    // beyond the props distance
    if (rootGroup.current) rootGroup.current.visible = d < tier.drawDistance + 10;
    if (propsGroup.current) propsGroup.current.visible = d < tier.propsDistance;
    const near = onScreen && effects && d < tier.effectsDistance;
    // fewer particles with distance: full within 12 m, down to a third at the effects distance
    const share = Math.max(0.33, Math.min(1, 1 - (d - 12) / Math.max(1, tier.effectsDistance - 12) * 0.67));
    fx.sparks.instanceCount = near ? Math.round(fx.sparkMax * share) : 0;
    fx.embers.instanceCount = near ? Math.round(fx.emberMax * share) : 0;
    fx.smoke.instanceCount = onScreen && effects && d < tier.drawDistance ? Math.round(fx.smokeMax * Math.max(0.5, share)) : 0;
    if (flameMesh.current) flameMesh.current.visible = effects && onScreen && d < tier.drawDistance;
    if (haloMesh.current) haloMesh.current.visible = effects && onScreen && d < tier.drawDistance;
    if (sparkMesh.current) sparkMesh.current.visible = fx.sparks.instanceCount > 0;
    if (emberMesh.current) emberMesh.current.visible = fx.embers.instanceCount > 0;
    if (smokeMesh.current) smokeMesh.current.visible = fx.smoke.instanceCount > 0;
    bonfireStats[l.def.id] = { flicker: k, intensity: source.intensity, distance: d, effects: near, sparks: fx.sparks.instanceCount, embers: fx.embers.instanceCount, smoke: fx.smoke.instanceCount, tongues: fx.tongueCount, visible: onScreen };
  });

  return (
    <group ref={rootGroup} name={`bonfire-${l.def.id}`} position={[l.x, gy, l.z]}>
      <mesh geometry={ground.g} material={ground.mat} position={[-0, 0, 0]} name="bonfire-ground" renderOrder={-2} />
      {geo.wood && <mesh geometry={geo.wood} material={mats.wood} name="bonfire-wood" />}
      {geo.ring && <mesh geometry={geo.ring} material={mats.ring} name="bonfire-ring" />}
      <mesh geometry={geo.coal} material={mats.coals} name="bonfire-coals" />
      {/* the seating and small things: drawn within the props distance only (at 40+ m they are a few pixels) */}
      <group ref={propsGroup} name="bonfire-props">
        <primitive object={blobs} />
        {geo.propWood && <mesh geometry={geo.propWood} material={mats.wood} name="bonfire-prop-wood" />}
        {geo.seatStones && <mesh geometry={geo.seatStones} material={mats.seatStone} name="bonfire-seat-stones" />}
        {geo.kullu && <mesh geometry={geo.kullu} material={mats.kullu} name="bonfire-blanket-kullu" />}
        {geo.gaddi && <mesh geometry={geo.gaddi} material={mats.gaddi} name="bonfire-blanket-gaddi" />}
        <primitive object={chunks} />
        <primitive object={scatter} />
      </group>
      {lanternPosts && <mesh geometry={lanternPosts} material={iron} />}
      {lanterns.length > 0 && <HangingLanterns spots={lanterns} />}
      {glowPts && <primitive object={glowPts} />}
      <group ref={fxGroup} name="bonfire-effects">
        <mesh ref={flameMesh} geometry={fx.flames} material={mats.flames} renderOrder={5} frustumCulled={false} name="bonfire-flames" />
        <mesh ref={haloMesh} material={mats.halo} position={[0, f.flameHeight * 0.45, 0]} scale={[f.flameHeight * 3.2, f.flameHeight * 2.6, 1]} renderOrder={4} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        <mesh ref={emberMesh} geometry={fx.embers} material={mats.embers} renderOrder={6} frustumCulled={false} name="bonfire-embers" />
        <mesh ref={sparkMesh} geometry={fx.sparks} material={mats.sparks} renderOrder={6} frustumCulled={false} name="bonfire-sparks" />
        <mesh ref={smokeMesh} geometry={fx.smoke} material={mats.smoke} renderOrder={3} frustumCulled={false} name="bonfire-smoke" />
      </group>
    </group>
  );
}
