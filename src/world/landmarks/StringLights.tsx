import { useMemo } from 'react';
import * as THREE from 'three';

export function StringLights({ from, to, sag = 0.8, n = 16 }: {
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
