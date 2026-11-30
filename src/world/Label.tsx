import { Billboard, Text } from '@react-three/drei';

export function Label({ position, text, soon }: { position: [number, number, number]; text: string; soon?: boolean }) {
  return (
    <Billboard position={position}>
      <Text fontSize={1.1} color={soon ? '#cfc6e8' : '#ffffff'} outlineWidth={0.06} outlineColor="#2b2140" anchorX="center">
        {soon ? `${text} (coming)` : text}
      </Text>
    </Billboard>
  );
}
