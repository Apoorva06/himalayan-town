import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, RefObject, PointerEvent as ReactPointerEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky, Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';

/* ---------- helpers ---------- */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const C = {
  timber: '#4a2f1f',
  stone: '#8d8782',
  slate: '#4e5560',
  window: '#ffb84d',
  cream: '#efe3cc',
  pine: '#1f3a2b',
};

/* ---------- Kath-Kuni house ---------- */
type HouseProps = {
  position: [number, number, number];
  rotation?: number;
  w?: number;
  d?: number;
  floors?: number;
  sign?: string;
};

function House({ position, rotation = 0, w = 6, d = 5, floors = 1, sign }: HouseProps) {
  const h = floors * 2.6;
  const bands = Math.floor(h / 0.45);
  const angle = 0.55;
  const roofLen = d / 2 / Math.cos(angle) + 0.5;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {/* stone base */}
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[w + 0.3, 0.6, d + 0.3]} />
        <meshStandardMaterial color="#6f6a66" />
      </mesh>
      {/* alternating timber and stone bands (Kath-Kuni) */}
      {Array.from({ length: bands }).map((_, i) => (
        <mesh key={i} position={[0, 0.6 + i * 0.45 + 0.225, 0]}>
          <boxGeometry args={[i % 2 ? w : w + 0.08, 0.45, i % 2 ? d : d + 0.08]} />
          <meshStandardMaterial color={i % 2 ? C.stone : C.timber} />
        </mesh>
      ))}
      {/* windows and carved door */}
      {Array.from({ length: floors }).map((_, f) => (
        <group key={f}>
          <mesh position={[-w / 4, 1.6 + f * 2.6, d / 2 + 0.06]}>
            <boxGeometry args={[0.9, 0.9, 0.1]} />
            <meshStandardMaterial color={C.window} emissive={C.window} emissiveIntensity={1.4} />
          </mesh>
          <mesh position={[w / 4, 1.6 + f * 2.6, d / 2 + 0.06]}>
            <boxGeometry args={[0.9, 0.9, 0.1]} />
            <meshStandardMaterial color={C.window} emissive={C.window} emissiveIntensity={1.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.4, d / 2 + 0.07]}>
        <boxGeometry args={[1.1, 1.9, 0.12]} />
        <meshStandardMaterial color="#2e1a10" />
      </mesh>
      {/* wooden balcony on two-storey houses */}
      {floors > 1 && (
        <mesh position={[0, 2.75, d / 2 + 0.5]}>
          <boxGeometry args={[w * 0.7, 0.5, 0.9]} />
          <meshStandardMaterial color={C.timber} />
        </mesh>
      )}
      {/* slate roof */}
      <mesh position={[0, 0.6 + h + (d / 4) * Math.tan(angle), d / 4]} rotation={[angle, 0, 0]}>
        <boxGeometry args={[w + 1, 0.18, roofLen]} />
        <meshStandardMaterial color={C.slate} />
      </mesh>
      <mesh position={[0, 0.6 + h + (d / 4) * Math.tan(angle), -d / 4]} rotation={[-angle, 0, 0]}>
        <boxGeometry args={[w + 1, 0.18, roofLen]} />
        <meshStandardMaterial color={C.slate} />
      </mesh>
      {/* snow on the ridge */}
      <mesh position={[0, 0.75 + h + (d / 2) * Math.tan(angle), 0]}>
        <boxGeometry args={[w + 1, 0.15, 0.6]} />
        <meshStandardMaterial color="#f4f4f8" />
      </mesh>
      {sign && (
        <group position={[0, 2.5, d / 2 + 0.15]}>
          <mesh>
            <boxGeometry args={[Math.min(w - 0.4, sign.length * 0.32 + 0.6), 0.6, 0.08]} />
            <meshStandardMaterial color={C.cream} />
          </mesh>
          <Text position={[0, 0, 0.06]} fontSize={0.32} color="#3b2414" anchorX="center" anchorY="middle">
            {sign}
          </Text>
        </group>
      )}
    </group>
  );
}

