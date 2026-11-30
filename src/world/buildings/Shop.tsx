import { Text } from '@react-three/drei';
import { C } from '../config/palette';

export function Shop({ position, rotation = 0, name, awning, goods }: {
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
