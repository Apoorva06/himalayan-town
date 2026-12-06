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
import rules from '../config/townRules.json';
import { obbDistance, setCollisionWorld, type Circle, type OrientedBox } from '../../physics/collision';
import { townCamera } from '../cameraSpaces';
import { buildTownCollision } from './colliders';
import { clearTrees, distanceToPath, inPolygon, type Path } from './dressing';
import { BulbStrings, ChimneySmoke, Lanterns, PATHS, TownGround } from './TownDressing';
import { GROUNDS, activeGround, areaOf, useGround, type TownGroundData } from './ground';
import { WhisperingGardenSlot, WishingTreeSlot } from './slots';
import { TownShops, shopBlocker, shopCameraSolid, shopIdOf, shopLights, townShops } from './townShops';
import { TownStream } from './TownStream';
import { streamBlocks } from './streamGround';
import { HouseBatches } from './HouseBatches';
import { Greybox } from './Greybox';
import { Venue, venuesMounted, type LoadedVenue } from './venues';
import { loadHouse } from './houseAssets';
import { preloadLooks } from './lookMaterials';
import type { HouseModel } from './layout';
import { TownSky, SKIES } from './TownSky';
import { INITIAL_BUILDINGS, useTown } from './store';
import { DEG, venueDelta, type TownBuilding } from './layout';
import { PARAMS } from '../../app/testMode';
// W01 terrain hooks (?terrain=1): heights for everything placed, the terrain meshes, walking and camera limits
import { groundY, terrainFrame, terrainOn, tooSteep } from '../terrain/terrain';
import { TerrainMesh } from '../terrain/TerrainMesh';
import { TerrainWalls } from '../terrain/TerrainWalls';
// landscape integration (6 Dec 2026): the representative street section, behind &street=1
import { streetSample, streetSampleOn } from '../landscape/sample';
import { StreetSample, sampleWalls } from '../landscape/StreetSample';
import { sampleCircles } from '../landscape/sample';

/** The fir, the two fires and the spring of a ground. */
function landmarks(g: TownGroundData) {
  const at = (name: string) => areaOf(g, name)!.centre;
  return { tree: g.square.tree, fire: at('Forest bonfire'), spring: at('Secret spring'), small: areaOf(g, 'Small fire')?.centre ?? null };
}
const SMALL_DEFAULT = areaOf(GROUNDS.current, 'Small fire')?.centre ?? [37, -42];
/** Clear ground the forest keeps off: the square, its bays, the Whispering Garden and the wishing tree's ring. */
function openGround(g: TownGroundData): [number, number][][] {
  const disc = (c: [number, number], r: number) => Array.from({ length: 24 }, (_, i) => [c[0] + r * Math.cos(i * Math.PI / 12), c[1] + r * Math.sin(i * Math.PI / 12)] as [number, number]);
  const out = [g.square.outline, ...(g.square.bays ?? []).map((b) => disc(b.centre, b.r + 1))];
  const wg = g.whisperingGarden;
  if (wg) out.push(Array.from({ length: 24 }, (_, i) => [wg.centre[0] + (wg.radius[0] + 1) * Math.cos(i * Math.PI / 12), wg.centre[1] + (wg.radius[1] + 1) * Math.sin(i * Math.PI / 12)] as [number, number]));
  return out;
}
/** The forest as it is (no new trees), with the trees standing on a building, a road, the square or a garden taken out. */
const keptTrees = (buildings: TownBuilding[], g: TownGroundData) => {
  const open = openGround(g);
  // the street sample's library trees replace the old cone trees in its section (landscape integration)
  if (streetSampleOn) open.push([[SS.x0, SS.z0], [SS.x1, SS.z0], [SS.x1, SS.z1], [SS.x0, SS.z1]]);
  return clearTrees(TREES, buildings, g.paths, g.square.outline).filter((t) => open.every((poly) => !inPolygon(poly, t.x, t.z))
    && !(g.stream && streamBlocks(t.x, t.z, 0.6 * t.s)));
};
const landmarkCircles = (trees: typeof TREES, g: TownGroundData): Circle[] => {
  const l = landmarks(g);
  const wt = g.wishingTree;
  const slots = (g.whisperingGarden?.slots ?? []).filter((s) => s.kind !== 'lantern_glow' && s.kind !== 'snowy_shrub');
  return [
    { x: l.tree[0], z: l.tree[1], r: 3.6 }, { x: l.fire[0], z: l.fire[1], r: 1.6 },
    ...(l.small ? [{ x: l.small[0], z: l.small[1], r: 1.0 }] : []), ...(g.stream ? [] : [{ x: l.spring[0], z: l.spring[1], r: 3.4 }]),
    ...(wt ? [{ x: wt.slot.x, z: wt.slot.z, r: 0.6 }, { x: wt.board.x, z: wt.board.z, r: 0.5 }] : []),
    ...slots.map((s) => ({ x: s.x, z: s.z, r: s.kind === 'deodar' ? 0.4 : s.kind === 'sheltered_bench' ? 0.7 : 0.4 })),
    ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
    ...(streetSampleOn ? sampleCircles() : []), // the street sample's trunks, benches, planters and signposts block walkers
  ];
};
const SS = streetSample.section;
let currentTrees = keptTrees(INITIAL_BUILDINGS, activeGround());
/** ?off=venues,houses,lanterns,smoke,forest,snow (performance checks): leave parts out to measure what each costs. */
const OFF = new Set((PARAMS.get('off') ?? '').split(','));
export const townStats = { trees: currentTrees.length, treesRemoved: TREES.length - currentTrees.length, revealMs: 0, lightSources: 0, transmissionStripped: 0 };

