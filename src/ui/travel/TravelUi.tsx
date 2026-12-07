/**
 * Quick travel's page overlay: the "Go to" button and panel, the warm mist, the wishing guide and the "Make a wish"
 * hint near the wishing tree. Mounted by the V04 town behind ?travel=1 (see src/world/travel/README.md).
 * Keys: M or G opens / closes the panel, Esc closes it.
 */
import { useEffect, useRef, useState } from 'react';
import { ACTIVITY, DESTINATIONS, ritualFlow, setMistElement, travelTo, useTravel, watchTick, RITUAL } from '../../world/travel/controller';
import { visibleDestinations } from '../../world/travel/discovery';
import { guideIndex, type RitualStep } from '../../world/travel/ritualFlow';
import { Icon } from './icons';
import './travel.css';

const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;

/** Opening Go to closes the town map first (the map listens for Escape), so the two panels never overlap. */
function toggleTravel(): void {
  const open = !useTravel.getState().open;
  if (open) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  useTravel.getState().setOpen(open);
}

export function TravelUi() {
  const open = useTravel((s) => s.open);
  const step = useTravel((s) => s.ritual.step);
  const [nearTree, setNearTree] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      // G opens Go to (M is the town map): one panel at a time, so the map's key closes this one
      if (k === 'g') toggleTravel();
      else if (k === 'm' && useTravel.getState().open) useTravel.getState().setOpen(false);
      else if (k === 'escape' && useTravel.getState().open) { useTravel.getState().setOpen(false); button.current?.focus(); }
    };
    window.addEventListener('keydown', key);
    // the map's button also closes Go to
    const click = (e: MouseEvent) => { if ((e.target as HTMLElement | null)?.closest?.('[aria-label="Open the town map"]')) useTravel.getState().setOpen(false); };
    document.addEventListener('click', click, true);
    const id = window.setInterval(() => setNearTree(watchTick()), 250);
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('click', click, true); window.clearInterval(id); };
  }, []);

  return (
    <div className="tv">
      <button ref={button} className="tv-open-btn" data-testid="travel-open" aria-expanded={open} aria-controls="tv-panel"
        onClick={toggleTravel} title="Go to a place (G)">
        <Icon name="compass" /> <span>Go to</span> <span className="tv-hi">जाएँ</span> <span className="tv-key">G</span>
      </button>
      {open && <GoToPanel onClose={() => { useTravel.getState().setOpen(false); button.current?.focus(); }} />}
      {step !== 'idle' && <RitualGuide step={step} />}
      {step === 'idle' && nearTree && !open && (
        <button className="tv-hint" data-testid="wish-hint" onClick={() => ritualFlow.start()}>
          <Icon name="ribbon" size={20} /> Make a wish <span className="tv-hi">· मन्नत माँगें</span>
        </button>
      )}
      <TravelMist />
    </div>
  );
}

function TravelMist() {
  const el = useRef<HTMLDivElement>(null);
  const cap = useRef<HTMLDivElement>(null);
  useEffect(() => { setMistElement(el.current, cap.current); return () => setMistElement(null); }, []);
  return <div ref={el} className="tv-mist" data-testid="travel-mist" aria-hidden="true"><div ref={cap} className="tv-mist-caption" /></div>;
}

function GoToPanel({ onClose }: { onClose: () => void }) {
  const discovered = useTravel((s) => s.discovered);
  const busy = useTravel((s) => s.busy);
  const live = useTravel((s) => s.live);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const list = visibleDestinations(DESTINATIONS, discovered);
  const open = list.filter((d) => !d.hidden), found = list.filter((d) => d.hidden);
  const item = (d: (typeof list)[number], i: number) => {
    const now = d.activity ? live[d.activity] : undefined;
    return (
      <li key={d.id}>
        <button ref={i === 0 ? first : undefined} className="tv-item" data-testid={`travel-${d.id}`} disabled={!!busy}
          onClick={() => travelTo(d.id)} aria-label={`${d.en}${now ? `, now: ${now.en}` : ''}`}>
          <span className="tv-ico"><Icon name={d.icon} /></span>
          <span className="tv-name"><span>{d.en}</span><span className="tv-hi">{d.hi}</span></span>
          {now ? <span className="tv-now" title={ACTIVITY.demo ? "Demo data: not live yet" : undefined}>{now.en}{ACTIVITY.demo && <small>demo</small>}</span>
            : d.hidden ? <span className="tv-found">found</span> : <span />}
        </button>
      </li>
    );
  };
  return (
    <section id="tv-panel" className="tv-panel" role="dialog" aria-label="Go to a place" data-testid="travel-panel">
      <div className="tv-head">
        <div className="tv-title">Go to<span className="tv-hi">कहाँ जाएँ?</span></div>
        <button className="tv-close" onClick={onClose} aria-label="Close (Esc)">×</button>
      </div>
      <button className="tv-wish" data-testid="travel-make-wish" onClick={() => { ritualFlow.start(); onClose(); }}>
        <Icon name="ribbon" /> Make a wish <span className="tv-hi">· मन्नत माँगें</span>
      </button>
      <ul className="tv-list">
        {open.map(item)}
        {found.length > 0 && <li className="tv-sep">Places you discovered</li>}
        {found.map((d, i) => item(d, open.length + i))}
      </ul>
      <div className="tv-foot">Hidden corners join this list once you find them on foot.{ACTIVITY.demo ? ' “Now” badges are demo data.' : ''}</div>
    </section>
  );
}

