/**
 * Venue adapters (V04): thin wrappers that drop each venue, built by its own session, onto its spot in the town.
 *
 * The venues' code is read-only here. Each adapter finds the venue's modules with import.meta.glob, so the town builds and
 * runs whether or not a venue is present: a missing venue (or one that fails) is drawn as a greybox with a footprint
 * collider. A present venue is drawn at its layout spot by a group carrying it from where it was built (its native pose)
 * and brings its own colliders and camera room (colliders.ts placeVenue).
 *
 * The hooks each venue module must keep exporting are listed in ADAPTER_HOOKS below (and in TESTING_BOOK §13, V04).
 */
import { groundY } from '../terrain/terrain';
import { BRIDGE_LANDING } from './streamGround';
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Box, Circle } from '../../physics/collision';
import { venueDelta, type TownBuilding } from './layout';
import { buildingById, useTown } from './store';
import { Greybox } from './Greybox';
import type { VenueColliders } from './colliders';
import { drawDetail } from './dressing';
import { KASHMIRI_NATIVE, lampSources, loadKashmiri, navToColliders } from './kashmiri';
import type { Source } from './lightDirector';
import { lightenSurfaceMaterials } from './lighten';
import { PARAMS } from '../../app/testMode';
import { qualityNow } from '../../app/settings/quality';
import { DOORS, ROOMS, type Door, type Room as CameraRoom } from '../cameraSpaces';
import type { CameraRoomSpec } from './colliders';

/** The two built-in camera rooms (the Mountain Table, the International café), as their venues bring them to the town. */
const builtInRoom = (id: string): CameraRoomSpec => ({ room: ROOMS.find((r) => r.id === id)!, doors: DOORS.filter((d) => d.room === id) });

/**
 * The House of Fortune's two rooms for the shared camera (replaces the venue's own cameraPose/collideCamera in the town).
 * Its local frame: front (veranda) towards +z, the rooms behind the front wall at z = BODY_FRONT. Small rooms (3.1 x 4.4 m):
 * the camera sits closer (1.7 m) and a little lower. In the camera's way: anything taller than 1.3 m (the bookshelf, the door
 * leaves). The veranda is open-fronted and stays outdoors for the camera.
 */
export function fortuneCameraRooms(c: Mod): CameraRoomSpec[] {
  const H = c.HOF, front = c.BODY_FRONT as number, T = c.T as number;
  return (['tarot_room', 'astrology_room'] as const).map((zone) => {
    const [x0, x1, z0, z1] = H.zones[zone].box as [number, number, number, number];
    const id = `fortune:${zone}`;
    const room: CameraRoom = {
      id, minX: x0, maxX: x1, minZ: z0, maxZ: z1, ceiling: H.heights.ceiling, distance: 1.7, height: 1.95,
      toLocal: (x, z) => c.toLocal(x, z), toWorld: (x, z) => c.toWorld(x, z),
      solids: (H.items as { zone: string; box: [number, number, number, number]; h: number }[])
        .filter((i) => i.zone === zone && i.h >= 1.3).map((i) => ({ minX: i.box[0], maxX: i.box[1], minZ: i.box[2], maxZ: i.box[3], y0: 0, y1: i.h })),
    };
    const doors: Door[] = (H.doors as { id: string; room: string; x0: number; x1: number; height: number }[]).filter((d) => d.room === zone)
      .map((d) => ({ room: id, name: d.id, normal: 'z', outer: front, inward: -1, wall: T, span: [d.x0, d.x1], top: d.height }));
    return { room, doors };
  });
}

/** Chitthi Ghar's room for the shared camera: its local frame (entrance wall at x = -HX, facing -x), the door gap from its
 * own colliders (entries 3 and 4 are the entrance wall either side of the door), door height 2.3 m (build.ts DOOR_H). */
