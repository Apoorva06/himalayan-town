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
import { Overlays, scoreColour, setOverlay, useOverlayFlags, useRuleState, type OverlayFlags } from './Overlays';
import { RULES, alignToLane, faceValley } from '../rules';
import ground from '../../config/townGround.json';
import type { Path } from '../dressing';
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

/** Turns the selected building one step (5°, 1° fine; 90° for the quarter-turn venues). sign +1 = anticlockwise seen from above. */
export function turnSelected(sign: 1 | -1, fine = false, record = true): void {
  const s = useTown.getState();
  const b = s.buildings.find((x) => x.id === s.selected);
  if (!b) return;
  const quarter = QUARTER_TURN_ONLY.has(b.id);
  const grid = settings.snap && !fine;
  const step = quarter ? 90 : fine ? 1 : 5;
  const next = quarter ? snap(b.rotationY + sign * 90, 90) : grid ? snap(b.rotationY + sign * step, 5) : Math.round((b.rotationY + sign * step) * 10) / 10;
  s.update(b.id, { rotationY: normaliseDeg(next) }, record);
}

/** Moves the selected building (metres; snapped to 0.25 m unless fine or snap is off). */
export function moveSelected(dx: number, dz: number, fine = false, record = true): void {
  const s = useTown.getState();
  const b = s.buildings.find((x) => x.id === s.selected);
  if (!b) return;
  const grid = settings.snap && !fine;
  const to = (v: number) => (grid ? snap(v, 0.25) : Math.round(v * 100) / 100);
  s.update(b.id, { x: to(b.x + dx), z: to(b.z + dz) }, record);
}

/** Keys typed into a number box stay there; everything else belongs to the tool. */
const typing = (t: EventTarget | null) => t instanceof HTMLInputElement && (t.type === 'number' || t.type === 'text');

/** The file text Save writes: every building's current placement on top of the loaded file. */
export function currentFileText(): string {
  const edits: Record<string, Placement> = {};
  for (const b of useTown.getState().buildings) edits[b.id] = { x: b.x, z: b.z, rotationY: b.rotationY, look: b.look };
  return serialiseLayout(applyPlacements(TOWN_FILE, edits));
}

/* ---------- in the canvas: pick boxes and the gizmo ---------- */

