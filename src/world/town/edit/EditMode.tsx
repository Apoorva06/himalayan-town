/**
 * Developer placement tool, the "one player remote" (V04, ?town=new&edit=1, dev server only: absent from production builds).
 *
 * Select a building by clicking it or from the list; move it on X/Z with the gizmo or the keys, turn it, change a house's
 * look; snap on/off; undo; Save writes the positions back to src/world/config/townBuildings.json through a tiny dev-only
 * endpoint (vite.config.ts), Copy JSON puts the same text on the clipboard.
 *
 * Keys (with a building selected): I/K move north/south, J/L west/east (0.5 m, Alt 0.1 m), U/O turn (5°, Alt 1°),
 * Ctrl+Z undo, Esc deselect. Walking keys (WASD, arrows) still walk.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { applyPlacements, LOOK_IDS, normaliseDeg, serialiseLayout, snap, type LookId, type Placement } from '../layout';
import { TOWN_FILE, useTown } from '../store';
import { LOOK_NAMES } from '../lookMaterials';

/** Venues whose colliders and camera spaces only support quarter turns for now (Mountain Table session): rotation snaps to 90°. */
export const QUARTER_TURN_ONLY = new Set(['mountain_table', 'international_cafe']);

const settings = { snap: true, mode: 'translate' as 'translate' | 'rotate' };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
function useSettings() {
  const [, bump] = useState(0);
  useEffect(() => { const l = () => bump((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return settings;
}

/** The file text Save writes: every building's current placement on top of the loaded file. */
export function currentFileText(): string {
  const edits: Record<string, Placement> = {};
  for (const b of useTown.getState().buildings) edits[b.id] = { x: b.x, z: b.z, rotationY: b.rotationY, look: b.look };
  return serialiseLayout(applyPlacements(TOWN_FILE, edits));
}

/* ---------- in the canvas: pick boxes and the gizmo ---------- */

const pickMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const selectedMaterial = new THREE.MeshBasicMaterial({ color: '#ffcf4a', wireframe: true });

export function EditScene() {
  const buildings = useTown((s) => s.buildings);
  const selected = useTown((s) => s.selected);
  const select = useTown((s) => s.select);
  const opts = useSettings();
  const proxy = useMemo(() => new THREE.Object3D(), []);
  const sel = buildings.find((b) => b.id === selected);
  const dragging = useRef(false);

  useEffect(() => {
    if (sel && !dragging.current) { proxy.position.set(sel.x, 0, sel.z); proxy.rotation.set(0, THREE.MathUtils.degToRad(sel.rotationY), 0); }
  }, [sel, proxy]);

  return (
    <>
      {buildings.map((b) => (
        <mesh key={b.id} position={[b.x, 3, b.z]} rotation-y={THREE.MathUtils.degToRad(b.rotationY)}
          material={b.id === selected ? selectedMaterial : pickMaterial}
          onClick={(e) => { e.stopPropagation(); select(b.id); }}>
          <boxGeometry args={[b.footprint.w, 6, b.footprint.d]} />
        </mesh>
      ))}
      <primitive object={proxy} />
      {sel && (
        <TransformControls object={proxy} mode={opts.mode} showY={opts.mode === 'rotate'} showX={opts.mode === 'translate'} showZ={opts.mode === 'translate'}
          translationSnap={opts.snap ? 0.25 : null} rotationSnap={QUARTER_TURN_ONLY.has(sel.id) ? Math.PI / 2 : opts.snap ? THREE.MathUtils.degToRad(5) : null}
          onMouseDown={() => { dragging.current = true; useTown.getState().checkpoint(); }}
          onMouseUp={() => { dragging.current = false; }}
          onObjectChange={() => {
            useTown.getState().update(sel.id, {
              x: Math.round(proxy.position.x * 100) / 100, z: Math.round(proxy.position.z * 100) / 100,
              rotationY: Math.round(normaliseDeg(THREE.MathUtils.radToDeg(proxy.rotation.y)) * 10) / 10,
            });
          }} />
      )}
    </>
  );
}

/* ---------- on the page: the panel ---------- */

export function EditPanel() {
  const buildings = useTown((s) => s.buildings);
  const selected = useTown((s) => s.selected);
  const history = useTown((s) => s.history.length);
  const { select, update, undo } = useTown.getState();
  const opts = useSettings();
  const [message, setMessage] = useState('');
  const sel = buildings.find((b) => b.id === selected);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); useTown.getState().undo(); return; }
      const s = useTown.getState();
      const b = s.buildings.find((x) => x.id === s.selected);
      if (e.key === 'Escape') { s.select(null); return; }
      if (!b) return;
      const step = e.altKey ? 0.1 : 0.5, turn = e.altKey ? 1 : 5;
      const k = e.key.toLowerCase();
      const move: Record<string, [number, number, number]> = { i: [0, -step, 0], k: [0, step, 0], j: [-step, 0, 0], l: [step, 0, 0], u: [0, 0, turn], o: [0, 0, -turn] };
      const m = move[k];
      if (!m) return;
      e.preventDefault();
      const grid = settings.snap && !e.altKey;
      s.update(b.id, {
        x: grid ? snap(b.x + m[0], 0.25) : Math.round((b.x + m[0]) * 100) / 100,
        z: grid ? snap(b.z + m[1], 0.25) : Math.round((b.z + m[1]) * 100) / 100,
        rotationY: QUARTER_TURN_ONLY.has(b.id)
          ? normaliseDeg(snap(b.rotationY + Math.sign(m[2]) * 90, 90))
          : normaliseDeg(grid ? snap(b.rotationY + m[2], 5) : Math.round((b.rotationY + m[2]) * 10) / 10),
      }, !e.repeat);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  const save = async () => {
    setMessage('Saving…');
    try {
      const res = await fetch('/__town/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: currentFileText() });
      const out = await res.json() as { ok: boolean; error?: string; file?: string };
      setMessage(out.ok ? `Saved to ${out.file}` : `Not saved: ${out.error}`);
    } catch (e) { setMessage(`Not saved: ${(e as Error).message}`); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(currentFileText()); setMessage('JSON copied'); } catch { setMessage('Clipboard not available'); }
  };

  const panel: CSSProperties = { position: 'fixed', top: 70, right: 16, width: 280, maxHeight: '78vh', overflow: 'auto', padding: 12, borderRadius: 10,
    background: '#16142ce8', color: '#f3e9d8', font: '13px system-ui, sans-serif', boxShadow: '0 4px 18px #0008', zIndex: 10 };
  const row: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0' };
  const button: CSSProperties = { padding: '5px 9px', borderRadius: 6, border: '1px solid #f3e9d855', background: '#2b2850', color: '#f3e9d8', cursor: 'pointer' };
  const num = (k: 'x' | 'z' | 'rotationY', v: number) => (
    <input type="number" step={k === 'rotationY' ? 1 : 0.1} value={v} style={{ width: 62 }} aria-label={k}
      onChange={(e) => {
        if (!sel) return;
        const v = Number(e.target.value);
        update(sel.id, { [k]: k === 'rotationY' && QUARTER_TURN_ONLY.has(sel.id) ? normaliseDeg(snap(v, 90)) : v }, true);
      }} />
  );

  return (
    <div style={panel} data-testid="edit-panel">
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Placement tool</div>
      <select style={{ width: '100%' }} value={selected ?? ''} onChange={(e) => select(e.target.value || null)} aria-label="building">
        <option value="">— pick a building (or click one) —</option>
        {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      {sel && (
        <>
          <div style={row}>x {num('x', sel.x)} z {num('z', sel.z)}</div>
          <div style={row}>turn° {num('rotationY', sel.rotationY)}</div>
          {QUARTER_TURN_ONLY.has(sel.id) && <div style={{ fontSize: 11, color: '#ffd27a' }} data-testid="rotation-locked">rotation locked to 90° (camera spaces)</div>}
          {sel.kind === 'house' && (
            <div style={row}>look
              <select value={sel.look ?? ''} onChange={(e) => update(sel.id, { look: (e.target.value || null) as LookId | null }, true)} aria-label="look">
                {LOOK_IDS.map((l) => <option key={l} value={l}>{LOOK_NAMES[l] ?? l}</option>)}
              </select>
            </div>
          )}
          <div style={row}>
            <button style={button} onClick={() => { settings.mode = 'translate'; changed(); }} disabled={opts.mode === 'translate'}>Move</button>
            <button style={button} onClick={() => { settings.mode = 'rotate'; changed(); }} disabled={opts.mode === 'rotate'}>Turn</button>
          </div>
        </>
      )}
      <div style={row}>
        <label><input type="checkbox" checked={opts.snap} onChange={(e) => { settings.snap = e.target.checked; changed(); }} /> Snap (0.25 m, 5°)</label>
      </div>
      <div style={row}>
        <button style={button} onClick={undo} disabled={!history}>Undo ({history})</button>
        <button style={button} onClick={save}>Save</button>
        <button style={button} onClick={copy}>Copy JSON</button>
      </div>
      <div style={{ opacity: 0.75, fontSize: 11, lineHeight: 1.4 }}>
        Keys: I/K/J/L move, U/O turn (Alt = fine), Ctrl+Z undo, Esc deselect. Positions are saved before terrain heights (W01) and trees (W11).
      </div>
      {message && <div style={{ marginTop: 6, color: '#ffd27a' }} data-testid="edit-message">{message}</div>}
    </div>
  );
}
