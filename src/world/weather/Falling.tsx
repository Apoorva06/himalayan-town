import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '../seeded';
import { TEST } from '../../app/testMode';

/**
 * Falling snow. `covered` (optional, stabilisation 7 Dec 2026): where a flake is under a roof (inside a building), it is not
 * drawn there (moved below the ground until it falls clear), so no snow falls inside rooms or shops.
 */
export function Falling({ count, color, size, speed, area, height = 35, covered }: {
  count: number; color: string; size: number; speed: number; area: [number, number, number, number]; height?: number;
  covered?: (x: number, y: number, z: number) => boolean;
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
  const realY = useMemo(() => Float32Array.from({ length: count }, (_, i) => positions[i * 3 + 1]), [count, positions]);
  useFrame((_, dt) => {
    const p = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    if (TEST) {
      // still frames for tests, but the indoor rule applies
      if (covered) { for (let i = 0; i < count; i++) p.setY(i, covered(p.getX(i), realY[i], p.getZ(i)) ? -100 : realY[i]); p.needsUpdate = true; }
      return;
    }
    for (let i = 0; i < count; i++) {
      let y = realY[i] - dt * speed;
      if (y < 0) y = height;
      realY[i] = y;
      const x = p.getX(i) + Math.sin(y * 0.7 + i) * dt * 0.25;
      p.setX(i, x);
      p.setY(i, covered && covered(x, y, p.getZ(i)) ? -100 : y);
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
