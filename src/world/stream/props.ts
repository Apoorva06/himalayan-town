/**
 * The stream's hand-made pieces, built procedurally: the old explorers' bridge, its crooked carved sign, the steps' snow
 * footprints, lanterns, dry grass, exposed roots, mist cards, the distant waterfall card, the mountain behind it,
 * vegetation stand-ins (slots for the real trees), and the cafe stand-in used only by the playground.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../seeded';
import type { StreamConfig, VegetationSlot } from '../config/stream';
import { bridgeDeckAt, groundAt, isNear, nearest, trenchHalf, type Ground } from './spline';
import { constantWater } from './surface';
import type { Footprint } from './layout';

// ------------------------------------------------------------------ bridge

/** A rough, slightly bent log or squared timber between two points. */
function timber(a: THREE.Vector3, b: THREE.Vector3, r: number, rnd: () => number, square = false): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const geo = square ? new THREE.BoxGeometry(r * 2, len, r * 1.7, 1, Math.max(2, Math.round(len / 0.5)), 1) : new THREE.CylinderGeometry(r * (0.9 + rnd() * 0.15), r, len, 7, Math.max(2, Math.round(len / 0.5)));
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / len + 0.5;
    const bow = Math.sin(Math.PI * y) * r * 0.5;
    p.setX(i, p.getX(i) * (0.92 + rnd() * 0.16) + bow);
    p.setZ(i, p.getZ(i) * (0.92 + rnd() * 0.16));
  }
  // the box/cylinder runs along y: rotate it onto a->b
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  geo.applyQuaternion(q);
  geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  // timber UVs: along the grain
  geo.computeVertexNormals();
  return geo.index ? geo.toNonIndexed() : geo;
}

export interface BridgeParts { timber: THREE.BufferGeometry; snowCaps: THREE.BufferGeometry; deckY: number }