/** Building heights for the camera (it stays out of them; walkers use the same boxes in 2D). */
const CAMERA_TOP: Record<string, number> = { tower_a: 16, house_2f_a: 10, farmhouse_garden: 9, cottage_a: 7, granary_a: 5 };

/**
 * The camera may not be inside any building box (below its top), nor inside a camera-only blocker (pure). `ground`: the
 * terrain height (W01), so each box's bottom and top count from the ground it stands on (0 on the flat town).
 */
export function townCameraSolid(boxes: OrientedBox[], x: number, y: number, z: number, margin = 0.3, ground: (x: number, z: number) => number = () => 0): boolean {
  for (const o of boxes) {
    const yb = y - ground(o.x, o.z);
    if (yb < (o.bottom ?? 0) - 0.1 || yb > (o.top ?? 9) + 0.1) continue;
    if (obbDistance(o, x, z) < margin) return true;
  }
  return false;
}

/**
 * Keeps the collision world, the town camera's solids and the venues' data-only lights in step with the buildings
 * (placement tool moves) and with the venues as they load.
 */
function useTownCollision(director: LightDirector) {
  const venues = useRef<Record<string, LoadedVenue | null>>({});
  const rebuild = useCallback(() => {
    const buildings = useTown.getState().buildings;
    const colliders = Object.fromEntries(Object.entries(venues.current).map(([id, v]) => [id, v?.colliders]));
    const built = buildTownCollision(buildings, colliders, landmarkCircles(currentTrees, activeGround()));
    // houses: their camera height by type (the footprint boxes come in building order)
    built.world.boxes.forEach((o) => {
      const b = buildings.find((x) => x.kind === 'house' && Math.abs(x.x - o.x) < 1e-6 && Math.abs(x.z - o.z) < 1e-6);
      if (b && o.top === undefined) o.top = CAMERA_TOP[b.model ?? ''] ?? 9;
    });
    // the real shops (townShops.tsx): their own colliders instead of the slot's footprint box
    const shops = townShops(buildings);
    const shopSpots = new Set(buildings.filter((b) => shopIdOf(b)).map((b) => `${b.x.toFixed(4)},${b.z.toFixed(4)}`));
    built.world.boxes = built.world.boxes.filter((o) => !shopSpots.has(`${o.x.toFixed(4)},${o.z.toFixed(4)}`));
    built.world.extra.push(shopBlocker(shops));
    director.setVirtual('shops', shopLights(shops));
    if (terrainOn) built.world.extra.push(tooSteep); // W01: wall faces and steep banks block walkers
    if (activeGround().stream) built.world.extra.push(streamBlocks); // the shared stream's water and trench (not the bridge)
    setCollisionWorld(built.world);
    (window as unknown as { __town?: { collision?: unknown } }).__town!.collision = built.world; // for the placement checks
    // W01: the rig works relative to the player's ground; the camera also stays out of the hillside
    townCamera.solid = terrainOn
      ? (x, y, z) => { const wy = y + terrainFrame.playerGround; return wy < groundY(x, z) + 0.35 || townCameraSolid(built.world.boxes, x, wy, z, 0.3, groundY) || shopCameraSolid(shops, x, wy, z); }
      : (x, y, z) => townCameraSolid(built.world.boxes, x, y, z) || shopCameraSolid(shops, x, y, z);
    for (const [id, v] of Object.entries(venues.current)) {
      const b = buildings.find((x) => x.venue === id);
      if (!b || !v?.lights) continue;
      const d = venueDelta(v.colliders.native, b);
      director.setVirtual(`venue:${id}`, v.lights.map((l) => ({ ...l, ...d.apply(l.x, l.z), y: l.y + groundY(b.x, b.z) }))); // W01: on its pad
    }
  }, [director]);
  useEffect(() => {
    rebuild();
    const off = useTown.subscribe((s, p) => { if (s.version !== p.version) rebuild(); });
    return () => { off(); setCollisionWorld(null); townCamera.solid = null; };
  }, [rebuild]);
  return useCallback((id: string, v: LoadedVenue | null) => { venues.current[id] = v; rebuild(); }, [rebuild]);
}

