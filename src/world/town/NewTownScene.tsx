/**
 * Entry points of the V04 town, loaded on demand by App when the URL has ?town=new:
 * - NewTownScene (inside the canvas): sets up the loaders (self-hosted decoders), the town, the stats probe and, on the
 *   dev server with ?edit=1, the placement tool's 3D part;
 * - NewTownUi (page overlay): the evening light picker and, in edit mode, the placement panel.
 * ?light=dusk|twilight|night picks the starting light.
 */
import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { initLibraryTextures, libraryMaterialsReady } from '../../materials';
import { useSmallModels } from '../../materials/smallModels';
import { QUALITY_AT_START } from '../../app/settings/quality';
import { libraryTextureStats } from '../../materials/textureCache';
import { initTextures as initPlaygroundTextures, setTextureVariant } from '../../playground/materials/textures';
import { loadVenue, mountedVenues, VENUE_IDS, venueMountedAt } from './venues';
import { DECODER_PATH, initHouseLoaders, loadedHouses } from './houseAssets';
import { NewTown, prefetchTown, townStats } from './NewTown';
import { houseStats } from './HouseBatches';
import { useTown, type Light } from './store';
import { PARAMS } from '../../app/testMode';
import { loadTerrain, terrainOn } from '../terrain/terrain'; // W01 terrain hook
import { WALK_HELP, bakeAhead, walkHelpStats } from '../../nav/walkHelp';
import { GpuPrewarm } from '../../app/loading/GpuPrewarm';
import { ClickToWalk } from '../../nav/ClickToWalk';
import { RitualProps } from './ritualTown';
import { TownMap } from '../../ui/TownMap';

// the placement tool exists only on the dev server: these conditions are constants, so production builds drop it entirely
const EDIT = import.meta.env.DEV && PARAMS.has('edit');
// ?crowd=N (dev, performance budget): N synthetic animated avatars in the square and the street; ?crowdlod=0 without skinning LOD
const CROWD = import.meta.env.DEV ? Math.min(80, Number(PARAMS.get('crowd') ?? 0) || 0) : 0;
const Crowd = CROWD ? lazy(() => import('../../dev/Crowd').then((m) => { (window as unknown as { __crowdStats?: unknown }).__crowdStats = m.crowdStats; return { default: m.Crowd }; })) : null;
const EditScene = EDIT ? lazy(() => import('./edit/EditMode').then((m) => ({ default: m.EditScene }))) : null;
const EditPanel = EDIT ? lazy(() => import('./edit/EditMode').then((m) => ({ default: m.EditPanel }))) : null;
const RebuildButton = EDIT ? lazy(() => import('../terrain/RebuildButton').then((m) => ({ default: m.RebuildButton }))) : null; // W01
const TEST_UI = PARAMS.has('cam'); // screenshots: no toggle in the frame
// Terrain B was approved as the town's working terrain (1 Dec 2026); the A/B toggle is dev-testing only, behind its own
// explicit flag, never shown in the normal town (found and fixed 8 Dec 2026: it was showing by default on the dev server).
const TERRAIN_TOGGLE = import.meta.env.DEV && PARAMS.has('terrainToggle');
const VariantToggle = TERRAIN_TOGGLE ? lazy(() => import('../terrain/RebuildButton').then((m) => ({ default: m.TerrainVariantToggle }))) : null; // W01 A | B
// ?anim=town: venue life (ambient and object animation, src/anim/town), loaded on demand: without the flag nothing of it
// is loaded and the town behaves exactly as before
const ANIM_TOWN = PARAMS.get('anim') === 'town';
const TownLife = ANIM_TOWN ? lazy(() => import('../../anim/town/TownLife')) : null;
const TownLifeUi = ANIM_TOWN ? lazy(() => import('../../anim/town/TownLifeUi')) : null;
// [travel hook] quick travel + the wishing guide (worktree-travel): on by default (user approval 7 Dec 2026); &travel=0 hides it
const TravelUi = PARAMS.get('travel') !== '0' ? lazy(() => import('../../ui/travel/TravelUi')) : null;
// the bonfires' sit and gesture prompts (on with the fires; &bonfire=0 off)
const SeatPrompts = PARAMS.get('bonfire') !== '0' ? lazy(() => import('../bonfire/SeatInteraction').then((m) => ({ default: m.SeatPrompts }))) : null;

