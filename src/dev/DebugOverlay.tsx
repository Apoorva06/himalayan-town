import { Line } from '@react-three/drei';
import { BOXES, CIRCLES } from '../physics/collision';
import { LOCATIONS } from '../world/config/locations';

const ring = (x: number, z: number, r: number, y: number): [number, number, number][] =>
  Array.from({ length: 33 }, (_, i) => [x + Math.cos((i / 32) * Math.PI * 2) * r, y, z + Math.sin((i / 32) * Math.PI * 2) * r]);

/** Developer view: red = colliders, cyan = location bounds. */
export default function DebugOverlay() {
  return (
    <group name="debug-overlay">
      {BOXES.map((b, i) => (
        <Line key={`b${i}`} color="red" points={[[b.minX, 0.2, b.minZ], [b.maxX, 0.2, b.minZ], [b.maxX, 0.2, b.maxZ], [b.minX, 0.2, b.maxZ], [b.minX, 0.2, b.minZ]]} />
      ))}
      {CIRCLES.map((c, i) => <Line key={`c${i}`} color="red" points={ring(c.x, c.z, c.r, 0.2)} />)}
      {LOCATIONS.map((l) => l.bounds.kind === 'circle' && <Line key={l.id} color="cyan" points={ring(l.position.x, l.position.z, l.bounds.r, 0.4)} />)}
    </group>
  );
}
