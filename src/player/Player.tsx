import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Avatar } from './Avatar';
import { input, player, playerMotion } from './input';
import { seatStep } from './seat';
import { blocked } from '../physics/collision';
import { slideMove } from '../physics/move';
import { stepMotion, unstick, type Motion } from './movement';
import { bakeStep, escapeFrom, helpAxes, inPocket, requestStop } from '../nav/walkHelp';
import { applyShot } from './cameraShot';
import { followGround, groundHeight } from '../physics/ground';
import { terrainFrame } from '../world/terrain/terrain';
import { MOVEMENT } from '../world/config/movement';
import { PARAMS, POSE, TEST } from '../app/testMode';
import { SPAWN } from '../world/config/landmarks';
import { cafeView } from '../world/buildings/mountainTable/view';
import { icView } from '../world/buildings/internationalCafe/view';
import { stepCamera, EYE, type CameraState } from './cameraRig';
import { useSettings } from '../app/settings/store';

// the rigged body (bonfire brief: sitting and gestures need a skeleton): on in the town with the bonfires (8 Dec 2026);
// &bonfire=0 (or &body=box) gives the earlier box avatar
const RIG = PARAMS.get('town') === 'new' ? PARAMS.get('bonfire') !== '0' && PARAMS.get('body') !== 'box' : PARAMS.get('body') === 'rig';
const RigBody = RIG ? lazy(() => import('./RigBody').then((m) => ({ default: m.RigBody }))) : null;

