import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TEST } from '../../app/testMode';

export function Bonfire({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const flame = useRef<THREE.Group>(null!);
  const light = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    if (TEST) return;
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
