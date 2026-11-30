import { Text } from '@react-three/drei';
import { C } from '../config/palette';

export type HouseProps = {
  position: [number, number, number];
  rotation?: number;
  w?: number;
  d?: number;
  floors?: number;
  sign?: string;
};

export function House({ position, rotation = 0, w = 6, d = 5, floors = 1, sign }: HouseProps) {
  const h = floors * 2.6;
  const bands = Math.floor(h / 0.45);
  const angle = 0.55;
  const roofLen = d / 2 / Math.cos(angle) + 0.5;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {/* stone base */}
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[w + 0.3, 0.6, d + 0.3]} />
        <meshStandardMaterial color="#6f6a66" />
      </mesh>
      {/* alternating timber and stone bands (Kath-Kuni) */}
      {Array.from({ length: bands }).map((_, i) => (
        <mesh key={i} position={[0, 0.6 + i * 0.45 + 0.225, 0]}>
          <boxGeometry args={[i % 2 ? w : w + 0.08, 0.45, i % 2 ? d : d + 0.08]} />
          <meshStandardMaterial color={i % 2 ? C.stone : C.timber} />
        </mesh>
      ))}
      {/* windows and carved door */}
      {Array.from({ length: floors }).map((_, f) => (
        <group key={f}>
          <mesh position={[-w / 4, 1.6 + f * 2.6, d / 2 + 0.06]}>
            <boxGeometry args={[0.9, 0.9, 0.1]} />
            <meshStandardMaterial color={C.window} emissive={C.window} emissiveIntensity={1.4} />
          </mesh>
          <mesh position={[w / 4, 1.6 + f * 2.6, d / 2 + 0.06]}>
            <boxGeometry args={[0.9, 0.9, 0.1]} />
            <meshStandardMaterial color={C.window} emissive={C.window} emissiveIntensity={1.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.4, d / 2 + 0.07]}>
        <boxGeometry args={[1.1, 1.9, 0.12]} />
        <meshStandardMaterial color="#2e1a10" />
      </mesh>
      {/* wooden balcony on two-storey houses */}
      {floors > 1 && (
        <mesh position={[0, 2.75, d / 2 + 0.5]}>
          <boxGeometry args={[w * 0.7, 0.5, 0.9]} />
          <meshStandardMaterial color={C.timber} />
        </mesh>
      )}
      {/* slate roof */}
      <mesh position={[0, 0.6 + h + (d / 4) * Math.tan(angle), d / 4]} rotation={[angle, 0, 0]}>
        <boxGeometry args={[w + 1, 0.18, roofLen]} />
        <meshStandardMaterial color={C.slate} />
      </mesh>
      <mesh position={[0, 0.6 + h + (d / 4) * Math.tan(angle), -d / 4]} rotation={[-angle, 0, 0]}>
        <boxGeometry args={[w + 1, 0.18, roofLen]} />
        <meshStandardMaterial color={C.slate} />
      </mesh>
      {/* snow on the ridge */}
      <mesh position={[0, 0.75 + h + (d / 2) * Math.tan(angle), 0]}>
        <boxGeometry args={[w + 1, 0.15, 0.6]} />
        <meshStandardMaterial color="#f4f4f8" />
      </mesh>
      {sign && (
        <group position={[0, 2.5, d / 2 + 0.15]}>
          <mesh>
            <boxGeometry args={[Math.min(w - 0.4, sign.length * 0.32 + 0.6), 0.6, 0.08]} />
            <meshStandardMaterial color={C.cream} />
          </mesh>
          <Text position={[0, 0, 0.06]} fontSize={0.32} color="#3b2414" anchorX="center" anchorY="middle">
            {sign}
          </Text>
        </group>
      )}
    </group>
  );
}