export function Player() {
  const rig = useRef<CameraState>({ pos: { x: 0, y: EYE, z: 0 }, swing: 0, room: null, mode: 'close' });
  const pitch = useRef(0);
  const body = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const walkTime = useRef(0);
  const motion = useRef<Motion>({ speed: 0, turn: 0 });
  const frameNo = useRef(0);
  const stuckT = useRef(0), lastPos = useRef({ x: 0, z: 0 }), lastCheck = useRef(0); // pocket check twice a second, whatever the frame rate
  const nudge = useRef<{ from: [number, number]; to: [number, number]; t: number } | null>(null);
  const groundY = useRef(0);
  const { camera } = useThree();
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => { input.walking = true; return () => { input.walking = false; input.lookYaw = 0; input.lookPitch = 0; }; }, []);
  useEffect(() => {
    const start = POSE ?? SPAWN;
    player.x = start.x;
    player.z = start.z;
    player.heading = start.heading;
    camera.position.set(start.x - Math.sin(start.heading) * 3, 2.2, start.z - Math.cos(start.heading) * 3);
    rig.current = { pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, swing: 0, room: null, mode: 'close' };
    // test mode only: lets the camera scripts turn the player by a known angle
    if (TEST) (window as unknown as { __heading?: () => number }).__heading = () => player.heading;
    // test mode only: lets the walkthrough script steer to places instead of holding keys for a guessed time
    if (TEST) (window as unknown as { __player?: () => { x: number; z: number; heading: number } }).__player = () => ({ x: player.x, z: player.z, heading: player.heading });
    // test mode only (stabilisation diagnostics): place the visitor, drive the inputs, record every frame
    if (TEST) Object.assign(window, { __nav: { player, input, blocked, rec: null as number[][] | null } });
  }, [camera]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    // walking help (prototype, ?assist=1): a clicked route or gentle road-following, through the same axes; manual input wins
    bakeStep();
    const axes = helpAxes(player.x, player.z, player.heading, Math.max(-1, Math.min(1, input.forward + input.joyForward)), Math.max(-1, Math.min(1, input.turn + input.joyTurn)), input.stop);
    input.stop = false;
    const forward = Math.max(-1, Math.min(1, axes.forward));
    const turn = Math.max(-1, Math.min(1, axes.turn));
    // speeds, easing and turning from src/world/config/movement.ts (stabilisation C1)
    // sitting (seat.ts): the seat holds the body; any movement input stands up smoothly first
    const seated = seatStep(dt, Math.abs(input.forward + input.joyForward) > 0.01 || Math.abs(input.turn + input.joyTurn) > 0.01);
    if (seated) { player.x = seated.x; player.z = seated.z; player.heading = seated.heading; motion.current = { speed: 0, turn: 0 }; requestStop(); } // sitting ends a continuous walk
    else motion.current = stepMotion(motion.current, { forward, turn, run: input.run || input.joyRun }, dt);
    if (!seated) player.heading += motion.current.turn * dt;
    const speed = motion.current.speed;
    // stuck inside something (a venue loaded round the visitor, a moved building): step out to the nearest free spot (C2)
    if (!seated && frameNo.current++ % 15 === 0) { const free = unstick(player.x, player.z, blocked); if (free) { player.x = free.x; player.z = free.z; } }
    // zero stuck spots (7 Dec 2026): if the visitor means to move (keys, a route, a continuous walk) but has not got
    // anywhere for 1.5 s, or stands in a pocket of the map one cannot walk out of, ease them (0.35 s, not a jump) to the
    // nearest open spot of the town's walkable area
    const trying = !seated && Math.abs(axes.forward) > 0.05;
    stuckT.current = trying && Math.hypot(player.x - lastPos.current.x, player.z - lastPos.current.z) < 0.02 * Math.max(1, dt * 60) ? stuckT.current + dt : 0;
    lastPos.current = { x: player.x, z: player.z };
    if (!seated && !nudge.current && (stuckT.current > 1.5 || (performance.now() - lastCheck.current > 500 && ((lastCheck.current = performance.now()), inPocket(player.x, player.z) || blocked(player.x, player.z))))) {
      const to = escapeFrom(player.x, player.z);
      if (to && Math.hypot(to[0] - player.x, to[1] - player.z) > 0.05) nudge.current = { from: [player.x, player.z], to, t: 0 };
      stuckT.current = 0;
    }
    if (nudge.current) {
      const n = nudge.current; n.t = Math.min(1, n.t + dt / 0.35);
      const k = n.t * n.t * (3 - 2 * n.t);
      player.x = n.from[0] + (n.to[0] - n.from[0]) * k; player.z = n.from[1] + (n.to[1] - n.from[1]) * k;
      if (n.t >= 1) nudge.current = null;
    }
    if (!seated) {
      const nx = player.x + Math.sin(player.heading) * speed * dt;
      const nz = player.z + Math.cos(player.heading) * speed * dt;
      // slide along walls and round corners instead of stalling (src/physics/move.ts; café access audit, 2 Dec 2026)
      [player.x, player.z] = slideMove(player.x, player.z, nx - player.x, nz - player.z, blocked);
    }

    // the ground under the visitor (fix 9: temple steps and platform, later terrain), followed smoothly
    groundY.current = followGround(groundY.current, groundHeight(player.x, player.z), dt);
    const gy = groundY.current;
    terrainFrame.playerGround = gy; // W01: the town camera's hillside and building checks count from here
    playerMotion.speed = speed; playerMotion.turn = motion.current.turn; playerMotion.groundY = gy;
    body.current.position.set(player.x, gy, player.z);
    body.current.rotation.y = player.heading;

    const moving = Math.abs(speed) > 0.05;
    walkTime.current += Math.abs(speed) * MOVEMENT.stride * dt; // the legs keep pace with the ground
    const swing = moving ? Math.sin(walkTime.current) * 0.6 * Math.min(1, Math.abs(speed) / MOVEMENT.walk) : 0;
    legL.current.rotation.x = swing;
    legR.current.rotation.x = -swing;

    // the town-wide camera rig (cameraRig.ts): close, first person or overhead; kept out of walls, roofs and ceilings
    const mode = useSettings.getState().cameraMode;
    pitch.current = Math.max(-0.6, Math.min(0.75, pitch.current + input.look * 1.2 * dt));
    if (mode !== 'first') pitch.current *= 1 - Math.min(1, dt * 3); // back to level outside first person
    // drag to look round (assisted walking): an offset to the camera's angle and pitch; 2 s after the last drag, while
    // walking, it eases back behind the visitor (standing still, the view stays where it was left)
    if (Math.abs(speed) > 0.1 && performance.now() - input.lookAt > 2000) {
      const k = 1 - Math.exp(-dt * 2.5);
      input.lookYaw -= input.lookYaw * k; input.lookPitch -= input.lookPitch * k;
    }
    const view = input.lookYaw ? { x: player.x, z: player.z, heading: player.heading + input.lookYaw } : player;
    const r = stepCamera(rig.current, view, mode, dt, Math.max(-0.6, Math.min(0.75, pitch.current + input.lookPitch)));
    rig.current = r.state;
    cafeView.hideRoof = r.frame.hideRoof && r.frame.room?.id === 'mountainTable';
    icView.hideRoof = r.frame.hideRoof && r.frame.room?.id === 'internationalCafe';
    body.current.visible = !r.frame.hideAvatar;
    // the rig works above the ground the visitor stands on; lift it to that ground
    camera.position.set(r.frame.pos.x, r.frame.pos.y + gy, r.frame.pos.z);
    look.set(r.frame.look.x, r.frame.look.y + gy, r.frame.look.z);
    applyShot(camera.position, look, dt); // a framed moment (the wish's bloom close-up), eased in and out
    camera.lookAt(look);
    if (TEST) {
      const rec = (window as unknown as { __nav?: { rec: number[][] | null } }).__nav?.rec;
      if (rec) rec.push([performance.now(), rawDt * 1000, player.x, player.z, player.heading, r.frame.pos.x, r.frame.pos.y, r.frame.pos.z, r.frame.hideAvatar ? 1 : 0, gy]);
    }
    // priority -1: runs before the buildings' frame code, so a roof hidden for this camera is hidden in this same frame
    // (with the default order the overhead view showed one frame from inside the roof). Negative keeps automatic rendering.
  }, -1);

  return (
    <group ref={body}>
      <group visible={!RigBody}><Avatar legL={legL} legR={legR} /></group>
      {RigBody && <Suspense fallback={null}><RigBody /></Suspense>}
    </group>
  );
}
