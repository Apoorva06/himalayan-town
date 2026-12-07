import { useEffect, useState } from 'react';
import { nearbyPlaces, nearestPlace } from '../world/places';
import { player } from '../player/input';
import { WALK_HELP } from '../nav/walkHelp';
import { placeAt, placesAround, placesNow } from '../world/signage/places';
import { promptAt, promptsNow, type Prompt } from '../world/signage/prompts';

/**
 * "You are at" and "Nearby" while walking (stabilisation A1, 6 Dec 2026). It owns its own timer and state, so the text
 * changing every 300 ms re-renders only these two lines. When this state lived in App, every change re-rendered the whole
 * <Canvas> subtree (the town and every venue): 200–370 ms frame spikes about three times a second while walking.
 */
export function WalkHud({ showNearby }: { showNearby: boolean }) {
  const [place, setPlace] = useState('');
  const [nearby, setNearby] = useState('');
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const list = placesNow.list;
      if (list) {
        // the V04 town: its own places at their live positions (signage.json), and the venues' prompts
        const here = placeAt(list, player.x, player.z);
        setPlace(here ? here.en : '');
        setNearby(placesAround(list, player.x, player.z, player.heading, here?.id ?? null));
      } else {
        const here = nearestPlace(player.x, player.z);
        setPlace(here);
        setNearby(nearbyPlaces(player.x, player.z, player.heading, here));
      }
      setPrompt((p) => { const n = promptAt(promptsNow.list, player.x, player.z); return n?.id === p?.id ? p : n; });
    }, 250);
    return () => window.clearInterval(id);
  }, []);
  return (
    <>
      {prompt && (
        // the shared interaction prompt (fix 10): one style for every venue, English first, Hindi below
        <div role="status" style={{ position: 'fixed', left: '50%', bottom: 70, transform: 'translateX(-50%)', padding: '8px 18px', borderRadius: 12,
          background: '#1d1b3add', border: '1px solid #ffd27a88', color: '#fff4dc', textAlign: 'center', fontFamily: 'Georgia, serif', pointerEvents: 'none' }}>
          <div style={{ fontSize: 19 }}>{prompt.en}</div>
          {prompt.hi && <div style={{ fontSize: 15, opacity: 0.85 }}>{prompt.hi}</div>}
        </div>
      )}
      {place && <div style={{ marginTop: 10, fontSize: 18, color: '#ffd27a' }}>You are at: {place}</div>}
      {showNearby && nearby && <div aria-live="polite" style={{ marginTop: 4, fontSize: 15, color: '#f3e9d8' }}>Nearby: {nearby}</div>}
      {WALK_HELP.enabled && placesNow.list && <div style={{ marginTop: 4, fontSize: 14, color: '#cfe8c8' }}>Click or tap the ground to walk there · drag to look around · any key takes over</div>}
    </>
  );
}