/* ---------- artisan shop (open front) ---------- */
function Shop({ position, rotation = 0, name, awning, goods }: {
  position: [number, number, number]; rotation?: number; name: string; awning: string; goods: string;
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 1.5, -1.8]}>
        <boxGeometry args={[5, 3, 0.3]} />
        <meshStandardMaterial color={C.timber} />
      </mesh>
      {[-2.4, 2.4].map((x) => (
        <mesh key={x} position={[x, 1.5, 0]}>
          <boxGeometry args={[0.3, 3, 3.9]} />
          <meshStandardMaterial color={C.stone} />
        </mesh>
      ))}
      <mesh position={[0, 3.2, 0]} rotation={[0.25, 0, 0]}>
        <boxGeometry args={[5.6, 0.18, 4.6]} />
        <meshStandardMaterial color={C.slate} />
      </mesh>
      {/* counter and goods */}
      <mesh position={[0, 0.5, 1.3]}>
        <boxGeometry args={[4.4, 1, 0.8]} />
        <meshStandardMaterial color="#6b4430" />
      </mesh>
      {[-1.5, -0.5, 0.5, 1.5].map((x, i) => (
        <mesh key={x} position={[x, 1.2, 1.3]}>
          {i % 2 ? <cylinderGeometry args={[0.22, 0.28, 0.45, 12]} /> : <boxGeometry args={[0.5, 0.35, 0.4]} />}
          <meshStandardMaterial color={goods} />
        </mesh>
      ))}
      {/* cloth awning */}
      <mesh position={[0, 2.6, 2.1]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[5, 0.05, 1.4]} />
        <meshStandardMaterial color={awning} />
      </mesh>
      {/* hanging lantern */}
      <mesh position={[1.9, 2.1, 1.9]}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshBasicMaterial color="#ffd27a" />
      </mesh>
      <group position={[0, 3.55, 2.0]}>
        <mesh>
          <boxGeometry args={[4.2, 0.55, 0.08]} />
          <meshStandardMaterial color={C.cream} />
        </mesh>
        <Text position={[0, 0, 0.06]} fontSize={0.3} color="#3b2414" anchorX="center" anchorY="middle">
          {name}
        </Text>
      </group>
    </group>
  );
}

/* ---------- landmarks ---------- */
function ChristmasTree({ position }: { position: [number, number, number] }) {
  const ornaments = useMemo(() => {
    const r = seeded(7);
    const tiers = [[4, 3], [3.2, 5.5], [2.4, 7.8], [1.5, 9.8]];
    const list: { p: [number, number, number]; c: string }[] = [];
    const colors = ['#ffd27a', '#e23b3b', '#f28c28', '#ffffff', '#7fb7ff'];
    tiers.forEach(([rad, y]) => {
      for (let i = 0; i < 14; i++) {
        const a = r() * Math.PI * 2;
        const k = r();
        const rr = rad * (1 - k) * 0.95;
        list.push({ p: [Math.cos(a) * rr, y - 1.6 + k * 3, Math.sin(a) * rr], c: colors[i % colors.length] });
      }
    });
    return list;
  }, []);
  return (
    <group position={position}>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.4, 0.5, 1.6]} />
        <meshStandardMaterial color={C.timber} />
      </mesh>
      {[[4, 4, 3], [3.2, 3.6, 5.5], [2.4, 3, 7.8], [1.5, 2.4, 9.8]].map(([r, h, y]) => (
        <mesh key={y} position={[0, y, 0]}>
          <coneGeometry args={[r, h, 16]} />
          <meshStandardMaterial color="#1d4a33" />
        </mesh>
      ))}
      {ornaments.map((o, i) => (
        <mesh key={i} position={o.p}>
          <sphereGeometry args={[0.13, 8, 8]} />
          <meshBasicMaterial color={o.c} />
        </mesh>
      ))}
      <mesh position={[0, 11.3, 0]}>
        <octahedronGeometry args={[0.5]} />
        <meshBasicMaterial color="#ffe08a" />
      </mesh>
      <pointLight position={[0, 6, 3]} color="#ffcf7a" intensity={30} distance={22} decay={1.5} />
    </group>
  );
}

function StringLights({ from, to, sag = 0.8, n = 16 }: {
  from: [number, number, number]; to: [number, number, number]; sag?: number; n?: number;
}) {
  const pts = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    return Array.from({ length: n }).map((_, i) => {
      const t = i / (n - 1);
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(Math.PI * t) * sag;
      return p;
    });
  }, [from, to, sag, n]);
  return (
    <group>
      {pts.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.09, 8, 8]} />
          <meshBasicMaterial color={i % 3 ? '#ffd27a' : '#ff9f4a'} />
        </mesh>
      ))}
    </group>
  );
}

