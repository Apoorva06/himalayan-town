import { useMemo } from 'react';
import * as THREE from 'three';
import { STREAM_HOLE } from '../config/cafeStream';

/** The flat snow plane with the stream's trench cut out of it. The plane is rotated, so the shape's y is -z. */
function groundGeometry() {
  const shape = new THREE.Shape([new THREE.Vector2(-250, -250), new THREE.Vector2(250, -250), new THREE.Vector2(250, 250), new THREE.Vector2(-250, 250)]);
  shape.holes.push(new THREE.Path(STREAM_HOLE.map(([x, z]) => new THREE.Vector2(x, -z))));
  return new THREE.ShapeGeometry(shape);
}

export function Ground() {
  const path = '#b7a594';
  const geometry = useMemo(() => groundGeometry(), []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} geometry={geometry}>
        <meshStandardMaterial color="#e9e7f0" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[16, 48]} />
        <meshStandardMaterial color="#c9b8a6" />
      </mesh>
      {[
        [0, 32, 7, 32, 0], [0, -12, 5, 24, 0], [-21, 1, 30, 4, 0], [21, 1, 30, 4, 0],
        [-17, 28, 4, 26, 0], [17, 28, 4, 26, 0], [25, -9, 4, 18, 0], [-26, -18, 3.5, 36, 0],
        [2, -60, 50, 2.5, 0],
      ].map(([x, z, w, l], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, z]}>
          <planeGeometry args={[w, l]} />
          <meshStandardMaterial color={path} />
        </mesh>
      ))}
    </>
  );
}
