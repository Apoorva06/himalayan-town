/**
 * Dev server only (placement tool with ?terrain=1): "Rebuild terrain" sends the buildings as they stand now to the
 * terrain generator (vite.config.ts → tools/terrain/build_terrain.py) and reloads the page when the new terrain is written.
 * Between rebuilds, a moved building already stands at the terrain's height under its centre (its stone skirt covers the
 * rest); the rebuild gives it its own flat pad, banks and walls.
 */
import { useState } from 'react';
import { useTown } from '../town/store';

export function RebuildButton() {
  const [state, setState] = useState<string>('Rebuild terrain');
  const run = async () => {
    setState('Rebuilding… (about a minute)');
    try {
      const res = await fetch('/__terrain/rebuild', { method: 'POST', body: JSON.stringify({ buildings: useTown.getState().buildings }) });
      const out = await res.json();
      if (!out.ok) { setState(`Failed: ${String(out.error).slice(0, 80)}`); return; }
      setState(`Rebuilt in ${out.seconds} s, reloading…`);
      setTimeout(() => window.location.reload(), 600);
    } catch (e) { setState(`Failed: ${(e as Error).message}`); }
  };
  return (
    <button onClick={run} style={{ position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', padding: '6px 12px', borderRadius: 14, border: '1px solid #f3e9d855', background: '#1d1b3acc', color: '#f3e9d8', font: '13px Georgia, serif', cursor: 'pointer' }}>
      {state}
    </button>
  );
}