function Stage({ position, rotation }: { position: [number, number, number]; rotation: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[8, 0.8, 5]} />
        <meshStandardMaterial color="#6b4430" />
      </mesh>
      <mesh position={[0, 2.8, -2.4]}>
        <boxGeometry args={[8, 4, 0.3]} />
        <meshStandardMaterial color={C.timber} />
      </mesh>
      {[[-3.8, 2.3], [3.8, 2.3], [-3.8, -2.3], [3.8, -2.3]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 2.9, z]}>
          <cylinderGeometry args={[0.15, 0.15, 4.2]} />
          <meshStandardMaterial color="#3a2416" />
        </mesh>
      ))}
      <mesh position={[0, 5.05, 0]}>
        <boxGeometry args={[8.8, 0.2, 5.6]} />
        <meshStandardMaterial color={C.slate} />
      </mesh>
      <Text position={[0, 3.6, -2.2]} fontSize={0.6} color="#ffd27a" anchorX="center">
        Main stage
      </Text>
      <StringLights from={[-3.8, 4.8, 2.4]} to={[3.8, 4.8, 2.4]} sag={0.6} />
      <pointLight position={[0, 3.5, 1]} color="#ffb870" intensity={20} distance={14} decay={1.5} />
    </group>
  );
}

function Bonfire({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const flame = useRef<THREE.Group>(null!);
  const light = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = 1 + Math.sin(t * 11) * 0.09 + Math.sin(t * 6.7) * 0.07;
    flame.current.scale.set(1, f, 1);
    light.current.intensity = (35 + Math.sin(t * 9) * 8) * scale;
  });
  return (
    <group position={position} scale={scale}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, (i * Math.PI) / 4]}>
          <cylinderGeometry args={[0.18, 0.18, 2.2]} />
          <meshStandardMaterial color="#3a2416" />
        </mesh>
      ))}
      <group ref={flame}>
        <mesh position={[0, 1, 0]}>
          <coneGeometry args={[0.7, 1.8, 10]} />
          <meshBasicMaterial color="#ff7a1a" transparent opacity={0.9} />
        </mesh>
        <mesh position={[0, 0.9, 0]}>
          <coneGeometry args={[0.4, 1.3, 10]} />
          <meshBasicMaterial color="#ffd36b" />
        </mesh>
      </group>
      {/* incomplete ring of log benches: a gap invites people in */}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 4, 0.3, Math.sin(a) * 4]} rotation={[0, -a, Math.PI / 2]}>
            <cylinderGeometry args={[0.3, 0.3, 2.2]} />
            <meshStandardMaterial color="#5a3a26" />
          </mesh>
        );
      })}
      <pointLight ref={light} position={[0, 2, 0]} color="#ff9a3c" intensity={35} distance={20} decay={1.5} />
    </group>
  );
}

function Spring({ position }: { position: [number, number, number] }) {
  const rocks = useMemo(() => {
    const r = seeded(21);
    return Array.from({ length: 14 }).map(() => {
      const a = r() * Math.PI * 2;
      const d = 3.6 + r() * 1.2;
      return { p: [Math.cos(a) * d, 0.3, Math.sin(a) * d] as [number, number, number], s: 0.4 + r() * 0.6, moss: r() > 0.5 };
    });
  }, []);
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <circleGeometry args={[3.5, 32]} />
        <meshStandardMaterial color="#5fa8c2" emissive="#1d4c63" roughness={0.1} metalness={0.2} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 5]}>
        <planeGeometry args={[1.6, 6]} />
        <meshStandardMaterial color="#5fa8c2" emissive="#1d4c63" roughness={0.1} />
      </mesh>
      {rocks.map((k, i) => (
        <mesh key={i} position={k.p} scale={k.s}>
          <dodecahedronGeometry args={[1]} />
          <meshStandardMaterial color={k.moss ? '#5d7a4a' : '#7d7a78'} />
        </mesh>
      ))}
      {/* small footbridge over the stream */}
      <mesh position={[0, 0.35, 5.5]}>
        <boxGeometry args={[3, 0.2, 1.6]} />
        <meshStandardMaterial color="#6b4430" />
      </mesh>
      <mesh position={[-4.5, 0.45, -1]} rotation={[0, 0.6, 0]}>
        <boxGeometry args={[2, 0.25, 0.6]} />
        <meshStandardMaterial color="#5a3a26" />
      </mesh>
    </group>
  );
}