/** Street mouth of the artisan street at a given z (for the string lights across it). */
function streetAt(paths: Path[], z: number): number {
  const street = paths.find((p: Path) => p.kind === 'street')!.points;
  let best = street[0];
  for (const p of street) if (Math.abs(p[1] - z) < Math.abs(best[1] - z)) best = p;
  return best[0];
}

const streetSpans = (paths: Path[]) => [20, 27, 34, 41].map((z) => { const x = streetAt(paths, z), y = 4.3 + groundY(x, z); return [[x - 4.4, y, z], [x + 4.4, y, z]] as [[number, number, number], [number, number, number]]; });

function ShopAt({ b, i }: { b: TownBuilding; i: number }) {
  const s = SHOPS[i % SHOPS.length];
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id));
  if (!live) return null;
  // the six entrance shops' themes (their own kit comes from worktree-shops; until then the old shop stands in)
  const theme = (rules.shopThemes as Record<string, string> | undefined)?.[b.id] ?? s.name;
  return <Shop position={[live.x, groundY(live.x, live.z), live.z]} rotation={live.rotationY * DEG} name={theme} awning={s.a} goods={s.g} />;
}

function StageAt({ b }: { b: TownBuilding }) {
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id));
  if (!live) return null;
  return <Stage position={[live.x, groundY(live.x, live.z), live.z]} rotation={live.rotationY * DEG} />;
}

