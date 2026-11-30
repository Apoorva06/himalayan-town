/** The forest exactly as it was before instancing (one mesh per tree part). Benchmark comparison only. */
import { C } from '../../src/world/config/palette';
import { TREES } from '../../src/world/config/trees';

function Deodar({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[0.2, 0.32, 2]} />
        <meshStandardMaterial color="#3a2416" />
      </mesh>
      <mesh position={[0, 3, 0]}>
        <coneGeometry args={[2, 3.2, 8]} />
        <meshStandardMaterial color={C.pine} />
      </mesh>
      <mesh position={[0, 4.8, 0]}>
        <coneGeometry args={[1.5, 2.8, 8]} />
        <meshStandardMaterial color="#244432" />
      </mesh>
      <mesh position={[0, 6.4, 0]}>
        <coneGeometry args={[0.9, 2.2, 8]} />
        <meshStandardMaterial color="#e9eef2" />
      </mesh>
    </group>
  );
}

export function ClassicForest() {
  return <>{TREES.map((t, i) => <Deodar key={i} {...t} />)}</>;
}