function Deodar({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[0.2, 0.32, 2]} />
        <meshStandardMaterial color="#3a2416" />
      </mesh>
      <mesh position={[0, 3, 0]}>
        <coneGeometry args={[2, 3.2, 8]} />
        <meshStandardMaterial color={C.pine} />
      </mesh>
      <mesh position={[0, 4.8, 0]}>
        <coneGeometry args={[1.5, 2.8, 8]} />
        <meshStandardMaterial color="#244432" />
      </mesh>
      <mesh position={[0, 6.4, 0]}>
        <coneGeometry args={[0.9, 2.2, 8]} />
        <meshStandardMaterial color="#e9eef2" />
      </mesh>
    </group>
  );
}

const TREES: { x: number; z: number; s: number }[] = (() => {
  const r = seeded(42);
  const list: { x: number; z: number; s: number }[] = [];
  const clear = (x: number, z: number, cx: number, cz: number, rad: number) => (x - cx) ** 2 + (z - cz) ** 2 < rad * rad;
  for (let i = 0; i < 700 && list.length < 170; i++) {
    const x = (r() - 0.5) * 150;
    const z = -95 + r() * 165;
    const inTown = Math.abs(x) < 38 && z > -46 && z < 54;
    if (inTown || clear(x, z, -22, -53, 10) || clear(x, z, 31, -38, 8) || clear(x, z, 37, -42, 5) || clear(x, z, 29, -56, 7)) continue;
    if (Math.abs(z + 60) < 2.5 && x > -24 && x < 32) continue;
    if (Math.abs(x - 32) < 3 && z < -16 && z > -40) continue;
    if (Math.abs(x + 25) < 3 && z < -30 && z > -50) continue;
    if (Math.abs(x - 30) < 3.5 && z < -36 && z > -60) continue;
    if (x > -26 && x < -6 && z < -48 && z > -64) continue;
    list.push({ x, z, s: 0.8 + r() * 0.7 });
  }
  return list;
})();

function Forest() {
  return <>{TREES.map((t, i) => <Deodar key={i} {...t} />)}</>;
}

function Mountains() {
  const peaks = useMemo(() => {
    const r = seeded(9);
    return Array.from({ length: 16 }).map((_, i) => {
      const a = Math.PI + (i / 15) * Math.PI + (r() - 0.5) * 0.2;
      const d = 150 + r() * 50;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d * 0.9 - 20, r: 30 + r() * 25, h: 45 + r() * 45 };
    });
  }, []);
  return (
    <>
      {peaks.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, p.h / 2, 0]}>
            <coneGeometry args={[p.r, p.h, 7]} />
            <meshStandardMaterial color="#59647d" flatShading />
          </mesh>
          <mesh position={[0, p.h * 0.85, 0]}>
            <coneGeometry args={[p.r * 0.3, p.h * 0.3, 7]} />
            <meshStandardMaterial color="#f2f0f5" flatShading />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Falling({ count, color, size, speed, area, height = 35 }: {
  count: number; color: string; size: number; speed: number; area: [number, number, number, number]; height?: number;
}) {
  const ref = useRef<THREE.Points>(null!);
  const positions = useMemo(() => {
    const r = seeded(count + 3);
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = area[0] + r() * (area[1] - area[0]);
      a[i * 3 + 1] = r() * height;
      a[i * 3 + 2] = area[2] + r() * (area[3] - area[2]);
    }
    return a;
  }, [count, area, height]);
  useFrame((_, dt) => {
    const p = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let y = p.getY(i) - dt * speed;
      if (y < 0) y = height;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(y * 0.7 + i) * dt * 0.25);
    }
    p.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={size} transparent opacity={0.9} depthWrite={false} />
    </points>
  );
}