export function chitthiCameraRooms(c: Mod): CameraRoomSpec[] {
  const HX = c.HX as number, HZ = c.HZ as number, T = c.T as number, C = c.COLLIDERS as [number, number, number, number][];
  const room: CameraRoom = { id: 'chitthiGhar', minX: -HX + T, maxX: HX - T, minZ: -HZ + T, maxZ: HZ - T, ceiling: (c.WH as number) - 0.05,
    toLocal: (x, z) => c.toLocal(x, z), toWorld: (x, z) => c.toWorld(x, z) };
  return [{ room, doors: [{ room: 'chitthiGhar', name: 'front', normal: 'x', outer: -HX, inward: 1, wall: T, span: [C[3][3], C[4][2]], top: 2.3 }] }];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Mod = Record<string, any>;
const COMPONENTS = import.meta.glob<Mod>(['../buildings/mountainTable/MountainTable.tsx', '../buildings/internationalCafe/InternationalCafe.tsx', '../buildings/chitthiGhar/ChitthiGhar.tsx', '../buildings/temple/Temple.tsx', '../buildings/houseOfFortune/HouseOfFortune.tsx']);
const CONFIGS = import.meta.glob<Mod>(['../config/mountainTable.ts', '../config/internationalCafe.ts', '../config/chitthiGhar.ts', '../config/temple.ts', '../config/houseOfFortune.ts', '../config/cafeStream.ts', '../areas.ts']);
const cfg = (name: string) => CONFIGS[`../config/${name}.ts`]?.() ?? Promise.reject(new Error(`no ${name}`));

/** What the town reads from each venue's modules (the adapter hooks). */
export const ADAPTER_HOOKS = {
  mountain_table: 'buildings/mountainTable/MountainTable.tsx: MountainTable (no props). config/mountainTable.ts: MT (centre, wall, wallHeight), MT_OUTER, MT_WALLS, MT_ROUNDED, MT_CIRCLES.',
  international_cafe: 'buildings/internationalCafe/InternationalCafe.tsx: InternationalCafe. config/internationalCafe.ts: IC (centre, wall), IC_OUTER, IC_WALLS, IC_ROUNDED, IC_CIRCLES, BALCONY_GATE, onWalkway; config/cafeStream.ts: inTrench; areas.ts: isClosed.',
  chitthi_ghar: 'buildings/chitthiGhar/ChitthiGhar.tsx: ChitthiGhar({ y, streetMouth }). config/chitthiGhar.ts: CG (site.centre, interior), ROT_Y, COLLIDERS (local [x0, x1, z0, z1]), HX, HZ, T, WH.',
  kashmiri_hall: 'public/assets/venues/kashmiri/ venue.glb + lightmap.webp + venue.json (docs/kashmiri/INTEGRATION.md): nav, lights, instances, ownTrees, textures, lightmap.',
  fortune_cabin: 'buildings/houseOfFortune/HouseOfFortune.tsx: HouseOfFortune({ position, rotationY (radians), cutaway, ownSnow, lights, animate, cullDistance, farDistance }). config/houseOfFortune.ts: HOF (site, anchors, zones, doors, items, heights, prompts), ROT_Y, BODY_FRONT, T, toWorld, toLocal, colliders(), wallBoxes() (docs/fortune/V04_API.md). Its camera comes from the shared rig (fortuneCameraRooms), not cameraPose/collideCamera.',
  temple: 'buildings/temple/Temple.tsx: Temple({ position, rotationY }). config/temple.ts: COLLIDERS (local [x0, x1, z0, z1]), heightAt, ANCHORS.',
};

export interface LoadedVenue {
  Component: ComponentType;
  colliders: VenueColliders;
  /** data-only light sources in the venue's own frame (the light director draws the nearest few) */
  lights?: Source[];
  /** the venue draws its own far-away low detail (src/world/config/venueDetail.ts): the adapter adds no culling */
  ownDetail?: boolean;
  /** anything else kept as data for later work (activity anchors, floor heights) */
  data?: Record<string, unknown>;
}
type Loader = () => Promise<LoadedVenue | null>;

const inset = (b: Box, m: number): Box => ({ minX: b.minX + m, maxX: b.maxX - m, minZ: b.minZ + m, maxZ: b.maxZ - m });
const roomOf = (b: Box, ceiling: number) => ({ box: { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, hw: (b.maxX - b.minX) / 2, hd: (b.maxZ - b.minZ) / 2, rot: 0 }, ceiling });

const LOADERS: Record<string, Loader> = {
  mountain_table: async () => {
    const load = COMPONENTS['../buildings/mountainTable/MountainTable.tsx'];
    if (!load) return null;
    const [m, c] = await Promise.all([load(), cfg('mountainTable')]);
    return {
      Component: m.MountainTable,
      ownDetail: true, // T2 far-away interior detail (venueDetail.ts)
      colliders: {
        native: { x: c.MT.centre.x, z: c.MT.centre.z, rotationY: -90 },
        boxes: c.MT_WALLS, rounded: c.MT_ROUNDED, circles: c.MT_CIRCLES as Circle[],
        rooms: [roomOf(inset(c.MT_OUTER, c.MT.wall), c.MT.wallHeight - 0.26)],
        cameraRooms: [builtInRoom('mountainTable')],
      },
    };
  },
  international_cafe: async () => {
    const load = COMPONENTS['../buildings/internationalCafe/InternationalCafe.tsx'];
    if (!load) return null;
    const [m, c, stream, areas] = await Promise.all([load(), cfg('internationalCafe'), cfg('cafeStream'), CONFIGS['../areas.ts']?.() ?? Promise.resolve({ isClosed: () => false })]);
    const g = c.BALCONY_GATE as Box;
    return {
      Component: m.InternationalCafe,
      colliders: {
        native: { x: c.IC.centre.x, z: c.IC.centre.z, rotationY: -90 },
        rounded: [...c.IC_ROUNDED, ...c.IC_WALLS], circles: c.IC_CIRCLES as Circle[],
        extra: [
          (x, z, r) => areas.isClosed('cafe_balcony') && x > g.minX - r && x < g.maxX + r && z > g.minZ - r && z < g.maxZ + r,
          // the café's own reach of the trench; the bridge's west landing is the town's (streamGround.onBridgeLanding)
          (x, z, r) => stream.inTrench(x, z, r) && !c.onWalkway(x, z) && !(c.BRIDGE && x >= c.BRIDGE.x0 - BRIDGE_LANDING && x <= c.BRIDGE.x0 && z >= c.BRIDGE.z0 + r && z <= c.BRIDGE.z1 - r),
        ],
        rooms: [roomOf(inset(c.IC_OUTER, c.IC.wall), 2.7)],
        cameraRooms: [builtInRoom('internationalCafe')],
      },
    };
  },
  chitthi_ghar: async () => {
    const load = COMPONENTS['../buildings/chitthiGhar/ChitthiGhar.tsx'];
    if (!load) return null;
    const [m, c] = await Promise.all([load(), cfg('chitthiGhar')]);
    const [cx, cz] = c.CG.site.centre as [number, number];
    const toW = c.toWorld as (x: number, z: number) => { x: number; z: number };
    const local = (b: [number, number, number, number]) => {
      const p = toW((b[0] + b[1]) / 2, (b[2] + b[3]) / 2);
      return { x: p.x, z: p.z, hw: (b[1] - b[0]) / 2, hd: (b[3] - b[2]) / 2, rot: c.ROT_Y as number };
    };
    // its own floor pad height and its layout-D signpost belong to its old site: flat ground and no signpost here
    // its own interior culling stays on: its lights are drawn through the town's light director, so hiding them no longer
    // changes the light count (which made every material recompile)
    // its four interior lights stay sources of the town's light pool even while its 24 m culling hides the interior
    const Placed = () => {
      const ref = useRef<THREE.Group>(null);
      useEffect(() => { ref.current?.traverse((o) => { if ((o as THREE.PointLight).isPointLight) o.userData.alwaysSource = true; }); }, []);
      return <group ref={ref}><m.ChitthiGhar y={0} streetMouth={false} /></group>;
    };
    return {
      Component: Placed,
      colliders: {
        native: { x: cx, z: cz, rotationY: (c.ROT_Y as number) / (Math.PI / 180) - 90 },
        oriented: (c.COLLIDERS as [number, number, number, number][]).map(local),
        rooms: [{ box: { ...toW(0, 0), hw: c.HX - c.T, hd: c.HZ - c.T, rot: c.ROT_Y }, ceiling: c.WH }],
        cameraRooms: chitthiCameraRooms(c),
      },
    };
  },
  kashmiri_hall: async () => {
    const loaded = await loadKashmiri();
    if (!loaded) return null;
    const { boxes, circles } = navToColliders(loaded.info.nav);
    const Hall = () => <primitive object={loaded.scene} />;
    return {
      Component: Hall,
      colliders: {
        native: KASHMIRI_NATIVE,
        oriented: boxes, circles,
        // the hall's ceiling (camera stays under it; for later room work)
        rooms: [{ box: { x: 0, z: -10.4, hw: 7, hd: 4.4, rot: 0 }, ceiling: 4.1 }],
        // the hall for the shared camera: its nav boxes carry real heights (columns, lanterns), so they count inside too
        // its doorway (venue.json nav: 'hall doorway' x -3.3..3.3, the lintel from Blender y 5.33..5.8 = three.js z -5.8..-5.33,
        // underside 3.04 m): without it a visitor standing in the doorway pinned the camera to the room's edge (the snap to the eyes)
        cameraRooms: [{ room: { id: 'kashmiriHall', minX: -7, maxX: 7, minZ: -14.8, maxZ: -6, ceiling: 4.1, townSolids: true, distance: 3.0, height: 2.2 },
          doors: [{ room: 'kashmiriHall', name: 'hall', normal: 'z', outer: -5.33, inward: -1, wall: 0.67, span: [-3.3, 3.3], top: 3.0 }] }],
      },
      lights: lampSources(loaded.info.lights),
      data: { targets: loaded.info.nav.targets, surfaces: loaded.info.nav.surfaces, soft: loaded.info.nav.soft, spawn: loaded.info.nav.spawn, doorY: loaded.info.nav.doorY },
    };
  },
  fortune_cabin: async () => {
    const load = COMPONENTS['../buildings/houseOfFortune/HouseOfFortune.tsx'];
    if (!load) return null;
    const [m, c] = await Promise.all([load(), cfg('houseOfFortune')]);
    type LBox = [number, number, number, number];
    const [cx, cz] = c.HOF.site.centre as [number, number];
    const rotY = c.ROT_Y as number;
    const toW = (x: number, z: number) => c.toWorld(x, z) as { x: number; z: number };
    // drawn at its own site on flat ground (no pad until W01) and carried to its spot; it switches to its far version at
    // 28 m by itself (ownDetail), and its 2 real lights stay mounted (the light director draws them)
    // with ?anim=town the shared animation layer drives Mithu (idle scheduler + fortune sequence) instead of his own loop
    const Placed = () => <m.HouseOfFortune position={[cx, 0, cz]} rotationY={rotY} animate={PARAMS.get('anim') !== 'town'} />;
    return {
      Component: Placed,
      ownDetail: true,
      colliders: {
        native: { x: cx, z: cz, rotationY: c.HOF.site.rotationYDeg as number },
        // walls (rounded ends: a visitor aiming a little off a door slides round the jamb into the opening), pillars, and the
        // furniture at its real height (the camera passes over a bench or a table; it used to treat them as 6 m tall)
        oriented: (c.colliders() as LBox[]).map((b, i) => {
          const p = toW((b[0] + b[1]) / 2, (b[2] + b[3]) / 2), walls = (c.wallBoxes() as LBox[]).length, pillars = c.HOF.pillars.length;
          const top = i < walls + pillars ? 6 : (c.HOF.items[i - walls - pillars]?.h ?? 6);
          return { ...p, hw: (b[1] - b[0]) / 2, hd: (b[3] - b[2]) / 2, rot: rotY, top, rounded: i < walls };
        }),
        cameraRooms: fortuneCameraRooms(c),
      },
      data: {
        anchors: c.HOF.anchors,
        // the venue's prompt points (houseOfFortune.json prompts, local frame) in its native world, for the shared prompt
        prompts: ((c.HOF.prompts ?? []) as { id: string; at: [number, number]; radius: number; en: string; hi: string }[]).map((q) => ({ ...q, ...toW(q.at[0], q.at[1]) })),
      },
    };
  },
  temple: async () => {
    const load = COMPONENTS['../buildings/temple/Temple.tsx'];
    if (!load) return null;
    const [m, c] = await Promise.all([load(), cfg('temple')]);
    type LBox = [number, number, number, number];
    const Temple = m.Temple as ComponentType;
    const Placed = () => {
      const ref = useRef<THREE.Group>(null);
      const frame = useRef(0);
      // the temple's own surface shader, or the same textures in stock materials (?temple=surface|light; see TEMPLE_MATERIALS)
      // swapped on mount, before the town compiles its shaders, then kept swapped if the temple re-renders
      useLayoutEffect(() => { if (TEMPLE_MATERIALS === 'light' && ref.current) lightenSurfaceMaterials(ref.current); }, []);
      useFrame(() => { if (TEMPLE_MATERIALS === 'light' && ref.current && frame.current++ % 60 === 0) lightenSurfaceMaterials(ref.current); });
      return <group ref={ref}><Temple /></group>;
    };
    return {
      Component: Placed,
      colliders: {
        native: { x: 0, z: 0, rotationY: 0 }, // built at its own origin (the shrine centre), door facing +z; SITE stays null
        oriented: (c.COLLIDERS as LBox[]).map((b) => ({ x: (b[0] + b[1]) / 2, z: (b[2] + b[3]) / 2, hw: (b[1] - b[0]) / 2, hd: (b[3] - b[2]) / 2, rot: 0, top: 14 })),
      },
      // platform, steps and ramp heights and the bell and diya anchors: data for terrain (W01) and interactions (no sound now)
      data: { heightAt: c.heightAt, anchors: c.ANCHORS },
    };
  },
};

/** The temple's materials in the town: 'light' (stock materials, same textures) or 'surface' (its own procedural shader). */
const TEMPLE_MATERIALS: 'light' | 'surface' = PARAMS.get('temple') === 'surface' ? 'surface' : PARAMS.get('temple') === 'light' ? 'light' : 'light';

const cache = new Map<string, Promise<LoadedVenue | null>>();
export const VENUE_IDS = Object.keys(LOADERS);

/** Venues whose content has mounted (past their Suspense boundary): the town is revealed when all present ones have. */
const mounted = new Set<string>();
export const mountedVenues: ReadonlySet<string> = mounted;
const mountListeners = new Set<() => void>();
/** When each venue mounted (ms since the page started; the load-time analysis). */
export const venueMountedAt: Record<string, number> = {};
function Mounted({ id }: { id: string }) {
  useEffect(() => { mounted.add(id); venueMountedAt[id] = Math.round(performance.now()); mountListeners.forEach((l) => l()); }, [id]);
  return null;
}
/** Resolves when every present venue (of `only`, default all) has mounted, or after the timeout (a slow venue never holds
 * the town back). */
export async function venuesMounted(timeoutMs: number, only: readonly string[] = VENUE_IDS): Promise<void> {
  const present = (await Promise.all(only.map(async (id) => ((await loadVenue(id)) ? id : null)))).filter(Boolean) as string[];
  await new Promise<void>((resolve) => {
    const check = () => { if (present.every((id) => mounted.has(id))) { mountListeners.delete(check); resolve(); } };
    mountListeners.add(check);
    setTimeout(() => { mountListeners.delete(check); resolve(); }, timeoutMs);
    check();
  });
}
/** A venue's modules, loaded once (null = not present or failed). */
export function loadVenue(id: string): Promise<LoadedVenue | null> {
  let p = cache.get(id);
  if (!p) {
    p = (LOADERS[id]?.() ?? Promise.resolve(null)).catch((e) => { console.warn(`venue ${id} could not be loaded; greybox instead`, e); return null; });
    cache.set(id, p);
  }
  return p;
}

/** Keeps the town standing if a venue throws while rendering. */
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('venue failed while drawing; greybox instead', e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/**
 * Venues the town prepares after it is shown (load time L2): their groups stay hidden until their shaders are compiled
 * (NewTown), then appear. Keyed by building id.
 */
export const venueGate = { deferred: new Set<string>() };

/** The group that carries a venue from its native pose to its live layout spot (follows the placement tool). */
function Carried({ building, native, ownDetail, children }: { building: TownBuilding; native: VenueColliders['native']; ownDetail?: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  useEffect(() => {
    const apply = () => {
      const b = buildingById(building.id);
      if (!b || !ref.current) return;
      const d = venueDelta(native, b);
      const o = d.apply(0, 0); // where the native world origin lands
      ref.current.position.set(o.x, groundY(b.x, b.z), o.z); // W01: the venue stands on its terrain pad (0 when flat)
      ref.current.rotation.set(0, THREE.MathUtils.degToRad(d.yawDeg), 0);
    };
    apply();
    return useTown.subscribe((s, p) => { if (s.version !== p.version) apply(); });
  }, [building.id, native]);
  useDetailCulling(ref, building.id, !ownDetail);
  return <group ref={ref} name={`venue-${building.id}`} visible={!venueGate.deferred.has(building.id)}>{children}</group>;
}

/**
 * Simple far-away culling of small parts for venues that have no far-detail of their own yet. A venue listed in
 * src/world/config/venueDetail.ts (the town-wide T2 system) sets ownDetail and is left alone: that system is the hook to
 * move every venue to.
 */
function useDetailCulling(ref: React.RefObject<THREE.Group | null>, id: string, enabled: boolean) {
  const camera = useThree((s) => s.camera);
  const list = useRef<{ mesh: THREE.Object3D; radius: number; hidden: boolean }[] | null>(null);
  const frame = useRef(0);
  const sphere = useMemo(() => new THREE.Sphere(), []);
  useFrame(() => {
    const root = ref.current;
    if (!enabled || !root || frame.current++ % 15) return;
    if (!list.current || frame.current % 300 === 1) {
      // (re)collect: venues may add meshes after their models load
      const old = new Map(list.current?.map((e) => [e.mesh, e]) ?? []);
      list.current = [];
      root.updateMatrixWorld();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        sphere.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld);
        list.current!.push(old.get(m) ?? { mesh: m, radius: (m as THREE.InstancedMesh).isInstancedMesh ? 99 : sphere.radius, hidden: false });
      });
    }
    const b = buildingById(id);
    if (!b) return;
    const d = Math.hypot(camera.position.x - b.x, camera.position.z - b.z);
    for (const e of list.current) {
      const draw = drawDetail(e.radius, d / qualityNow().lodScale, !e.hidden); // quality: lower = small props hide sooner
      if (draw && e.hidden) { e.mesh.visible = true; e.hidden = false; }
      else if (!draw && !e.hidden && e.mesh.visible) { e.mesh.visible = false; e.hidden = true; }
    }
  });
}

