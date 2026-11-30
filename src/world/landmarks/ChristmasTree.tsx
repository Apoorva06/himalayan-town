import { useMemo } from 'react';
import { seeded } from '../seeded';
import { C } from '../config/palette';

export function ChristmasTree({ position }: { position: [number, number, number] }) {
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
