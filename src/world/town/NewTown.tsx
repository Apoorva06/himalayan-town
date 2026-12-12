/**
 * The V04 town (?town=new): the approved master layout with the V03b houses (instanced, LOD, look materials), the venues
 * through their adapters, shops and greybox venues, and the evening dressing. The original town stays the default.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { LightDirector } from './lightDirector';
import { QUALITY_AT_START } from '../../app/settings/quality';
import { prepareLibraryProp } from './prepareLibraryProp';
import { stabiliseMaterials } from './stabiliseMaterials';
/** Anisotropic filtering for the town's textures: up to 8 (what the device allows). */
const ANISO = (gl: { capabilities: { getMaxAnisotropy: () => number } }) => Math.min(8, gl.capabilities.getMaxAnisotropy());
import type * as THREE from 'three';
import { SPAWN } from '../config/landmarks';
import { Mountains } from '../terrain/Mountains';
import { Entrance } from '../landmarks/Entrance';
import { Shop } from '../buildings/Shop';
import { ChristmasTree } from '../landmarks/ChristmasTree';
import { squareTreeCircles, TownChristmasTree } from '../landmarks/squareTrees';
import { Stage } from '../landmarks/Stage';
import { Bonfire } from '../landmarks/Bonfire';
import { Spring } from '../landmarks/Spring';
import { Forest } from '../vegetation/Forest';
import { Snowfall, type RoofBox } from '../weather/Snowfall';
import { TREES } from '../config/trees';
import { SHOPS } from '../config/town';
import rules from '../config/townRules.json';
import { blocked, boxesNear, hitsObb, obbDistance, setCollisionWorld, type OrientedBox, type Circle } from '../../physics/collision';
import { cameraDoors, cameraRooms, setCameraRooms, townCamera, type Room as CameraRoom } from '../cameraSpaces';
import { player } from '../../player/input';
import { sealedAt, setWalkWorld } from '../../nav/walkHelp';
import { WELCOME_CAT, WelcomeCat } from './WelcomeCat';
import { placesNow, SIGNAGE, townPlaces } from '../signage/places';
import { NameBoards, type Board } from '../signage/NameBoard';
import { promptsNow } from '../signage/prompts';
import { setGroundProvider } from '../../physics/ground';
import { inStructure, structureHeight } from '../landscape/structures';
import { Structures } from '../landscape/LandscapeStructures';
import { Fingerposts, junctionPosts, type Post } from '../signage/Fingerpost';
import { buildTownCollision, footprintBox, townCameraSolid, trunkPosts } from './colliders';
import { buildGrid, nearby, obbExtent, type Grid } from '../../physics/grid';
import { clearTrees, distanceToPath, inPolygon, type Path } from './dressing';
import { BulbStrings, ChimneySmoke, Lanterns, PATHS, TownGround } from './TownDressing';
import { GROUNDS, activeGround, areaOf, useGround, type TownGroundData } from './ground';
import { slotComponents, WhisperingGardenSlot, WishingTreeSlot } from './slots';
import { COLLIDERS as GARDEN_COLLIDERS, GARDEN as GARDEN_CFG } from '../config/whisperingGarden';
import { TownShops, shopBlocker, shopCameraSolid, shopIdOf, shopLights, townShops } from './townShops';
import { TownStream } from './TownStream';
import { cafeBridgeDeck, onCafeBridge, streamBlocks } from './streamGround';
import { HouseBatches } from './HouseBatches';
import { Greybox } from './Greybox';
import { loadShopKit, loadVenue, mountedVenues, shopCollision, shopLight, ShopSlot, Venue, venueGate, venuesMounted, VENUE_IDS, type LoadedVenue, type ShopKit } from './venues';
import { loadHouse } from './houseAssets';
import { preloadLooks } from './lookMaterials';
import type { HouseModel } from './layout';
import { TownSky, SKIES } from './TownSky';
import { INITIAL_BUILDINGS, useTown } from './store';
import { DEG, venueDelta, type TownBuilding } from './layout';
import { PARAMS, TEST } from '../../app/testMode';
// W01 terrain hooks (?terrain=1): heights for everything placed, the terrain meshes, walking and camera limits
import { groundY, terrainFrame, terrainOn, tooSteep } from '../terrain/terrain';
import { TerrainMesh } from '../terrain/TerrainMesh';
import { matchLyingSnow } from '../terrain/naturalGround';
import { useSettings } from '../../app/settings/store';
import { TerrainWalls } from '../terrain/TerrainWalls';
// landscape integration (6 Dec 2026): the representative street section, behind &street=1
import { streetSample, streetSampleOn } from '../landscape/sample';
import { StreetSample, Vegetation, prefetchVegetation, sampleWalls, vegetationReady } from '../landscape/StreetSample';
import { townPlacements, townTrunks, townVegetationOff } from '../landscape/townVegetation';
// town-wide vegetation (8 Dec 2026): on with the terrain; it replaces the old cone forest (&veg=0 brings that back)
const townVegOn = terrainOn && !townVegetationOff;
import { sampleCircles } from '../landscape/sample';
import { trunkRadius } from '../vegetation/trunks';
import { extraColliders, onExtraColliders } from '../../physics/extraColliders';
import { BONFIRES } from '../bonfire/config';
import { compileForFrame, warmupHold } from '../../app/loading/compileForFrame';

