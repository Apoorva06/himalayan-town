/**
 * The V04 town (?town=new): the approved master layout with the V03b houses (instanced, LOD, look materials), the venues
 * through their adapters, shops and greybox venues, and the evening dressing. The original town stays the default.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { LightDirector } from './lightDirector';
import { prepareLibraryProp } from './prepareLibraryProp';
import type * as THREE from 'three';
import { Mountains } from '../terrain/Mountains';
import { Entrance } from '../landmarks/Entrance';
import { Shop } from '../buildings/Shop';
import { ChristmasTree } from '../landmarks/ChristmasTree';
import { Stage } from '../landmarks/Stage';
import { Bonfire } from '../landmarks/Bonfire';
import { Spring } from '../landmarks/Spring';
import { Forest } from '../vegetation/Forest';
import { Falling } from '../weather/Falling';
import { TREES } from '../config/trees';
import { SHOPS } from '../config/town';
import ground from '../config/townGround.json';
import { setCollisionWorld, type Circle } from '../../physics/collision';
import { cameraRooms } from '../../player/cameraRooms';
import { buildTownCollision, roomAt, type Room, type VenueColliders } from './colliders';
import { clearTrees, distanceToPath, type Path } from './dressing';
import { BulbStrings, ChimneySmoke, Lanterns, PATHS, SQUARE, TownGround } from './TownDressing';
import { HouseBatches } from './HouseBatches';
import { Greybox } from './Greybox';
import { Venue, venuesMounted } from './venues';
import { loadHouse } from './houseAssets';
import { preloadLooks } from './lookMaterials';
import type { HouseModel } from './layout';
import { TownSky, SKIES } from './TownSky';
import { INITIAL_BUILDINGS, useTown } from './store';
import { DEG, type TownBuilding } from './layout';
import { PARAMS } from '../../app/testMode';

const area = (name: string) => ground.areas.find((a) => a.name === name)!;
const TREE_AT = ground.square.tree as [number, number];
const FIRE = area('Forest bonfire').centre, SPRING_AT = area('Secret spring').centre, SMALL = area('Small fire').centre;
/** The forest as it is (no new trees), with the trees standing on a building, a road or the square taken out. */
const KEPT_TREES = clearTrees(TREES, INITIAL_BUILDINGS, PATHS, SQUARE);
const LANDMARK_CIRCLES: Circle[] = [
  { x: TREE_AT[0], z: TREE_AT[1], r: 3.6 }, { x: FIRE[0], z: FIRE[1], r: 1.6 }, { x: SMALL[0], z: SMALL[1], r: 1.0 }, { x: SPRING_AT[0], z: SPRING_AT[1], r: 3.4 },
  ...KEPT_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
];
/** ?off=venues,houses,lanterns,smoke,forest,snow (performance checks): leave parts out to measure what each costs. */
const OFF = new Set((PARAMS.get('off') ?? '').split(','));
export const townStats = { trees: KEPT_TREES.length, treesRemoved: TREES.length - KEPT_TREES.length, revealMs: 0, lightSources: 0, transmissionStripped: 0 };

/** Keeps the collision world and camera rooms in step with the buildings and the venues that have loaded. */
function useTownCollision() {
  const venues = useRef<Record<string, VenueColliders | undefined>>({});
  const rooms = useRef<Room[]>([]);
  const rebuild = useCallback(() => {
    const built = buildTownCollision(useTown.getState().buildings, venues.current, LANDMARK_CIRCLES);
    setCollisionWorld(built.world);
    rooms.current = built.rooms;
  }, []);
  useEffect(() => {
    rebuild();
    cameraRooms.at = (x, z) => roomAt(rooms.current, x, z);
    const off = useTown.subscribe((s, p) => { if (s.version !== p.version) rebuild(); });
    return () => { off(); setCollisionWorld(null); cameraRooms.at = null; };
  }, [rebuild]);
  return useCallback((id: string, c: VenueColliders | undefined) => { venues.current[id] = c; rebuild(); }, [rebuild]);
}

/** Street mouth of the artisan street at a given z (for the string lights across it). */
function streetAt(z: number): number {
  const street = PATHS.find((p: Path) => p.kind === 'street')!.points;
  let best = street[0];
  for (const p of street) if (Math.abs(p[1] - z) < Math.abs(best[1] - z)) best = p;
  return best[0];
}

const STREET_SPANS = [20, 27, 34, 41].map((z) => { const x = streetAt(z); return [[x - 4.4, 4.3, z], [x + 4.4, 4.3, z]] as [[number, number, number], [number, number, number]]; });

