import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SIGNAGE, placeById, type Place } from './places';

/**
 * Junction fingerposts (stabilisation fix 10; standard in docs/stabilisation/SIGNAGE_STANDARD.md). A dark deodar post with
 * up to five arms, each pointing at a place (its live position, so the post follows the layout shown): English name in
 * cream on carved wood, Hindi below, the distance at the tip. Lit faintly from within (emissive) so it reads at night
 * without a lamp of its own (no extra light: the light pool stays fixed). Data: config/signage.json `junctions`.
 */
export interface Arm { en: string; hi: string; metres: number; bearing: number }
export interface Post { id: string; x: number; z: number; arms: Arm[] }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where to stand a post: beside the junction, off every road and clear of everything else (pure). */
export function postSpot(at: [number, number], onRoad: (x: number, z: number) => boolean, blocked: (x: number, z: number) => boolean): [number, number] | null {
  for (const r of [2.4, 2.9, 3.4, 4.0]) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, x = at[0] + Math.sin(a) * r, z = at[1] + Math.cos(a) * r;
    if (!onRoad(x, z) && !blocked(x, z)) return [x, z];
  }
  return null;
}

/** The arms of a post: the listed places, nearest first, distances rounded to 5 m; very near places left out (pure). */
export function postArms(x: number, z: number, to: string[], places: Place[]): Arm[] {
  const arms: Arm[] = [];
  for (const id of to) {
    const p = placeById(places, id);
    if (!p) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < 8) continue;
    arms.push({ en: p.en, hi: p.hi, metres: Math.max(5, Math.round(d / 5) * 5), bearing: Math.atan2(p.x - x, p.z - z) });
  }
  return arms.slice(0, 5);
}

export function junctionPosts(ground: 'current' | 'suggested', places: Place[], onRoad: (x: number, z: number) => boolean, blocked: (x: number, z: number) => boolean): Post[] {
  return (SIGNAGE.junctions[ground] ?? []).flatMap((j) => {
    const s = postSpot(j.at, onRoad, blocked);
    return s ? [{ id: j.id, x: s[0], z: s[1], arms: postArms(s[0], s[1], j.to, places) }] : [];
  });
}

const W = 640, H = 128;
function armTexture(a: Arm, flip: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  // carved board with a pointed tip at the far end (right on the front face, left on the back)
  g.fillStyle = '#4a3020';
  g.beginPath();
  if (!flip) { g.moveTo(0, 8); g.lineTo(W - 56, 8); g.lineTo(W - 4, H / 2); g.lineTo(W - 56, H - 8); g.lineTo(0, H - 8); }
  else { g.moveTo(W, 8); g.lineTo(56, 8); g.lineTo(4, H / 2); g.lineTo(56, H - 8); g.lineTo(W, H - 8); }
  g.closePath(); g.fill();
  g.strokeStyle = '#c9a66b'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#f6e7c8'; g.textBaseline = 'middle';
  const left = flip ? 70 : 22, right = flip ? W - 22 : W - 70;
  g.textAlign = 'left'; g.font = `700 ${a.hi ? 40 : 46}px Georgia, serif`;
  let size = a.hi ? 40 : 46;
  while (g.measureText(a.en).width > right - left - 92 && size > 24) { size -= 2; g.font = `700 ${size}px Georgia, serif`; }
  g.fillText(a.en, left, a.hi ? 46 : H / 2);
  if (a.hi) {
    // fitted by its measured ink (Devanagari matras and descenders), never cropped: band y 72..118
    let hs = 30; const font = () => `${hs}px "Noto Sans Devanagari", "Nirmala UI", sans-serif`;
    g.font = font();
    while (hs > 14) { const m = g.measureText(a.hi); if (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= 42 && m.width <= right - left - 92) break; hs -= 2; g.font = font(); }
    const m = g.measureText(a.hi);
    g.textBaseline = 'alphabetic'; g.fillStyle = '#e8d3a8';
    g.fillText(a.hi, left, 95 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.textBaseline = 'middle';
  }
  g.textAlign = 'right'; g.font = '600 32px Georgia, serif'; g.fillStyle = '#ffd27a';
  g.fillText(`${a.metres} m`, right, H / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 2.75, 10).translate(0, 1.375, 0);
const capGeo = new THREE.ConeGeometry(0.13, 0.18, 10).translate(0, 2.84, 0);
const armGeo = new THREE.PlaneGeometry(1.4, 0.28);
const postMat = new THREE.MeshStandardMaterial({ name: 'fingerpost_timber', color: '#3a2618', roughness: 0.85 });

function ArmMesh({ arm, y }: { arm: Arm; y: number }) {
  const [front, back] = useMemo(() => {
    const mk = (flip: boolean) => {
      const map = armTexture(arm, flip);
      return new THREE.MeshStandardMaterial({ name: 'fingerpost_arm', map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35, roughness: 0.8, alphaTest: 0.5, transparent: false });
    };
    return [mk(false), mk(true)];
  }, [arm]);
  useEffect(() => () => { for (const m of [front, back]) { m.map?.dispose(); m.dispose(); } }, [front, back]);
  // local +x along the arm towards the place: rotation.y = bearing - 90 degrees
  const r = wrap(arm.bearing - Math.PI / 2), dx = Math.sin(arm.bearing) * 0.72, dz = Math.cos(arm.bearing) * 0.72;
  return (
    <group position={[dx, y, dz]} rotation={[0, r, 0]}>
      <mesh geometry={armGeo} material={front} position={[0, 0, 0.012]} />
      <mesh geometry={armGeo} material={back} position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]} />
    </group>
  );
}

// every post stands upright (no rotation), so each instance needs only its position: posts and caps are the same
// geometry and material everywhere (draw-audit, 8 Dec 2026), merged into one InstancedMesh each instead of one pair of
// draw calls per post (town-wide, not just this view: unchanged look, each post identically placed).
function PostsAndCaps({ posts }: { posts: Post[] }) {
  const postRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (const ref of [postRef, capRef]) {
      const inst = ref.current;
      if (!inst) continue;
      posts.forEach((p, i) => { m.makeTranslation(p.x, 0, p.z); inst.setMatrixAt(i, m); });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }
  }, [posts]);
  if (!posts.length) return null;
  return (
    <>
      <instancedMesh ref={postRef} args={[postGeo, postMat, posts.length]} />
      <instancedMesh ref={capRef} args={[capGeo, postMat, posts.length]} />
    </>
  );
}

export function Fingerposts({ posts }: { posts: Post[] }) {
  return (
    <group name="fingerposts">
      <PostsAndCaps posts={posts} />
      {posts.map((p) => (
        <group key={p.id} position={[p.x, 0, p.z]}>
          {p.arms.map((a, i) => <ArmMesh key={a.en} arm={a} y={2.45 - i * 0.34} />)}
        </group>
      ))}
    </group>
  );
}