/** The two bonfires on the shared fire system: part of the town, on by default (coordinator, 8 Dec 2026); &bonfire=0 is a dev
 * off-switch (the old placeholder fires come back). */
const BONFIRE = PARAMS.get('bonfire') !== '0';
const BonfireLayer = BONFIRE ? lazy(() => import('../bonfire/BonfireLayer').then((m) => ({ default: m.BonfireLayer }))) : null;
/** The old forest trees inside the new clearings are taken out (the clearings bring their own library deodars). */
const inClearing = (x: number, z: number) => BONFIRE && BONFIRES.fires.some((f) => {
  const a = f.anchor[useTown.getState().ground];
  return !!a && Math.hypot(x - a[0], z - a[1]) < f.clearTrees;
});
/** The town's light pool (the bonfires register their light sources with it). */
export const townLights: { director: LightDirector | null } = { director: null };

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
  if (townVegOn) return []; // the town's library vegetation replaces every old cone tree
  const open = openGround(g);
  // the street sample's library trees replace the old cone trees in its section (landscape integration)
  if (streetSampleOn) open.push([[SS.x0, SS.z0], [SS.x1, SS.z0], [SS.x1, SS.z1], [SS.x0, SS.z1]]);
  return clearTrees(TREES, buildings, g.paths, g.square.outline).filter((t) => open.every((poly) => !inPolygon(poly, t.x, t.z))
    && !(g.stream && streamBlocks(t.x, t.z, 0.6 * t.s)) && !inClearing(t.x, t.z));
};
const landmarkCircles = (trees: typeof TREES, g: TownGroundData): Circle[] => {
  const l = landmarks(g);
  const wt = g.wishingTree;
  // the garden's markers only when its real component is absent (else gardenSolids gives its real solids)
  const slots = slotComponents.whisperingGarden === 'component' ? [] : (g.whisperingGarden?.slots ?? []).filter((s) => s.kind !== 'lantern_glow' && s.kind !== 'snowy_shrub');
  return [
    // the square's two trees (their own module: the fir's trunk, set stones and gifts; the cherry's trunk, stones, board)
    ...squareTreeCircles(l.tree, wt ? wt.slot : null, g.square.tree), ...(BONFIRE ? [] : [{ x: l.fire[0], z: l.fire[1], r: 1.6 }]),
    { x: WELCOME_CAT.x, z: WELCOME_CAT.z, r: WELCOME_CAT.collider }, // the cat at the start of the town (and its blanket)
    ...(l.small && !BONFIRE ? [{ x: l.small[0], z: l.small[1], r: 1.0 }] : []), ...(g.stream ? [] : [{ x: l.spring[0], z: l.spring[1], r: 3.4 }]),
    ...slots.map((s) => ({ x: s.x, z: s.z, r: s.kind === 'deodar' ? 0.4 : s.kind === 'sheltered_bench' ? 0.7 : 0.4 })),
    ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
    ...(streetSampleOn ? sampleCircles().filter((c) => !townVegOn || c.r > 0.5) : []), // the street sample's benches and planters (and its trunks without the town's vegetation)
    ...(townVegOn ? townTrunks() : []), // the town's tree trunks
  ];
};
const SS = streetSample.section;
let currentTrees = keptTrees(INITIAL_BUILDINGS, activeGround());
/** ?off=venues,houses,lanterns,smoke,forest,snow (performance checks): leave parts out to measure what each costs. */
const OFF = new Set((PARAMS.get('off') ?? '').split(','));
/** The low picture tier: the venues' lying snow without sparkle (as the ground's). */
const LOW_SNOW = useSettings.getState().quality === 'low';
export const townStats = { trees: currentTrees.length, treesRemoved: TREES.length - currentTrees.length, revealMs: 0, lightSources: 0, transmissionStripped: 0, loadPhases: {} as Record<string, number> };

/** Venues further than this from the arrival are prepared after the town is shown (load time L2). */
const FAR_FROM_ARRIVAL = 60;
/** The longest the reveal waits for the far venues once everything else is in (load time, 12 Dec 2026). They are fetched
 * first, so normally they are already in; this only guards against a venue that never arrives. */
const FAR_WAIT_MS = 45000;

/** Building heights for the camera (it stays out of them; walkers use the same boxes in 2D). */
const CAMERA_TOP: Record<string, number> = { tower_a: 16, house_2f_a: 10, farmhouse_garden: 9, cottage_a: 7, granary_a: 5 };

