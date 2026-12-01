import { useEffect } from 'react';
import { SPAWN } from '../world/config/landmarks';

export const input = { forward: 0, turn: 0, run: false, joyForward: 0, joyTurn: 0 };
export const player = { ...SPAWN };
/** Set by multiplayer so arrivals stand apart; used when walk mode starts. */
export const spawnOverride: { value: { x: number; z: number; heading: number } | null } = { value: null };

export function useKeyboard() {
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      input.forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      input.turn = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
      input.run = keys.has('shift');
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
