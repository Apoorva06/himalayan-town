/**
 * Isolated bonfire previews (dev only): /?bonfire=main and /?bonfire=spring.
 * The real fire system and clearing on the town's own snow field, sky, roads (and, for the spring, the shared stream),
 * with fixed review cameras, dusk / twilight / night, effects on or off, the walking visitor with sitting, and sound.
 *   &view=wide|approach|eye|close|wood|seats|walk   &light=dusk|twilight|night   &fx=0   &q=low|medium|high   &clean=1 (no UI)
 * window.__bonfirePreview: setView, setLight, setFx, place, perf, ready.
 */
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { initLibraryTextures } from '../materials';
import { DECODER_PATH, initHouseLoaders } from '../world/town/houseAssets';
import { TownSky } from '../world/town/TownSky';
import { TownGround } from '../world/town/TownDressing';
import { Mountains } from '../world/terrain/Mountains';
import { useTown, type Light } from '../world/town/store';
import { GROUNDS } from '../world/town/ground';
import { LightDirector } from '../world/town/lightDirector';
import { AnimHub } from '../anim/AnimHub';
import { BonfireLayer, useFireLayouts } from '../world/bonfire/BonfireLayer';
import { fireColliders, polarToWorld, type FireLayout, type Quality } from '../world/bonfire/config';
import { SeatPrompts } from '../world/bonfire/SeatInteraction';
import { setCollisionWorld, type CollisionWorld } from '../physics/collision';
import { NEW_TOWN_BOUNDS } from '../world/town/colliders';
import { streamBlocks } from '../world/town/streamGround';
import { setWalkWorld } from '../nav/walkHelp';
import { blocked } from '../physics/collision';
import { ClickToWalk } from '../nav/ClickToWalk';
import { Player } from '../player/Player';
import { Joystick } from '../player/Joystick';
import { input, player, useKeyboard } from '../player/input';
import { QUALITY } from '../app/settings/quality';
import { useSettings } from '../app/settings/store';
import { Falling } from '../world/weather/Falling';
import { SKIES } from '../world/town/TownSky';
import { STREAM_TOWN } from '../world/town/streamGround';

const TownStream = lazy(() => import('../world/town/TownStream').then((m) => ({ default: m.TownStream })));

const P = new URLSearchParams(window.location.search);
const FIRE = P.get('bonfire') === 'spring' ? 'spring' : 'main';
const CLEAN = P.has('clean');
const Q = (P.get('q') as Quality | null) ?? null;
if (Q) useSettings.getState().set({ quality: Q });
useTown.getState().setVariant('suggested');
const startLight = P.get('light');
if (startLight === 'dusk' || startLight === 'twilight' || startLight === 'night') useTown.getState().setLight(startLight);
else useTown.getState().setLight('dusk');

export type View = 'wide' | 'approach' | 'eye' | 'close' | 'wood' | 'seats' | 'walk' | 'top';
const views: View[] = ['wide', 'approach', 'eye', 'close', 'wood', 'seats', 'walk'];

/** The review cameras for a fire: [position, look-at]. */
export function viewFor(l: FireLayout, v: View): { pos: [number, number, number]; look: [number, number, number]; fov: number } {
  const big = l.def.purpose === 'gather';
  const deg = (l.yaw * 180) / Math.PI;
  const at = (a: number, r: number, y: number): [number, number, number] => { const p = polarToWorld(l.x, l.z, deg, a, r); return [p.x, y, p.z]; };
  const fire: [number, number, number] = [l.x, big ? 0.7 : 0.35, l.z];
  switch (v) {
    case 'wide': return big ? { pos: at(-4, 22, 8.5), look: [l.x, 0.6, l.z], fov: 50 } : { pos: at(-20, 9.5, 4.2), look: [l.x + 1.5, 0.3, l.z], fov: 55 };
    case 'approach': return big ? { pos: at(-8, 13.5, 1.65), look: [l.x, 1.0, l.z], fov: 55 } : { pos: at(0, 5.2, 1.6), look: [l.x, 0.4, l.z], fov: 55 };
    case 'eye': return big ? { pos: at(8, 5.2, 1.6), look: fire, fov: 55 } : { pos: at(20, 3.0, 1.45), look: fire, fov: 55 };
    case 'close': return big ? { pos: at(25, 2.2, 1.05), look: [l.x, 0.45, l.z], fov: 50 } : { pos: at(15, 1.2, 0.7), look: [l.x, 0.18, l.z], fov: 50 };
    case 'wood': return big ? { pos: at(205, 1.7, 0.75), look: [l.x, 0.2, l.z], fov: 45 } : { pos: at(200, 0.95, 0.5), look: [l.x, 0.08, l.z], fov: 45 };
    case 'seats': return big ? { pos: at(30, 2.0, 1.25), look: at(200, 3.3, 0.6), fov: 62 } : { pos: at(60, 1.4, 1.0), look: at(240, 1.9, 0.4), fov: 62 };
    case 'top': return { pos: [l.x + 0.01, big ? 26 : 13, l.z + 0.01], look: [l.x, 0, l.z], fov: 50 };
    default: return { pos: at(0, 12, 1.6), look: fire, fov: 55 };
  }
}