function ShopAt({ b, i }: { b: TownBuilding; i: number }) {
  const s = SHOPS[i % SHOPS.length];
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id)!);
  return <Shop position={[live.x, 0, live.z]} rotation={live.rotationY * DEG} name={s.name} awning={s.a} goods={s.g} />;
}

function StageAt({ b }: { b: TownBuilding }) {
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id)!);
  return <Stage position={[live.x, 0, live.z]} rotation={live.rotationY * DEG} />;
}

function GreyboxAt({ b }: { b: TownBuilding }) {
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id)!);
  return <Greybox building={live} storeys={b.id === 'bookshop' ? 2 : 1} />;
}

/**
 * Keeps the town hidden until its house models, textures and venues are in, then compiles every shader once (in parallel
 * where the browser allows, with rendering paused) and shows it. Without this, each venue arriving with its own lights
 * made every material compile again: on the laptop's D3D11 driver that froze the page for minutes.
 */
function useReveal(group: React.RefObject<THREE.Group | null>, director: LightDirector) {
  const { gl, scene, camera, setFrameloop } = useThree();
  useEffect(() => {
    let live = true;
    const models = [...new Set(INITIAL_BUILDINGS.filter((b) => b.kind === 'house').map((b) => b.model as HouseModel))];
    const started = performance.now();
    Promise.all([...models.map(loadHouse), preloadLooks(), venuesMounted(25000)])
      .then(() => new Promise((r) => setTimeout(r, 300))) // two frames for the batches and venue boundaries to commit
      .then(async () => {
        if (!live || !group.current) return;
        setFrameloop('never');
        townStats.transmissionStripped += prepareLibraryProp(group.current);
        director.collect(group.current);
        group.current.visible = true;
        await gl.compileAsync(scene, camera);
        townStats.revealMs = Math.round(performance.now() - started);
      })
      .finally(() => { if (!live) return; if (group.current) group.current.visible = true; setFrameloop('always'); useTown.setState({ revealed: true }); });
    return () => { live = false; };
  }, [gl, scene, camera, setFrameloop, group, director]);
}

export function NewTown() {
  const light = useTown((s) => s.light);
  const gate = useRef<THREE.Group>(null);
  const director = useMemo(() => new LightDirector(), []);
  useReveal(gate, director);
  const tick = useRef(0);
  useFrame(({ camera }, dt) => {
    if (tick.current++ % 120 === 0 && gate.current?.visible) {
      // things added later (a late venue, a prop model): no transmission glass, and their lights join the director
      townStats.transmissionStripped += prepareLibraryProp(gate.current);
      director.collect(gate.current);
    }
    director.update(camera, Math.min(dt, 0.1));
  });
  townStats.lightSources = director.sourceCount;
  const onColliders = useTownCollision();
  const buildings = INITIAL_BUILDINGS; // identity and kind never change; positions are read live
  const shops = useMemo(() => buildings.filter((b) => b.kind === 'shop'), [buildings]);
  return (
    <>
      <TownSky light={light} />
      <group ref={gate} visible={false} name="town">
      {director.pool.map((l) => <primitive key={l.name} object={l} />)}
      <TownGround />
      <Entrance />
      {!OFF.has('houses') && <HouseBatches />}
      {buildings.filter((b) => b.kind === 'venue').map((b) => (b.venue && !OFF.has('venues')
        ? <Venue key={b.id} building={b} onColliders={onColliders} />
        : <GreyboxAt key={b.id} b={b} />))}
      {shops.map((b, i) => <ShopAt key={b.id} b={b} i={i} />)}
      {buildings.filter((b) => b.kind === 'stage').map((b) => <StageAt key={b.id} b={b} />)}
      <ChristmasTree position={[TREE_AT[0], 0, TREE_AT[1]]} />
      <BulbStrings spans={STREET_SPANS} />
      <Bonfire position={[FIRE[0], 0, FIRE[1]]} scale={1} />
      <Spring position={[SPRING_AT[0], 0, SPRING_AT[1]]} />
      <Bonfire position={[SMALL[0], 0, SMALL[1]]} scale={0.6} />
      {!OFF.has('forest') && <Forest trees={KEPT_TREES} />}
      <Mountains />
      {!OFF.has('lanterns') && <Lanterns director={director} />}
      {!OFF.has('smoke') && <ChimneySmoke colour={light === 'dusk' ? '#d9c8c4' : light === 'twilight' ? '#8d97bf' : '#4a5378'} />}
      {!OFF.has('snow') && <Falling count={3000} color={SKIES[light].snowfall} size={0.12} speed={1.1} area={[-70, 70, -95, 70]} />}
      </group>
    </>
  );
}

/** Kept for tests: is a point on a road? */
export const onRoad = (x: number, z: number) => PATHS.some((p: Path) => distanceToPath(p.points, x, z) < p.width / 2);