function Label({ position, text, soon }: { position: [number, number, number]; text: string; soon?: boolean }) {
  return (
    <Billboard position={position}>
      <Text fontSize={1.1} color={soon ? '#cfc6e8' : '#ffffff'} outlineWidth={0.06} outlineColor="#2b2140" anchorX="center">
        {soon ? `${text} (coming)` : text}
      </Text>
    </Billboard>
  );
}

function Ground() {
  const path = '#b7a594';
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[500, 500]} />
        <meshStandardMaterial color="#e9e7f0" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[16, 48]} />
        <meshStandardMaterial color="#c9b8a6" />
      </mesh>
      {[
        [0, 32, 7, 32, 0], [0, -12, 5, 24, 0], [-21, 1, 30, 4, 0], [21, 1, 30, 4, 0],
        [-17, 28, 4, 26, 0], [17, 28, 4, 26, 0], [25, -9, 4, 18, 0], [-26, -18, 3.5, 36, 0],
        [32, -28, 2.5, 22, 0], [2, -60, 50, 2.5, 0],
      ].map(([x, z, w, l], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, z]}>
          <planeGeometry args={[w, l]} />
          <meshStandardMaterial color={path} />
        </mesh>
      ))}
    </>
  );
}

function Entrance() {
  return (
    <group position={[0, 0, 50]}>
      {[-4, 4].map((x) => (
        <mesh key={x} position={[x, 2.5, 0]}>
          <boxGeometry args={[0.6, 5, 0.6]} />
          <meshStandardMaterial color={C.timber} />
        </mesh>
      ))}
      <mesh position={[0, 5.2, 0]}>
        <boxGeometry args={[9.6, 0.8, 0.8]} />
        <meshStandardMaterial color={C.timber} />
      </mesh>
      <Text position={[0, 5.2, 0.45]} fontSize={0.55} color="#ffd27a" anchorX="center" anchorY="middle">
        Welcome · An Indian winter evening
      </Text>
      <StringLights from={[-4, 4.6, 0.5]} to={[4, 4.6, 0.5]} />
    </group>
  );
}

/* ---------- town data (shared by drawing and collisions) ---------- */
const SHOPS = [
  { p: [-8.5, 0, 20], r: Math.PI / 2, name: 'Kutch embroidery', a: '#b8232f', g: '#e7b33a' },
  { p: [-8.5, 0, 28], r: Math.PI / 2, name: 'Channapatna toys', a: '#e0a21a', g: '#d9452b' },
  { p: [-8.5, 0, 36], r: Math.PI / 2, name: 'Jaipur blue pottery', a: '#2457a8', g: '#3f8fd1' },
  { p: [8.5, 0, 20], r: -Math.PI / 2, name: 'Madhubani art', a: '#d9622b', g: '#f2c14e' },
  { p: [8.5, 0, 28], r: -Math.PI / 2, name: 'Dhokra metalwork', a: '#8a5a2b', g: '#b07d3c' },
  { p: [8.5, 0, 36], r: -Math.PI / 2, name: 'Kashmiri papier-mâché', a: '#7a1f2b', g: '#2f6f6a' },
];

const HOUSES: HouseProps[] = [
  { position: [-14, 0, -13], floors: 2 }, { position: [15, 0, -14] },
  { position: [-22, 0, 28], rotation: Math.PI / 2, floors: 2, sign: 'Pattachitra' },
  { position: [-22, 0, 18], rotation: Math.PI / 2, sign: 'Chikankari' },
  { position: [22, 0, 28], rotation: -Math.PI / 2, floors: 2, sign: 'Bamboo & cane' },
  { position: [22, 0, 18], rotation: -Math.PI / 2, sign: 'Winter bakery' },
  { position: [-30, 0, 1], rotation: Math.PI / 2, w: 7, floors: 2, sign: 'Art studio' },
  { position: [31, 0, -4], rotation: -Math.PI / 2, sign: 'Chess & carrom' },
  { position: [31, 0, 6], rotation: -Math.PI / 2, floors: 2, sign: 'Bookshop' },
  { position: [-30, 0, -19], rotation: Math.PI / 2, sign: 'Poems & letters' },
  { position: [-33, 0, -36], rotation: Math.PI / 2, w: 7 },
  { position: [-12, 0, 45], floors: 2 }, { position: [12, 0, 45] },
  { position: [25, 0, -22], w: 10, d: 7, floors: 2, sign: 'International Café' },
];