/** &cam=x,y,z,tx,ty,tz[,fov]: a free camera relative to the fire (review and debugging). */
const CAMREL = P.get('cam')?.split(',').map(Number) ?? null;
let CAM: number[] | null = null;
const preview = { view: (P.get('view') as View | null) ?? 'eye', fx: P.get('fx') !== '0', frames: [] as number[], last: 0 };

function FixedCam({ layout, view }: { layout: FireLayout; view: View }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useFrame(() => {
    if (view === 'walk') return;
    const v = CAM ? { pos: [CAM[0], CAM[1], CAM[2]] as [number, number, number], look: [CAM[3], CAM[4], CAM[5]] as [number, number, number], fov: CAM[6] ?? 50 } : viewFor(layout, view);
    camera.position.set(...v.pos);
    camera.lookAt(...v.look);
    if (camera.fov !== v.fov) { camera.fov = v.fov; camera.updateProjectionMatrix(); }
  });
  return null;
}

function Probe({ director }: { director: LightDirector }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => { Object.assign((window as unknown as { __bonfirePreview: object }).__bonfirePreview, { gl, scene, camera, director }); }, [gl, scene, camera, director]);
  useFrame((_, dt) => {
    const now = performance.now();
    if (preview.last) preview.frames.push(now - preview.last);
    if (preview.frames.length > 600) preview.frames.shift();
    preview.last = now;
    director.update(camera, Math.min(dt, 0.1), preview.view === 'walk' ? { x: player.x, y: 1.6, z: player.z } : undefined);
    const s = (window as unknown as { __bonfirePreview: { stats: Record<string, number> } }).__bonfirePreview.stats;
    s.calls = gl.info.render.calls; s.triangles = gl.info.render.triangles; s.programs = gl.info.programs?.length ?? 0;
    s.textures = gl.info.memory.textures; s.geometries = gl.info.memory.geometries;
  });
  return null;
}

/** The collision world for the preview: the fire's colliders, the stream (spring), the town's bounds. */
function useCollision(layouts: FireLayout[]) {
  useEffect(() => {
    const boxes = layouts.flatMap((l) => fireColliders(l).boxes), circles = layouts.flatMap((l) => fireColliders(l).circles);
    const w: CollisionWorld = { bounds: NEW_TOWN_BOUNDS, boxes, circles, extra: FIRE === 'spring' ? [streamBlocks] : [] };
    setCollisionWorld(w);
    setWalkWorld({ minX: layouts[0].x - 25, maxX: layouts[0].x + 25, minZ: layouts[0].z - 25, maxZ: layouts[0].z + 25 }, blocked, GROUNDS.suggested.paths.filter((p) => !p.hidden).map((p) => ({ points: p.points, width: p.width })));
    return () => setCollisionWorld(null);
  }, [layouts]);
}