/** Pick boxes about as tall as the building, so a low shop does not catch clicks meant for the building behind it. */
const PICK_HEIGHT: Record<string, number> = { tower_a: 15, house_2f_a: 9, farmhouse_garden: 8, cottage_a: 5.5, granary_a: 4.5 };
const pickHeight = (b: { kind: string; model: string | null; id: string }) =>
  b.kind === 'house' ? PICK_HEIGHT[b.model ?? ''] ?? 7 : b.kind === 'shop' ? 3.6 : b.kind === 'stage' ? 4 : b.id === 'temple' ? 13 : 6.5;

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
        <mesh key={b.id} position={[b.x, pickHeight(b) / 2, b.z]} rotation-y={THREE.MathUtils.degToRad(b.rotationY)}
          material={b.id === selected ? selectedMaterial : pickMaterial}
          onClick={(e) => { e.stopPropagation(); if (e.delta > 5 || dragging.current) return; select(b.id); }}> {/* a drag (the gizmo, the view) is not a pick */}
          <boxGeometry args={[b.footprint.w, pickHeight(b), b.footprint.d]} />
        </mesh>
      ))}
      <primitive object={proxy} />
      <Overlays />
      {sel && (
        <TransformControls object={proxy} mode={opts.mode} size={opts.mode === 'rotate' ? 2.2 : 1.2} showY={opts.mode === 'rotate'} showX={opts.mode === 'translate'} showZ={opts.mode === 'translate'}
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
  const variant = useTown((s) => s.variant);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); useTown.getState().undo(); return; }
      const s = useTown.getState();
      if (e.key === 'Escape') { (document.activeElement as HTMLElement | null)?.blur?.(); s.select(null); return; }
      if (!s.selected) return;
      const k = e.key.toLowerCase();
      const step = e.altKey ? 0.1 : 0.5;
      const moves: Record<string, [number, number]> = { i: [0, -step], k: [0, step], j: [-step, 0], l: [step, 0] };
      if (k !== 'u' && k !== 'o' && !moves[k]) return;
      // a focused list (building or look) would otherwise jump to an option starting with that letter
      e.preventDefault();
      if (e.target instanceof HTMLSelectElement) e.target.blur();
      if (k === 'u' || k === 'o') turnSelected(k === 'u' ? 1 : -1, e.altKey, !e.repeat);
      else moveSelected(moves[k][0], moves[k][1], e.altKey, !e.repeat);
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
  const num = (k: 'x' | 'z' | 'rotationY', v: number) => <NumberField key={`${sel?.id}:${k}`} label={k} value={v} step={k === 'rotationY' ? 1 : 0.1}
    onCommit={(x) => sel && update(sel.id, { [k]: k === 'rotationY' ? normaliseDeg(QUARTER_TURN_ONLY.has(sel.id) ? snap(x, 90) : x) : x }, true)} />;

  return (
    <div style={panel} data-testid="edit-panel">
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Placement tool</div>
      <select style={{ width: '100%' }} value={selected ?? ''} onChange={(e) => { select(e.target.value || null); e.target.blur(); }} aria-label="building">
        <option value="">— pick a building (or click one) —</option>
        {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      {sel && (
        <>
          <div style={row}>x {num('x', sel.x)} z {num('z', sel.z)}</div>
          <div style={row}>turn° {num('rotationY', sel.rotationY)}</div>
          <div style={row}>
            <button style={button} data-testid="face-valley" title="Turn the front to the valley (south), leaning towards its lane by up to 15°"
              onClick={() => update(sel.id, { rotationY: faceValley(sel, ground.paths as Path[], RULES, QUARTER_TURN_ONLY.has(sel.id)) }, true)}>Face the valley</button>
            <button style={button} data-testid="align-lane" title="Turn the front to the nearest lane"
              onClick={() => update(sel.id, { rotationY: alignToLane(sel, ground.paths as Path[], QUARTER_TURN_ONLY.has(sel.id)) }, true)}>Align to lane</button>
          </div>
          <div style={row}>
            <button style={button} onClick={() => turnSelected(1)} data-testid="turn-left" title="Turn anticlockwise, seen from above (U): turn° goes up">↺ Turn {QUARTER_TURN_ONLY.has(sel.id) ? '+90°' : '+5°'}</button>
            <button style={button} onClick={() => turnSelected(-1)} data-testid="turn-right" title="Turn clockwise, seen from above (O): turn° goes down">Turn {QUARTER_TURN_ONLY.has(sel.id) ? '−90°' : '−5°'} ↻</button>
          </div>
          {QUARTER_TURN_ONLY.has(sel.id) && <div style={{ fontSize: 11, color: '#ffd27a' }} data-testid="rotation-locked">rotation locked to 90° (camera spaces)</div>}
          {sel.kind === 'house' && (
            <div style={row}>look
              <select value={sel.look ?? ''} onChange={(e) => { update(sel.id, { look: (e.target.value || null) as LookId | null }, true); e.target.blur(); }} aria-label="look">
                {LOOK_IDS.map((l) => <option key={l} value={l}>{LOOK_NAMES[l] ?? l}</option>)}
              </select>
            </div>
          )}
          <div style={row}>
            <button style={button} onClick={() => { settings.mode = 'translate'; changed(); }} disabled={opts.mode === 'translate'} data-testid="mode-move">Move</button>
            <button style={button} onClick={() => { settings.mode = 'rotate'; changed(); }} disabled={opts.mode === 'rotate'} data-testid="mode-turn">Turn (ring)</button>
          </div>
        </>
      )}
      <Arrangement />
      <div style={row}>
        <label><input type="checkbox" checked={opts.snap} onChange={(e) => { settings.snap = e.target.checked; changed(); e.target.blur(); }} /> Snap (0.25 m, 5°)</label>
      </div>
      <div style={row}>
        <button style={button} onClick={undo} disabled={!history}>Undo ({history})</button>
        <button style={button} data-testid="save" onClick={save} disabled={variant === 'suggested'} title={variant === 'suggested' ? 'Showing the suggested arrangement: "Use suggested" first, or switch back to Current' : 'Write the positions to townBuildings.json'}>Save</button>
        <button style={button} data-testid="copy-json" onClick={copy}>Copy JSON</button>
      </div>
      <div style={{ opacity: 0.75, fontSize: 11, lineHeight: 1.4 }}>
        Keys: I/K/J/L move, U/O turn (Alt = fine; or ↺↻, or Turn (ring) and drag the ring), Ctrl+Z undo, Esc deselect. Positions are saved before terrain heights (W01) and trees (W11).
      </div>
      {message && <div style={{ marginTop: 6, color: '#ffd27a' }} data-testid="edit-message">{message}</div>}
      {sel && (
        <div data-testid="turn-hint" style={{ position: 'fixed', left: '50%', bottom: 60, transform: 'translateX(-50%)', padding: '6px 12px', borderRadius: 16,
          background: '#16142cd8', color: '#ffd27a', font: '13px system-ui, sans-serif', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
          {sel.name}: I/J/K/L to move · U/O or ↺↻ to turn{QUARTER_TURN_ONLY.has(sel.id) ? ' (90° steps)' : ''}
        </div>
      )}
    </div>
  );
}

/** A number box that applies its value on Enter, Tab or leaving it (not on every keystroke), then gives the keys back. */
function NumberField({ label, value, step, onCommit }: { label: string; value: number; step: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const commit = () => {
    if (cancelled.current) { cancelled.current = false; setDraft(null); return; }
    if (draft !== null && draft.trim() !== '' && Number.isFinite(Number(draft)) && Number(draft) !== value) onCommit(Number(draft));
    setDraft(null);
  };
  return (
    <input type="number" step={step} aria-label={label} style={{ width: 62 }} value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); // leaving the box applies the value
        if (e.key === 'Escape') { cancelled.current = true; (e.target as HTMLInputElement).blur(); }
      }} />
  );
}