const PLACES = [
  { name: 'Town entrance', x: 0, z: 48, r: 7 },
  { name: 'Artisan lane', x: 0, z: 28, r: 13 },
  { name: 'Central square', x: 0, z: 0, r: 16 },
  { name: 'Main stage', x: 13, z: -3, r: 6 },
  { name: 'Harsingar courtyard', x: 0, z: -23, r: 7 },
  { name: 'International café', x: 25, z: -16, r: 7 },
  { name: 'Hidden spring', x: 31, z: -38, r: 7 },
  { name: 'Small spring bonfire', x: 37, z: -42, r: 4 },
  { name: 'Main forest bonfire', x: -22, z: -53, r: 9 },
  { name: 'Community courtyard', x: -27, z: -36, r: 7 },
  { name: 'Art studio', x: -26, z: 1, r: 6 },
  { name: 'Café & bookshop lane', x: 27, z: 1, r: 7 },
  { name: 'Poetry lane', x: -25, z: -19, r: 6 },
  { name: 'Forest trail', x: 4, z: -60, r: 12 },
  { name: 'Stargazing terrace', x: 29, z: -56, r: 6 },
];

/* ---------- collisions ---------- */
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
type Circle = { x: number; z: number; r: number };

function boxFor(x: number, z: number, w: number, d: number, rot: number): Box {
  const sideways = Math.abs(Math.sin(rot)) > 0.5;
  const hw = (sideways ? d : w) / 2;
  const hd = (sideways ? w : d) / 2;
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
}

const BOXES: Box[] = [
  ...HOUSES.map((h) => boxFor(h.position[0], h.position[2], (h.w ?? 6) + 0.4, (h.d ?? 5) + 0.4, h.rotation ?? 0)),
  ...SHOPS.map((s) => boxFor(s.p[0], s.p[2] - 0, 5.2, 4, s.r)),
  boxFor(13, -3, 8, 5, -Math.PI / 2), // stage
  { minX: -4.4, maxX: -3.6, minZ: 49.6, maxZ: 50.4 }, // gate posts
  { minX: 3.6, maxX: 4.4, minZ: 49.6, maxZ: 50.4 },
];

const CIRCLES: Circle[] = [
  { x: -5, z: -5, r: 3.6 }, // Christmas tree
  { x: -22, z: -53, r: 1.6 }, // main bonfire
  { x: 37, z: -42, r: 1.0 }, // small bonfire
  { x: 31, z: -38, r: 3.4 }, // spring pool
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
];

const BOUNDS = { minX: -62, maxX: 62, minZ: -82, maxZ: 60 };
const PLAYER_R = 0.45;

function blocked(x: number, z: number) {
  if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
  for (const b of BOXES) {
    if (x > b.minX - PLAYER_R && x < b.maxX + PLAYER_R && z > b.minZ - PLAYER_R && z < b.maxZ + PLAYER_R) return true;
  }
  for (const c of CIRCLES) {
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < (c.r + PLAYER_R) ** 2) return true;
  }
  return false;
}

/* ---------- input shared between keyboard, joystick and player ---------- */
const input = { forward: 0, turn: 0, run: false, joyForward: 0, joyTurn: 0 };
const player = { x: 0, z: 46, heading: Math.PI };

function useKeyboard() {
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      input.forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      input.turn = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
      input.run = keys.has('shift');
    };
    const down = (e: KeyboardEvent) => { keys.add(e.key.toLowerCase()); update(); };
    const up = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); update(); };
    const clear = () => { keys.clear(); update(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
}

/* ---------- avatar and walking ---------- */
function Avatar({ legL, legR }: { legL: RefObject<THREE.Group>; legR: RefObject<THREE.Group> }) {
  return (
    <group>
      <group ref={legL} position={[-0.15, 0.85, 0]}>
        <mesh position={[0, -0.42, 0]}>
          <cylinderGeometry args={[0.1, 0.09, 0.85]} />
          <meshStandardMaterial color="#2b2a33" />
        </mesh>
      </group>
      <group ref={legR} position={[0.15, 0.85, 0]}>
        <mesh position={[0, -0.42, 0]}>
          <cylinderGeometry args={[0.1, 0.09, 0.85]} />
          <meshStandardMaterial color="#2b2a33" />
        </mesh>
      </group>
      {/* woollen coat */}
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.28, 0.36, 0.85, 12]} />
        <meshStandardMaterial color="#7a1f2b" />
      </mesh>
      {/* shawl */}
      <mesh position={[0, 1.55, 0]}>
        <torusGeometry args={[0.24, 0.08, 8, 16]} />
        <meshStandardMaterial color="#e7c06a" />
      </mesh>
      <mesh position={[0, 1.85, 0]}>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial color="#b9825c" />
      </mesh>
      {/* Himachali cap */}
      <mesh position={[0, 2.02, 0]}>
        <cylinderGeometry args={[0.2, 0.21, 0.12, 16]} />
        <meshStandardMaterial color="#2f6f6a" />
      </mesh>
      {/* nose shows which way you face */}
      <mesh position={[0, 1.85, 0.2]}>
        <sphereGeometry args={[0.04, 8, 8]} />
        <meshStandardMaterial color="#a8724f" />
      </mesh>
    </group>
  );
}