function Scene({ view, fx, light }: { view: View; fx: boolean; light: Light }) {
  const gl = useThree((s) => s.gl);
  const [ready, setReady] = useState(false);
  useEffect(() => { initLibraryTextures(gl, { transcoderPath: DECODER_PATH }); initHouseLoaders(gl); setReady(true); }, [gl]);
  const quality = useSettings((s) => s.quality) as Quality;
  const director = useMemo(() => new LightDirector(QUALITY[quality].lightPool), []); // eslint-disable-line react-hooks/exhaustive-deps
  const layouts = useFireLayouts('suggested', [FIRE]);
  useCollision(layouts);
  const l = layouts[0];
  if (CAMREL && !CAM) CAM = [l.x + CAMREL[0], CAMREL[1], l.z + CAMREL[2], l.x + CAMREL[3], CAMREL[4], l.z + CAMREL[5], CAMREL[6] ?? 50];
  useEffect(() => {
    if (view === 'walk') { const v = viewFor(l, 'approach'); player.x = v.pos[0]; player.z = v.pos[2]; player.heading = Math.atan2(l.x - v.pos[0], l.z - v.pos[2]); }
  }, [view, l]);
  const water = FIRE === 'spring' ? { x: STREAM_TOWN.reflection_spot.x - 1.2, z: STREAM_TOWN.reflection_spot.z } : null;
  if (!ready) return null;
  return (
    <>
      <AnimHub quality={quality} />
      <TownSky light={light} />
      {director.pool.map((p) => <primitive key={p.name} object={p} />)}
      <TownGround />
      <Mountains />
      {FIRE === 'spring' && <Suspense fallback={null}><TownStream light={light} /></Suspense>}
      <Falling count={1500} color={SKIES[light].snowfall} size={0.1} speed={1.1} area={[l.x - 30, l.x + 30, l.z - 30, l.z + 30]} />
      <BonfireLayer variant="suggested" townPaths={GROUNDS.suggested.paths} director={director} only={[FIRE]} effects={fx} listener={view === 'walk' ? 'player' : 'camera'} water={water} />
      {view === 'walk' ? <><Player /><ClickToWalk /></> : <FixedCam layout={l} view={view} />}
      <Probe director={director} />
    </>
  );
}

const LIGHTS: Light[] = ['dusk', 'twilight', 'night'];

export default function BonfirePreview() {
  const [view, setView] = useState<View>(preview.view);
  const [fx, setFx] = useState(preview.fx);
  const light = useTown((s) => s.light);
  const quality = useSettings((s) => s.quality) as Quality;
  useKeyboard();
  useEffect(() => { input.walking = view === 'walk'; preview.view = view; }, [view]);
  useEffect(() => {
    (window as unknown as { __bonfirePreview: object }).__bonfirePreview = {
      fire: FIRE, stats: {} as Record<string, number>,
      setView: (v: View) => setView(v), setFx: (on: boolean) => setFx(on), setLight: (x: Light) => useTown.getState().setLight(x),
      place: (x: number, z: number, heading: number) => { player.x = x; player.z = z; player.heading = heading; },
      perf: () => { const f = [...preview.frames].sort((a, b) => a - b); const p = (q: number) => f[Math.min(f.length - 1, Math.floor(q * f.length))] ?? 0; return { n: f.length, fps: f.length ? 1000 / (f.reduce((a, b) => a + b, 0) / f.length) : 0, p50: p(0.5), p95: p(0.95), p99: p(0.99) }; },
      resetPerf: () => { preview.frames.length = 0; },
    };
  }, []);
  const bar: CSSProperties = { position: 'fixed', left: 12, top: 12, display: 'flex', flexWrap: 'wrap', gap: 6, fontFamily: 'Georgia, serif', maxWidth: 560 };
  const b = (on: boolean): CSSProperties => ({ padding: '6px 11px', borderRadius: 16, border: '1px solid #f3e9d855', background: on ? '#f28c28' : '#1d1b3acc', color: on ? '#3b1406' : '#f3e9d8', cursor: 'pointer', fontSize: 13 });
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#1d1b3a' }}>
      <Canvas dpr={QUALITY[quality].dpr} gl={{ antialias: QUALITY[quality].antialias }} camera={{ position: [0, 5, 10], fov: 55, near: 0.15, far: 600 }}>
        <Scene view={view} fx={fx} light={light} />
      </Canvas>
      {!CLEAN && (
        <>
          <div style={bar}>
            <span style={{ color: '#f3e9d8', padding: '6px 4px' }}>{FIRE === 'main' ? 'Forest bonfire' : 'Spring fire'} ·</span>
            {views.map((v) => <button key={v} style={b(view === v)} onClick={() => setView(v)}>{v}</button>)}
            {LIGHTS.map((x) => <button key={x} style={b(light === x)} onClick={() => useTown.getState().setLight(x)}>{x}</button>)}
            <button style={b(fx)} onClick={() => setFx(!fx)}>effects {fx ? 'on' : 'off'}</button>
            <a style={{ ...b(false), textDecoration: 'none' }} href={`?bonfire=${FIRE === 'main' ? 'spring' : 'main'}`}>{FIRE === 'main' ? 'spring →' : 'main →'}</a>
          </div>
          <div style={{ position: 'fixed', right: 12, top: 12, color: '#f3e9d8cc', font: '12px Georgia, serif', maxWidth: 280, textAlign: 'right' }}>
            Click anywhere once for sound. Walk view: WASD or click to walk; E sits, H / U / C gestures, moving stands up.
          </div>
          {view === 'walk' && <><SeatPrompts /><Joystick /></>}
        </>
      )}
    </div>
  );
}
