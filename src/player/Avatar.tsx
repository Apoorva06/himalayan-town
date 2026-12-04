import type { RefObject } from 'react';
import * as THREE from 'three';

import { AVATAR_HEIGHT, PLACEHOLDER_HEIGHT } from './avatarSize';

/** Placeholder avatar, drawn 2.08 m tall and scaled to a 1.75 m adult (avatarSize.ts). */
export function Avatar({ legL, legR }: { legL: RefObject<THREE.Group>; legR: RefObject<THREE.Group> }) {
  return (
    <group scale={AVATAR_HEIGHT / PLACEHOLDER_HEIGHT}>
      <group ref={legL} position={[-0.15, 0.85, 0]}>
        <mesh position={[0, -0.42, 0]}>
          <cylinderGeometry args={[0.1, 0.09, 0.85]} />
          <meshStandardMaterial color="#2b2a33" />
        </mesh>
      </group>
      <group ref={legR} position={[0.15, 0.85, 0]}>
        <mesh position={[0, -0.42, 0]}>
          <cylinderGeometry args={[0.1, 0.09, 0.85]} />
          <meshStandardMaterial color="#2b2a33" />
        </mesh>
      </group>
      {/* woollen coat */}
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.28, 0.36, 0.85, 12]} />
        <meshStandardMaterial color="#7a1f2b" />
      </mesh>
      {/* shawl */}
      <mesh position={[0, 1.55, 0]}>
        <torusGeometry args={[0.24, 0.08, 8, 16]} />
        <meshStandardMaterial color="#e7c06a" />
      </mesh>
      <mesh position={[0, 1.85, 0]}>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial color="#b9825c" />
      </mesh>
      {/* Himachali cap */}
      <mesh position={[0, 2.02, 0]}>
        <cylinderGeometry args={[0.2, 0.21, 0.12, 16]} />
        <meshStandardMaterial color="#2f6f6a" />
      </mesh>
      {/* nose shows which way you face */}
      <mesh position={[0, 1.85, 0.2]}>
        <sphereGeometry args={[0.04, 8, 8]} />
        <meshStandardMaterial color="#a8724f" />
      </mesh>
    </group>
  );
}
