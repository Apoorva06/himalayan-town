import { useState } from 'react';
import { useSettings } from '../app/settings/store';
import { CAFE_LOOK } from '../world/buildings/internationalCafe/look';
import { CAFE_INTERIOR } from '../world/config/internationalCafe';

/**
 * Development-only build identifier (4 Dec 2026): which code you are looking at, so reviews never mix up builds.
 * Shown on the dev server, and on review builds started with VITE_BUILD_ID (e.g. "cafes-camera-integration@ab92122").
 * Never in a normal production build. It also says which camera view is active and whether it was remembered from an
 * earlier visit (the walking view is saved in the browser; an "overhead" left from a past visit reopens every time).
 */
const BUILD = import.meta.env.VITE_BUILD_ID as string | undefined;
export const SHOW_BUILD_BADGE = import.meta.env.DEV || !!BUILD;
const VENUES = CAFE_INTERIOR === 'salon'
  ? 'International café: the sitting room (new interior; ?cafe=classic shows the earlier one)'
  : `International café ${CAFE_LOOK} (earlier interior, the fallback)`;

function rememberedView(): string | null {
  try {
    const raw = localStorage.getItem('himalayan-town-settings');
    return raw ? (JSON.parse(raw)?.state?.cameraMode ?? null) : null;
  } catch { return null; }
}

export function BuildBadge() {
  const mode = useSettings((s) => s.cameraMode);
  const [remembered] = useState(rememberedView);
  if (!SHOW_BUILD_BADGE) return null;
  return (
    <div data-testid="build-badge" style={{ position: 'fixed', left: 8, bottom: 8, zIndex: 20, background: '#000b', color: '#e8dcc4', font: '11px ui-monospace, monospace', padding: '4px 8px', borderRadius: 6, maxWidth: '70vw' }}>
      {BUILD ?? 'working tree (dev server, no build id)'} · {import.meta.env.DEV ? 'dev server' : 'review build'} · {VENUES}
      <br />
      camera view: <b>{mode}</b>{remembered ? ` (saved in this browser from an earlier visit: ${remembered})` : ' (default; nothing saved)'}
      {mode !== 'close' && <button style={{ marginLeft: 8, font: 'inherit' }} onClick={() => useSettings.getState().set({ cameraMode: 'close' })}>back to Close view</button>}
    </div>
  );
}
