import { useMemo } from 'react';
import { seeded } from '../seeded';

export function Spring({ position }: { position: [number, number, number] }) {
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