/** Current ⇄ Suggested, "Use suggested", the overlay switches and their numbers. */
function Arrangement() {
  const variant = useTown((s) => s.variant);
  const f = useOverlayFlags();
  const { intrusions, scores } = useRuleState();
  const [confirm, setConfirm] = useState(false);
  const tab = (on: boolean): CSSProperties => ({ flex: 1, padding: '5px 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid #f3e9d855',
    background: on ? '#f28c28' : '#2b2850', color: on ? '#3b1406' : '#f3e9d8', fontWeight: on ? 600 : 400 });
  const box = (k: keyof OverlayFlags, label: string) => (
    <label style={{ display: 'block', margin: '3px 0' }}><input type="checkbox" data-testid={`overlay-${k}`} checked={f[k]} onChange={(e) => { setOverlay(k, e.target.checked); e.target.blur(); }} /> {label}</label>
  );
  const blocked = Object.entries(intrusions).filter(([, v]) => v.length);
  return (
    <div style={{ borderTop: '1px solid #f3e9d833', borderBottom: '1px solid #f3e9d833', margin: '8px 0', padding: '6px 0' }}>
      <div style={{ display: 'flex', gap: 4 }} data-testid="arrangement">
        <button style={tab(variant === 'current')} onClick={() => useTown.getState().setVariant('current')} data-testid="variant-current">Current</button>
        <button style={tab(variant === 'suggested')} onClick={() => useTown.getState().setVariant('suggested')} data-testid="variant-suggested">Suggested</button>
      </div>
      {variant === 'suggested' && (
        <div style={{ margin: '6px 0', fontSize: 12 }}>
          Suggested arrangement (for review; your saved town is kept as Current).
          {!confirm
            ? <button style={{ marginTop: 4, padding: '4px 8px', borderRadius: 6, cursor: 'pointer' }} onClick={() => setConfirm(true)} data-testid="use-suggested">Use suggested…</button>
            : <span> Make it the current town (Undo brings yours back; Save writes it)?{' '}
                <button onClick={() => { useTown.getState().useSuggested(); setConfirm(false); }} data-testid="use-suggested-yes">Yes, use it</button>{' '}
                <button onClick={() => setConfirm(false)}>Cancel</button></span>}
        </div>
      )}
      {box('corridors', 'View corridors (red = blocked)')}
      {f.corridors && (
        <div style={{ fontSize: 11, margin: '0 0 4px 18px', color: blocked.length ? '#ff8a80' : '#9fe3b0' }} data-testid="corridor-status">
          {blocked.length ? blocked.map(([id, v]) => `${RULES.corridors.find((c) => c.id === id)?.label}: ${v.join(', ')}`).join(' · ') : 'all five views clear'}
        </div>
      )}
      {box('visibility', 'Shop visibility (share of walkers who see the front)')}
      {f.visibility && (
        <div style={{ fontSize: 11, margin: '0 0 4px 18px', lineHeight: 1.5 }} data-testid="visibility-list">
          {RULES.commercial.map((id) => (
            <div key={id}><span style={{ display: 'inline-block', width: 9, height: 9, background: `#${scoreColour(scores[id] ?? 0).getHexString()}`, marginRight: 5 }} />{id.replace(/_/g, ' ')}: {Math.round((scores[id] ?? 0) * 100)}%</div>
          ))}
        </div>
      )}
      {box('proposal', 'Proposal data (pockets, trees, stream, terraces, walls, trails)')}
    </div>
  );
}
