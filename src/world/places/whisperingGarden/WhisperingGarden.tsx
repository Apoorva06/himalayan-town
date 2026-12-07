/**
 * The Whispering Garden: a small storytelling garden behind the square (see src/world/config/whisperingGarden.json).
 *
 *   <WhisperingGarden position={[x, 0, z]} rotationY={r} slots={layoutSlotsToLocal(plan.whisperingGarden.slots)} />
 *
 * No real lights: lanterns glow with emissive panes, an additive glow (one Points draw call) and baked warm pools on the
 * snow (one instanced draw call). The single light *source* it suggests for the town pool is data: gardenLightSource().
 * Close/far: beyond `lod.farDistance` the small details (cups, basket, blankets, footprints, snowfall) are not drawn.
 * Per-frame work stays out of React (refs and useFrame only).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createEmissiveMaterial, createTownMaterial, initLibraryTextures } from '../../../materials';
import { DEG, GARDEN, resolveGarden, routeDistance, type GardenConfig, type LayoutSlot, type ResolvedGarden } from '../../config/whisperingGarden';
import { GardenGround } from './GardenGround';
import { Snowfall } from '../../weather/Snowfall';
import { QUALITY } from '../../../app/settings/quality';
import { seeded } from '../../seeded';
import { VegetationField } from '../../vegetation/library/field';
import { loadVegetation, type VegLibrary } from '../../vegetation/library/loader';
import { prepareLibraryProp } from '../../town/prepareLibraryProp';
import {
  angithiParts, angithiSeatParts, bakeInstances, bakeUniform, bakeVertices, bookParts, boulder, buildElements, chimeParts, firewoodParts, transformBuckets, conePlacements, driftGeometry, driftMatrices, edgeStones, footprintMatrices, lanternGeometry,
  lanternMounts, lanternPose, mergeBuckets, pergolaLanterns, pineCone, signFace, buranshGeometry, turnedBowl, cedarCone, cedarRosette, cedarScale, needleTuft, twig, harsingarFlower, harsingarFlowerFar, debrisPlacements, withBake, type BakeLight, type MatKey, type Merged,
} from './build';
import { GROUND, footprintTexture, groundTexture, radialTexture, drawSign } from './textures';

export type GardenElement = 'benches' | 'stones' | 'chair' | 'lanterns' | 'sign' | 'plants';
export interface WhisperingGardenProps {
  position?: [number, number, number]; rotationY?: number;
  /** Layout slots in the garden's local frame (layoutSlotsToLocal); without them the garden's own config is used. */
  slots?: LayoutSlot[];
  /** Lantern glow strength (0.4 at golden dusk, 1 at lantern-evening, up to 1.4 at night). */
  glow?: number;
  /** 'own' loads the shared vegetation library; 'none' leaves the plants to the town's own field (gardenPlants()). */
  vegetation?: 'own' | 'none';
  snowfall?: boolean;
  /** Elements to leave out (the review page's Reject preview). */
  hidden?: GardenElement[];
  /** Sign lettering variant (config sign.textures). */
  signVariant?: string;
  /** The PROPOSED angithi (garden.angithi): a low iron brazier with embers, smoke and two low seats. Default off. */
  angithi?: boolean;
  quality?: 'high' | 'medium' | 'low';
  /** 'natural': draw the garden's ground with the shared natural snow and footpath material (preview); 'none': the town's terrain does. */
  ground?: 'natural' | 'none';
  /** Layered mist between the tree clusters: strength (0 off) and its colour (the sky's haze at this time of day). */
  mist?: number; mistColor?: string;
  /** Called once the vegetation and props have loaded. */
  onReady?: () => void;
}

const BASE = import.meta.env.BASE_URL;
const SPECIES = ['deodar', 'chinar', 'poplar', 'cherry', 'harsingar', 'bluepine', 'cotoneaster', 'rose', 'shrub', 'grass', 'moss', 'fern', 'litter'];

/** Shared materials (library where it has one), each with the baked lantern light. Built once per renderer. */
function useMaterials() {
  const gl = useThree((s) => s.gl);
  return useMemo(() => {
    initLibraryTextures(gl);
    // the garden's own instances of the library materials (a neutral override keys them apart), so the baked-light patch stays here
    const own = { brightness: 1 };
    const snow = new THREE.MeshStandardMaterial({ name: 'garden_snow', color: '#f3f5f9', roughness: 0.9, metalness: 0 });
    const mats: Record<MatKey, THREE.Material> = {
      weathered: createTownMaterial('wood-weathered-exterior', { override: own }),
      deodar: createTownMaterial('deodar-aged', { override: own }),
      bark: createTownMaterial('deodar-aged', { override: { tint: '#7d6a58' } }),
      walnut: createTownMaterial('wood-polished-walnut', { override: { roughness: 0.62 } }),
      slate: createTownMaterial('slate-roof', { override: own }),
      snow,
      wool: createTownMaterial('blanket-wool', { side: THREE.DoubleSide, override: own }),
      twill: createTownMaterial('wool-himalayan', { side: THREE.DoubleSide, override: own }),
      shawl: createTownMaterial('kullu-shawl-border', { side: THREE.DoubleSide, override: own }),
      iron: createTownMaterial('iron-wrought', { override: own }),
      enamel: createTownMaterial('ceramic-glazed', { override: { tint: '#7c3328' } }),
      flag: createTownMaterial('stone-wall', { override: { brightness: 1.4 } }),
      rug: createTownMaterial('rug-dhurrie', { override: own }),
      leather: createTownMaterial('leather-aged', { override: own }),
      paper: createTownMaterial('parchment', { override: own }),
      brass: createTownMaterial('brass-antique', { override: own }),
    };
    for (const m of Object.values(mats)) withBake(m);
    const stone = withBake(createTownMaterial('stone-rock', { vertexColors: true, override: { brightness: 1.4 } }));
    const edge = withBake(createTownMaterial('stone-wall', { override: own }));
    const pane = createEmissiveMaterial('lamp-flame', { scale: 0.55 });
    // a slight resin sheen on the scales
    const cone = withBake(new THREE.MeshStandardMaterial({ name: 'garden_pinecone', vertexColors: true, roughness: 0.58, metalness: 0, envMapIntensity: 1.2 }));
    const leaf = withBake(new THREE.MeshStandardMaterial({ name: 'garden_buransh_leaf', vertexColors: true, roughness: 0.36, metalness: 0, side: THREE.DoubleSide }));
    const debris = withBake(new THREE.MeshStandardMaterial({ name: 'garden_debris', vertexColors: true, roughness: 0.9, metalness: 0 }));
    const flower = withBake(new THREE.MeshStandardMaterial({ name: 'garden_harsingar', vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide }));
    return { mats, stone, edge, pane, cone, leaf, debris, flower };
  }, [gl]);
}

