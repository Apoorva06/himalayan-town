import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { input, player } from '../player/input';
import { currentTarget, requestStop, walkTo } from './walkHelp';
import { TEST } from '../app/testMode';

/**
 * Pointer gestures while walking (assisted walking, 7 Dec 2026): a click or tap on the ground walks there (a press that
 * moves under 6 px and lasts under 300 ms); a drag looks round (the camera orbits, easing back behind the visitor 2 s after
 * the drag while walking). A second finger cancels both (pinch). The joystick and the buttons are HTML above the canvas,
 * so their touches never reach here. The ground under the pointer is the town's ground
 * plane (y = 0; the ground-height provider replaces this when terrain arrives). A soft ring marks the target until arrival.
 */
export function ClickToWalk() {
  const { gl, camera } = useThree();
  const ring = useRef<THREE.Mesh>(null);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; t: number; lx: number; ly: number; drag: boolean } | null = null;
    const pointers = new Set<number>();
    const onDown = (e: PointerEvent) => {
      pointers.add(e.pointerId);
      // a second finger (pinch) cancels the tap and the drag
      down = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, drag: false } : null;
    };
    const onMove = (e: PointerEvent) => {
      if (!down || !input.walking || pointers.size !== 1) return;
      if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.drag = true;
      if (!down.drag) return;
      // drag to look round (the camera orbits within its arm; the visitor keeps walking where they were going)
      input.lookYaw = Math.max(-2.6, Math.min(2.6, input.lookYaw - (e.clientX - down.lx) * 0.006));
      input.lookPitch = Math.max(-0.5, Math.min(0.7, input.lookPitch - (e.clientY - down.ly) * 0.004));
      input.lookAt = performance.now();
      down.lx = e.clientX; down.ly = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (!down || down.drag || !input.walking || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 300) { down = null; return; }
      down = null;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
      // a click on the avatar (its body: within 0.45 m of its axis, 0-1.9 m up) or at its feet stops a continuous walk
      const o = ray.ray.origin, d = ray.ray.direction, dd = d.x * d.x + d.z * d.z;
      const t = dd > 1e-6 ? Math.max(0, ((player.x - o.x) * d.x + (player.z - o.z) * d.z) / dd) : 0;
      const onBody = Math.hypot(o.x + d.x * t - player.x, o.z + d.z * t - player.z) < 0.45 && o.y + d.y * t > 0 && o.y + d.y * t < 1.9;
      if (onBody || (hit && Math.hypot(hit.x - player.x, hit.z - player.z) < 0.8)) { requestStop(); return; }
      if (hit && hit.distanceTo(camera.position) < 80) walkTo([player.x, player.z], [hit.x, hit.z]);
    };
    // test only: walk to a point as a tap would (for points hidden behind something on screen)
    if (TEST) (window as unknown as { __walkTo?: (x: number, z: number) => boolean }).__walkTo = (x, z) => walkTo([player.x, player.z], [x, z]);
    const onCancel = (e: PointerEvent) => { pointers.delete(e.pointerId); down = null; };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onCancel); };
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
