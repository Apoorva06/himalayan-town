import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isClosed, onAreasChange, setAreaClosed } from '../world/areas';
import { useSettings } from '../app/settings/store';
import type { Quality } from '../app/settings/sanitise';
import './settings.css';

export function SettingsPanel() {
  const [open, setOpen] = useState(false);
  const s = useSettings();
  const balconyClosed = useSyncExternalStore(onAreasChange, () => isClosed('cafe_balcony'));
  const toggle = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const close = () => { setOpen(false); toggle.current?.focus(); };
  useEffect(() => { if (open) first.current?.focus(); }, [open]);

  return (
    <div className="settings" onKeyDown={(e) => { if (e.key === 'Escape' && open) close(); }}>
      {open && (
        <section id="settings-panel" role="dialog" aria-label="Settings">
          <label className="row">
            <input ref={first} type="checkbox" checked={s.reducedMotion} onChange={(e) => s.set({ reducedMotion: e.target.checked })} />
            Reduced motion (stops the tour rotating)
          </label>
          <label className="row">
            Picture quality
            <select value={s.quality} onChange={(e) => s.set({ quality: e.target.value as Quality, qualityAuto: false })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <div style={{ fontSize: 12, opacity: 0.75 }}>Sharpness and detail change at once; smoothing of edges and the number of lamps after a reload.{s.qualityAuto ? ' Picked automatically for this device; choosing one here keeps it.' : ''}</div>
          <label className="row">
            <input type="checkbox" checked={s.assistedWalking} onChange={(e) => s.set({ assistedWalking: e.target.checked })} />
            Assisted walking: click or tap the ground to walk there
          </label>
          <label className="row">
            <input type="checkbox" checked={s.roadHelp} disabled={!s.assistedWalking} onChange={(e) => s.set({ roadHelp: e.target.checked })} />
            Road help: keep gently to the road while walking forward
          </label>
          <label className="row">
            <input type="checkbox" checked={s.keepWalking} disabled={!s.assistedWalking} onChange={(e) => s.set({ keepWalking: e.target.checked })} />
            Keep walking after arrival (S, E or a click on yourself stops)
          </label>
          <small>Turning keys and the joystick steer without stopping. Drag the view to look around while you walk.</small>
          <label className="row">
            <input type="checkbox" checked={s.placeLabels} onChange={(e) => s.set({ placeLabels: e.target.checked })} />
            Show place names floating in the town while walking
          </label>
          <small>Off by default. The line under &quot;You are at&quot; always names nearby places and their direction.</small>
          {(['music', 'ambient', 'voice'] as const).map((k) => (
            <label className="row" key={k}>
              {k[0].toUpperCase() + k.slice(1)} volume
              <input type="range" min={0} max={1} step={0.05} value={s[k]} onChange={(e) => s.set({ [k]: Number(e.target.value) })} />
            </label>
          ))}
          <label className="row">
            <input type="checkbox" checked={s.muted} onChange={(e) => s.set({ muted: e.target.checked })} />
            Mute all
          </label>
          <small>There is no sound yet. These choices are saved for later.</small>
          <label className="row">
            <input type="checkbox" checked={balconyClosed} onChange={(e) => setAreaClosed('cafe_balcony', e.target.checked)} />
            Host demo: close the café balcony (too cold tonight)
          </label>
          <small>Hosts will use this to gather people indoors when few have come. The piano is never closed.</small>
          <div className="row">
            <button type="button" onClick={s.reset}>Reset</button>
            <button type="button" onClick={close}>Close</button>
          </div>
        </section>
      )}
      <button ref={toggle} type="button" className="toggle" aria-expanded={open} aria-controls="settings-panel" onClick={() => setOpen(!open)}>
        Settings
      </button>
    </div>
  );
}