let ktx2: KTX2Loader | null = null;
function propLoader(gl: THREE.WebGLRenderer) {
  ktx2 ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
  return new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
}

/** A library prop, scaled to a target width (metres), base on y 0. */
function fitProp(scene: THREE.Object3D, width: number): THREE.Object3D {
  prepareLibraryProp(scene);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
  const s = width / Math.max(size.x, size.z);
  scene.scale.setScalar(s);
  scene.position.y = -box.min.y * s;
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const wrap = new THREE.Group();
  wrap.add(scene);
  return wrap;
}

/** A scanned rock as a unit geometry (2 wide, 1 high, base sunk 4 cm) with its own material, for instancing. */
function unitScan(scene: THREE.Object3D): { geo: THREE.BufferGeometry; mat: THREE.Material } | null {
  prepareLibraryProp(scene);
  scene.updateMatrixWorld(true);
  let mesh: THREE.Mesh | null = null;
  scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
  if (!mesh) return null;
  const m = mesh as THREE.Mesh;
  const geo = m.geometry.clone();
  // meshopt-quantised positions: bake into plain floats with the node transform
  const pos = geo.getAttribute('position'), plain = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) plain.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(plain, 3));
  geo.applyMatrix4(m.matrixWorld);
  geo.computeBoundingBox();
  const b = geo.boundingBox!, c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  geo.translate(-c.x, -b.min.y, -c.z);
  geo.scale(2 / sz.x, 1 / sz.y, 2 / sz.z);
  geo.translate(0, -0.04, 0);
  geo.deleteAttribute('normal');
  geo.computeVertexNormals();
  const mat = withBake((m.material as THREE.MeshStandardMaterial).clone());
  return { geo, mat };
}

function MergedMeshes({ merged, mats, name, shadow = true }: { merged: Merged; mats: Record<MatKey, THREE.Material>; name: string; shadow?: boolean }) {
  return (
    <group name={name}>
      {(Object.entries(merged) as [MatKey, THREE.BufferGeometry][]).map(([k, g]) => (
        <mesh key={k} name={`${name}-${k}`} geometry={g} material={mats[k]} castShadow={NOOPT || (shadow && k !== 'snow')} receiveShadow matrixAutoUpdate={false} />
      ))}
    </group>
  );
}

