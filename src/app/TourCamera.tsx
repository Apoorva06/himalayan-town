import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { TEST } from './testMode';

export function TourCamera() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(45, 32, 70);
  }, [camera]);
  return <OrbitControls target={[0, 0, -5]} maxPolarAngle={1.45} minDistance={8} maxDistance={180} autoRotate={!TEST} autoRotateSpeed={0.35} />;
}
