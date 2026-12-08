import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/**
 * A venue name board with its purpose line (signage standard kinds 1 + 2; stabilisation fix 10), for venues whose entrance
 * has none yet (the Kashmiri Courtyard, the temple). Carved board on two deodar posts: name in cream (English, Hindi below
 * when approved), the purpose line smaller; faint glow at night, no lamp of its own. Data: signage.json `boards`.
 */
export interface Board { id: string; x: number; z: number; rot: number; en: string; hi: string; purpose: string }

function boardTexture(b: Board): THREE.CanvasTexture {
  const W = 1024, H = 448, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a3020'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#c9a66b'; g.lineWidth = 10; g.strokeRect(14, 14, W - 28, H - 28);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f6e7c8';
  let size = 104; g.font = `700 ${size}px Georgia, serif`;
  while (g.measureText(b.en).width > W - 220 && size > 44) { size -= 4; g.font = `700 ${size}px Georgia, serif`; }
  g.fillText(b.en, W / 2, b.hi ? 140 : 170);
  if (b.hi) {
    // fitted by its measured ink (Devanagari matras and descenders), never cropped: band y 200..290
    let hs = 64; const font = () => `${hs}px "Noto Sans Devanagari", "Nirmala UI", sans-serif`;
    g.font = font();
    while (hs > 24) { const m = g.measureText(b.hi); if (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= 82 && m.width <= W - 220) break; hs -= 2; g.font = font(); }
    const m = g.measureText(b.hi);
    g.textBaseline = 'alphabetic'; g.fillStyle = '#e8d3a8';
    g.fillText(b.hi, W / 2, 245 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.textBaseline = 'middle';
  }
  g.font = 'italic 52px Georgia, serif'; g.fillStyle = '#ffd27a';
  g.fillText(b.purpose, W / 2, b.hi ? 345 : 315);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const postGeo = new THREE.BoxGeometry(0.12, 2.3, 0.12).translate(0, 1.15, 0);
const boardGeo = new THREE.BoxGeometry(1.9, 0.83, 0.06);
const wood = new THREE.MeshStandardMaterial({ name: 'nameboard_timber', color: '#3a2618', roughness: 0.85 });

function OneBoard({ b }: { b: Board }) {
  const face = useMemo(() => { const map = boardTexture(b); return new THREE.MeshStandardMaterial({ name: 'nameboard_face', map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3, roughness: 0.8 }); }, [b]);
  useEffect(() => () => { face.map?.dispose(); face.dispose(); }, [face]);
  // box faces: +x, -x, +y, -y, +z (front), -z (back)
  const mats = useMemo(() => [wood, wood, wood, wood, face, face], [face]);
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.rot, 0]}>
      <mesh geometry={boardGeo} material={mats} position={[0, 1.75, 0]} />
    </group>
  );
}

// the two posts of every board are the same geometry and the same material everywhere (draw-audit, 8 Dec 2026): one
// InstancedMesh for all of them (2 per board) instead of 2 draw calls per board; unchanged look, each post at the exact
// transform its own board's position and rotation already gave it.
function PostsInstanced({ boards }: { boards: Board[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = boards.length * 2;
  useLayoutEffect(() => {
    const inst = ref.current;
    if (!inst) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    boards.forEach((b, i) => {
      e.set(0, b.rot, 0);
      q.setFromEuler(e);
      for (const side of [-1, 1]) {
        v.set(side * 0.85, 0, 0).applyEuler(e);
        v.x += b.x; v.z += b.z;
        m.compose(v, q, s);
        inst.setMatrixAt(i * 2 + (side === -1 ? 0 : 1), m);
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [boards]);
  if (!count) return null;
  return <instancedMesh ref={ref} args={[postGeo, wood, count]} />;
}

export function NameBoards({ boards }: { boards: Board[] }) {
  return (
    <group name="nameboards">
      <PostsInstanced boards={boards} />
      {boards.map((b) => <OneBoard key={b.id} b={b} />)}
    </group>
  );
}