/** One instanced draw call; with `lights`, each instance also gets the baked lantern light. */
function Instances({ geo, mat, list, lights, name, shadow = true, order }: { geo: THREE.BufferGeometry; mat: THREE.Material; list: THREE.Matrix4[];
  lights?: BakeLight[]; name?: string; shadow?: boolean; order?: number }) {
  const g = useMemo(() => {
    if (!lights) return geo;
    const c = geo.clone();
    c.setAttribute('bake', bakeInstances(list, lights));
    return c;
  }, [geo, list, lights]);
  if (!list.length) return null;
  return (
    <instancedMesh name={name} args={[g, mat, list.length]} castShadow={shadow} receiveShadow renderOrder={order}
      ref={(m) => { if (m) { list.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
  );
}

const compose = (x: number, y: number, z: number, ry: number, s: [number, number, number], rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...s));

export function WhisperingGarden({ position = [0, 0, 0], rotationY = 0, slots, glow = 1, vegetation = 'own', snowfall = true, hidden = [],
  signVariant, quality = 'high', onReady, angithi = false, ground = 'none', mist = 1, mistColor = '#9aa0ad' }: WhisperingGardenProps) {
  const cfg: GardenConfig = GARDEN;
  const gl = useThree((s) => s.gl);
  const { mats, stone, edge, pane, cone, leaf, debris: debrisMat, flower: flowerMat } = useMaterials();
  const g = useMemo(() => resolveGarden(slots), [slots]);
  const hide = new Set(hidden);
  const root = useRef<THREE.Group>(null!), close = useRef<THREE.Group>(null!);

  /* ---------- lanterns: the garden's five, and the pergola's two small hanging ones ---------- */
  const lantern = useMemo(() => {
    const geo = lanternGeometry();
    const poses = g.lanterns.map((l) => ({ ...lanternPose(l), k: l.glow, scale: 1 }));
    for (const s of g.seats) if (s.style === 'slate_roof') {
      const r = s.rot * DEG, c = Math.cos(r), sn = Math.sin(r);
      for (const p of pergolaLanterns(s)) poses.push({ x: s.x + c * p.x + sn * p.z, y: p.y, z: s.z - sn * p.x + c * p.z, rot: r + 0.3, k: 0.5, scale: 0.7 });
    }
    const mounts = lanternMounts(g.lanterns);
    const matrices = poses.map((p) => compose(p.x, p.y, p.z, p.rot, [p.scale, p.scale, p.scale]));
    const pillars = mounts.pillars.map((p) => compose(p.x, p.y, p.z, p.rot, p.s));
    const glowPos = new Float32Array(poses.length * 3), glowCol = new Float32Array(poses.length * 3);
    const warm = new THREE.Color('#ffb066');
    poses.forEach((p, i) => { glowPos.set([p.x, p.y + 0.14 * p.scale, p.z], i * 3); glowCol.set([warm.r * p.k, warm.g * p.k, warm.b * p.k], i * 3); });
    // warm pools on the snow: one under each lantern, and a broad, faint one over the circle (the seats share its warmth)
    const pools = poses.map((p, i) => {
      const size = (p.y > 0.5 ? 3.6 : 2.3) * (0.75 + 0.25 * p.k) * (p.scale < 1 ? 0.8 : 1);
      return compose(p.x, 0.02 + i * 0.001, p.z, 0, [size, size, 1], -Math.PI / 2);
    });
    pools.push(compose(0.2, 0.019, -3.9, 0, [9.5, 7, 1], -Math.PI / 2));
    const lights: BakeLight[] = poses.map((p) => ({ x: p.x, y: p.y + 0.14 * p.scale, z: p.z, k: p.k * (p.scale < 1 ? 0.8 : 1.15) }));
    return { geo, matrices, mounts: mergeBuckets([mounts.buckets]), pillars, glowPos, glowCol, pools, lights };
  }, [g]);
  // with the angithi on, its embers add their warmth to everything near (baked, like the lanterns)
  const fire = cfg.angithi;
  const lights = useMemo(() => (angithi ? [...lantern.lights, { x: fire.x, y: 0.4, z: fire.z, k: 1.5 }] : lantern.lights), [angithi, lantern.lights, fire]);
  // snow takes the warm light more softly (white albedo would turn peach)
  const snowLights = useMemo(() => lights.map((l) => ({ ...l, k: l.k * 0.35 })), [lights]);
  const coneLights = useMemo(() => lights.map((l) => ({ ...l, k: l.k * 0.15 })), [lights]);

  /* ---------- geometry (built once per layout), with the lantern light baked in ---------- */
  const elements = useMemo(() => {
    const els = buildElements(g, cfg);
    for (const m of Object.values(els)) for (const geo of Object.values(m)) if (geo) bakeVertices(geo, lights);
    for (const geo of Object.values(lantern.mounts)) if (geo) bakeVertices(geo, lights);
    return els;
  }, [g, cfg, lights, lantern.mounts]);
  const fallbackRocks = useMemo(() => [boulder(3), boulder(8)], []);
  const bowl = useMemo(() => bakeVertices(turnedBowl(), lights), [lights]);
  const details = useMemo(() => {
    const fw = cfg.firewood;
    const firewood = mergeBuckets([transformBuckets(firewoodParts(), fw.x, fw.z, fw.rot * DEG)]);
    for (const geo of Object.values(firewood)) if (geo) bakeVertices(geo, lights);
    return { firewood, book: mergeBuckets([bookParts()]), chimes: mergeBuckets([chimeParts(cfg.chimes.stringTop - cfg.chimes.y)]) };
  }, [cfg, lights]);
  const edgeStone = useMemo(() => boulder(21, 1, 0.9), []);
  const exposedGeo = useMemo(() => boulder(44, 2, 0.7), []);
  const rocks = useMemo(() => {
    // seat stones by shape, the tea stone; exposed stones half-sunk under the trees and by the edge
    const byShape: THREE.Matrix4[][] = [[], []];
    for (const s of g.seats) if (s.kind === 'stone_seat') {
      const [w, h, d] = s.size ?? [0.6, 0.42, 0.5];
      byShape[s.shape ?? 0].push(compose(s.x, 0, s.z, s.rot * DEG + 0.4, [w / 2, h, d / 2]));
    }
    const t = cfg.teaStone;
    byShape[1].push(compose(t.x, 0, t.z, t.rot * DEG, [t.size[0] / 2, t.size[1], t.size[2] / 2]));
    // exposed stones, half-sunk: data (config stonesExposed)
    const r = seeded(57);
    const exposed = cfg.stonesExposed.map((e) => compose(e.x, -e.s * 0.35, e.z, e.rot * DEG, [e.s * (1.2 + r() * 0.6), e.s * (0.8 + r() * 0.4), e.s], (r() - 0.5) * 0.3, (r() - 0.5) * 0.3));
    return { byShape, exposed };
  }, [g, cfg]);
  const edgeData = useMemo(() => edgeStones(cfg), [cfg]);
  const capBaked = useMemo(() => bakeVertices(edgeData.cap, lights.map((l) => ({ ...l, k: l.k * 0.35 }))), [edgeData, lights]);
  const drifts = useMemo(() => ({ geo: driftGeometry(), list: driftMatrices(g, cfg) }), [g, cfg]);
  const cones = useMemo(() => {
    const spots = conePlacements(g, cfg);
    const m = (d: boolean) => spots.filter((c) => c.dusted === d).map((c) => compose(c.x, c.y, c.z, c.yaw, [c.scale, c.scale, c.scale], 0, c.roll));
    // hero cones close up (the basket, the bench, the table), mid ones on the ground, a cheap version beyond 9 m
    return { dusted: { near: pineCone(true, 'mid'), far: pineCone(true, 'low'), list: m(true) }, dry: { near: pineCone(false, 'hero'), mid: pineCone(false, 'mid'), far: pineCone(false, 'low'), list: m(false) },
      table: [compose(-0.09, 0.012, -0.07, 0.25, [0.8, 0.8, 0.8], 0, 0.04), compose(-0.06, 0.012, 0.08, -0.2, [0.72, 0.72, 0.72], 0, -0.05)] };
  }, [g, cfg]);
  // forest floor debris under its parent trees and the harsingar's fallen flowers (instanced, not on the route)
  const debris = useMemo(() => {
    const set = debrisPlacements(g, cfg, (x, z) => routeDistance(x, z, cfg) < 0.75);
    return { set, geo: { cone: cedarCone(), rosette: cedarRosette(), scale: cedarScale(), needles: needleTuft(), twig: twig(),
      flowers: ([0, 1, 2, 3] as const).map((v) => harsingarFlower(v)), flowerFar: harsingarFlowerFar() } };
  }, [g, cfg]);
  const buransh = useMemo(() => {
    const geo = buranshGeometry(7);
    const list = g.plants.filter((p) => p.item === 'buransh').map((p) => compose(p.x, 0, p.z, (p.rot ?? 0) * DEG, [p.scale ?? 1, p.scale ?? 1, p.scale ?? 1]));
    return { ...geo, list };
  }, [g]);
  const steps = useMemo(() => footprintMatrices(cfg), [cfg]);
  const planes = useMemo(() => ({ pool: new THREE.PlaneGeometry(1, 1), foot: new THREE.PlaneGeometry(0.115, 0.29) }), []);
  const tex = useMemo(() => ({ flake: radialTexture(1.2), radial: radialTexture(2.2), pool: radialTexture(1.4), foot: footprintTexture(), ground: groundTexture(g, cfg) }), [g, cfg]);
  const glowMat = useMemo(() => new THREE.PointsMaterial({ size: 1.1, map: tex.radial, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.8, fog: false }), [tex]);
  const poolMat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex.pool, color: '#ff9447', transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0.2, polygonOffset: true, polygonOffsetFactor: -2, fog: false }), [tex]);
  // lit decals (they darken with the evening like the snow under them): boot prints and the ground tone
  const footMat = useMemo(() => new THREE.MeshLambertMaterial({ alphaMap: tex.foot, color: '#7c8296', transparent: true, opacity: 0.45, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2 }), [tex]);
  const groundMat = useMemo(() => new THREE.MeshLambertMaterial({ map: tex.ground, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1 }), [tex]);
  const snowBaked = useMemo(() => withBake(mats.snow), [mats]);
  useEffect(() => {
    // glow follows the time of day (pane brightness is the library's lamp-flame, set by setGlowForLight)
    glowMat.opacity = Math.min(1, 0.65 * glow); poolMat.opacity = 0.26 * glow; bakeUniform.value = 0.9 * glow;
  }, [glow, glowMat, poolMat]);

  /* ---------- the sign's carved lettering: the baked KTX2, or drawn live until it loads ---------- */
  const variant = signVariant ?? cfg.sign.variant;
  const [signTex, setSignTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let live = true;
    const fallback = () => { const c = document.createElement('canvas'); drawSign(c, variant); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    setSignTex(fallback());
    ktx2 ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    ktx2.loadAsync(`${BASE}assets/${cfg.sign.textures[variant]}`).then((t) => { if (!live) return; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; setSignTex(t); }).catch(() => { /* live drawing stays */ });
    return () => { live = false; };
  }, [variant, gl, cfg]);
  const face = signFace(cfg);

  /* ---------- library props: kahwa cups, the wicker basket, terracotta pots, scanned rocks (all CC0 or own work) ---------- */
  const [props, setProps] = useState<{ cups: THREE.Object3D[]; basket: THREE.Object3D; pots: THREE.Object3D[]; stool: THREE.Object3D | null; stoolTop: number;
    rocks: ({ geo: THREE.BufferGeometry; mat: THREE.Material } | null)[] } | null>(null);
  useEffect(() => {
    const loader = propLoader(gl), url = (n: string) => `${BASE}assets/models/props/${n}.glb`;
    const load = (n: string) => loader.loadAsync(url(n)).catch(() => null);
    Promise.all(['kahwa-cup', 'pot-terracotta', 'rock-scan-07', 'rock-scan-09', 'stool-turned'].map(load)).then(([cup, pot, r7, r9, stool]) => {
      const st = stool ? fitProp(stool.scene, 0.34) : null;
      setProps({
      stool: st, stoolTop: st ? new THREE.Box3().setFromObject(st).max.y : 0.45,
      cups: cup ? [fitProp(cup.scene, 0.085), fitProp(cup.scene.clone(), 0.085)] : [],
      basket: new THREE.Group(), // replaced by the turned bowl (the wicker basket read as a wire grid)
      pots: pot && cfg.pots.length ? cfg.pots.map((p, i) => fitProp(i ? pot.scene.clone() : pot.scene, p.width)) : [],
      rocks: [r7 ? unitScan(r7.scene) : null, r9 ? unitScan(r9.scene) : null],
      });
    });
  }, [gl, cfg]);

  /* ---------- vegetation from the shared library (instanced, its own close/medium/far) ---------- */
  const [veg, setVeg] = useState<{ lib: VegLibrary; field: VegetationField } | null>(null);
  useEffect(() => {
    if (vegetation !== 'own') return;
    let live = true, made: { lib: VegLibrary; field: VegetationField } | null = null;
    loadVegetation(gl, SPECIES).then((lib) => {
      if (!live) { lib.dispose(); return; }
      const placements: { item: string; x: number; y?: number; z: number; rot: number; scale: number }[] =
        g.plants.map((p) => ({ item: p.item, x: p.x, z: p.z, rot: (p.rot ?? 0) * DEG, scale: p.scale ?? 1 }));
      // sweet box in the terracotta pots (the pot's soil is about 0.6 of its width up)
      for (const p of cfg.pots) if (p.plant) placements.push({ item: p.plant, x: p.x, y: p.width * 0.62, z: p.z, rot: p.x * 3, scale: p.width * 1.3 });
      // pass 2 (more trees): the library's medium version a little sooner for the trees round the edge, and real shadows
      // only from the trees nearest the seats; the close trees keep the full version
      // the town's quality profile drives the library's LOD distances (High keeps the full versions furthest); real tree shadows
      // only from trees near the camera (profiled 7 Dec: the shadow pass was the largest single cost, 11-21 ms)
      const field = new VegetationField(lib, placements, { shadows: quality !== 'low', blobShadows: quality === 'low', onFar: (id) => lib.ensureBaked(gl, id),
        lodScale: NOOPT ? (quality === 'low' ? 0.42 : 0.62) : QUALITY[quality].lodScale, shadowDistance: TIER[quality].treeShadows });
      // softer card edges close up (alpha to coverage needs MSAA, so the high tier only)
      if (quality === 'high') lib.setAlphaToCoverage(true);
      made = { lib, field };
      setVeg(made);
    });
    return () => { live = false; if (made) { made.field.dispose(); made.lib.dispose(); } };
  }, [gl, g, cfg, vegetation, quality]);
  useEffect(() => { if (props && (veg || vegetation !== 'own')) onReady?.(); }, [props, veg, vegetation, onReady]);

  /* ---------- per frame: vegetation LOD, the close/far swap ---------- */
  const cam = useMemo(() => new THREE.Vector3(), []);
  const far = useRef(false);
  useFrame(({ camera }) => {
    if (!root.current) return;
    cam.copy(camera.position);
    root.current.worldToLocal(cam);
    if (veg) veg.field.update(cam);
    const d = Math.hypot(cam.x, cam.z + 3), { farDistance, hysteresis } = cfg.lod;
    const next = far.current ? d > farDistance - hysteresis : d > farDistance;
    if (next !== far.current) { far.current = next; close.current.visible = !next; }
  });

  const t = cfg.teaStone, b = cfg.basket, sg = cfg.sign;
  const rockGeo = (i: number) => props?.rocks[i]?.geo ?? fallbackRocks[i];
  const rockMat = (i: number) => props?.rocks[i]?.mat ?? stone;
  return (
    <group ref={root} name="whispering-garden" position={position} rotation={[0, rotationY, 0]}>
      {/* ground tone: trodden snow, entrance path, contact shadows, thin snow under the trees */}
      {ground === 'natural' && <GardenGround low={quality === 'low'} />}
      {mist > 0 && <Mist strength={mist} color={mistColor} />}
      {/* ground: contact shadows only; snow and paths come from the town's snow and footpath system (cfg.ground) */}
      <mesh name="garden-ground" rotation={[-Math.PI / 2, 0, 0]} position={[GROUND.cx, 0.008, GROUND.cz]} material={groundMat} renderOrder={1}>
        <planeGeometry args={[GROUND.w, GROUND.d]} />
      </mesh>
      {cfg.ground.drifts && <Instances name="snow-drifts" geo={drifts.geo} mat={snowBaked} list={drifts.list} lights={snowLights} shadow={false} />}
      {!hide.has('benches') && <MergedMeshes merged={elements.benches} mats={mats} name="benches" />}
      {!hide.has('chair') && <MergedMeshes merged={elements.chair} mats={mats} name="storyteller-chair" />}
      {!hide.has('sign') && (
        <group name="sign">
          <MergedMeshes merged={elements.sign} mats={mats} name="sign-board" shadow={quality === 'high'} />
          {signTex && (
            <mesh position={[sg.x + Math.sin(sg.rot * DEG) * face.z, face.y, sg.z + Math.cos(sg.rot * DEG) * face.z]} rotation={[0, sg.rot * DEG, 0]}>
              <planeGeometry args={[face.w, face.h]} />
              <meshStandardMaterial map={signTex} transparent alphaTest={0.02} roughness={0.9} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
            </mesh>
          )}
        </group>
      )}
      {!hide.has('stones') && (
        <group name="stone-seats">
          {rocks.byShape.map((list, i) => <Instances key={`${i}-${props ? 1 : 0}`} geo={rockGeo(i)} mat={rockMat(i)} list={list} lights={lights} />)}
        </group>
      )}
      {/* exposed stones: the scanned rock (textured, weathered grey), half-sunk; the procedural boulder only until it loads */}
      <Instances key={`exposed-${props ? 1 : 0}`} name="exposed-stones" geo={props?.rocks[0]?.geo ?? exposedGeo} mat={props?.rocks[0]?.mat ?? stone} list={rocks.exposed} lights={snowLights} shadow={false} />
      {/* dry-stone edge (always: it is the garden's outline from afar) */}
      <Instances name="stone-edge" geo={edgeStone} mat={edge} list={edgeData.stones} lights={lights} />
      <mesh name="stone-edge-snow" geometry={capBaked} material={snowBaked} receiveShadow />
      {!hide.has('lanterns') && (
        <group name="lanterns">
          <MergedMeshes merged={lantern.mounts} mats={mats} name="lantern-mounts" shadow={quality === 'high'} />
          <Instances key={`pillars-${props ? 1 : 0}`} geo={rockGeo(0)} mat={rockMat(0)} list={lantern.pillars} lights={lights} />
          <Instances geo={lantern.geo.frame} mat={mats.iron} list={lantern.matrices} shadow={false} />
          <Instances geo={lantern.geo.pane} mat={pane} list={lantern.matrices} shadow={false} />
          <points name="lantern-glow" material={glowMat} renderOrder={3}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[lantern.glowPos, 3]} />
              <bufferAttribute attach="attributes-color" args={[lantern.glowCol, 3]} />
            </bufferGeometry>
          </points>
          <Instances name="lantern-pools" geo={planes.pool} mat={poolMat} list={lantern.pools} shadow={false} order={2} />
        </group>
      )}
      {!hide.has('plants') && veg && <primitive object={veg.field.root} />}
      {!hide.has('plants') && (
        <group name="buransh">
          <Instances geo={buransh.wood} mat={mats.bark} list={buransh.list} />
          <Instances geo={buransh.leaves} mat={leaf} list={buransh.list} lights={lights} />
        </group>
      )}
      <MergedMeshes merged={details.firewood} mats={mats} name="firewood" />
      {angithi && <Angithi cfg={cfg} mats={mats} lights={lights} glow={glow} tex={tex.radial} pool={planes.pool} poolTex={tex.pool} />}
      {!hide.has('plants') && (
        <group name="pine-cones">
          <Clustered root={root} near={cones.dusted.near} far={cones.dusted.far} nearDist={9} mat={cone} list={cones.dusted.list} lights={coneLights} cull={TIER[quality].debris + 10} density={1} />
          <Clustered root={root} hero={cones.dry.near} near={cones.dry.mid} far={cones.dry.far} nearDist={9} mat={cone} list={cones.dry.list} lights={coneLights} cull={TIER[quality].debris + 10} density={1} />
        </group>
      )}
      {props && !hide.has('chair') && props.pots.map((p, i) => <primitive key={i} object={p} position={[cfg.pots[i].x, 0, cfg.pots[i].z]} rotation={[0, i * 2.1, 0]} />)}
      {/* close version only: small lived-in details */}
      <group ref={close} name="close">
        {!hide.has('stones') && <MergedMeshes merged={elements.stones} mats={mats} name="stone-details" shadow={false} />}
        {props && !hide.has('stones') && props.cups.map((c, i) => (
          <primitive key={i} object={c} position={[t.x + Math.sin(t.rot * DEG) * 0.02 + (i ? -0.11 : -0.02), t.size[1] - 0.025, t.z + (i ? 0.07 : -0.08)]} rotation={[0, i * 1.9, 0]} />
        ))}
        <mesh name="cone-bowl" geometry={bowl} material={mats.walnut} position={[b.x - 0.08, 0, b.z]} castShadow receiveShadow />
        {props?.stool && (
          <group position={[cfg.stool.x, 0, cfg.stool.z]} rotation={[0, cfg.stool.rot * DEG, 0]}>
            <primitive object={props.stool} />
            {cfg.stool.book && <group position={[0.01, props.stoolTop, 0]} rotation={[0, 0.5, 0]}><MergedMeshes merged={details.book} mats={mats} name="poems" shadow={false} /></group>}
            <group position={[0, props.stoolTop, 0]}><Instances geo={cones.dry.near} mat={cone} list={cones.table} shadow={false} /></group>
          </group>
        )}
        <Chimes cfg={cfg} g={g} mats={mats} merged={details.chimes} />
        {!hide.has('plants') && (
          <group name="forest-floor">
            <Clustered root={root} near={debris.geo.cone} mat={debrisMat} list={debris.set.cones} lights={coneLights} cull={TIER[quality].debris} density={TIER[quality].density} />
            <Clustered root={root} near={debris.geo.rosette} mat={debrisMat} list={debris.set.rosettes} lights={coneLights} cull={TIER[quality].debris} density={TIER[quality].density} />
            <Clustered root={root} near={debris.geo.scale} mat={debrisMat} list={debris.set.scales} lights={coneLights} cull={TIER[quality].debris} density={TIER[quality].density} />
            <Clustered root={root} near={debris.geo.needles} mat={debrisMat} list={debris.set.needles} lights={coneLights} cull={TIER[quality].debris} density={TIER[quality].density} />
            <Clustered root={root} near={debris.geo.twig} mat={debrisMat} list={debris.set.twigs} lights={coneLights} cull={TIER[quality].debris + 6} density={TIER[quality].density} />
            {debris.geo.flowers.map((geo, v) => <Clustered key={v} root={root} near={geo} far={debris.geo.flowerFar} nearDist={4} mat={flowerMat} list={debris.set.flowers[v]} lights={snowLights} cull={TIER[quality].debris} density={TIER[quality].density} />)}
          </group>
        )}
        {vegetation === 'own' && !hide.has('plants') && <BranchSnow g={g} quality={quality} flake={tex.flake} />}
        {cfg.ground.footprints && <Instances name="footprints" geo={planes.foot} mat={footMat} list={steps} shadow={false} order={1} />}
        {/* the town's ONE shared snowfall (src/world/weather/Snowfall.tsx); in the town it is already drawn, so the adapter turns this off */}
        {snowfall && <Snowfall count={quality === 'low' ? 900 : quality === 'medium' ? 1500 : 2200} color="#f4f7ff" />}
      </group>
    </group>
  );
}

