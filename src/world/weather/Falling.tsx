import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '../seeded';
import { TEST } from '../../app/testMode';

export function Falling({ count, color, size, speed, area, height = 35 }: {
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
    if (TEST) return;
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