export { townCameraSolid } from './colliders';

/**
 * Keeps the collision world, the town camera's solids and the venues' data-only lights in step with the buildings
 * (placement tool moves) and with the venues as they load.
 */
function useTownCollision(director: LightDirector, setPosts: (p: Post[]) => void, setBoards: (b: Board[]) => void) {
  const venues = useRef<Record<string, LoadedVenue | null>>({});
  const rebuild = useCallback(() => {
    const buildings = useTown.getState().buildings;
    const colliders = Object.fromEntries(Object.entries(venues.current).map(([id, v]) => [id, v?.colliders]));
    const kit = shopKitNow.kit;
    const built = buildTownCollision(buildings, colliders, landmarkCircles(currentTrees, activeGround()),
      (b) => (b.kind === 'shop' && kit ? shopCollision(kit, b.id, b) : null));
    // colliders other places bring (the bonfire clearings): fire, seats, stones, trunks (camera solids too)
    const extra = extraColliders();
    built.world.boxes.push(...extra.boxes); built.world.circles.push(...extra.circles);
    if (kit) director.setVirtual('shops', buildings.filter((b) => b.kind === 'shop').flatMap((b) => { const l = shopLight(kit, b.id, b); return l ? [l] : []; }));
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
    // W01: wall faces and steep banks block walkers; the stream's water and trench too (not its bridge); the landscape's
    // log footbridge and temple steps open their corridors through both (landscape/structures.ts)
    // the explorers' bridge (the café's footbridge, the stream data's bridge) and its landings are a corridor too: its deck is
    // level at the banks' height, but the steep-bank rule closed both ends (stuck sweep with terrain, 8 Dec 2026)
    // inside a mounted venue's footprint its own floor and colliders decide, not the terrain's slope (the temple's stepped
    // base: its ring walk was cut off by the slope test, stuck sweep 8 Dec 2026)
    const venueFloors = buildings.filter((b) => b.kind === 'venue' && b.venue && venues.current[b.venue]).map((b) => footprintBox(b, 0));
    const onVenueFloor = (x: number, z: number) => venueFloors.some((o) => hitsObb(o, x, z, 0));
    // for sealing: a venue's structure can reach a little past its footprint (a stepped base, a plinth's edge)
    const nearVenue = (x: number, z: number) => venueFloors.some((o) => hitsObb(o, x, z, 1.5));
    if (terrainOn) built.world.extra.push((x, z, r) => !inStructure(x, z) && !onCafeBridge(x, z) && !onVenueFloor(x, z) && tooSteep(x, z, r));
    if (activeGround().stream) built.world.extra.push((x, z, r) => !(terrainOn && inStructure(x, z)) && streamBlocks(x, z, r));
    if (terrainOn) setGroundProvider('explorers-bridge', (x, z) => cafeBridgeDeck(x, z, groundY));
    built.world.extra.push(sealedAt); // pockets with no way out, sealed after each full walkable-map bake (zero stuck spots)
    if (terrainOn) setGroundProvider('landscape-structures', (x, z) => structureHeight(x, z, groundY));
    setCollisionWorld(built.world);
    // signage (fix 10): the named places at their live spots (HUD, map, fingerposts), the junction fingerposts beside the
    // roads (with a small collider each), and the venues' prompt points carried to their spots
    const g = activeGround(), places = townPlaces(buildings, g);
    placesNow.list = places;
    const onAnyRoad = (x: number, z: number) => g.paths.some((p) => distanceToPath(p.points, x, z) < p.width / 2 + 0.4);
    const posts = junctionPosts(useTown.getState().ground, places, onAnyRoad, blocked);
    built.world.circles.push(...posts.map((p) => ({ x: p.x, z: p.z, r: 0.15 })));
    // the Whispering Garden's own solids at their real places (its seats, chair, lanterns, pots, firewood, and the trunks
    // of its trees), not the layout's old slot markers (garden merge, 7 Dec 2026)
    if (g.whisperingGarden) { const gc = gardenSolids(g.whisperingGarden.slots); built.world.boxes.push(...gc.boxes); built.world.circles.push(...gc.circles); }
    built.world.boxes.push(...trunkPosts(built.world.circles)); // the camera stays out of the trunks
    // name boards at venue entrances that have none (signage.json boards; venue-native coordinates carried to the spot)
    const boards: Board[] = SIGNAGE.boards.flatMap((bd) => {
      const v = venues.current[bd.venue], b = buildings.find((x) => x.venue === bd.venue), p = SIGNAGE.places[bd.place];
      if (!v || !b || !p) return [];
      const d = venueDelta(v.colliders.native, b), at = d.apply(bd.at[0], bd.at[1]);
      return [{ id: bd.venue, ...at, rot: (bd.faceDeg + d.yawDeg) * DEG, en: p.en, hi: p.hi, purpose: p.purpose }];
    });
    for (const b of boards) for (const s of [-0.85, 0.85]) built.world.circles.push({ x: b.x + Math.cos(b.rot) * s, z: b.z - Math.sin(b.rot) * s, r: 0.12 });
    setBoards(boards);
    setCollisionWorld(built.world);
    setPosts(posts);
    // walkable heights the venues bring (fix 9: the temple's platform, steps and ramp), carried to their spots
    for (const [id, v] of Object.entries(venues.current)) {
      const b = buildings.find((x) => x.venue === id), h = v?.data?.heightAt as ((x: number, z: number) => number) | undefined;
      if (!b || !v || !h) { setGroundProvider(`venue:${id}`, null); continue; }
      const d = venueDelta(v.colliders.native, b);
      const base = groundY(b.x, b.z); // W01: the venue's own heights stand on its terrain pad
      setGroundProvider(`venue:${id}`, (x, z) => { const n = d.invert(x, z); const y = h(n.x, n.z); return y > 0 ? y + base : null; });
    }
    promptsNow.list = Object.entries(venues.current).flatMap(([id, v]) => {
      const b = buildings.find((x) => x.venue === id), list = v?.data?.prompts as { id: string; x: number; z: number; radius: number; en: string; hi: string }[] | undefined;
      if (!b || !v || !list) return [];
      const d = venueDelta(v.colliders.native, b);
      return list.map((q) => ({ id: `${id}:${q.id}`, ...d.apply(q.x, q.z), r: q.radius, en: q.en, hi: q.hi }));
    });
    // walking help (prototype): the nav grid is baked from this same collision world; the roads from the ground shown
    setWalkWorld(built.world.bounds, blocked, activeGround().paths.filter((p) => !p.hidden).map((p) => ({ points: p.points, width: p.width })), nearVenue);
    Object.assign((window as unknown as { __town: object }).__town, { collision: built.world, rooms: built.rooms }); // placement checks, diagnostics
    // W01: the rig works above the player's ground; on the terrain each box counts from the ground under the camera, the
    // camera also stays out of the hillside, and out of the shops' storefronts (townShops.tsx)
    townCamera.solid = terrainOn
      ? (x, y, z, sight) => { const wy = y + terrainFrame.playerGround, g = groundY(x, z); return wy < g + 0.35 || townCameraSolid(boxesNear(x, z), x, wy - g, z, 0.3, sight) || shopCameraSolid(shops, x, wy, z); }
      : (x, y, z, sight) => townCameraSolid(boxesNear(x, z), x, y, z, 0.3, sight) || shopCameraSolid(shops, x, y, z); // grid: only the boxes near the point (A2)
    // the shared camera's rooms and doors, from every venue present (B1): one camera system, no venue camera code
    setCameraRooms({ rooms: built.cameraRooms.map((c) => c.room), doors: built.cameraRooms.flatMap((c) => c.doors) });
    for (const [id, v] of Object.entries(venues.current)) {
      const b = buildings.find((x) => x.venue === id);
      if (!b || !v?.lights) continue;
      const d = venueDelta(v.colliders.native, b);
      director.setVirtual(`venue:${id}`, v.lights.map((l) => ({ ...l, ...d.apply(l.x, l.z), y: l.y + groundY(b.x, b.z) }))); // W01: on its pad
    }
  }, [director]);
  useEffect(() => {
    rebuild();
    loadShopKit().then((k) => { shopKitNow.kit = k; if (k) rebuild(); });
    const off = useTown.subscribe((s, p) => { if (s.version !== p.version) rebuild(); });
    const offExtra = onExtraColliders(rebuild);
    return () => { off(); offExtra(); setCollisionWorld(null); townCamera.solid = null; setCameraRooms(null); };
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

/** The shops kit once loaded (null: absent; the placeholder shop stands in). */
const shopKitNow: { kit: ShopKit | null } = { kit: null };
function ShopAt({ b, i }: { b: TownBuilding; i: number }) {
  const [kit, setKit] = useState<ShopKit | null | undefined>(shopKitNow.kit ?? undefined);
  useEffect(() => { let live = true; loadShopKit().then((k) => { if (live) setKit(k); }); return () => { live = false; }; }, []);
  if (kit) return <ShopSlot kit={kit} building={b} />;
  if (kit === undefined) return null; // loading
  return <PlaceholderShop b={b} i={i} />;
}
function PlaceholderShop({ b, i }: { b: TownBuilding; i: number }) {
  const s = SHOPS[i % SHOPS.length];
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id));
  if (!live) return null;
  // the old placeholder shop, only if the shops kit is absent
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
 * Whether every picture under root has arrived (load time, 12 Dec 2026). A compressed texture still waiting for its data
 * has no mip levels, and a clone of one (the temple's stone, lighten.ts) is already marked for upload: drawn now, three.js
 * throws on it. A far venue is shown only once this holds.
 */
function picturesIn(root: THREE.Object3D): boolean {
  let ready = true;
  root.traverse((o) => {
    if (!ready) return;
    const m0 = (o as THREE.Mesh).material;
    if (!m0) return;
    for (const m of Array.isArray(m0) ? m0 : [m0]) {
      for (const v of Object.values(m)) {
        const t = v as THREE.CompressedTexture | null;
        if (t?.isTexture && (t.image == null || (t.isCompressedTexture && !t.mipmaps?.length))) { ready = false; return; }
      }
    }
  });
  return ready;
}
/** Resolves when picturesIn(root) holds, or after ms. */
async function picturesReady(root: THREE.Object3D, ms: number): Promise<void> {
  const end = performance.now() + ms;
  while (!picturesIn(root) && performance.now() < end) await new Promise((r) => setTimeout(r, 250));
}

/**
 * Load time (12 Dec 2026): starts the town's downloads as soon as the terrain is in, before the town's first render (which
 * takes 2+ s of building on the main thread). The same calls the town makes when it mounts (each is loaded once and
 * shared), only earlier, so the network works while the page builds. Nothing is shown by it.
 */
export function prefetchTown(gl: THREE.WebGLRenderer): void {
  for (const m of new Set(INITIAL_BUILDINGS.filter((b) => b.kind === 'house').map((b) => b.model as HouseModel))) void loadHouse(m);
  void preloadLooks();
  // the far venues first: they take longest to prepare (the Kashmiri hall's model and lightmap), and the reveal waits for them
  const far = new Set(useTown.getState().buildings.filter((b) => b.venue && Math.hypot(b.x - SPAWN.x, b.z - SPAWN.z) > FAR_FROM_ARRIVAL).map((b) => b.venue!));
  if (!OFF.has('venues')) for (const id of [...VENUE_IDS].sort((a, b) => Number(far.has(b)) - Number(far.has(a)))) void loadVenue(id);
  void loadShopKit();
  if (townVegOn) prefetchVegetation(gl, () => townPlacements(groundY));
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
    warmupHold.add('town-reveal'); // no background warm-up while the town (and its pool lights) is hidden: compileForFrame.ts
    const models = [...new Set(INITIAL_BUILDINGS.filter((b) => b.kind === 'house').map((b) => b.model as HouseModel))];
    const started = performance.now();
    // load time L2 (7 Dec 2026): venues far from the arrival are prepared after the town is shown. Their groups stay hidden
    // (venueGate) until their shaders have compiled in the background, then they appear; until then the HUD says
    // "still lighting distant lanterns…". The near town is walkable sooner.
    const far = useTown.getState().buildings.filter((b) => b.venue && Math.hypot(b.x - SPAWN.x, b.z - SPAWN.z) > FAR_FROM_ARRIVAL);
    far.forEach((b) => venueGate.deferred.add(b.id));
    const nearIds = VENUE_IDS.filter((id) => !far.some((b) => b.venue === id));
    // load phases, timed for the load-time analysis (townStats.loadPhases, ms since the page started)
    const at = (name: string) => <T,>(v: T) => { townStats.loadPhases[name] = Math.round(performance.now()); return v; };
    townStats.loadPhases.revealStart = Math.round(started);
    const farIds = far.map((b) => b.venue!);
    Promise.all([Promise.all(models.map(loadHouse)).then(at('houses')), preloadLooks().then(at('looks')), venuesMounted(25000, nearIds).then(at('venues')), loadShopKit().then(at('shops')), (townVegOn ? vegetationReady() : Promise.resolve()).then(at('vegetation'))])
      // the far venues too, models and pictures, so that every building seen from the opening view is there when it shows
      // (FAR_WAIT_MS caps it; only one still not in by then appears by itself later, as before)
      .then(async () => {
        const end = performance.now() + FAR_WAIT_MS;
        await venuesMounted(FAR_WAIT_MS, farIds);
        for (const id of farIds) {
          const b = far.find((f) => f.venue === id);
          const g = b && mountedVenues.has(id) ? scene.getObjectByName(`venue-${b.id}`) : undefined;
          if (g) await picturesReady(g, Math.max(0, end - performance.now()));
        }
      })
      .then(at('farVenues'))
      .then(() => new Promise((r) => setTimeout(r, 300))) // two frames for the batches and venue boundaries to commit
      .then(async () => {
        if (!live || !group.current) return;
        setFrameloop('never');
        // far venues already in (models and pictures) are shown with the town (their shaders are compiled with it, below)
        for (const b of far) {
          const g = mountedVenues.has(b.venue!) ? scene.getObjectByName(`venue-${b.id}`) : undefined;
          if (g && picturesIn(g)) { g.visible = true; venueGate.deferred.delete(b.id); }
        }
        townStats.transmissionStripped += prepareLibraryProp(group.current);
        stabiliseMaterials(group.current, ANISO(gl), PARAMS.get("a2c") === "1"); // edges and textures against shimmer
        matchLyingSnow(group.current, LOW_SNOW); // the venues' own snow as the ground's one lying snow, before compiling
        director.collect(group.current);
        at('compileStart')(0);
        // load time (12 Dec 2026): the town is made visible only for the instant the shader list is taken (synchronously),
        // so the programs are built with its own lights as at draw time, and stays hidden while the driver compiles them.
        // R3F still draws one or two frames after 'never': with the town visible, such a frame waited for each of its
        // programs in turn on the page's thread (a 7-9 s freeze, measured), which also kept the driver from compiling them
        // side by side. All programs are still ready before the town shows: compiling after the reveal was measured to
        // freeze the picture for 5-6 s on the laptop's driver (it compiles on the thread that also presents the frames).
        group.current.visible = true;
        const all = compileForFrame(gl, scene, camera);
        group.current.visible = false;
        await all;
        at('compiled')(0);
        townStats.revealMs = Math.round(performance.now() - started);
      })
      .finally(() => {
        warmupHold.delete('town-reveal');
        if (!live) return;
        if (group.current) group.current.visible = true;
        setFrameloop('always');
        const pending = far.filter((b) => venueGate.deferred.has(b.id));
        useTown.setState({ revealed: true, distantPending: pending.length });
        (async () => {
          // the far venues not in yet, one at a time: wait until mounted, compile hidden (with the town's lights), then show
          for (const b of pending) {
            await venuesMounted(60000, [b.venue!]);
            const g = scene.getObjectByName(`venue-${b.id}`);
            if (g && live) {
              townStats.transmissionStripped += prepareLibraryProp(g);
              stabiliseMaterials(g, ANISO(gl), PARAMS.get("a2c") === "1");
              matchLyingSnow(g, LOW_SNOW);
              director.collect(g);
              // compiled while the town keeps running: the venue's meshes go on a layer the camera does not draw (compile
              // still sees them), so nothing is drawn half-ready and no frame waits for a shader
              const masks = new Map<THREE.Object3D, number>();
              g.traverse((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) { masks.set(o, o.layers.mask); o.layers.set(31); } });
              g.visible = true;
              await compileForFrame(gl, g, camera, scene).catch(() => {});
              await picturesReady(g, 20000); // not drawn before its pictures are in (see picturesIn)
              masks.forEach((m, o) => { o.layers.mask = m; });
            }
            venueGate.deferred.delete(b.id);
            useTown.setState((s) => ({ distantPending: Math.max(0, s.distantPending - 1) }));
          }
          at('distantReady')(0);
          // prepare the shaders of things not shown yet (interiors behind far-detail cards, near versions of far venues,
          // effects that switch on later): they used to compile on first sight, a 1-2.4 s freeze on approaching a venue
          // (benchmark, 7 Dec 2026). One venue or part at a time, after the town is shown; nothing is drawn by it.
          if (group.current) for (const part of [...group.current.children]) {
            if (!live) break;
            const shown: THREE.Object3D[] = [];
            part.traverse((o) => { if (!o.visible) { shown.push(o); o.visible = true; } });
            if (!shown.length) continue;
            const ready = compileForFrame(gl, part, camera, scene).catch(() => {}); // the shader list is taken now, synchronously
            shown.forEach((o) => { o.visible = false; });
            await ready;
            await new Promise((r) => setTimeout(r, 50));
          }
          at('hiddenWarm')(0);
        })();
      });
    return () => { live = false; warmupHold.delete('town-reveal'); };
  }, [gl, scene, camera, setFrameloop, group, director]);
}