const TITLES: Record<RitualStep, string> = {
  idle: '', toSpring: '1 · Begin at the spring', reflecting: '1 · Your reflection', writing: '2 · Write your wish',
  carrying: '3 · Carry your wish to the tree', atTree: '4 · Tie it here', tying: '4 · Tying your ribbon…', bloomed: 'Your light-flower blooms',
};

function RitualGuide({ step }: { step: RitualStep }) {
  const busy = useTravel((s) => s.busy);
  const wish = useTravel((s) => s.ritual.wish);
  const at = guideIndex(step);
  return (
    <section className="tv-guide" role="region" aria-label="Wishing ritual guide" aria-live="polite" data-testid="ritual-guide" data-step={step}>
      <ol className="tv-steps" aria-hidden="true">{[1, 2, 3, 4].map((i) => <li key={i} className={i <= at ? 'on' : ''} />)}</ol>
      <h3>{TITLES[step]}</h3>
      {step === 'toSpring' && <>
        <p>The ritual begins at the still pool of the secret spring. Walk there, or go now.</p>
        <div className="tv-row">
          <button className="tv-btn" disabled={!!busy} onClick={() => ritualFlow.goToSpring()} data-testid="ritual-go-spring">Begin at the spring</button>
          <button className="tv-btn quiet" onClick={() => ritualFlow.cancel()}>Not now</button>
        </div>
      </>}
      {step === 'reflecting' && <>
        <p>Kneel by the water and look at your reflection. Breathe. What do you wish for?</p>
        <div className="tv-row"><button className="tv-btn quiet" onClick={() => ritualFlow.dispatch({ type: 'REFLECTED' })} data-testid="ritual-ready">I'm ready to write</button></div>
      </>}
      {step === 'writing' && <WishCard />}
      {step === 'carrying' && <>
        <p><span className="tv-in-hand"><Icon name="ribbon" size={16} /> Your ribbon is in your hand.</span> Carry it to the wishing tree beside the main stage.</p>
        <div className="tv-row">
          <button className="tv-btn" disabled={!!busy} onClick={() => ritualFlow.goToTree()} data-testid="ritual-go-tree">Carry your wish to the tree</button>
          <button className="tv-btn quiet" onClick={() => ritualFlow.cancel()}>Let it go</button>
        </div>
      </>}
      {step === 'atTree' && <>
        <p>Find a low bough and tie your ribbon. “{wish?.text}”</p>
        <div className="tv-row"><button className="tv-btn" onClick={() => ritualFlow.tie()} data-testid="ritual-tie">Tie it here</button></div>
      </>}
      {step === 'tying' && <p>Your ribbon is knotted to the bough…</p>}
      {step === 'bloomed' && <>
        <p>A light-flower opens on the cherry and drifts up among the others. Your wish stays {wish?.shared ? 'on the town board, without your name, once a moderator has checked it' : 'yours alone'}.</p>
        <div className="tv-row"><button className="tv-btn" onClick={() => ritualFlow.cancel()} data-testid="ritual-done">Close</button></div>
      </>}
    </section>
  );
}

/** The guide's own write-a-wish card (the stub; the real ritual's card replaces it through the adapter). */
function WishCard() {
  const [text, setText] = useState('');
  const [shared, setShared] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { area.current?.focus(); }, []);
  return (
    <form onSubmit={(e) => { e.preventDefault(); ritualFlow.write({ text, shared }); }}>
      <textarea ref={area} className="tv-ribbon" maxLength={RITUAL.maxWishLength} value={text} placeholder="Write your wish on the ribbon…"
        aria-label="Your wish" data-testid="ritual-wish-text" onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()} />
      <div className="tv-rules">Private by default: only you can read your wish. Others see only a red ribbon on the tree. No names are shown, ever.</div>
      <label className="tv-check"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Let others read it on the town board (without my name)</label>
      <div className="tv-row">
        <button className="tv-btn" type="submit" disabled={!text.trim()} data-testid="ritual-write">Write it on the ribbon</button>
        <button className="tv-btn quiet" type="button" onClick={() => ritualFlow.dispatch({ type: 'WISH_CANCELLED' })}>Not yet</button>
      </div>
    </form>
  );
}

export default TravelUi;