/** One venue at its spot: the venue itself if present, else a greybox. onColliders reports its own colliders. */
export function Venue({ building, onColliders }: { building: TownBuilding; onColliders: (id: string, v: LoadedVenue | null) => void }) {
  const [venue, setVenue] = useState<LoadedVenue | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadVenue(building.venue!).then((v) => { if (live) { setVenue(v); onColliders(building.venue!, v); } });
    return () => { live = false; };
  }, [building.venue, onColliders]);
  const live = useTown((s) => s.buildings.find((b) => b.id === building.id));
  if (!live) return null; // left out of the arrangement shown
  const fallback = <Greybox building={live} storeys={building.id === 'kashmiri_hall' ? 2 : 1} />;
  if (!venue) return fallback;
  return (
    <Guard fallback={fallback}>
      <Suspense fallback={fallback}>
        <Carried building={building} native={venue.colliders.native} ownDetail={venue.ownDetail}><venue.Component /><Mounted id={building.venue!} /></Carried>
      </Suspense>
    </Guard>
  );
}

/** Which venues are present (for the stats panel and the report). */
export function useVenueStatus(): Record<string, 'venue' | 'greybox' | 'loading'> {
  const [status, setStatus] = useState<Record<string, 'venue' | 'greybox' | 'loading'>>(() => Object.fromEntries(Object.keys(LOADERS).map((k) => [k, 'loading'])));
  useEffect(() => {
    for (const id of Object.keys(LOADERS)) loadVenue(id).then((v) => setStatus((s) => ({ ...s, [id]: v ? 'venue' : 'greybox' })));
  }, []);
  return status;
}