/** Old, weathered footbridge: two log stringers, uneven planks with gaps, leaning posts and sagging log rails on both sides. */
export function bridgeGeometry(g: Ground, seed = 81): BridgeParts {
  const cfg = g.cfg, b = cfg.bridge;
  const rnd = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const hw = b.width / 2;
  // stringers
  for (const dz of [-hw + 0.25, hw - 0.25]) parts.push(timber(V(b.x0 - 0.4, b.deck - 0.2, b.z + dz), V(b.x1 + 0.4, b.deck - 0.22, b.z + dz + (rnd() - 0.5) * 0.06), 0.13, rnd));
  // planks: uneven widths, small gaps, a little twist, one or two short ones
  let x = b.x0 - 0.2;
  while (x < b.x1 + 0.2) {
    const w = 0.17 + rnd() * 0.09;
    const cx = x + w / 2, y = bridgeDeckAt(cfg, cx) - 0.04;
    const len = b.width * (0.92 + rnd() * 0.1) - (rnd() < 0.08 ? 0.35 : 0);
    const plank = new THREE.BoxGeometry(w * 0.94, 0.05 + rnd() * 0.02, len, 1, 1, 2);
    plank.rotateY((rnd() - 0.5) * 0.06);
    plank.rotateZ((rnd() - 0.5) * 0.05);
    plank.translate(cx, y, b.z + (rnd() - 0.5) * 0.08);
    parts.push(plank.toNonIndexed());
    x += w + 0.012 + rnd() * 0.02;
  }
  // posts and rails, both sides
  const posts = 5;
  for (const side of [-1, 1]) {
    const z = b.z + side * (hw - 0.06);
    const tops: THREE.Vector3[] = [];
    for (let i = 0; i < posts; i++) {
      const px = b.x0 + 0.15 + (b.x1 - b.x0 - 0.3) * i / (posts - 1) + (rnd() - 0.5) * 0.12;
      const base = bridgeDeckAt(cfg, px) - 0.25;
      const lean = (rnd() - 0.5) * 0.08;
      const top = V(px + lean, bridgeDeckAt(cfg, px) + b.railHeight + (rnd() - 0.5) * 0.06, z + side * 0.03 + lean * 0.5);
      parts.push(timber(V(px, base, z), top, 0.06, rnd, true));
      tops.push(top);
    }
    for (let i = 0; i < tops.length - 1; i++) {
      const a = tops[i].clone().add(V(0, -0.02, 0)), c = tops[i + 1].clone().add(V(0, -0.02, 0));
      parts.push(timber(a, c, 0.055, rnd));
      // mid rail
      const a2 = a.clone().add(V(0, -0.45, 0)), c2 = c.clone().add(V(0, -0.47, 0));
      parts.push(timber(a2, c2, 0.04, rnd));
      // snow resting on the top rail: a soft, slightly lumpy half-round cap
      const cap = new THREE.CylinderGeometry(0.07, 0.07, a.distanceTo(c) * 0.96, 8, 6, false, Math.PI, Math.PI);
      const cp = cap.getAttribute('position');
      for (let k = 0; k < cp.count; k++) cp.setX(k, cp.getX(k) * (0.7 + 0.5 * rnd()));
      cap.rotateX(0);
      const dir = new THREE.Vector3().subVectors(c, a).normalize();
      cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir));
      const capGeo = cap.toNonIndexed();
      // flatten underneath: the half-cylinder opens downward after the rotation; lift onto the rail
      capGeo.translate((a.x + c.x) / 2, (a.y + c.y) / 2 + 0.045, (a.z + c.z) / 2);
      caps.push(capGeo);
    }
  }
  for (const p of parts) { if (p.getAttribute('uv')) p.deleteAttribute('uv'); }
  const merged = mergeGeometries(parts.map((p) => { const q = p.clone(); q.deleteAttribute('uv'); return q; }), false)!;
  // timber UVs from position (grain runs along x for planks; good enough for rough wood)
  const pos = merged.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) * 0.8 + pos.getZ(i) * 0.3; uv[i * 2 + 1] = pos.getY(i) * 0.8 + pos.getZ(i) * 0.9; }
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  constantWater(merged, -100);
  const capsMerged = mergeGeometries(caps.map((c) => { const q = c.clone(); if (q.getAttribute('uv')) q.deleteAttribute('uv'); return q; }), false)!;
  // squash caps so they read as a resting layer, not a pipe
  return { timber: merged, snowCaps: capsMerged, deckY: b.deck };
}

// ------------------------------------------------------------------ sign

