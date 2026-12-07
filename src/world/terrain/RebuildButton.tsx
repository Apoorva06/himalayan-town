/**
 * Dev server only. RebuildButton (placement tool with ?terrain=1): "Rebuild terrain" sends the buildings as they stand now to the
 * terrain generator (vite.config.ts → tools/terrain/build_terrain.py) and reloads the page when the new terrain is written.
 * Between rebuilds, a moved building already stands at the terrain's height under its centre (its stone skirt covers the
 * rest); the rebuild gives it its own flat pad, banks and walls.
 */
import { useState } from 'react';
import { useTown } from '../town/store';
import { TERRAIN_VARIANT, type TerrainVariant } from './terrain';

export function RebuildButton() {
  const [state, setState] = useState<string>(`Rebuild terrain ${TERRAIN_VARIANT}`);
  const run = async () => {
    setState('Rebuilding… (about a minute)');
    try {
      const res = await fetch('/__terrain/rebuild', { method: 'POST', body: JSON.stringify({ buildings: useTown.getState().buildings, terrain: TERRAIN_VARIANT }) });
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

/** Dev toggle (terrain on): switch between terrain variants A and B (the page reloads with ?terrainVariant=…). */
export function TerrainVariantToggle() {
  const go = (v: TerrainVariant) => {
    const u = new URL(window.location.href);
    u.searchParams.set('terrainVariant', v);
    window.location.href = u.toString();
  };
  const btn = (on: boolean) => ({ padding: '5px 10px', border: '1px solid #f3e9d855', cursor: 'pointer', font: '13px Georgia, serif',
    background: on ? '#f28c28' : '#1d1b3acc', color: on ? '#3b1406' : '#f3e9d8' });
  return (
    <div style={{ position: 'fixed', top: 12, right: 150, display: 'flex', gap: 0, borderRadius: 14, overflow: 'hidden' }} data-testid="terrain-variant">
      <button style={btn(TERRAIN_VARIANT === 'A')} onClick={() => go('A')} title="Terrain A: moderate">Terrain A</button>
      <button style={btn(TERRAIN_VARIANT === 'B')} onClick={() => go('B')} title="Terrain B: moderately steeper">Terrain B</button>
    </div>
  );
}