/**
 * Per-tier rendering of the garden's small things (profiled 7 Dec 2026). High keeps every instance (full density); the
 * distances are where 2-9 cm items fall under a few pixels. Medium and Low thin the far debris and drop tree shadows sooner.
 * treeShadows: metres from the camera within which library trees cast real shadows (0 = none).
 */
/** Dev A/B switch (&gardenNoOpt): the pass-2 rendering before the 7 Dec optimisation, for before/after measurements. */
const NOOPT = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('gardenNoOpt');
const TIER_OPT = {
  high: { debris: 18, density: 1, treeShadows: 12 },
  medium: { debris: 14, density: 0.65, treeShadows: 8 },
  low: { debris: 10, density: 0.4, treeShadows: 0 },
} as const;
const TIER = NOOPT ? { high: { debris: 999, density: 1, treeShadows: 14 }, medium: { debris: 999, density: 1, treeShadows: 14 }, low: { debris: 999, density: 1, treeShadows: 0 } } : TIER_OPT;

/**
 * Instanced small things, split into 12 m cells: each cell is drawn only while the camera is within `cull` metres (with
 * hysteresis), with up to three versions by distance (hero within 3.5 m, near within `nearDist`, far beyond), and a share
 * `density` of the instances (a fixed hash, so the same ones stay). One draw per cell and version in view.
 */