/** The hand-carved sign: lettering cut into weathered wood, drawn on a canvas with the browser's text shaping (Devanagari). */
export async function signTexture(cfg: StreamConfig, fontUrl: string): Promise<THREE.CanvasTexture> {
  const s = cfg.sign;
  try {
    const face = new FontFace('Tiro Devanagari Hindi', `url(${fontUrl})`);
    await face.load();
    document.fonts.add(face);
  } catch { /* fall back to a system Devanagari font */ }
  const W = 1024, H = Math.round(W * s.height / s.width);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  // weathered board: grey-brown with grain streaks and darker ends
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#6d6457'); grad.addColorStop(0.15, '#958a78'); grad.addColorStop(0.85, '#8d8270'); grad.addColorStop(1, '#675d50');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  const rnd = seeded(97);
  for (let i = 0; i < 140; i++) {
    const y = rnd() * H;
    ctx.strokeStyle = `rgba(${30 + rnd() * 40},${24 + rnd() * 30},${18 + rnd() * 20},${0.15 + rnd() * 0.25})`;
    ctx.lineWidth = 1 + rnd() * 3;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= W; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (rnd() - 0.5) * 2);
    ctx.stroke();
  }
  // a crack and a knot
  ctx.strokeStyle = 'rgba(20,14,10,0.6)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(W * 0.78, 0); ctx.lineTo(W * 0.8, H * 0.22); ctx.lineTo(W * 0.79, H * 0.35); ctx.stroke();
  ctx.fillStyle = 'rgba(35,25,18,0.55)'; ctx.beginPath(); ctx.ellipse(W * 0.1, H * 0.78, 22, 14, 0.3, 0, 6.28); ctx.fill();
  // carved letters: dark recess, a light lower lip where the chisel caught the light
  const carve = (text: string, y: number, px: number, rot: number) => {
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.rotate(rot);
    ctx.font = `${px}px 'Tiro Devanagari Hindi', 'Nirmala UI', 'Mangal', serif`;
    const fit = Math.min(1, (W * 0.86) / ctx.measureText(text).width);
    ctx.font = `${Math.floor(px * fit)}px 'Tiro Devanagari Hindi', 'Nirmala UI', 'Mangal', serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(235,222,195,0.55)'; ctx.fillText(text, 3, 4);
    ctx.fillStyle = '#1a120c'; ctx.fillText(text, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillText(text, -1, -2);
    ctx.restore();
  };
  carve(s.en, H * 0.32, Math.round(H * 0.3), -0.015);
  carve(s.hi, H * 0.72, Math.round(H * 0.32), 0.01);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function signGeometry(cfg: StreamConfig): { board: THREE.BufferGeometry; post: THREE.BufferGeometry } {
  const s = cfg.sign;
  const board = new THREE.BoxGeometry(s.width, s.height, 0.035);
  // an uneven, hand-cut outline: nudge the corners
  const p = board.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setY(i, y + (x > 0 ? 0.012 : -0.008) * Math.sign(y));
  }
  board.computeVertexNormals();
  const rnd = seeded(5);
  const post = timber(new THREE.Vector3(0, -s.y - 0.3, -0.04), new THREE.Vector3(0.02, s.height / 2 + 0.06, -0.045), 0.05, rnd, true);
  return { board, post };
}

// ------------------------------------------------------------------ lanterns, footprints, grass, roots

export function lanternGeometry(): { post: THREE.BufferGeometry; glass: THREE.BufferGeometry; cap: THREE.BufferGeometry } {
  const rnd = seeded(13);
  const post = timber(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.01, 1.15, 0), 0.045, rnd, true);
  const arm = timber(new THREE.Vector3(0, 1.1, 0), new THREE.Vector3(0.28, 1.08, 0), 0.025, rnd, true);
  const glass = new THREE.CylinderGeometry(0.075, 0.085, 0.2, 6);
  glass.translate(0.28, 0.9, 0);
  const cap = new THREE.ConeGeometry(0.11, 0.08, 6);
  cap.translate(0.28, 1.04, 0);
  const merged = mergeGeometries([post, arm].map((g) => { const q = g.clone(); if (q.getAttribute('uv')) q.deleteAttribute('uv'); return q; }))!;
  constantWater(merged, -100);
  return { post: merged, glass, cap: constantWater(cap.toNonIndexed(), -100) };
}

export function footprintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(70,85,110,0.55)';
  ctx.beginPath(); ctx.ellipse(32, 40, 17, 30, 0, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.ellipse(32, 100, 13, 18, 0, 0, 6.28); ctx.fill();
  ctx.fillStyle = 'rgba(40,50,70,0.35)';
  ctx.beginPath(); ctx.ellipse(32, 44, 11, 22, 0, 0, 6.28); ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function footprintMatrices(prints: Footprint[]): THREE.Matrix4[] {
  return prints.map((f) => new THREE.Matrix4().compose(new THREE.Vector3(f.x, f.y, f.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, f.rot + Math.PI, 'XZY')), new THREE.Vector3(0.13, 0.29, 1)));
}

export function grassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d')!;
  const rnd = seeded(29);
  for (let i = 0; i < 46; i++) {
    const x = 20 + rnd() * 88, lean = (rnd() - 0.5) * 50, h = 50 + rnd() * 75;
    const tone = 120 + rnd() * 70;
    ctx.strokeStyle = `rgb(${tone},${tone * 0.82},${tone * 0.5})`;
    ctx.lineWidth = 1 + rnd() * 1.6;
    ctx.beginPath(); ctx.moveTo(x, 128); ctx.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Crossed quads for one grass tuft (two planes), base at y = 0. */
export function tuftGeometry(): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(0.5, 0.42); a.translate(0, 0.2, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  return mergeGeometries([a, b])!;
}

/** Dry grass along the bank tops and in the snow beside the paths. */
export function tuftMatrices(g: Ground, seed = 37): THREE.Matrix4[] {
  const rnd = seeded(seed);
  const out: THREE.Matrix4[] = [];
  const S = g.samples.filter((s) => isNear(s.character));
  for (let i = 0; i < S.length; i += 2) {
    const s = S[i];
    for (const side of ['village', 'forest'] as const) {
      if (rnd() < 0.45) continue;
      if (side === 'village' && s.cafe > 0.05) continue;
      const sign = side === 'village' ? 1 : -1;
      const d = sign * (trenchHalf(g.cfg, s, side) + 0.2 + rnd() * 1.6);
      const x = s.x + s.nx * d, z = s.z + s.nz * d;
      if (x > g.cfg.bridge.x0 - 0.6 && x < g.cfg.bridge.x1 + 0.6 && Math.abs(z - g.cfg.bridge.z) < 1.4) continue;
      const k = 0.6 + rnd() * 0.8;
      out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(g, x, z) - 0.03, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 3, 0)), new THREE.Vector3(k, k, k)));
    }
  }
  return out;
}

/** A root: a tube along a curve whose radius tapers from r0 at the trunk to a fine tip, slightly knobbly. */
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, segments = 14, radial = 6, rnd: () => number = Math.random): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const pos: number[] = [], index: number[] = [];
  const knob = Array.from({ length: segments + 1 }, () => 0.85 + rnd() * 0.3);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = curve.getPointAt(t);
    const r = (r0 + (r1 - r0) * Math.pow(t, 0.7)) * knob[i];
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a)));
      // flattened against the ground like a real surface root
      pos.push(c.x + n.x * r, c.y + n.y * r * 0.7, c.z + n.z * r);
    }
  }
  for (let i = 0; i < segments; i++) for (let k = 0; k < radial; k++) {
    const a = i * radial + k, b = i * radial + ((k + 1) % radial), c2 = a + radial, d = b + radial;
    index.push(a, c2, b, b, c2, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exposed roots: from trees standing near the water, thick at the trunk and tapering to fine tips, gripping the bank surface
 * down to the waterline, with a side root or two branching off.
 */
export function rootsGeometry(g: Ground, seed = 43): THREE.BufferGeometry | null {
  const rnd = seeded(seed);
  const tubes: THREE.BufferGeometry[] = [];
  const surface = (x: number, z: number) => groundAt(g, x, z);
  for (const v of g.cfg.vegetation_slots) {
    const n = nearest(g.samples, v.x, v.z);
    if (!Number.isFinite(n.d)) continue;
    const side = n.d >= 0 ? 'village' : 'forest';
    const half = trenchHalf(g.cfg, n.sample, side);
    const gap = Math.abs(n.d) - half;
    if (gap > 3.2) continue;
    const toward = new THREE.Vector2(n.sample.x - v.x, n.sample.z - v.z).normalize();
    const count = 4 + Math.floor(rnd() * 3);
    for (let k = 0; k < count; k++) {
      const spread = (k / (count - 1) - 0.5) * 2.4 + (rnd() - 0.5) * 0.3;
      const dir = toward.clone().rotateAround(new THREE.Vector2(), spread);
      const facing = Math.max(0, Math.cos(spread));
      const reach = (0.9 + rnd() * 0.8) + facing * (gap + 0.5);
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 1.0001; t += 0.125) {
        const wob = Math.sin(t * 9 + k) * 0.08 * t;
        const x = v.x + dir.x * reach * t - dir.y * wob, z = v.z + dir.y * reach * t + dir.x * wob;
        const y = Math.max(surface(x, z), n.sample.level - 0.05) + 0.02 + (t < 0.15 ? 0.18 * (1 - t / 0.15) : 0);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const r0 = (0.1 + rnd() * 0.05) * v.scale;
      tubes.push(taperedTube(curve, r0, 0.008, 16, 6, rnd));
      if (rnd() < 0.6) {
        // a side root branching off a third of the way along
        const start = curve.getPointAt(0.35);
        const sideDir = dir.clone().rotateAround(new THREE.Vector2(), (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.5));
        const sp: THREE.Vector3[] = [];
        for (let t = 0; t <= 1.0001; t += 0.25) {
          const x = start.x + sideDir.x * 0.8 * t, z = start.z + sideDir.y * 0.8 * t;
          sp.push(new THREE.Vector3(x, surface(x, z) + 0.015, z));
        }
        tubes.push(taperedTube(new THREE.CatmullRomCurve3(sp), r0 * 0.45, 0.006, 8, 5, rnd));
      }
    }
  }
  if (!tubes.length) return null;
  const merged = mergeGeometries(tubes)!;
  const uv = new Float32Array(merged.getAttribute('position').count * 2);
  const pp = merged.getAttribute('position');
  for (let i = 0; i < pp.count; i++) { uv[i * 2] = pp.getX(i) * 2 + pp.getZ(i); uv[i * 2 + 1] = pp.getY(i) * 2 + pp.getZ(i) * 0.5; }
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  constantWater(merged, -100);
  return merged;
}

// ------------------------------------------------------------------ mist, waterfall, mountain, sky

export function mistTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const rnd = seeded(17);
  for (let i = 0; i < 9; i++) {
    const x = 34 + rnd() * 60, y = 44 + rnd() * 40, r = 26 + rnd() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Mist cards: low, wide and soft, hovering over the water where the data asks for mist. */
export function mistMatrices(g: Ground, seed = 19): THREE.Matrix4[] {
  const rnd = seeded(seed);
  const out: THREE.Matrix4[] = [];
  for (const m of g.cfg.mist) {
    const S = g.samples.filter((s) => s.u >= m.from && s.u <= m.to);
    let next = -1;
    for (const s of S) {
      if (s.s < next) continue;
      next = s.s + 2.4 / m.density;
      // low, hugging the water: 15-40 cm above it, wide and flat
      const y = s.level + 0.15 + rnd() * 0.25;
      const w = 3.0 + rnd() * 2.5 + s.width;
      out.push(new THREE.Matrix4().compose(new THREE.Vector3(s.x + (rnd() - 0.5) * 0.8, y, s.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.12, 0, Math.atan2(s.tx, s.tz) + Math.PI / 2, 'YXZ')), new THREE.Vector3(w, 1.4 + rnd() * 0.8, 1)));
    }
  }
  return out;
}

/**
 * Height of the distant mountain flank (pure). It rises away from the town; at the waterfall a cliff band stands behind
 * the fall's foot so the water drops down rock, not down a slope.
 */
export function mountainHeight(cfg: StreamConfig, x: number, z: number): number {
  const wf = cfg.waterfall;
  const t = Math.min(1, Math.max(0, (-108 - z) / 230)); // 0 at the forest edge beyond the town, 1 at the far ridges
  // layered ridges and spurs (sums of sines at odd angles): a valley wall, not a smooth blob
  const ridge = 24 * Math.sin(x * 0.021 + 1.3) + 11 * Math.sin(x * 0.047 + z * 0.013) + 6 * Math.sin(x * 0.11 - z * 0.05) + 3 * Math.sin(x * 0.23 + z * 0.17);
  const base = 2 + 150 * t ** 1.25 + ridge * Math.min(1, t * 1.6);
  // at the fall: a level foot in front and a cliff band behind it, blended over +-14 m
  const near = Math.exp(-((x - wf.x) ** 2) / 200);
  const footLevel = wf.foot - 1;
  const cliffTop = wf.top + 3;
  let shaped = base;
  if (z > wf.z - 1.5) shaped = Math.min(base, footLevel + Math.max(0, base - footLevel) * 0.15);
  else shaped = Math.max(base, cliffTop + (base - cliffTop) * 0.6 * Math.min(1, (wf.z - 1.5 - z) / 25));
  return base + (shaped - base) * near;
}

/** Distant mountain flank with the waterfall's cliff: vertex-coloured forest below, rock at the cliff, snow above. */
export function mountainGeometry(cfg: StreamConfig): THREE.BufferGeometry {
  const wf = cfg.waterfall;
  const geo = new THREE.PlaneGeometry(640, 260, 200, 110);
  geo.rotateX(-Math.PI / 2);
  geo.translate(wf.x, 0, -108 - 130);
  const p = geo.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color(), snow = new THREE.Color('#d9e1ec'), rock = new THREE.Color('#5d6267'), forest = new THREE.Color('#1b2e23'), forest2 = new THREE.Color('#29402f');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const y = mountainHeight(cfg, x, z);
    p.setY(i, y);
    const line = 78 + 14 * Math.sin(x * 0.07) + 6 * Math.sin(x * 0.31 + z * 0.2); // ragged tree line
    c.copy(forest).lerp(forest2, Math.sin(x * 0.4 + z * 0.3) * 0.5 + 0.5);
    if (y > line) c.copy(rock).lerp(snow, Math.min(1, (y - line) / 18));
    const cliff = Math.exp(-((x - wf.x) ** 2) / 50) * (z < wf.z - 0.5 && z > wf.z - 10 ? 1 : 0);
    if (cliff > 0.2) c.lerp(new THREE.Color('#34383b'), Math.min(1, cliff));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

const WATERFALL_VERT = /* glsl */ `
varying vec2 vUv;
#include <fog_pars_vertex>
void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATERFALL_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uTint;
uniform float uBright;
uniform float uDark;
varying vec2 vUv;
#include <fog_pars_fragment>
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float x = vUv.x;
  if (uDark > 0.5) {
    // the dark wet rock cleft behind the fall: a ragged dark shape, wider at the bottom
    float w = mix(0.12, 0.42, pow(1.0 - vUv.y, 0.8)) + (n(vec2(vUv.y * 7.0, 3.0)) - 0.5) * 0.16 + (n(vec2(vUv.y * 23.0, 9.0)) - 0.5) * 0.06;
    float a = smoothstep(w, w - 0.16, abs(x - 0.5)) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.6, vUv.y) * 0.85;
    vec3 rock = vec3(0.07, 0.075, 0.08) * (0.7 + 0.6 * n(vUv * vec2(14.0, 30.0)));
    gl_FragColor = vec4(rock, a * 0.95);
  } else {
    // a thin silvery ribbon: falling streaks scrolled down, soft broken edges, brightest where it catches the light
    float streak = n(vec2(x * 22.0, vUv.y * 2.0 + uTime * 1.6)) * 0.6 + n(vec2(x * 47.0, vUv.y * 3.0 + uTime * 2.3)) * 0.4;
    float core = smoothstep(0.5, 0.15, abs(x - 0.5 + 0.06 * sin(vUv.y * 6.0)));
    float edge = core * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
    float a = edge * (0.55 + 0.45 * streak);
    vec3 c = mix(uColor, uTint, 0.35 * (1.0 - vUv.y)) * uBright * (0.85 + 0.5 * streak);
    gl_FragColor = vec4(c, a);
  }
  #ifdef FOG_EXP2
    // the fall must read through the valley haze: it gets only part of the fog
    float fogFactor = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * 0.55);
  #else
    #include <fog_fragment>
  #endif
}`;

/** The distant waterfall: a flowing silvery strip (uDark 0) in front of a dark rock cleft (uDark 1); never the close-up shader. */
export function waterfallMaterial(dark = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uColor: { value: new THREE.Color('#e6eef6') }, uTint: { value: new THREE.Color('#ffc08a') },
      uBright: { value: 1 }, uDark: { value: dark ? 1 : 0 } },
    vertexShader: WATERFALL_VERT, fragmentShader: WATERFALL_FRAG, transparent: true, depthWrite: false, fog: true,
  });
}

export function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTop: { value: new THREE.Color('#5b6fae') }, uHorizon: { value: new THREE.Color('#ffcf9e') }, uGlow: { value: new THREE.Color('#ffb066') }, uSunDir: { value: new THREE.Vector3(-0.6, 0.1, -0.8) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop, uHorizon, uGlow; uniform vec3 uSunDir; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, -0.1, 1.0); vec3 c = mix(uHorizon, uTop, pow(max(h, 0.0), 0.45));
        float s = max(dot(normalize(vDir), normalize(uSunDir)), 0.0); c += uGlow * pow(s, 8.0) * 0.6;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

// ------------------------------------------------------------------ vegetation stand-ins

const SPECIES: Record<string, { trunk: number; crown: number; width: number; color: string; shape: 'cone' | 'round' | 'droop' | 'column' }> = {
  deodar: { trunk: 2.2, crown: 14, width: 3.6, color: '#25392b', shape: 'cone' },
  blue_pine: { trunk: 3.0, crown: 11, width: 3.2, color: '#2c4236', shape: 'cone' },
  silver_fir: { trunk: 1.6, crown: 15, width: 3.0, color: '#1f3326', shape: 'cone' },
  wild_cherry: { trunk: 1.6, crown: 4.2, width: 4.0, color: '#c98d9b', shape: 'round' },
  willow: { trunk: 1.8, crown: 4.5, width: 4.6, color: '#6b6e48', shape: 'droop' },
  poplar: { trunk: 1.5, crown: 10, width: 2.0, color: '#5c5a3c', shape: 'column' },
};

/**
 * Simple stand-ins with the vegetation library's ids and anchors: each mesh is tagged with
 * userData.vegetation_slot = { id, species } so the real assets (worktree-trees) drop into the same places later.
 */
export function vegetationStandIns(g: Ground, slots: VegetationSlot[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'vegetation_slots';
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b2e25', roughness: 1 });
  const geos = new Map<string, THREE.BufferGeometry>();
  for (const v of slots) {
    const sp = SPECIES[v.species] ?? SPECIES.deodar;
    let crown = geos.get(v.species);
    if (!crown) {
      if (sp.shape === 'cone') {
        // three stacked tiers: reads as a conifer silhouette without modelling a tree
        const tiers = [0, 1, 2].map((k) => { const c = new THREE.ConeGeometry(sp.width / 2 * (1 - k * 0.25), sp.crown * 0.5, 9); c.translate(0, sp.trunk + sp.crown * (0.25 + k * 0.25), 0); return c; });
        crown = mergeGeometries(tiers)!;
      } else if (sp.shape === 'column') {
        crown = new THREE.CylinderGeometry(sp.width * 0.3, sp.width / 2, sp.crown, 8); crown.translate(0, sp.trunk + sp.crown / 2, 0);
      } else {
        crown = new THREE.SphereGeometry(sp.width / 2, 10, 7); crown.scale(1, sp.shape === 'droop' ? 1.1 : 0.8, 1); crown.translate(0, sp.trunk + sp.crown / 2, 0);
      }
      geos.set(v.species, crown);
    }
    const base = groundAt(g, v.x, v.z);
    const tree = new THREE.Group();
    tree.position.set(v.x, base, v.z);
    tree.scale.setScalar(v.scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, sp.trunk + sp.crown * 0.6, 7), trunkMat);
    trunk.position.y = (sp.trunk + sp.crown * 0.6) / 2;
    // deliberately plain and a little see-through: a placeholder for the vegetation library's tree, not a model
    const crownMesh = new THREE.Mesh(crown, new THREE.MeshStandardMaterial({ color: new THREE.Color(sp.color).lerp(new THREE.Color('#8a9a8c'), 0.25), roughness: 0.95, transparent: true, opacity: 0.8, depthWrite: false }));
    tree.add(trunk, crownMesh);
    tree.userData.vegetation_slot = { id: v.id, species: v.species, scale: v.scale, note: v.note };
    tree.name = v.id;
    group.add(tree);
  }
  return group;
}

// ------------------------------------------------------------------ cafe stand-in (playground only)

export function cafeStandIn(cfg: StreamConfig): THREE.Group {
  const c = cfg.cafe, b = c.building, d = c.deck;
  const group = new THREE.Group();
  group.name = 'cafe_stand_in';
  const wall = new THREE.MeshStandardMaterial({ color: '#d9d2c6', roughness: 0.95 });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#5b4636', roughness: 0.9 });
  const glow = new THREE.MeshStandardMaterial({ color: '#2a1d10', emissive: '#ffb25e', emissiveIntensity: 1.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 4.6, b.z1 - b.z0), wall);
  body.position.set((b.x0 + b.x1) / 2, 2.3, (b.z0 + b.z1) / 2);
  const roof = new THREE.Mesh(new THREE.ConeGeometry((b.x1 - b.x0) * 0.62, 2.6, 4), new THREE.MeshStandardMaterial({ color: '#4c4f57', roughness: 0.8 }));
  roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, (b.z1 - b.z0) / (b.x1 - b.x0)); roof.position.set(body.position.x, 4.6 + 1.3, body.position.z);
  group.add(body, roof);
  // bay glass and the tall glass gable on the east wall, glowing warm
  const g0 = b.z0 + b.wall + c.bayGlassV[0], g1 = b.z0 + b.wall + c.bayGlassV[1];
  const bay = new THREE.Mesh(new THREE.PlaneGeometry(g1 - g0, 2.4 - c.sill), glow);
  bay.rotation.y = Math.PI / 2; bay.position.set(b.x1 + 0.01, c.sill + (2.4 - c.sill) / 2, (g0 + g1) / 2);
  const tall = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.8), glow);
  tall.rotation.y = Math.PI / 2; tall.position.set(b.x1 + 0.01, 2.3, b.z0 + b.wall + 5.2);
  group.add(bay, tall);
  // the balcony deck, posts, toe board and rail (open balusters)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(d.x1 - d.x0, 0.08, d.z1 - d.z0), timberMat);
  deck.position.set((d.x0 + d.x1) / 2, d.level - 0.04, (d.z0 + d.z1) / 2);
  const toe = new THREE.Mesh(new THREE.BoxGeometry(0.04, c.toe, d.z1 - d.z0), timberMat);
  toe.position.set(d.x1 - 0.02, d.level + c.toe / 2, deck.position.z);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, d.z1 - d.z0), timberMat);
  rail.position.set(d.x1 - 0.03, d.level + 1.0, deck.position.z);
  group.add(deck, toe, rail);
  for (let z = d.z0; z <= d.z1 + 0.01; z += 1.06) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0 + 1.3, 0.08), timberMat);
    post.position.set(d.x1 - 0.03, d.level + 1.0 - 1.15, z);
    group.add(post);
  }
  // seats: small blocks at the seat spots (stand-ins)
  for (const [x, z] of c.deckSeats) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.42), timberMat);
    seat.position.set(x, 0.225, z);
    group.add(seat);
  }
  return group;
}

/** World positions of warm lights that glint on the water (the first lanterns and the cafe glass). */
export function glintPositions(cfg: StreamConfig, g: Ground): THREE.Vector3[] {
  const out = cfg.lanterns.map((l) => new THREE.Vector3(l.x + 0.28, groundAt(g, l.x, l.z) + 0.9, l.z));
  out.unshift(new THREE.Vector3(cfg.cafe.building.x1 + 0.3, 1.6, cfg.cafe.building.z0 + 2));
  return out;
}

export { isNear };
