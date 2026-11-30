import { useEffect } from 'react';

export const input = { forward: 0, turn: 0, run: false, joyForward: 0, joyTurn: 0 };
export const player = { x: 0, z: 46, heading: Math.PI };

export function useKeyboard() {
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      input.forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      input.turn = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
      input.run = keys.has('shift');
    };
    const down = (e: KeyboardEvent) => { keys.add(e.key.toLowerCase()); update(); };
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