function Clustered({ root, list, near, far, hero, mat, lights, cull, density, nearDist = 7 }: { root: React.RefObject<THREE.Group>; list: THREE.Matrix4[];
  near: THREE.BufferGeometry; far?: THREE.BufferGeometry; hero?: THREE.BufferGeometry; mat: THREE.Material; lights?: BakeLight[]; cull: number; density: number; nearDist?: number }) {
  const cells = useMemo(() => {
    const map = new Map<string, THREE.Matrix4[]>(), v = new THREE.Vector3();
    list.forEach((m, i) => {
      if (density < 1 && ((i * 2654435761) % 1000) / 1000 >= density) return;
      v.setFromMatrixPosition(m);
      const k = `${Math.floor(v.x / 12)},${Math.floor(v.z / 12)}`;
      map.set(k, [...(map.get(k) ?? []), m]);
    });
    return [...map.values()].map((ms) => {
      const c = new THREE.Vector3();
      for (const m of ms) c.add(v.setFromMatrixPosition(m));
      return { list: ms, centre: c.multiplyScalar(1 / ms.length) };
    });
  }, [list, density]);
  const refs = useRef<{ hero?: THREE.Group | null; near?: THREE.Group | null; far?: THREE.Group | null; state: number }[]>([]);
  const cam = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!root.current) return;
    cam.copy(camera.position); root.current.worldToLocal(cam);
    cells.forEach((c, i) => {
      const r = (refs.current[i] ??= { state: -1 }), d = cam.distanceTo(c.centre) - 8; // to the cell's nearest edge, about
      // 0 hidden, 1 far, 2 near, 3 hero; 0.6 m hysteresis on every threshold
      const h = r.state, want = d > cull + (h === 0 ? -0.6 : 0.6) ? 0 : (far && d > nearDist + (h <= 1 ? -0.6 : 0.6)) ? 1 : (hero && d < 3.5 + (h === 3 ? 0.6 : -0.6)) ? 3 : 2;
      if (want === h) return;
      r.state = want;
      if (r.hero) r.hero.visible = want === 3;
      if (r.near) r.near.visible = want === 2 || (want === 3 && !hero);
      if (r.far) r.far.visible = want === 1;
    });
  });
  return (
    <>
      {cells.map((c, i) => (
        <group key={i}>
          {hero && <group ref={(g) => { (refs.current[i] ??= { state: -1 }).hero = g; }} visible={false}><Instances geo={hero} mat={mat} list={c.list} lights={lights} shadow={false} /></group>}
          <group ref={(g) => { (refs.current[i] ??= { state: -1 }).near = g; }} visible={false}><Instances geo={near} mat={mat} list={c.list} lights={lights} shadow={false} /></group>
          {far && <group ref={(g) => { (refs.current[i] ??= { state: -1 }).far = g; }} visible={false}><Instances geo={far} mat={mat} list={c.list} lights={lights} shadow={false} /></group>}
        </group>
      ))}
    </>
  );
}


