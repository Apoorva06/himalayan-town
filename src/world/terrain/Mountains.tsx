import { useMemo } from 'react';
import { seeded } from '../seeded';

export function Mountains() {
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
