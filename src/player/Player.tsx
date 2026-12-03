import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Avatar } from './Avatar';
import { input, player } from './input';
import { blocked } from '../physics/collision';
import { POSE } from '../app/testMode';
import { SPAWN } from '../world/config/landmarks';
import { cameraRooms, clampIntoRoom } from './cameraRooms';

export function Player() {
  const body = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const walkTime = useRef(0);
  const { camera } = useThree();
  const camPos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const start = POSE ?? SPAWN;
    player.x = start.x;
    player.z = start.z;
    player.heading = start.heading;
    camera.position.set(start.x - Math.sin(start.heading) * 7, 4, start.z - Math.cos(start.heading) * 7);
  }, [camera]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const forward = Math.max(-1, Math.min(1, input.forward + input.joyForward));
    const turn = Math.max(-1, Math.min(1, input.turn + input.joyTurn));
    player.heading += turn * 2.2 * dt;
    const speed = (input.run ? 8 : 4.5) * forward;
    const nx = player.x + Math.sin(player.heading) * speed * dt;
    const nz = player.z + Math.cos(player.heading) * speed * dt;
    if (!blocked(nx, nz)) {
      player.x = nx;
      player.z = nz;
    } else if (!blocked(nx, player.z)) {
      player.x = nx;
    } else if (!blocked(player.x, nz)) {
      player.z = nz;
    }

    body.current.position.set(player.x, 0, player.z);
    body.current.rotation.y = player.heading;

    const moving = Math.abs(forward) > 0.05;
    walkTime.current += moving ? dt * (input.run ? 12 : 8) : 0;
    const swing = moving ? Math.sin(walkTime.current) * 0.6 : 0;
    legL.current.rotation.x = swing;
    legR.current.rotation.x = -swing;

    camPos.set(
      player.x - Math.sin(player.heading) * 7,
      4,
      player.z - Math.cos(player.heading) * 7,
    );
    // inside a walk-in venue (new town only): a closer camera that stays inside the room and under its ceiling
    const room = cameraRooms.at?.(player.x, player.z);
    if (room) {
      const c = clampIntoRoom(room, player.x - Math.sin(player.heading) * 3.2, player.z - Math.cos(player.heading) * 3.2);
      camPos.set(c.x, Math.min(2.4, room.ceiling - 0.3), c.z);
    }
    camera.position.lerp(camPos, 1 - Math.pow(0.001, dt));
    look.set(player.x, 1.6, player.z);
    camera.lookAt(look);
  });

  return (
    <group ref={body}>
      <Avatar legL={legL} legR={legR} />
    </group>
  );
}