/* ---------- the proposed angithi: iron brazier, embers, smoke, glow, two low seats ---------- */
function Angithi({ cfg, mats, lights, glow, tex, pool, poolTex }: { cfg: GardenConfig; mats: Record<MatKey, THREE.Material>; lights: BakeLight[];
  glow: number; tex: THREE.Texture; pool: THREE.BufferGeometry; poolTex: THREE.Texture }) {
  const a = cfg.angithi;
  const parts = useMemo(() => {
    const p = angithiParts();
    const body = mergeBuckets([transformBuckets(p.buckets, a.x, a.z, a.rot * DEG)]);
    const seats = mergeBuckets(a.seats.map((s, i) => transformBuckets(angithiSeatParts(s.kind, s.blanket, 70 + i), s.x, s.z, s.rot * DEG)));
    for (const m of [body, seats]) for (const geo of Object.values(m)) if (geo) bakeVertices(geo, lights);
    const put = (m: THREE.Matrix4) => new THREE.Matrix4().makeTranslation(a.x, 0, a.z).multiply(new THREE.Matrix4().makeRotationY(a.rot * DEG)).multiply(m);
    return { body, seats, embers: p.embers, coals: p.coals.map(put), ash: p.ash.map(put) };
  }, [a, lights]);
  // ember materials: a deep red bed and brighter coals (emissive; flicker set per frame)
  const mat = useMemo(() => ({
    bed: new THREE.MeshStandardMaterial({ color: '#1a0d08', emissive: '#c22a08', emissiveIntensity: 0.9, roughness: 1 }),
    coal: new THREE.MeshStandardMaterial({ color: '#1c0c06', emissive: '#ff5a14', emissiveIntensity: 1.1, roughness: 1, flatShading: true }),
    ash: new THREE.MeshStandardMaterial({ color: '#4a4540', emissive: '#5a1606', emissiveIntensity: 0.35, roughness: 1, flatShading: true }),
    glow: new THREE.PointsMaterial({ size: 1.6, map: tex, color: '#ff7a30', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6, fog: false }),
    pool: new THREE.MeshBasicMaterial({ map: poolTex, color: '#ff7a36', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35, polygonOffset: true, polygonOffsetFactor: -3, fog: false }),
    smoke: new THREE.PointsMaterial({ size: 0.55, map: tex, color: '#c9c3bb', transparent: true, depthWrite: false, opacity: 0.1, fog: true }),
  }), [tex, poolTex]);
  const coalGeo = useMemo(() => new THREE.DodecahedronGeometry(1, 0), []);
  // smoke: a few soft puffs rising, drifting and thinning; recycled (no allocation per frame)
  const N = 16;
  const smoke = useMemo(() => {
    const pos = new Float32Array(N * 3), age = new Float32Array(N);
    for (let i = 0; i < N; i++) { age[i] = i / N * 4; pos.set([a.x, 0.4 + age[i] * 0.3, a.z], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, age };
  }, [a]);
  const glowGeo = useMemo(() => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([a.x, 0.42, a.z], 3)), [a]);
  const poolM = useMemo(() => new THREE.Matrix4().compose(new THREE.Vector3(a.x, 0.021, a.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(3.2, 3.2, 1)), [a]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, f = 0.85 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1) + 0.04 * Math.sin(t * 2.1);
    mat.bed.emissiveIntensity = 0.85 * f; mat.coal.emissiveIntensity = 1.1 * f; mat.ash.emissiveIntensity = 0.3 * f;
    mat.glow.opacity = Math.min(1, 0.55 * f * Math.max(0.6, glow)); mat.pool.opacity = 0.3 * f * Math.max(0.5, glow);
    const p = smoke.geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      smoke.age[i] += Math.min(dt, 0.05);
      if (smoke.age[i] > 4) smoke.age[i] -= 4;
      const k = smoke.age[i];
      p.setXYZ(i, a.x + Math.sin(k * 1.3 + i) * 0.05 * k + k * 0.06, 0.4 + k * 0.32, a.z + Math.cos(k * 0.9 + i * 2) * 0.04 * k);
    }
    p.needsUpdate = true;
  });
  return (
    <group name="angithi">
      <MergedMeshes merged={parts.body} mats={mats} name="angithi-body" />
      <MergedMeshes merged={parts.seats} mats={mats} name="angithi-seats" />
      <mesh geometry={parts.embers} material={mat.bed} position={[a.x, 0, a.z]} />
      <Instances geo={coalGeo} mat={mat.coal} list={parts.coals} shadow={false} />
      <Instances geo={coalGeo} mat={mat.ash} list={parts.ash} shadow={false} />
      <points geometry={glowGeo} material={mat.glow} renderOrder={3} />
      <points geometry={smoke.geo} material={mat.smoke} renderOrder={4} />
      <Instances geo={pool} mat={mat.pool} list={[poolM]} shadow={false} order={2} />
    </group>
  );
}

