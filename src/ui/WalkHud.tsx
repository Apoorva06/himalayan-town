import { useEffect, useState } from 'react';
import { nearbyPlaces, nearestPlace } from '../world/places';
import { player } from '../player/input';
import { WALK_HELP } from '../nav/walkHelp';

/**
 * "You are at" and "Nearby" while walking (stabilisation A1, 6 Dec 2026). It owns its own timer and state, so the text
 * changing every 300 ms re-renders only these two lines. When this state lived in App, every change re-rendered the whole
 * <Canvas> subtree (the town and every venue): 200–370 ms frame spikes about three times a second while walking.
 */
export function WalkHud({ showNearby }: { showNearby: boolean }) {
  const [place, setPlace] = useState('');
  const [nearby, setNearby] = useState('');
  useEffect(() => {
    const id = window.setInterval(() => {
      const here = nearestPlace(player.x, player.z);
      setPlace(here);
      setNearby(nearbyPlaces(player.x, player.z, player.heading, here));
    }, 300);
    return () => window.clearInterval(id);
  }, []);
  return (
    <>
      {place && <div style={{ marginTop: 10, fontSize: 18, color: '#ffd27a' }}>You are at: {place}</div>}
      {showNearby && nearby && <div aria-live="polite" style={{ marginTop: 4, fontSize: 15, color: '#f3e9d8' }}>Nearby: {nearby}</div>}
      {WALK_HELP.enabled && <div style={{ marginTop: 4, fontSize: 14, color: '#cfe8c8' }}>Walking help (trial): click or tap the ground to walk there; any key stops it</div>}
    </>
  );
}
