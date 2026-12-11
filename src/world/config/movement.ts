/**
 * How the visitor walks (stabilisation C1, approved 6 Dec 2026). Change the feel here only: Player.tsx and the movement
 * step (src/player/movement.ts) read these values.
 *
 * Before: 4.5 m/s walking and 8 m/s running (about 3x natural), with instant starts and stops. Approved: a brisk but
 * believable 2.4 m/s walk and 5 m/s run (arrival to the square in about 17 s), easing in and out.
 * 11 Dec 2026 (user): no running on screen. The faster pace (Shift, or the joystick pushed to its edge) is a brisk walk
 * the legs can match without sliding: 3.2 m/s.
 */
export const MOVEMENT = {
  /** metres per second */
  walk: 2.4,
  /** the faster pace: a brisk walk, not a run */
  run: 3.2,
  /** walking backwards, as a fraction of the walking speed */
  backwards: 0.6,
  /** seconds to reach full speed from standing, and to stop from full speed */
  accelerate: 0.25,
  decelerate: 0.15,
  /** seconds to change between the walk and the brisk walk */
  paceChange: 0.35,
  /** turning: radians per second at full key press (2.0 = 115 degrees a second) and seconds to reach it */
  turnRate: 2.0,
  turnEase: 0.12,
  /** stride: leg swing (radians of the walk cycle) per metre walked */
  stride: 2.7,
  /** stuck recovery: how far (metres) to look for free ground when the visitor is inside something */
  unstickReach: 1.6,
};