/** Wind chimes hanging in the little cherry by the corner: a slow, small sway (no sound here; the sound system owns that). */
function Chimes({ cfg, g, mats, merged }: { cfg: GardenConfig; g: ResolvedGarden; mats: Record<MatKey, THREE.Material>; merged: Merged }) {
  const ref = useRef<THREE.Group>(null!);
  const tree = g.plants.find((p) => p.item === cfg.chimes.tree);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.rotation.z = 0.05 * Math.sin(t * 0.8) + 0.02 * Math.sin(t * 2.3);
    ref.current.rotation.x = 0.04 * Math.sin(t * 0.63 + 1);
  });
  if (!tree) return null;
  return (
    <group ref={ref} name="wind-chimes" position={[tree.x + cfg.chimes.dx, cfg.chimes.stringTop, tree.z + cfg.chimes.dz]}>
      <group position={[0, -(cfg.chimes.stringTop - cfg.chimes.y), 0]}><MergedMeshes merged={merged} mats={mats} name="chimes" /></group>
    </group>
  );
}

/** Now and then a little snow slides off a branch of the bare trees and falls (60 points, one draw call). */
function BranchSnow({ g, quality, flake }: { g: ResolvedGarden; quality: 'high' | 'medium' | 'low'; flake: THREE.Texture }) {
  const trees = useMemo(() => g.plants.filter((p) => /^(chinar|willow|cherry)/.test(p.item)), [g]);
  const N = quality === 'low' ? 30 : 60;
  const st = useMemo(() => {
    const pos = new Float32Array(N * 3).fill(-50), vel = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, vel, next: 2, cursor: 0, r: seeded(5) };
  }, [N]);
  const mat = useMemo(() => new THREE.PointsMaterial({ size: 0.06, color: '#f4f7ff', map: flake, transparent: true, opacity: 0.9, depthWrite: false }), [flake]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05), p = st.geo.getAttribute('position') as THREE.BufferAttribute;
    if (clock.elapsedTime > st.next && trees.length) {
      // a puff of 15 flakes from one branch, 2-4.5 m up
      const tr = trees[Math.floor(st.r() * trees.length)], a = st.r() * Math.PI * 2, d = 0.6 + st.r() * 1.6, h = 2 + st.r() * 2.5;
      for (let k = 0; k < 15; k++) {
        const i = st.cursor; st.cursor = (st.cursor + 1) % N;
        p.setXYZ(i, tr.x + Math.sin(a) * d + (st.r() - 0.5) * 0.4, h + st.r() * 0.2, tr.z + Math.cos(a) * d + (st.r() - 0.5) * 0.4);
        st.vel.set([(st.r() - 0.5) * 0.2, -0.3 - st.r() * 0.6, (st.r() - 0.5) * 0.2], i * 3);
      }
      st.next = clock.elapsedTime + 3 + st.r() * 6;
    }
    for (let i = 0; i < N; i++) {
      const y = p.getY(i);
      if (y < -10) continue;
      st.vel[i * 3 + 1] = Math.max(-1.6, st.vel[i * 3 + 1] - 1.8 * dt);
      const ny = y + st.vel[i * 3 + 1] * dt;
      p.setXYZ(i, p.getX(i) + st.vel[i * 3] * dt, ny < 0 ? -50 : ny, p.getZ(i) + st.vel[i * 3 + 2] * dt);
    }
    p.needsUpdate = true;
  });
  return <points name="branch-snow" geometry={st.geo} material={mat} frustumCulled={false} />;
}