/* ---------- the six entrance shops (one shared adapter; stabilisation sprint, 6 Dec 2026) ---------- */

/**
 * The artisan-street shops in the town. The town's layout has six shop slots (craft_shop_1..6, townBuildings.json); each
 * slot shows one shop of the shops kit (src/world/buildings/shops, config/shops.json), in the kit's own order, which matches
 * townRules.json shopThemes (pashmina, papier-mâché, kahwa, woollens, crochet, pop-up).
 *
 * Other branches placing the shops (e.g. a street sample) should use this adapter rather than their own:
 *   - `loadShopKit()`: the kit's modules (null when the kit is absent; the town then keeps the placeholder shop);
 *   - `shopForSlot(slotId)`: which shop stands in a slot;
 *   - `shopPlacement(building)`: the kit's Placement for a town building (front, local +z, faces the street);
 *   - `shopCollision(kit, slotId, building)`: walker boxes (body to the counter face, the easel) and the camera-only
 *     storefront zone under the hood, awning and blade sign (replaces the kit's pullCamera/cameraClear in the town);
 *   - `shopLight(kit, slotId, building)`: the shop's lamp as a light-director source;
 *   - `<ShopSlot kit building />`: draws it.
 */
const SHOP_KIT = import.meta.glob<Mod>(['../buildings/shops/Shop.tsx', '../config/shops.ts']);
export interface ShopKit { Shop: ComponentType<Record<string, unknown>>; cfg: Mod }
let shopKit: Promise<ShopKit | null> | null = null;
export function loadShopKit(): Promise<ShopKit | null> {
  shopKit ??= (async () => {
    const a = SHOP_KIT['../buildings/shops/Shop.tsx'], b = SHOP_KIT['../config/shops.ts'];
    if (!a || !b) return null;
    const [m, cfg] = await Promise.all([a(), b()]);
    return { Shop: m.Shop, cfg };
  })().catch((e) => { console.warn('shops kit could not be loaded; placeholder shops instead', e); return null; });
  return shopKit;
}
const SLOT_ORDER = ['craft_shop_1', 'craft_shop_2', 'craft_shop_3', 'craft_shop_4', 'craft_shop_5', 'craft_shop_6'];
/** The kit's shop id for a town slot (by the kit's order). */
export function shopForSlot(kit: ShopKit, slotId: string): string | null {
  const i = SLOT_ORDER.indexOf(slotId);
  const shops = kit.cfg.SHOPS as { id: string }[];
  return i >= 0 && i < shops.length ? shops[i].id : null;
}
export const shopPlacement = (b: Pick<TownBuilding, 'x' | 'z' | 'rotationY'>) => ({ x: b.x, z: b.z, rotY: THREE.MathUtils.degToRad(b.rotationY) });