export function NewTown() {
  const light = useTown((s) => s.light);
  const gate = useRef<THREE.Group>(null);
  const director = useMemo(() => new LightDirector(QUALITY_AT_START.lightPool), []); // fixed per session (fix 8)
  townLights.director = director;
  useReveal(gate, director);
  const tick = useRef(0);
  const gl = useThree((st) => st.gl);
  useFrame(({ camera }, dt) => {
    if (tick.current++ % 120 === 0 && gate.current?.visible) {
      // things added later (a late venue, a prop model): no transmission glass, and their lights join the director
      townStats.transmissionStripped += prepareLibraryProp(gate.current);
      stabiliseMaterials(gate.current, ANISO(gl), PARAMS.get("a2c") === "1");
      matchLyingSnow(gate.current, LOW_SNOW);
      director.collect(gate.current);
    }
    if (!(TEST && (window as unknown as { __freezeLights?: boolean }).__freezeLights)) director.update(camera, Math.min(dt, 0.1), lightFocus());
  });
  if (TEST) Object.assign((window as unknown as { __town: object }).__town, {
    director,
    // test only: every camera-room door as world points 1.2 m outside and 1.2 m inside its opening (the validation walks)
    doorsWorld: () => cameraRooms().flatMap((r) => cameraDoors().filter((d) => d.room === r.id).map((d) => {
      const mid = (d.span[0] + d.span[1]) / 2, w = r.toWorld ?? ((x: number, z: number) => ({ x, z }));
      const at = (k: number) => (d.normal === 'x' ? w(d.outer + d.inward * k, mid) : w(mid, d.outer + d.inward * k));
      return { room: r.id, door: d.name, outside: at(-1.2), inside: at(d.wall + 1.2) };
    })),
    // test only: a venue's native world point (where it was built) at its spot in the town shown
    toTown: async (id: string, x: number, z: number) => {
      const v = await loadVenue(id), b = useTown.getState().buildings.find((q) => q.venue === id);
      return v && b ? venueDelta(v.colliders.native, b).apply(x, z) : null;
    },
  });
  townStats.lightSources = director.sourceCount;
  const [posts, setPosts] = useState<Post[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const onColliders = useTownCollision(director, setPosts, setBoards);
  // the forest clears round the buildings of the arrangement shown (recomputed when switching current / suggested)
  const variant = useTown((s) => s.variant);
  const arrangement = useTown((s) => s.stashed === null && s.variant === 'current' ? s.history.length : -1);
  const g = useGround();
  const groundId = useTown((s) => s.ground);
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
      {streetSampleOn && <StreetSample withPlants={!townVegOn} />}
      {townVegOn && <Vegetation placements={() => townPlacements(groundY)} name="town-vegetation" />}
      {terrainOn && <Structures />}
      <Entrance />
      {!OFF.has('houses') && <HouseBatches />}
      {buildings.filter((b) => b.kind === 'venue').map((b) => (b.venue && !OFF.has('venues')
        ? <Venue key={b.id} building={b} onColliders={onColliders} />
        : <GreyboxAt key={b.id} b={b} />))}
      <TownShops buildings={shops} />
      {shops.filter((b) => !shopIdOf(b)).map((b, i) => <ShopAt key={b.id} b={b} i={i} />)}
      {buildings.filter((b) => b.kind === 'stage').map((b) => <StageAt key={b.id} b={b} />)}
      <WelcomeCat />
      {/* ?off=squaretrees: the earlier placeholder tree (before/after measurements of the square's two trees) */}
      {OFF.has('squaretrees') ? <ChristmasTree position={[marks.tree[0], groundY(marks.tree[0], marks.tree[1]), marks.tree[1]]} /> : <TownChristmasTree position={[marks.tree[0], groundY(marks.tree[0], marks.tree[1]), marks.tree[1]]} director={director} />}
      <BulbStrings spans={spans} />
      {!BONFIRE && <Bonfire position={[marks.fire[0], groundY(marks.fire[0], marks.fire[1]), marks.fire[1]]} scale={1} />}
      {BonfireLayer && <Suspense fallback={null}><BonfireLayer variant={groundId} townPaths={g.paths} director={director} /></Suspense>}
      {g.stream && !OFF.has('stream') && <TownStream light={light} />}
      {/* the old spring stays mounted (hidden under the stream) so its light is in the director's pool from the start:
          mounting it later would add a real light and recompile every shader */}
      <group visible={!g.stream}><Spring position={[marks.spring[0], groundY(marks.spring[0], marks.spring[1]), marks.spring[1]]} /></group>
      {/* the small spring fire: always mounted (its light stays in the pool), hidden where the ground has none (rev 2: the
          stream's ritual space is there) */}
      <group visible={!!marks.small && !BONFIRE}><Bonfire position={[(marks.small ?? SMALL_DEFAULT)[0], groundY(...(marks.small ?? SMALL_DEFAULT) as [number, number]), (marks.small ?? SMALL_DEFAULT)[1]]} scale={0.6} /></group>
      {g.whisperingGarden && <group position-y={groundY(...g.whisperingGarden.centre)}><WhisperingGardenSlot slots={g.whisperingGarden.slots} /></group>}
      {g.wishingTree && !OFF.has('squaretrees') && <group position-y={groundY(g.wishingTree.slot.x, g.wishingTree.slot.z)}><WishingTreeSlot slot={g.wishingTree.slot} ring={g.wishingTree.ring} board={g.wishingTree.board} /></group>}
      {!OFF.has('forest') && !townVegOn && <Forest trees={trees} />}
      <Fingerposts posts={posts} />
      <NameBoards boards={boards} />
      {!terrainOn && <Mountains />}
      {!OFF.has('lanterns') && <Lanterns director={director} />}
      {!OFF.has('smoke') && <ChimneySmoke colour={light === 'dusk' ? '#d9c8c4' : light === 'twilight' ? '#8d97bf' : '#4a5378'} />}
      {/* the shared falling snow (real-snow pass, 7 Dec 2026): a near layer round the camera and a wider one, counts by
          picture quality; no snow under roofs; flakes near the pool lights catch their warmth */}
      {!OFF.has('snow') && <Snowfall count={Math.round(QUALITY_AT_START.snow * 0.4)} half={7} height={9} size={0.03} color={SKIES[light].snowfall} roofs={roofsNear} lights={director.pool} />}
      {!OFF.has('snow') && <Snowfall count={Math.round(QUALITY_AT_START.snow * 0.6)} half={32} height={22} size={0.045} color={SKIES[light].snowfall} roofs={roofsNear} lights={director.pool} />}
      </group>
    </>
  );
}

