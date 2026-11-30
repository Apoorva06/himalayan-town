import { useEffect, useState } from 'react';
import { player } from '../player/input';

/** Dev builds only: the backquote key toggles the overlay and a coordinate readout. */
export function useDebugToggle() {
  const [on, setOn] = useState(false);
  const [coords, setCoords] = useState('');
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Backquote') setOn((v) => !v); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setCoords(`debug  x ${player.x.toFixed(1)}  z ${player.z.toFixed(1)}`), 200);
    return () => window.clearInterval(id);
  }, [on]);
  return { on, coords };
}
