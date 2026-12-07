import { useEffect } from 'react';
import { SPAWN } from '../world/config/landmarks';

export const input = {
  forward: 0, turn: 0, run: false, joyForward: 0, joyTurn: 0, look: 0,
  /** drag to look round while walking (radians, added to the camera's angle and pitch; eased back by Player) */
  lookYaw: 0, lookPitch: 0, lookAt: 0,
  /** the walking view is on (Player mounted): pointer gestures act only then */
  walking: false,
};
export const player = { ...SPAWN };
/** The visitor's ground speed (m/s) and ground height this frame, for the rigged body (written by Player). */
export const playerMotion = { speed: 0, groundY: 0 };

export function useKeyboard() {
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      input.forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      input.turn = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
      input.run = keys.has('shift');
      input.look = (keys.has('r') ? 1 : 0) - (keys.has('f') ? 1 : 0); // look up and down (first person)
    };
    const down = (e: KeyboardEvent) => {
      // arrow keys used on form controls must not walk the avatar
      if (e.target instanceof HTMLSelectElement || (e.target instanceof HTMLInputElement && e.target.type === 'range')) return;
      keys.add(e.key.toLowerCase());
      update();
    };
    const up = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); update(); };
    const clear = () => { keys.clear(); update(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
}