const start = PARAMS.get('light');
if (start === 'dusk' || start === 'twilight' || start === 'night') useTown.getState().setLight(start);
// ?layout=suggested opens the suggested arrangement (review links, screenshots)
if (PARAMS.get('layout') === 'suggested') useTown.getState().setVariant('suggested');

/** Live numbers for automated checks and the report (window.__town). */
const stats = { fps: 0, calls: 0, triangles: 0, programs: 0, frames: 0, since: performance.now(), houses: houseStats, town: townStats };
/** Resolves when every house model, venue and library map requested so far has loaded (for screenshots and tests). */
async function ready() {
  const ids = VENUE_IDS;
  const venues = await Promise.all(ids.map((id) => loadVenue(id)));
  if (!useTown.getState().revealed) await new Promise<void>((r) => { const off = useTown.subscribe((s) => { if (s.revealed) { off(); r(); } }); });
  const houses = await loadedHouses();
  await libraryMaterialsReady();
  return {
    venues: Object.fromEntries(ids.map((id, i) => [id, venues[i] ? 'venue' : 'greybox'])),
    houses: houses.map((h) => ({ model: h.model, triangles: h.triangles, bytes: h.bytes, drawCalls: [h.near.length, 1, 1] })),
    town: { ...townStats },
    textures: libraryTextureStats(),
  };
}
(window as unknown as { __town: unknown }).__town = { stats, store: useTown, ready, mounted: mountedVenues, walkHelp: walkHelpStats, venueMountedAt };

/** ?cam=x,y,z,tx,ty,tz (test screenshots): a fixed camera instead of the tour or the walk. */
const CAM = PARAMS.get('cam')?.split(',').map(Number);
const cam = { at: CAM };
(window as unknown as { __town: { setCam?: (c: number[]) => void } }).__town.setCam = (c) => { cam.at = c; };
function FixedCamera() {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const c = cam.at;
    if (!c || c.length < 6) return;
    camera.position.set(c[0], c[1], c[2]);
    camera.lookAt(c[3], c[4], c[5]);
  });
  return null;
}
export const FIXED_CAMERA = !!CAM;

function Probe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  Object.assign((window as unknown as { __town: object }).__town, { scene, camera, gl });
  useFrame(() => {
    stats.frames++;
    const now = performance.now();
    stats.calls = gl.info.render.calls;
    stats.triangles = gl.info.render.triangles;
    stats.programs = gl.info.programs?.length ?? 0;
    if (now - stats.since >= 1000) { stats.fps = (stats.frames * 1000) / (now - stats.since); stats.frames = 0; stats.since = now; }
  });
  return null;
}

/**
 * The town has been shown and has settled (stutter fix, 13 Dec 2026): revealed, the far venues in, and the stream's 3 s
 * frame-rate probe after the reveal finished (or 6 s passed), so work started from here never changes what the probe
 * measures or delays the reveal.
 */
let revealedAt = 0;
function settled(): boolean {
  const s = useTown.getState();
  if (!s.revealed || s.distantPending > 0) return false;
  const now = performance.now();
  revealedAt ||= now;
  const probe = (window as unknown as { __streamStats?: { tier: unknown } }).__streamStats;
  return !!probe?.tier || now - revealedAt > 6000;
}
/** The GPU prewarm also waits for the town's own warm-up of hidden parts (their shaders) to finish, so it never draws
 * a material whose program is still being compiled. */
const prewarmReady = () => settled() && townStats.loadPhases.hiddenWarm != null;
/** The walkable map starts baking once the town has settled, while the visitor is still on the welcome view (the
 * walking view bakes on its own from then on). */
function BakeAhead() {
  useFrame(() => { if (settled()) bakeAhead(); });
  return null;
}

