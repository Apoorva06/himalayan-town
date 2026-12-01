import { lazy, Suspense, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { Town } from '../world/Town';
import { TourCamera } from './TourCamera';
import { Player } from '../player/Player';
import { Joystick } from '../player/Joystick';
import { useKeyboard } from '../player/input';
import { nearestPlace } from '../world/places';
import { player } from '../player/input';
import { SettingsPanel } from '../ui/SettingsPanel';
import { useDebugToggle } from '../dev/useDebugToggle';
import { POSE } from './testMode';

// the condition lets the production build drop the overlay completely
const DebugOverlay = import.meta.env.DEV ? lazy(() => import('../dev/DebugOverlay')) : null;
// multiplayer (S01) loads only with ?mp=1, in its own chunk, so the normal town is unchanged
const MP = new URLSearchParams(window.location.search).get('mp') === '1';
const RemoteGuests = MP ? lazy(() => import('../net/Multiplayer').then((m) => ({ default: m.RemoteGuests }))) : null;
const MultiplayerStatus = MP ? lazy(() => import('../net/Multiplayer').then((m) => ({ default: m.MultiplayerStatus }))) : null;

export default function App() {
  const [mode, setMode] = useState<'tour' | 'walk'>(POSE ? 'walk' : 'tour');
  const [place, setPlace] = useState('');
  useKeyboard();
  const debug = useDebugToggle();

  useEffect(() => {
    if (mode !== 'walk') return;
    const id = window.setInterval(() => setPlace(nearestPlace(player.x, player.z)), 300);
    return () => window.clearInterval(id);
  }, [mode]);

  const button: CSSProperties = {
    position: 'fixed', top: 16, right: 16, padding: '12px 20px', borderRadius: 10, border: 'none',
    background: '#f28c28', color: '#3b1406', fontSize: 16, fontWeight: 600, cursor: 'pointer',
  };

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas camera={{ position: [45, 32, 70], fov: 50, far: 900 }}>
        <Sky sunPosition={[-120, 6, -60]} turbidity={9} rayleigh={3.5} mieCoefficient={0.01} mieDirectionalG={0.9} />
        <fog attach="fog" args={['#caa7a6', 60, 260]} />
        <hemisphereLight args={['#ffcf9e', '#3a2f4a', 0.75]} />
        <directionalLight position={[-60, 25, -30]} intensity={1.3} color="#ffb066" />
        <ambientLight intensity={0.15} />
        <Town />
        {DebugOverlay && debug.on && <Suspense fallback={null}><DebugOverlay /></Suspense>}
        {mode === 'tour' ? <TourCamera /> : <Player />}
        {RemoteGuests && <Suspense fallback={null}><RemoteGuests /></Suspense>}
      </Canvas>

      <div style={{ position: 'fixed', top: 16, left: 16, color: '#f3e9d8', fontFamily: 'Georgia, serif', textShadow: '0 1px 4px #000' }}>
        <div style={{ fontSize: 26 }}>An Indian winter evening</div>
        <div style={{ fontSize: 14, opacity: 0.85 }}>
          {mode === 'tour'
            ? 'Tour · drag to look around, scroll to zoom'
            : 'Walk · W/S or ↑/↓ to move, A/D or ←/→ to turn, Shift to run'}
        </div>
        {mode === 'walk' && place && (
          <div style={{ marginTop: 10, fontSize: 18, color: '#ffd27a' }}>You are at: {place}</div>
        )}
      </div>

      <button style={button} onClick={() => setMode(mode === 'tour' ? 'walk' : 'tour')}>
        {mode === 'tour' ? 'Enter the town' : 'Back to tour'}
      </button>

      {mode === 'walk' && <Joystick />}
      <SettingsPanel />
      {MultiplayerStatus && <Suspense fallback={null}><MultiplayerStatus /></Suspense>}
      {debug.on && (
        <div style={{ position: 'fixed', top: 120, left: 16, color: '#fff', background: '#000a', padding: '4px 8px', fontFamily: 'monospace' }}>{debug.coords}</div>
      )}
    </div>
  );
}
