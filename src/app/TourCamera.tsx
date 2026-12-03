import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { PARAMS, TEST } from './testMode';

// the V04 placement tool (?town=new&edit=1) needs the orbit camera to give way while its gizmo is dragged
const EDIT = PARAMS.get('town') === 'new' && PARAMS.has('edit');
import { useSettings } from './settings/store';

export function TourCamera() {
  const { camera } = useThree();
  const reducedMotion = useSettings((s) => s.reducedMotion);
  useEffect(() => {
    camera.position.set(45, 32, 70);
  }, [camera]);
  return <OrbitControls target={[0, 0, -5]} maxPolarAngle={1.45} minDistance={8} maxDistance={180} autoRotate={!TEST && !reducedMotion && !EDIT} autoRotateSpeed={0.35} makeDefault={EDIT} />;
}
