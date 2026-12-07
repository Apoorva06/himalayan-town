import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useTown } from '../world/town/store';
import { useGround } from '../world/town/ground';
import { placesNow } from '../world/signage/places';
import { player } from '../player/input';
import { DEG } from '../world/town/layout';

/**
 * The town map (stabilisation fix 10): one button (and the M key) away at all times. Drawn from the same data as the town
 * (the ground's roads and square, the buildings at their live spots, the named places), with "You are here" and the way
 * you face. Plain SVG: no extra draw calls in the 3D view, readable on a phone.
 */
export function TownMap() {
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState({ x: player.x, z: player.z, h: player.heading });
  const buildings = useTown((s) => s.buildings);
  const g = useGround();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key.toLowerCase() === 'm') setOpen((o) => !o);
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setMe({ x: player.x, z: player.z, h: player.heading }), 200);
    return () => window.clearInterval(id);
  }, [open]);
  const box = useMemo(() => {
    const xs = [...g.paths.flatMap((p) => p.points.map((q) => q[0])), ...buildings.map((b) => b.x)];
    const zs = [...g.paths.flatMap((p) => p.points.map((q) => q[1])), ...buildings.map((b) => b.z)];
    const pad = 6;
    return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad };
  }, [g, buildings]);
  const button: CSSProperties = { position: 'fixed', top: 120, right: 16, padding: '10px 18px', borderRadius: 10, border: 'none', background: '#f3e9d8', color: '#3b1406', fontSize: 16, fontWeight: 600, cursor: 'pointer' };
  if (!open) return <button style={button} onClick={() => setOpen(true)} title="Town map (M)" aria-label="Open the town map">Map (M)</button>;
  // north (−z) up: svg x = world x, svg y = world z
  const places = placesNow.list ?? [];
  const colour = (k: string) => (k === 'street' ? '#b9a48a' : k === 'main' ? '#cdbba3' : '#ddd2c2');
  return (
    <div role="dialog" aria-label="Town map" onClick={() => setOpen(false)}
      style={{ position: 'fixed', inset: 0, background: '#0b0d18cc', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#f4efe6', borderRadius: 14, padding: 12, width: 'min(92vw, 900px)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', gap: 6, fontFamily: 'Georgia, serif', color: '#3b1406' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <b style={{ fontSize: 18 }}>Town map</b>
          <span style={{ fontSize: 13 }}>M or Esc to close · the gold arrow is you</span>
          <button onClick={() => setOpen(false)} style={{ ...button, position: 'static', padding: '6px 12px' }}>Close</button>
        </div>
        <svg viewBox={`${box.x0} ${box.z0} ${box.x1 - box.x0} ${box.z1 - box.z0}`} style={{ width: '100%', maxHeight: '78vh', background: '#e9e4da', borderRadius: 8 }}>
          <polygon points={g.square.outline.map((p) => p.join(',')).join(' ')} fill="#d6cdbd" />
          {g.paths.filter((p) => !p.hidden).map((p) => (
            <polyline key={p.name} points={p.points.map((q) => q.join(',')).join(' ')} fill="none" stroke={colour(p.kind)} strokeWidth={p.width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {buildings.map((b) => (
            <rect key={b.id} x={-b.footprint.w / 2} y={-b.footprint.d / 2} width={b.footprint.w} height={b.footprint.d}
              transform={`translate(${b.x} ${b.z}) rotate(${-b.rotationY})`} fill={b.kind === 'house' ? '#a89f94' : b.kind === 'shop' ? '#c98a4b' : '#8c4a2f'} rx={0.4} />
          ))}
          {places.map((p) => (
            <text key={p.id} x={p.x} y={p.z - Math.min(5, p.r * 0.6)} fontSize={2.6} textAnchor="middle" fill="#2b1206" stroke="#f4efe6" strokeWidth={0.6} paintOrder="stroke" fontWeight={700}>{p.en}</text>
          ))}
          <g transform={`translate(${me.x} ${me.z}) rotate(${-me.h / DEG + 180})`}>
            <circle r={2.4} fill="#f28c28" opacity={0.35} />
            <path d="M0,-2.6 L1.6,1.8 L0,0.9 L-1.6,1.8 Z" fill="#f28c28" stroke="#3b1406" strokeWidth={0.3} />
          </g>
        </svg>
      </div>
    </div>
  );
}