export function NewTownScene() {
  const gl = useThree((s) => s.gl);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    initLibraryTextures(gl, { transcoderPath: DECODER_PATH });
    initHouseLoaders(gl);
    useSmallModels(QUALITY_AT_START.smallModels); // before any model is asked for
    // the café, Mountain Table, temple and the shared heritage-interior/textiles helpers still go through the older
    // (pre-ML1) texture module (src/playground/materials/textures.ts), which only ever gets switched to KTX2 in the
    // dev Playground/Gallery routes: the real town never called this, so it served every one of those venues' library
    // textures as raw, undecoded-on-GPU JPEG (found 8 Dec 2026, device-optimisation pass; measured 839 MB of 1327 MB
    // total GPU texture memory). Same .ktx2 files already on disk, same loader already shared app-wide (ktx2.ts); this
    // just turns it on for the town the way the Gallery already does for its "rich" comparison variant.
    initPlaygroundTextures(gl, () => {});
    setTextureVariant('ktx2');
    // W01: the heights are in before anything is placed (no-op when flat); then the town's downloads start at once (load time)
    loadTerrain().then(() => { prefetchTown(gl); setReady(true); });
  }, [gl]);
  if (!ready) return null;
  return (
    <>
      <NewTown />
      <Probe />
      {CAM && <FixedCamera />}
      {WALK_HELP.bake && <ClickToWalk />}
      {WALK_HELP.bake && <BakeAhead />}
      <GpuPrewarm settled={prewarmReady} />
      <RitualProps />
      {Crowd && <Suspense fallback={null}><Crowd count={CROWD} lod={PARAMS.get('crowdlod') !== '0'} /></Suspense>}
      {EditScene && <Suspense fallback={null}><EditScene /></Suspense>}
      {TownLife && <Suspense fallback={null}><TownLife /></Suspense>}
    </>
  );
}

const LIGHTS: { id: Light; label: string }[] = [{ id: 'dusk', label: 'Golden dusk' }, { id: 'twilight', label: 'Blue twilight' }, { id: 'night', label: 'Starry night' }];

export function NewTownUi({ edit }: { edit: boolean }) {
  const light = useTown((s) => s.light);
  const revealed = useTown((s) => s.revealed);
  const distant = useTown((s) => s.distantPending);
  const setLight = useTown((s) => s.setLight);
  const bar: CSSProperties = { position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6, fontFamily: 'Georgia, serif' };
  const btn = (on: boolean): CSSProperties => ({
    padding: '7px 12px', borderRadius: 18, border: '1px solid #f3e9d855', cursor: 'pointer', fontSize: 13,
    background: on ? '#f28c28' : '#1d1b3acc', color: on ? '#3b1406' : '#f3e9d8',
  });
  return (
    <>
      {!revealed && (
        <div style={{ position: 'fixed', top: '46%', width: '100%', textAlign: 'center', color: '#f3e9d8', font: '20px Georgia, serif', textShadow: '0 1px 6px #000' }}>
          Lighting the lanterns…
        </div>
      )}
      {revealed && distant > 0 && (
        // load time L2: the far venues are still being prepared (they appear by themselves)
        <div role="status" style={{ position: 'fixed', bottom: 58, left: '50%', transform: 'translateX(-50%)', color: '#f3e9d8cc', font: 'italic 14px Georgia, serif', textShadow: '0 1px 4px #000', pointerEvents: 'none' }}>
          Still lighting distant lanterns…
        </div>
      )}
      <div style={bar} data-testid="light-picker">
        {LIGHTS.map((l) => <button key={l.id} style={btn(light === l.id)} onClick={() => setLight(l.id)}>{l.label}</button>)}
      </div>
      {edit && EditPanel && <Suspense fallback={null}><EditPanel /></Suspense>}
      {edit && terrainOn && RebuildButton && <Suspense fallback={null}><RebuildButton /></Suspense>}
      {terrainOn && !TEST_UI && TERRAIN_TOGGLE && VariantToggle && <Suspense fallback={null}><VariantToggle /></Suspense>}
      {revealed && <TownMap />}
      {TownLifeUi && <Suspense fallback={null}><TownLifeUi /></Suspense>}
      {revealed && TravelUi && <Suspense fallback={null}><TravelUi /></Suspense>}
      {SeatPrompts && revealed && <Suspense fallback={null}><SeatPrompts /></Suspense>}
    </>
  );
}
