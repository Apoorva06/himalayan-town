import { Text } from '@react-three/drei';
import { C } from '../config/palette';
import { StringLights } from './StringLights';

export function Stage({ position, rotation }: { position: [number, number, number]; rotation: number }) {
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
