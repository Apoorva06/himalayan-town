import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../app/settings/store';
import type { Quality } from '../app/settings/sanitise';
import './settings.css';

export function SettingsPanel() {
  const [open, setOpen] = useState(false);
  const s = useSettings();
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
            <select value={s.quality} onChange={(e) => s.set({ quality: e.target.value as Quality })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <small>Quality is saved but has no effect yet.</small>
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
