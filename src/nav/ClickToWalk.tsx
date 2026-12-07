import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { player } from '../player/input';
import { currentTarget, walkTo } from './walkHelp';
import { TEST } from '../app/testMode';

/**
 * Click or tap the ground to walk there (PROTOTYPE, ?assist=1). A press that moves under 6 px and lasts under 300 ms is a
 * click; anything else is left alone (drags, the joystick, buttons). The ground under the pointer is the town's ground
 * plane (y = 0; the ground-height provider replaces this when terrain arrives). A soft ring marks the target until arrival.
 */
export function ClickToWalk() {
  const { gl, camera } = useThree();
  const ring = useRef<THREE.Mesh>(null);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; t: number } | null = null;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 300) { down = null; return; }
      down = null;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (hit && hit.distanceTo(camera.position) < 80) walkTo([player.x, player.z], [hit.x, hit.z]);
    };
    // test only: walk to a point as a tap would (for points hidden behind something on screen)
    if (TEST) (window as unknown as { __walkTo?: (x: number, z: number) => boolean }).__walkTo = (x, z) => walkTo([player.x, player.z], [x, z]);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); };
  }, [gl, camera, ray, plane]);
  useFrame(({ clock }) => {
    const t = currentTarget(), m = ring.current;
    if (!m) return;
    m.visible = !!t;
    if (t) { m.position.set(t[0], 0.06, t[1]); const s = 1 + 0.08 * Math.sin(clock.elapsedTime * 4); m.scale.set(s, s, s); }
  });
  return (
    <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={2}>
      <ringGeometry args={[0.28, 0.4, 32]} />
      <meshBasicMaterial color="#ffd27a" transparent opacity={0.75} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