/**
 * The light pool follows the visitor (stabilisation D1): their position, and the room they are in or within 8 m of (its
 * lights are lit first). In the tour, the camera stands in for the visitor.
 */
const focus = { x: 0, y: 1.6, z: 0, inRoom: undefined as ((x: number, y: number, z: number) => boolean) | undefined };
function lightFocus() {
  focus.x = player.x; focus.z = player.z;
  let best: CameraRoom | null = null, bestD = 8;
  for (const r of cameraRooms()) {
    const l = r.toLocal ? r.toLocal(player.x, player.z) : { x: player.x, z: player.z };
    const d = Math.hypot(Math.max(r.minX - l.x, 0, l.x - r.maxX), Math.max(r.minZ - l.z, 0, l.z - r.maxZ));
    if (d < bestD) { bestD = d; best = r; }
  }
  const room = best;
  focus.inRoom = room ? (x, _y, z) => { const l = room.toLocal ? room.toLocal(x, z) : { x, z }; return l.x > room.minX - 0.3 && l.x < room.maxX + 0.3 && l.z > room.minZ - 0.3 && l.z < room.maxZ + 0.3; } : undefined;
  return focus;
}

/**
 * Under a roof (stabilisation, 7 Dec 2026): inside any building's footprint, below its roof. The falling snow is not drawn
 * there, so no snow falls inside rooms, shops or the venues. Footprints come from the live building list (a grid, rebuilt
 * when buildings move).
 */
