/**
 * "Wishes from the town · शहर की मन्नतें": a carved deodar notice board with a small slate roof and a snow cap.
 * Anonymous approved wishes (and seeded samples) hang on it as handwritten paper cards and cloth slips (Kalam),
 * softly lit by a hanging lantern (emissive + glow sprite, no real light). Every few seconds one slip flutters,
 * fades and is replaced. An approved shared wish of the visitor's own is pinned top-left, highlighted.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, type Vec3 } from './logic';
import { loadHandwriting } from './ribbon';

const SLOT_W = 0.92, SLOT_H = 0.44;
const SLOTS: [number, number][] = [[-0.5, 1.98], [0.5, 1.98], [-0.5, 1.44], [0.5, 1.44]];
const CYCLE_SECONDS = 3.5, FADE = 0.7;

function woodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, r = rng(31);
  g.fillStyle = '#6b4428'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 140; i++) { // deodar grain, warm and uneven
    const y = r() * 512, a = 0.04 + r() * 0.1;
    g.strokeStyle = r() < 0.5 ? `rgba(40,22,10,${a})` : `rgba(190,130,80,${a})`; g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 4 + (r() - 0.5) * 2);
    g.stroke();
  }
  for (let i = 0; i < 6; i++) { // a few knots
    const x = r() * 512, y = r() * 512;
    g.fillStyle = 'rgba(45,25,12,0.5)'; g.beginPath(); g.ellipse(x, y, 6 + r() * 6, 3 + r() * 3, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function headerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 150;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.fillStyle = '#7a4e2e'; g.fillRect(0, 0, 1024, 150);
    g.strokeStyle = 'rgba(40,22,10,0.25)';
    for (let y = 8; y < 150; y += 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y + 3); g.stroke(); }
    g.font = '64px Kalam, cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = 'Wishes from the town · शहर की मन्नतें';
    g.fillStyle = 'rgba(235,190,130,0.55)'; g.fillText(text, 514, 80); // the lit lower edge of the carving
    g.fillStyle = '#2a170b'; g.fillText(text, 512, 77); // the cut
    t.needsUpdate = true;
  };
  draw(); loadHandwriting().then(draw);
  return t;
}

/** One slip: a handwritten paper card or a cloth slip with red edge threads. Long wishes wrap to two lines. */
function drawSlip(c: HTMLCanvasElement, text: string, cloth: boolean, fresh: boolean) {
  c.width = 512; c.height = 236;
  const g = c.getContext('2d')!, r = rng(text.length * 7 + (cloth ? 1 : 0));
  g.clearRect(0, 0, 512, 236);
  g.fillStyle = cloth ? '#efe6d3' : fresh ? '#fbe7c4' : '#f4e9d2';
  g.beginPath(); // deckled edge
  for (let x = 0; x <= 512; x += 16) g.lineTo(x, 4 + r() * 4);
  for (let y = 0; y <= 236; y += 16) g.lineTo(508 - r() * 4, y);
  for (let x = 512; x >= 0; x -= 16) g.lineTo(x, 232 - r() * 4);
  for (let y = 236; y >= 0; y -= 16) g.lineTo(4 + r() * 4, y);
  g.fill();
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(150,110,70,${0.04 + r() * 0.05})`; g.fillRect(r() * 512, r() * 236, 30 + r() * 120, 1 + r() * 2); }
  if (cloth) { g.strokeStyle = '#a3222a'; g.lineWidth = 5; for (const y of [16, 220]) { g.beginPath(); g.moveTo(10, y); g.lineTo(502, y + 1); g.stroke(); } }
  // wrap to at most two lines
  let size = 46;
  const words = text.split(' ');
  let lines: string[] = [];
  for (; size >= 28; size -= 2) {
    g.font = `${size}px Kalam, cursive`;
    lines = [];
    let line = '';
    for (const w of words) { const tryLine = line ? `${line} ${w}` : w; if (g.measureText(tryLine).width > 450 && line) { lines.push(line); line = w; } else line = tryLine; }
    lines.push(line);
    if (lines.length <= 2 && lines.every((l) => g.measureText(l).width <= 460)) break;
  }
  g.fillStyle = '#4a2318'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.slice(0, 2).forEach((l, i) => g.fillText(l, 256, 118 + (i - (Math.min(lines.length, 2) - 1) / 2) * size * 1.15));
}

export function Board({ at, facing, lines, pinned, glow }: { at: Vec3; facing: number; lines: string[]; pinned: number; glow: number }) {
  const wood = useMemo(() => woodTexture(), []);
  const header = useMemo(() => headerTexture(), []);
  const slips = useMemo(() => SLOTS.map(() => {
    // sized before the texture exists: three allocates a texture's storage once, at its first upload, so a canvas resized
    // later (the slips drawn after the first frame) never showed: the empty board in the user's browser (8 Dec 2026)
    const c = document.createElement('canvas'); c.width = 512; c.height = 236;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffd6a0', roughness: 0.9, transparent: true, side: THREE.DoubleSide });
    return { c, tex, mat };
  }), []);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef({ next: 0, slot: 0, changeAt: 0, swapped: true, queue: [] as string[] });

  // fill all four slips (and refill when the wishes change, e.g. after moderation)
  useEffect(() => {
    const s = state.current;
    s.queue = lines.slice(pinned ? Math.min(pinned, 1) : 0);
    s.next = 0;
    const fill = () => {
      slips.forEach((sl, i) => {
        const pin = pinned && i === 0;
        drawSlip(sl.c, pin ? lines[0] : s.queue[s.next++ % s.queue.length], i % 2 === 1, !!pin);
        sl.tex.needsUpdate = true;
      });
    };
    fill(); loadHandwriting().then(() => { s.next = 0; fill(); });
  }, [lines, pinned, slips]);

  useFrame((st) => {
    const t = st.clock.elapsedTime, s = state.current;
    for (const sl of slips) sl.mat.emissiveIntensity = 0.18 + 0.28 * glow;
    if (s.changeAt === 0) s.changeAt = t + CYCLE_SECONDS;
    const first = pinned ? 1 : 0;
    const m = meshes.current[s.slot];
    if (t >= s.changeAt && m) {
      const k = (t - s.changeAt) / (2 * FADE); // 0..1: fade out, swap, fade in
      const sl = slips[s.slot];
      if (k < 0.5) sl.mat.opacity = 1 - k * 2;
      else {
        if (!s.swapped) { drawSlip(sl.c, s.queue[s.next++ % s.queue.length], s.slot % 2 === 1, false); sl.tex.needsUpdate = true; s.swapped = true; }
        sl.mat.opacity = Math.min(1, (k - 0.5) * 2);
      }
      m.rotation.x = Math.sin(k * Math.PI * 3) * 0.25 * (1 - k); // a little paper flutter
      if (k >= 1) {
        sl.mat.opacity = 1; m.rotation.x = 0; s.swapped = false;
        s.slot = first + ((s.slot - first + 1) % (SLOTS.length - first));
        s.changeAt = t + CYCLE_SECONDS;
      } else if (k < 0.5) s.swapped = false;
    }
    // everything else breathes very slightly in the air
    meshes.current.forEach((mm, i) => { if (mm && i !== s.slot) mm.rotation.x = Math.sin(t * 1.1 + i * 1.7) * 0.015; });
  });

  const lanternGlow = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,214,150,0.9)'); grd.addColorStop(0.4, 'rgba(255,170,90,0.25)'); grd.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }, []);

  const pins = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const o = new THREE.Object3D();
    SLOTS.forEach(([x, y], i) => { o.position.set(x, y, 0.025); o.updateMatrix(); pins.current!.setMatrixAt(i, o.matrix); });
    pins.current!.instanceMatrix.needsUpdate = true; pins.current!.computeBoundingSphere();
  }, []);
  const { woodGeo, roofGeo, snowGeo } = useMemo(() => {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => {
      const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); return g;
    };
    const wood = [
      ...[-1.18, 1.18].flatMap((x) => [box(0.14, 2.5, 0.14, x, 1.25, 0), box(0.18, 0.06, 0.18, x, 0.5, 0), box(0.18, 0.06, 0.18, x, 2.25, 0)]),
      box(2.25, 1.3, 0.05, 0, 1.45, -0.03), box(2.4, 0.08, 0.08, 0, 2.12, 0), box(2.4, 0.08, 0.08, 0, 0.78, 0),
      box(0.36, 0.04, 0.04, 1.36, 2.5, 0.06),
    ];
    const roof = [-1, 1].map((sd) => box(2.7, 0.04, 0.5, 0, 2.72, sd * 0.2, sd * 0.55));
    const ridge = new THREE.CapsuleGeometry(0.09, 2.5, 4, 8); ridge.rotateZ(Math.PI / 2); ridge.scale(1, 0.5, 1); ridge.translate(0, 2.86, 0);
    const snowParts = [ridge.toNonIndexed(), ...[-1, 1].map((sd) => box(2.62, 0.03, 0.3, 0, 2.79, sd * 0.16, sd * 0.55).toNonIndexed())];
    const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)));
    return { woodGeo: merge(wood), roofGeo: merge(roof), snowGeo: mergeGeometries(snowParts) };
  }, []);
  const woodMat = useMemo(() => new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85, color: '#c8a487' }), [wood]);
  const slate = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a4f55', roughness: 0.8 }), []);
  const snow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.95 }), []);
  return (
    <group position={at} rotation-y={facing}>
      {/* posts, collars, back board, frame and lantern bracket: one merged wood mesh */}
      <mesh geometry={woodGeo} material={woodMat} />
      {/* carved header plank */}
      <mesh position={[0, 2.32, 0.02]}><boxGeometry args={[2.3, 0.32, 0.06]} /><meshStandardMaterial map={header} emissiveMap={header} emissive="#ffcf96" emissiveIntensity={0.12 + 0.2 * glow} roughness={0.85} /></mesh>
      {/* small slate roof with a snow cap (one mesh each) */}
      <mesh geometry={roofGeo} material={slate} />
      <mesh geometry={snowGeo} material={snow} />
      {/* the slips, pinned */}
      {SLOTS.map(([x, y], i) => (
        <group key={i} position={[x, y, 0.015]} rotation-z={(i % 2 ? 1 : -1) * 0.025 * (1 + i * 0.3)}>
          <mesh ref={(m) => { meshes.current[i] = m; }} position={[0, -SLOT_H / 2 + 0.02, 0]} material={slips[i].mat}>
            <planeGeometry args={[SLOT_W, SLOT_H]} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={pins} args={[undefined, undefined, SLOTS.length]}><sphereGeometry args={[0.018, 8, 6]} /><meshStandardMaterial color="#b08a3c" metalness={0.6} roughness={0.4} /></instancedMesh>
      {/* a hanging lantern on the bracket: emissive + glow sprite only */}
      <mesh position={[1.5, 2.3, 0.06]}><boxGeometry args={[0.16, 0.22, 0.16]} /><meshStandardMaterial color="#3a2a1c" emissive="#ffb35a" emissiveIntensity={0.8 + 1.6 * glow} /></mesh>
      <sprite position={[1.5, 2.3, 0.12]} scale={[1.2 + glow * 0.6, 1.2 + glow * 0.6, 1]}>
        <spriteMaterial map={lanternGlow} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0.35 + 0.35 * glow} />
      </sprite>
    </group>
  );
}