/**
 * Layered woodland mist: soft vertical veils standing between and behind the tree clusters (outside the perimeter walk),
 * nearer ones thinner, farther ones denser, drifting very slowly. One instanced draw call; no fog change.
 */
function Mist({ strength, color }: { strength: number; color: string }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d')!, img = g.createImageData(128, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
      const u = x / 127 * 2 - 1, v = y / 63;
      const a = Math.pow(Math.max(0, 1 - u * u), 1.5) * Math.pow(1 - v, 1.6) * (0.85 + 0.15 * Math.sin(x * 0.21 + y * 0.13));
      img.data.set([255, 255, 255, Math.round(a * 255)], (y * 128 + x) * 4);
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.flipY = true;
    return t;
  }, []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, opacity: 0.22 * strength, side: THREE.DoubleSide, fog: true }), [tex, color, strength]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), []);
  const list = useMemo(() => {
    const r = seeded(77), out: THREE.Matrix4[] = [];
    // veils at 11-17 m from the seats' centre, facing it, between the clusters (back half and the front corners)
    for (const [deg, rad] of [[200, 11.5], [232, 13.5], [258, 12], [180, 15.5], [150, 12.5], [128, 14.5], [104, 12], [215, 17], [165, 18], [245, 16.5], [138, 17]] as const) {
      const a = deg * DEG, x = 0.1 + rad * Math.sin(a), z = -2 + rad * Math.cos(a);
      out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a + Math.PI + (r() - 0.5) * 0.4, 0)),
        new THREE.Vector3(7 + r() * 5, 2.2 + r() * 1.8 + (rad > 15 ? 1.5 : 0), 1)));
    }
    return out;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null!);
  useFrame(({ clock }) => { mat.opacity = 0.22 * strength * (0.9 + 0.1 * Math.sin(clock.elapsedTime * 0.15)); });
  return (
    <instancedMesh ref={(m) => { if (m) { ref.current = m; list.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }}
      name="mist" args={[geo, mat, list.length]} renderOrder={5} frustumCulled={false} />
  );
}
