import { groundY } from '../terrain/terrain';
import { Text } from '@react-three/drei';
import { C } from '../config/palette';
import { StringLights } from './StringLights';

export function Entrance() {
  return (
    <group position={[0, groundY(0, 50), 50]}>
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
