import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Mithu: own-work stand-in for a male rose-ringed parakeet (Psittacula krameri manillensis) at real size: about 40 cm from
 * beak to tail tip, of which the two long central tail feathers are about 22 cm. Sculpted, not primitive: a lathe-turned
 * body with a parakeet's slim upright silhouette, a rounded head, a curved red hooked beak, the black chin stripe and the
 * black-and-rose neck ring, folded wings with painted flight feathers, and a long tapering graduated tail that shades from
 * green to blue-green. Feathers are painted on a canvas (green gradients, feather scallops) by featherTexture().
 * To be replaced by a CC-BY model when the user downloads one (docs/fortune/MITHU_MODEL.md has the swap path).
 * Idle: an occasional head tilt and blink (a few multiplications per frame; nothing when `animate` is false).
 * Local frame: feet at the origin on the perch bar, the bird faces +z.
 */

/**
 * Animation pivots (Mithu's local frame: feet at the origin on the perch bar, facing +z). Every part group sits at its
 * pivot, so rotating the group moves the part naturally: the head about the neck, the wings about the shoulders, the tail
 * about its base. The head's children are offset so the head itself still sits where it always did (no visual change).
 */
export const PIVOTS = {
  root: [0, 0, 0] as const,
  head: [0, 0.155, 0.035] as const,          // the neck
  headCentre: [0, 0.18, 0.05] as const,      // the head sphere's centre (where it was placed before the split)
  beak: [0, 0.004, 0.026] as const,          // base of the upper mandible, relative to the head centre
  wingL: [-0.03, 0.15, 0.0] as const,        // shoulders
  wingR: [0.03, 0.15, 0.0] as const,
  tail: [0, 0.02, -0.07] as const,           // base of the tail
};

/** The named, separately animatable groups (exported through `onParts` and the root's userData.parts). */
export interface MithuParts { root: THREE.Group; body: THREE.Group; head: THREE.Group; beak: THREE.Group; wingL: THREE.Group; wingR: THREE.Group; tail: THREE.Group; feet: THREE.Group }

/** A tube along a curve whose radius tapers from r0 to r1; sx/sz flatten it (feathers), colours shade from c0 to c1. */
function taperTube(points: THREE.Vector3[], r0: number, r1: number, sx = 1, sz = 1, c0 = '#ffffff', c1 = '#ffffff', radial = 8, seg = 14): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const a = new THREE.Color(c0), b = new THREE.Color(c1), c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), r = r0 + (r1 - r0) * t;
    c.copy(a).lerp(b, t);
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(ang) * r * sx).add(frames.binormals[i].clone().multiplyScalar(Math.sin(ang) * r * sz));
      pos.push(p.x + n.x, p.y + n.y, p.z + n.z); col.push(c.r, c.g, c.b); uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const q = i * (radial + 1) + j, w = q + radial + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Painted plumage: a green gradient (yellow-green belly, deeper back) with soft feather scallops; v runs along the body. */