/** Walker and camera boxes of a shop at its town spot (oriented boxes in world coordinates). */
export function shopCollision(kit: ShopKit, slotId: string, b: Pick<TownBuilding, 'x' | 'z' | 'rotationY'>): import('../../physics/collision').OrientedBox[] {
  const id = shopForSlot(kit, slotId);
  if (!id) return [];
  const at = shopPlacement(b), c = kit.cfg;
  const toBox = (l: [number, number, number, number], extra: Record<string, unknown> = {}) => {
    const p = c.toWorld((l[0] + l[1]) / 2, (l[2] + l[3]) / 2, at) as { x: number; z: number };
    return { x: p.x, z: p.z, hw: (l[1] - l[0]) / 2, hd: (l[3] - l[2]) / 2, rot: at.rotY, ...extra };
  };
  const shop = c.getShop(id) as { footprint: { width: number } };
  const face = c.counterFace() as number, hw = shop.footprint.width / 2;
  const D = c.SHOP_DEFAULTS as { groundHeight: number; upperHeight: number };
  const roof = D.groundHeight + D.upperHeight + 1;
  return [
    ...(c.shopColliders(id) as [number, number, number, number][]).map((l, i) => toBox(l, i === 0 ? { top: roof } : { top: 1.4 })),
    // the storefront zone (hood, awning, blade sign, lantern): the camera keeps out, walkers browse under it
    toBox([-hw - 0.2, hw + 0.2, face, face + 1.25], { bottom: 1.8, top: 6.5, cameraOnly: true }),
  ];
}

/** The shop's lamp as a light-director source (world coordinates). */
export function shopLight(kit: ShopKit, slotId: string, b: Pick<TownBuilding, 'x' | 'z' | 'rotationY'>): Source | null {
  const id = shopForSlot(kit, slotId);
  if (!id) return null;
  const s = kit.cfg.shopLightSource(id, shopPlacement(b), 0) as { x: number; y: number; z: number; color: string; intensity: number; distance: number; decay: number };
  return { x: s.x, y: s.y, z: s.z, color: new THREE.Color(s.color), intensity: s.intensity, distance: s.distance, decay: s.decay };
}

/** One shop slot drawn with the kit (follows the placement tool). */
export function ShopSlot({ kit, building }: { kit: ShopKit; building: TownBuilding }) {
  const live = useTown((s) => s.buildings.find((b) => b.id === building.id));
  const id = shopForSlot(kit, building.id);
  if (!live || !id) return null;
  return <kit.Shop id={id} position={[live.x, 0, live.z]} rotationY={THREE.MathUtils.degToRad(live.rotationY)} />;
}