let roofGrid: { grid: Grid<OrientedBox & { top: number }>; version: number } | null = null;
function underRoof(x: number, y: number, z: number): boolean {
  const v = useTown.getState().version;
  if (!roofGrid || roofGrid.version !== v) {
    const boxes = useTown.getState().buildings.map((b) => ({ ...footprintBox(b, 0.3), top: b.kind === 'house' ? (CAMERA_TOP[b.model ?? ''] ?? 9) : b.kind === 'shop' ? 7 : 12 }));
    roofGrid = { grid: buildGrid(boxes, obbExtent, 0), version: v };
  }
  for (const o of nearby(roofGrid.grid, x, z)) if (y < o.top && obbDistance(o, x, z) === 0) return true;
  return false;
}

/** The roof boxes nearest a point (for the falling snow's no-snow-indoors rule; the shader takes up to out.length). */
function roofsNear(x: number, z: number, out: RoofBox[]): number {
  underRoof(x, 0, z); // builds the grid if the buildings changed
  const all = roofGrid!.grid.all as (OrientedBox & { top: number })[];
  const near = all.map((o) => ({ o, d: Math.hypot(o.x - x, o.z - z) - Math.max(o.hw, o.hd) })).filter((e) => e.d < 40).sort((a, b) => a.d - b.d).slice(0, out.length);
  near.forEach(({ o }, i) => { Object.assign(out[i], { x: o.x, z: o.z, hw: o.hw, hd: o.hd, rot: o.rot, top: o.top }); });
  return near.length;
}