function featherTexture(kind: 'body' | 'wing'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 256, 0);   // u around the body: belly (0.5) lighter, back (0 / 1) deeper
  if (kind === 'body') { grad.addColorStop(0, '#3f8f2c'); grad.addColorStop(0.5, '#9ccc5a'); grad.addColorStop(1, '#3f8f2c'); }
  else { grad.addColorStop(0, '#2f7a26'); grad.addColorStop(1, '#4a9a34'); }
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += kind === 'body' ? 10 : 14) for (let x = (y / 10) % 2 ? 0 : 8; x < 256; x += 16) {
    g.strokeStyle = kind === 'body' ? 'rgba(30,70,20,0.22)' : 'rgba(20,50,15,0.35)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 8, 0.2, Math.PI - 0.2); g.stroke();
  }
  if (kind === 'wing') {
    // flight feathers along the lower wing: long dark-edged vanes
    for (let x = 6; x < 256; x += 22) { g.fillStyle = 'rgba(20,60,30,0.55)'; g.fillRect(x, 150, 3, 106); g.fillStyle = 'rgba(70,140,110,0.35)'; g.fillRect(x + 4, 160, 14, 96); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** rim: a gentle warm self-light on the plumage, the lamp-lit rim that makes Mithu read against the wall (no real light). */
export function Mithu({ animate = true, rim = false, onParts }: { animate?: boolean; rim?: boolean; onParts?: (parts: MithuParts) => void }) {
  const head = useRef<THREE.Group>(null);
  const refs = useRef<Partial<MithuParts>>({});
  const set = (k: keyof MithuParts) => (g: THREE.Group | null) => { if (g) refs.current[k] = g; };
  useEffect(() => {
    const parts = refs.current as MithuParts;
    parts.root.userData.parts = parts;
    onParts?.(parts);
  }, [onParts]);
  const lids = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const strip = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      if (!n.getAttribute('color')) n.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 3).fill(1), 3));
      if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
      for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) n.deleteAttribute(k);
      return n;
    }))!;
    // body: a lathe profile from the vent (0) to the neck (0.15), slim and upright, tilted about 25 degrees forward
    const body = new THREE.LatheGeometry([[0.001, 0], [0.022, 0.01], [0.036, 0.035], [0.043, 0.07], [0.041, 0.1], [0.033, 0.13], [0.026, 0.15], [0.001, 0.16]]
      .map(([r, h]) => new THREE.Vector2(r, h)), 16);
    body.rotateY(Math.PI).scale(1, 1, 1.12).rotateX(0.42).translate(0, 0.03, -0.012);
    // folded wings: long teardrops along the back, ending over the tail base
    const wing = (sx: number) => taperTube([V(sx * 0.03, 0.15, 0.0), V(sx * 0.038, 0.11, -0.03), V(sx * 0.03, 0.05, -0.06), V(sx * 0.014, 0.0, -0.085)], 0.026, 0.006, 0.45, 1, '#ffffff', '#cfe0c0', 10, 12);
    // tail: two long central feathers and graduated side feathers, green to blue-green, flattened
    const tailFeather = (x: number, len: number, w: number) => taperTube([V(x, 0.02, -0.07), V(x * 1.4, -0.06, -0.11), V(x * 1.8, -0.14 * len / 0.22, -0.14), V(x * 2, -0.2 * len / 0.22, -0.16)], w, w * 0.18, 1, 0.28, '#4f9a3c', '#3d8a96', 6, 14);
    const tail = [tailFeather(0, 0.22, 0.012), tailFeather(-0.006, 0.2, 0.011), tailFeather(0.007, 0.17, 0.011), tailFeather(-0.011, 0.12, 0.01), tailFeather(0.012, 0.1, 0.01)];
    // head: rounded, slightly longer than high; a blue-grey wash on the nape
    const headG = new THREE.SphereGeometry(0.032, 18, 14).scale(0.95, 0.92, 1.05);
    const nape = new THREE.SphereGeometry(0.026, 12, 10).scale(1, 0.8, 1).translate(0, 0.012, -0.016);
    // hooked beak: a short thick upper mandible curving down, a small lower one
    const upper = taperTube([V(0, 0.006, 0.024), V(0, 0.004, 0.04), V(0, -0.008, 0.05), V(0, -0.022, 0.046)], 0.011, 0.0015, 0.85, 1, '#d0301f', '#b02018', 8, 10);
    const lower = taperTube([V(0, -0.012, 0.026), V(0, -0.018, 0.036), V(0, -0.02, 0.04)], 0.008, 0.002, 0.9, 0.8, '#a8261c', '#8a1e16', 6, 6);
    // black chin stripe and the collar: black ring, rose ring above it at the back
    const chin = new THREE.TorusGeometry(0.03, 0.004, 6, 20, Math.PI * 0.9).rotateX(Math.PI / 2 - 0.5).rotateY(-Math.PI * 0.45 + Math.PI).translate(0, -0.022, 0.006);
    const collarB = new THREE.TorusGeometry(0.031, 0.0032, 6, 22, Math.PI * 1.35).rotateX(Math.PI / 2 - 0.35).rotateY(Math.PI * 0.82).translate(0, -0.03, -0.004);
    const collarR = new THREE.TorusGeometry(0.032, 0.0028, 6, 22, Math.PI * 1.1).rotateX(Math.PI / 2 - 0.35).rotateY(Math.PI * 0.95).translate(0, -0.023, -0.008);
    const eyes = [-1, 1].map((s) => new THREE.SphereGeometry(0.0058, 10, 8).translate(s * 0.028, 0.006, 0.014));
    const rings = [-1, 1].map((s) => new THREE.TorusGeometry(0.0068, 0.0015, 5, 14).rotateY(Math.PI / 2).translate(s * 0.0285, 0.006, 0.014));
    const lid = [-1, 1].map((s) => new THREE.SphereGeometry(0.0072, 10, 8).scale(0.7, 1, 1).translate(s * 0.028, 0.006, 0.014));
    // zygodactyl feet gripping the bar (two toes forward, two back), grey
    const toes: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      toes.push(new THREE.CylinderGeometry(0.0035, 0.004, 0.02, 6).translate(s * 0.014, 0.012, 0.0));
      for (const [dz, dy] of [[0.014, -0.004], [-0.014, -0.004]]) toes.push(taperTube([V(s * 0.014, 0.002, 0), V(s * 0.015, -0.002, dz * 0.7), V(s * 0.016, dy - 0.008, dz)], 0.0028, 0.0014, 1, 1, '#9a948a', '#6a655e', 5, 5));
    }
    // each animatable part is built in place, then moved so its pivot is at its own origin (the group puts it back)
    const at = (g: THREE.BufferGeometry, p: readonly [number, number, number]) => g.translate(-p[0], -p[1], -p[2]);
    return { body: strip([body]), wingL: at(strip([wing(-1)]), PIVOTS.wingL), wingR: at(strip([wing(1)]), PIVOTS.wingR), tail: at(strip(tail), PIVOTS.tail), head: strip([headG]), nape: strip([nape]), beak: at(strip([upper, lower]), PIVOTS.beak),
      black: strip([chin, collarB]), rose: strip([collarR]), eyes: strip(eyes), rings: strip(rings), lid: strip(lid), feet: strip(toes) };
  }, []);
  const m = useMemo(() => {
    const body = featherTexture('body'), wing = featherTexture('wing');
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true, ...(rim ? { emissive: '#3a2a16', emissiveIntensity: 0.55 } : {}), ...o });
    return {
      body: std({ name: 'mithu_body', map: body }), wing: std({ name: 'mithu_wing', map: wing, roughness: 0.55 }),
      tail: std({ name: 'mithu_tail', roughness: 0.5 }), head: std({ name: 'mithu_head', color: '#6cbb40' }), nape: std({ name: 'mithu_nape', color: '#7fb6a0' }),
      beak: std({ name: 'mithu_beak', roughness: 0.32 }), black: std({ name: 'mithu_black', color: '#121212', roughness: 0.5 }), rose: std({ name: 'mithu_rose', color: '#e48aa8' }),
      eyes: std({ name: 'mithu_eye', color: '#f4f0e6', roughness: 0.15 }), rings: std({ name: 'mithu_eye_ring', color: '#e0782f' }), feet: std({ name: 'mithu_feet', roughness: 0.8 }),
    };
  }, [rim]);
  // the eye: a pale iris with a black pupil is too small to model; a dark pupil disc on the pale eye reads at this size
  const pupil = useMemo(() => new THREE.MeshStandardMaterial({ name: 'mithu_pupil', color: '#0c0c0c', roughness: 0.1 }), []);
  const pupils = useMemo(() => mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.0034, 8, 6).translate(s * 0.0322, 0.006, 0.0155).toNonIndexed()))!, []);
  const t = useRef(Math.random() * 10);
  useFrame((_, dt) => {
    if (!animate || !head.current) return;
    t.current += Math.min(dt, 0.05);
    const k = t.current, phase = (k % 6.5) / 6.5;
    head.current.rotation.z = phase > 0.7 ? Math.sin(((phase - 0.7) / 0.3) * Math.PI) * 0.45 : 0;
    head.current.rotation.y = Math.sin(k * 0.4) * 0.25;
    if (lids.current) lids.current.visible = (k % 4.2) < 0.12;
  });
  const hc = PIVOTS.headCentre, hp = PIVOTS.head;
  const inHead: [number, number, number] = [hc[0] - hp[0], hc[1] - hp[1], hc[2] - hp[2]];
  return (
    <group name="mithu" ref={set('root')}>
      <group name="mithu-body" ref={set('body')}><mesh geometry={geo.body} material={m.body} /></group>
      <group name="mithu-wing-L" ref={set('wingL')} position={PIVOTS.wingL as unknown as [number, number, number]}><mesh geometry={geo.wingL} material={m.wing} /></group>
      <group name="mithu-wing-R" ref={set('wingR')} position={PIVOTS.wingR as unknown as [number, number, number]}><mesh geometry={geo.wingR} material={m.wing} /></group>
      <group name="mithu-tail" ref={set('tail')} position={PIVOTS.tail as unknown as [number, number, number]}><mesh geometry={geo.tail} material={m.tail} /></group>
      <group name="mithu-feet" ref={set('feet')}><mesh geometry={geo.feet} material={m.feet} /></group>
      <group name="mithu-head" ref={(g) => { head.current = g; set('head')(g); }} position={PIVOTS.head as unknown as [number, number, number]}>
        <group position={inHead}>
          <mesh geometry={geo.head} material={m.head} />
          <mesh geometry={geo.nape} material={m.nape} />
          <group name="mithu-beak" ref={set('beak')} position={PIVOTS.beak as unknown as [number, number, number]}><mesh geometry={geo.beak} material={m.beak} /></group>
          <mesh geometry={geo.black} material={m.black} />
          <mesh geometry={geo.rose} material={m.rose} />
          <mesh geometry={geo.eyes} material={m.eyes} />
          <mesh geometry={pupils} material={pupil} />
          <mesh geometry={geo.rings} material={m.rings} />
          <mesh ref={lids} geometry={geo.lid} material={m.head} visible={false} />
        </group>
      </group>
    </group>
  );
}