function Player() {
  const body = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const walkTime = useRef(0);
  const { camera } = useThree();
  const camPos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    player.x = 0;
    player.z = 46;
    player.heading = Math.PI;
    camera.position.set(0, 5, 54);
  }, [camera]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const forward = Math.max(-1, Math.min(1, input.forward + input.joyForward));
    const turn = Math.max(-1, Math.min(1, input.turn + input.joyTurn));
    player.heading += turn * 2.2 * dt;
    const speed = (input.run ? 8 : 4.5) * forward;
    const nx = player.x + Math.sin(player.heading) * speed * dt;
    const nz = player.z + Math.cos(player.heading) * speed * dt;
    if (!blocked(nx, nz)) {
      player.x = nx;
      player.z = nz;
    } else if (!blocked(nx, player.z)) {
      player.x = nx;
    } else if (!blocked(player.x, nz)) {
      player.z = nz;
    }

    body.current.position.set(player.x, 0, player.z);
    body.current.rotation.y = player.heading;

    const moving = Math.abs(forward) > 0.05;
    walkTime.current += moving ? dt * (input.run ? 12 : 8) : 0;
    const swing = moving ? Math.sin(walkTime.current) * 0.6 : 0;
    legL.current.rotation.x = swing;
    legR.current.rotation.x = -swing;

    camPos.set(
      player.x - Math.sin(player.heading) * 7,
      4,
      player.z - Math.cos(player.heading) * 7,
    );
    camera.position.lerp(camPos, 1 - Math.pow(0.001, dt));
    look.set(player.x, 1.6, player.z);
    camera.lookAt(look);
  });

  return (
    <group ref={body}>
      <Avatar legL={legL} legR={legR} />
    </group>
  );
}