/** A greybox venue; none when the arrangement shown has left the building out (revision 2 has no art studio). */
function GreyboxAt({ b }: { b: TownBuilding }) {
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id));
  if (!live) return null;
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
  const onColliders = useTownCollision(director);
  // the forest clears round the buildings of the arrangement shown (recomputed when switching current / suggested)
  const variant = useTown((s) => s.variant);
  const arrangement = useTown((s) => s.stashed === null && s.variant === 'current' ? s.history.length : -1);
  const g = useGround();
  const marks = useMemo(() => landmarks(g), [g]);
  const spans = useMemo(() => streetSpans(g.paths), [g]);
  const trees = useMemo(() => {
    currentTrees = keptTrees(useTown.getState().buildings, g);
    townStats.trees = currentTrees.length; townStats.treesRemoved = TREES.length - currentTrees.length;
    return currentTrees;
  }, [variant, arrangement, g]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { useTown.setState((s) => ({ version: s.version + 1 })); }, [trees]); // colliders follow the new forest
  const buildings = INITIAL_BUILDINGS; // identity and kind never change; positions are read live
  const sampleWallList = useMemo(() => (streetSampleOn ? sampleWalls() : []), []);
  const shops = useMemo(() => buildings.filter((b) => b.kind === 'shop'), [buildings]);
  return (
    <>
      <TownSky light={light} />
      <group ref={gate} visible={false} name="town">
      {director.pool.map((l) => <primitive key={l.name} object={l} />)}
      {terrainOn ? <><TerrainMesh /><TerrainWalls extra={sampleWallList} /></> : <TownGround />}
      {streetSampleOn && <StreetSample />}
      <Entrance />
      {!OFF.has('houses') && <HouseBatches />}
      {buildings.filter((b) => b.kind === 'venue').map((b) => (b.venue && !OFF.has('venues')
        ? <Venue key={b.id} building={b} onColliders={onColliders} />
        : <GreyboxAt key={b.id} b={b} />))}
      <TownShops buildings={shops} />
      {shops.filter((b) => !shopIdOf(b)).map((b, i) => <ShopAt key={b.id} b={b} i={i} />)}
      {buildings.filter((b) => b.kind === 'stage').map((b) => <StageAt key={b.id} b={b} />)}
      <ChristmasTree position={[marks.tree[0], groundY(marks.tree[0], marks.tree[1]), marks.tree[1]]} />
      <BulbStrings spans={spans} />
      <Bonfire position={[marks.fire[0], groundY(marks.fire[0], marks.fire[1]), marks.fire[1]]} scale={1} />
      {g.stream && !OFF.has('stream') && <TownStream light={light} />}
      {/* the old spring stays mounted (hidden under the stream) so its light is in the director's pool from the start:
          mounting it later would add a real light and recompile every shader */}
      <group visible={!g.stream}><Spring position={[marks.spring[0], groundY(marks.spring[0], marks.spring[1]), marks.spring[1]]} /></group>
      {/* the small spring fire: always mounted (its light stays in the pool), hidden where the ground has none (rev 2: the
          stream's ritual space is there) */}
      <group visible={!!marks.small}><Bonfire position={[(marks.small ?? SMALL_DEFAULT)[0], groundY(...(marks.small ?? SMALL_DEFAULT) as [number, number]), (marks.small ?? SMALL_DEFAULT)[1]]} scale={0.6} /></group>
      {g.whisperingGarden && <group position-y={groundY(...g.whisperingGarden.centre)}><WhisperingGardenSlot slots={g.whisperingGarden.slots} /></group>}
      {g.wishingTree && <group position-y={groundY(g.wishingTree.slot.x, g.wishingTree.slot.z)}><WishingTreeSlot slot={g.wishingTree.slot} ring={g.wishingTree.ring} board={g.wishingTree.board} /></group>}
      {!OFF.has('forest') && <Forest trees={trees} />}
      {!terrainOn && <Mountains />}
      {!OFF.has('lanterns') && <Lanterns director={director} />}
      {!OFF.has('smoke') && <ChimneySmoke colour={light === 'dusk' ? '#d9c8c4' : light === 'twilight' ? '#8d97bf' : '#4a5378'} />}
      {!OFF.has('snow') && <Falling count={3000} color={SKIES[light].snowfall} size={0.12} speed={1.1} area={[-70, 70, -95, 70]} />}
      </group>
    </>
  );
}

/** Kept for tests: is a point on a road? */
export const onRoad = (x: number, z: number) => PATHS.some((p: Path) => distanceToPath(p.points, x, z) < p.width / 2);
