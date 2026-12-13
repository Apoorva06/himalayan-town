import { lazy, Suspense, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { Town } from '../world/Town';
import { TourCamera } from './TourCamera';
import { Player } from '../player/Player';
import { Joystick } from '../player/Joystick';
import { useKeyboard } from '../player/input';
import { WalkHud } from '../ui/WalkHud';
import { useSettings } from './settings/store';
import { QUALITY, QUALITY_AT_START } from './settings/quality';
import { AntiAlias, type AAMode } from './AntiAlias';
/** Anti-aliasing pass after the frame (stabilisation flicker fix): &aa=off|smaa|fxaa overrides the quality profile. */
const AA_PARAM = PARAMS.get('aa');
const AA: AAMode = AA_PARAM === 'off' || AA_PARAM === 'smaa' || AA_PARAM === 'fxaa' ? AA_PARAM : QUALITY_AT_START.aa;
import { CAMERA_LABEL, CAMERA_MODES } from '../player/cameraRig';
import { SettingsPanel } from '../ui/SettingsPanel';
import { useDebugToggle } from '../dev/useDebugToggle';
import { PARAMS, POSE, SHOT } from './testMode';
import { ShotCamera } from './ShotCamera';
import { PerfCollector, PerfPanel } from '../dev/PerfOverlay';
import { ShaderWarmup } from './loading/ShaderWarmup';
import { BuildBadge } from '../dev/BuildBadge';


/** ?town=new: the V04 town (opt-in until the user approves it; the original town stays the default). Loaded on demand,
 * so the default town's bundle and behaviour are unchanged. */
const NEW_TOWN = PARAMS.get('town') === 'new';
const NewTownScene = lazy(() => import('../world/town/NewTownScene').then((m) => ({ default: m.NewTownScene })));
const NewTownUi = lazy(() => import('../world/town/NewTownScene').then((m) => ({ default: m.NewTownUi })));

// the condition lets the production build drop the overlay completely
const DebugOverlay = import.meta.env.DEV ? lazy(() => import('../dev/DebugOverlay')) : null;

export default function App() {
  const [mode, setMode] = useState<'tour' | 'walk'>(POSE ? 'walk' : 'tour');
  const placeLabels = useSettings((s) => s.placeLabels);
  const cameraMode = useSettings((s) => s.cameraMode);
  const quality = useSettings((s) => s.quality); // the picture quality profile (fix 8): dpr live, antialias at start
  const nextView = () => useSettings.getState().set({ cameraMode: CAMERA_MODES[(CAMERA_MODES.indexOf(useSettings.getState().cameraMode) + 1) % CAMERA_MODES.length] });
  useEffect(() => { // V changes the walking view (not while typing in a form field)
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'v' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) nextView(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const labels = (mode === 'tour' && !SHOT) || placeLabels;
  useKeyboard();
  const debug = useDebugToggle();

  const button: CSSProperties = {
    position: 'fixed', top: 16, right: 16, padding: '12px 20px', borderRadius: 10, border: 'none',
    background: '#f28c28', color: '#3b1406', fontSize: 16, fontWeight: 600, cursor: 'pointer',
  };

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas dpr={QUALITY[quality].dpr} gl={{ antialias: QUALITY_AT_START.antialias }} camera={{ position: [45, 32, 70], fov: 50, near: 0.15, far: 600 }} onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV; /* production: no blocking shader-status checks on first use (stutter fix, 13 Dec 2026); the dev server still reports shader errors */ }}>{/* near/far: stabilisation A6 (finer depth, no z-fighting at mid distance) */}
        {NEW_TOWN ? <Suspense fallback={null}><NewTownScene /></Suspense> : (
          <>
            <Sky sunPosition={[-120, 6, -60]} turbidity={9} rayleigh={3.5} mieCoefficient={0.01} mieDirectionalG={0.9} />
            <fog attach="fog" args={['#caa7a6', 60, 260]} />
            <hemisphereLight args={['#ffcf9e', '#3a2f4a', 0.75]} />
            <directionalLight position={[-60, 25, -30]} intensity={1.3} color="#ffb066" />
            <ambientLight intensity={0.15} />
            <Town labels={labels} />
          </>
        )}
        {DebugOverlay && debug.on && <Suspense fallback={null}><DebugOverlay /></Suspense>}
        {SHOT ? <ShotCamera /> : mode === 'tour' ? (NEW_TOWN && PARAMS.has('cam') ? null : <TourCamera />) : <Player />}
        {AA !== 'off' && <AntiAlias mode={AA} />}
        <PerfCollector />
        <ShaderWarmup />
      </Canvas>
      <PerfPanel />
      <BuildBadge />

      {!SHOT && <div style={{ position: 'fixed', top: 16, left: 16, color: '#f3e9d8', fontFamily: 'Georgia, serif', textShadow: '0 1px 4px #000' }}>
        <div style={{ fontSize: 26 }}>An Indian winter evening</div>
        <div style={{ fontSize: 14, opacity: 0.85 }}>
          {mode === 'tour'
            ? 'Tour · drag to look around, scroll to zoom'
            : 'Walk · W/S or ↑/↓ to move, A/D or ←/→ to turn, Shift to run · V to change view (R/F look up and down)'}
        </div>
        {mode === 'walk' && <WalkHud showNearby={!labels} />}
      </div>}

      {!SHOT && <button style={button} onClick={() => setMode(mode === 'tour' ? 'walk' : 'tour')}>
        {mode === 'tour' ? 'Enter the town' : 'Back to tour'}
      </button>}
      {!SHOT && mode === 'walk' && (
        <button style={{ ...button, top: 68, background: '#f3e9d8', color: '#3b1406' }} onClick={nextView}
          aria-label={`Change view. Now: ${CAMERA_LABEL[cameraMode]}`} title="Change view (V)">
          View: {CAMERA_LABEL[cameraMode]}
        </button>
      )}

      {mode === 'walk' && <Joystick />}
      {NEW_TOWN && <Suspense fallback={null}><NewTownUi edit={PARAMS.has('edit')} /></Suspense>}
      {!SHOT && <SettingsPanel />}
      {debug.on && (
        <div style={{ position: 'fixed', top: 120, left: 16, color: '#fff', background: '#000a', padding: '4px 8px', fontFamily: 'monospace' }}>{debug.coords}</div>
      )}
    </div>
  );
}