function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const R = 50;

  const move = (e: ReactPointerEvent) => {
    if (active.current !== e.pointerId || !base.current) return;
    const rect = base.current.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    setKnob({ x: dx, y: dy });
    input.joyForward = -dy / R;
    input.joyTurn = -dx / R;
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    input.joyForward = 0;
    input.joyTurn = 0;
  };

  return (
    <div
      ref={base}
      onPointerDown={(e) => { active.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      style={{
        position: 'fixed', left: 24, bottom: 24, width: 120, height: 120, borderRadius: '50%',
        background: 'rgba(243,233,216,0.18)', border: '2px solid rgba(243,233,216,0.5)', touchAction: 'none',
      }}
    >
      <div style={{
        position: 'absolute', left: 60 - 24 + knob.x, top: 60 - 24 + knob.y, width: 48, height: 48,
        borderRadius: '50%', background: 'rgba(242,140,40,0.85)', pointerEvents: 'none',
      }} />
    </div>
  );
}

function nearestPlace() {
  let best = '';
  let bestD = Infinity;
  for (const p of PLACES) {
    const d = Math.hypot(player.x - p.x, player.z - p.z);
    if (d < p.r && d < bestD) { best = p.name; bestD = d; }
  }
  return best;
}

/* ---------- the town ---------- */
function Town() {
  const shops = SHOPS;
  const houses = HOUSES;
  return (
    <>
      <Ground />
      <Entrance />
      {shops.map((s) => (
        <Shop key={s.name} position={s.p as [number, number, number]} rotation={s.r} name={s.name} awning={s.a} goods={s.g} />
      ))}
      {houses.map((h, i) => <House key={i} {...h} />)}
      <ChristmasTree position={[-5, 0, -5]} />
      <Stage position={[13, 0, -3]} rotation={-Math.PI / 2} />
      <StringLights from={[-5, 4.5, 16]} to={[5, 4.5, 16]} />
      <StringLights from={[-5, 4.5, 24]} to={[5, 4.5, 24]} />
      <StringLights from={[-5, 4.5, 32]} to={[5, 4.5, 32]} />
      <Bonfire position={[-22, 0, -53]} />
      <Spring position={[31, 0, -38]} />
      <Bonfire position={[37, 0, -42]} scale={0.6} />
      <Forest />
      <Mountains />
      <Falling count={3500} color="#ffffff" size={0.14} speed={1.3} area={[-70, 70, -90, 70]} />
      <Falling count={160} color="#fff6e6" size={0.32} speed={0.5} area={[-6, 6, -29, -17]} height={8} />
      <Falling count={40} color="#f28c28" size={0.3} speed={0.5} area={[-6, 6, -29, -17]} height={8} />
      <Label position={[-5, 14, -5]} text="Central square" />
      <Label position={[0, 8, 28]} text="Artisan lane" />
      <Label position={[25, 11, -22]} text="International café" />
      <Label position={[-22, 7, -53]} text="Main forest bonfire" />
      <Label position={[31, 6, -38]} text="Hidden spring" />
      <Label position={[0, 7, -23]} text="Harsingar courtyard" soon />
      <Label position={[-33, 8, -36]} text="Community courtyard" soon />
      <Label position={[29, 8, -56]} text="Stargazing terrace" soon />
      <Label position={[2, 6, -62]} text="Forest trail" soon />
    </>
  );
}

function TourCamera() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(45, 32, 70);
  }, [camera]);
  return <OrbitControls target={[0, 0, -5]} maxPolarAngle={1.45} minDistance={8} maxDistance={180} autoRotate autoRotateSpeed={0.35} />;
}

export default function App() {
  const [mode, setMode] = useState<'tour' | 'walk'>('tour');
  const [place, setPlace] = useState('');
  useKeyboard();

  useEffect(() => {
    if (mode !== 'walk') return;
    const id = window.setInterval(() => setPlace(nearestPlace()), 300);
    return () => window.clearInterval(id);
  }, [mode]);

  const button: CSSProperties = {
    position: 'fixed', top: 16, right: 16, padding: '12px 20px', borderRadius: 10, border: 'none',
    background: '#f28c28', color: '#3b1406', fontSize: 16, fontWeight: 600, cursor: 'pointer',
  };

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas camera={{ position: [45, 32, 70], fov: 50, far: 900 }}>
        <Sky sunPosition={[-120, 6, -60]} turbidity={9} rayleigh={3.5} mieCoefficient={0.01} mieDirectionalG={0.9} />
        <fog attach="fog" args={['#caa7a6', 60, 260]} />
        <hemisphereLight args={['#ffcf9e', '#3a2f4a', 0.75]} />
        <directionalLight position={[-60, 25, -30]} intensity={1.3} color="#ffb066" />
        <ambientLight intensity={0.15} />
        <Town />
        {mode === 'tour' ? <TourCamera /> : <Player />}
      </Canvas>

      <div style={{ position: 'fixed', top: 16, left: 16, color: '#f3e9d8', fontFamily: 'Georgia, serif', textShadow: '0 1px 4px #000' }}>
        <div style={{ fontSize: 26 }}>An Indian winter evening</div>
        <div style={{ fontSize: 14, opacity: 0.85 }}>
          {mode === 'tour'
            ? 'Tour · drag to look around, scroll to zoom'
            : 'Walk · W/S or ↑/↓ to move, A/D or ←/→ to turn, Shift to run'}
        </div>
        {mode === 'walk' && place && (
          <div style={{ marginTop: 10, fontSize: 18, color: '#ffd27a' }}>You are at: {place}</div>
        )}
      </div>

      <button style={button} onClick={() => setMode(mode === 'tour' ? 'walk' : 'tour')}>
        {mode === 'tour' ? 'Enter the town' : 'Back to tour'}
      </button>

      {mode === 'walk' && <Joystick />}
    </div>
  );
}