/** The Whispering Garden's solids in town metres: its own collider list (garden frame) placed where its town entry point
 * places it (from the storyteller chair's slot), plus trunks for its trees (walkers used to pass through them). */
function gardenSolids(slots: { kind: string; x: number; z: number }[]): { boxes: OrientedBox[]; circles: Circle[] } {
  const chair = slots.find((s) => s.kind === 'storyteller_chair');
  const cx = chair ? chair.x - GARDEN_CFG.storyteller.x : GARDEN_CFG.layoutCentre[0], cz = chair ? chair.z - GARDEN_CFG.storyteller.z : GARDEN_CFG.layoutCentre[1];
  const boxes: OrientedBox[] = [], circles: Circle[] = [];
  for (const c of GARDEN_COLLIDERS) {
    if (c.kind === 'circle') circles.push({ x: cx + c.x, z: cz + c.z, r: c.r, trunk: c.id.startsWith('trunk_') });
    else boxes.push({ x: cx + c.x, z: cz + c.z, hw: c.hx, hd: c.hz, rot: c.rot, top: 2.4 });
  }
  for (const p of GARDEN_CFG.plants) {
    const trunk = trunkRadius(p.item, p.scale ?? 1);
    if (trunk) circles.push({ x: cx + p.x, z: cz + p.z, r: trunk, trunk: true });
  }
  return { boxes, circles };
}

/** Kept for tests: is a point on a road? */
export const onRoad = (x: number, z: number) => PATHS.some((p: Path) => distanceToPath(p.points, x, z) < p.width / 2);
