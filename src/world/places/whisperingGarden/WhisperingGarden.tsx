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
import { DEG, GARDEN, resolveGarden, type GardenConfig, type LayoutSlot } from '../../config/whisperingGarden';
import { Falling } from '../../weather/Falling';
import { seeded } from '../../seeded';
import { VegetationField } from '../../vegetation/library/field';
import { loadVegetation, type VegLibrary } from '../../vegetation/library/loader';
import { prepareLibraryProp } from '../../town/prepareLibraryProp';
import {
  bakeInstances, bakeUniform, bakeVertices, boulder, buildElements, conePlacements, driftGeometry, driftMatrices, edgeStones, footprintMatrices, lanternGeometry,
  lanternMounts, lanternPose, mergeBuckets, pergolaLanterns, pineCone, signFace, withBake, type BakeLight, type MatKey, type Merged,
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
  quality?: 'high' | 'low';
  /** Called once the vegetation and props have loaded. */
  onReady?: () => void;
}

const BASE = import.meta.env.BASE_URL;
const SPECIES = ['deodar', 'bluepine', 'sarcococca', 'shrub', 'grass', 'moss', 'fern'];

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
    };
    for (const m of Object.values(mats)) withBake(m);
    const stone = withBake(createTownMaterial('stone-rock', { vertexColors: true, override: { brightness: 1.4 } }));
    const edge = withBake(createTownMaterial('stone-wall', { override: own }));
    const pane = createEmissiveMaterial('lamp-flame', { scale: 0.55 });
    const cone = withBake(new THREE.MeshStandardMaterial({ name: 'garden_pinecone', vertexColors: true, roughness: 0.85, metalness: 0 }));
    return { mats, stone, edge, pane, cone };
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

function MergedMeshes({ merged, mats, name }: { merged: Merged; mats: Record<MatKey, THREE.Material>; name: string }) {
  return (
    <group name={name}>
      {(Object.entries(merged) as [MatKey, THREE.BufferGeometry][]).map(([k, g]) => (
        <mesh key={k} name={`${name}-${k}`} geometry={g} material={mats[k]} castShadow receiveShadow matrixAutoUpdate={false} />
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
  signVariant, quality = 'high', onReady }: WhisperingGardenProps) {
  const cfg: GardenConfig = GARDEN;
  const gl = useThree((s) => s.gl);
  const { mats, stone, edge, pane, cone } = useMaterials();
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
  const lights = lantern.lights;
  // snow takes the warm light more softly (white albedo would turn peach)
  const snowLights = useMemo(() => lights.map((l) => ({ ...l, k: l.k * 0.35 })), [lights]);

  /* ---------- geometry (built once per layout), with the lantern light baked in ---------- */
  const elements = useMemo(() => {
    const els = buildElements(g, cfg);
    for (const m of Object.values(els)) for (const geo of Object.values(m)) if (geo) bakeVertices(geo, lights);
    for (const geo of Object.values(lantern.mounts)) if (geo) bakeVertices(geo, lights);
    return els;
  }, [g, cfg, lights, lantern.mounts]);
  const fallbackRocks = useMemo(() => [boulder(3), boulder(8)], []);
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
    const r = seeded(57), exposed: THREE.Matrix4[] = [];
    for (const p of g.plants.filter((q) => /^(deodar|bluepine)_/.test(q.item))) {
      for (let i = 0; i < 2; i++) {
        const a = r() * Math.PI * 2, d = 1.1 + r() * 1.3, s = 0.12 + r() * 0.2;
        exposed.push(compose(p.x + Math.sin(a) * d, -s * 0.35, p.z + Math.cos(a) * d, r() * 6, [s * (1 + r()), s * (0.8 + r() * 0.5), s], (r() - 0.5) * 0.3, (r() - 0.5) * 0.3));
      }
    }
    return { byShape, exposed };
  }, [g, cfg]);
  const edgeData = useMemo(() => edgeStones(cfg), [cfg]);
  const capBaked = useMemo(() => bakeVertices(edgeData.cap, lights.map((l) => ({ ...l, k: l.k * 0.35 }))), [edgeData, lights]);
  const drifts = useMemo(() => ({ geo: driftGeometry(), list: driftMatrices(g, cfg) }), [g, cfg]);
  const cones = useMemo(() => {
    const spots = conePlacements(g, cfg);
    const m = (d: boolean) => spots.filter((c) => c.dusted === d).map((c) => compose(c.x, c.y, c.z, c.yaw, [c.scale, c.scale, c.scale], 0, c.roll));
    return { dusted: { geo: pineCone(true), list: m(true) }, dry: { geo: pineCone(false), list: m(false) } };
  }, [g, cfg]);
  const steps = useMemo(() => footprintMatrices(cfg), [cfg]);
  const planes = useMemo(() => ({ pool: new THREE.PlaneGeometry(1, 1), foot: new THREE.PlaneGeometry(0.115, 0.29) }), []);
  const tex = useMemo(() => ({ radial: radialTexture(2.2), pool: radialTexture(1.4), foot: footprintTexture(), ground: groundTexture(g, cfg) }), [g, cfg]);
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
  const [props, setProps] = useState<{ cups: THREE.Object3D[]; basket: THREE.Object3D; pots: THREE.Object3D[];
    rocks: ({ geo: THREE.BufferGeometry; mat: THREE.Material } | null)[] } | null>(null);
  useEffect(() => {
    const loader = propLoader(gl), url = (n: string) => `${BASE}assets/models/props/${n}.glb`;
    const load = (n: string) => loader.loadAsync(url(n)).catch(() => null);
    Promise.all(['kahwa-cup', 'basket-wicker', 'pot-terracotta', 'rock-scan-07', 'rock-scan-09'].map(load)).then(([cup, basket, pot, r7, r9]) => setProps({
      cups: cup ? [fitProp(cup.scene, 0.085), fitProp(cup.scene.clone(), 0.085)] : [],
      basket: basket ? fitProp(basket.scene, 0.36) : new THREE.Group(),
      pots: pot ? cfg.pots.map((p, i) => fitProp(i ? pot.scene.clone() : pot.scene, p.width)) : [],
      rocks: [r7 ? unitScan(r7.scene) : null, r9 ? unitScan(r9.scene) : null],
    }));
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
      for (const p of cfg.pots) placements.push({ item: p.plant, x: p.x, y: p.width * 0.62, z: p.z, rot: p.x * 3, scale: p.width * 1.3 });
      const field = new VegetationField(lib, placements, { shadows: quality === 'high', blobShadows: quality === 'low', onFar: (id) => lib.ensureBaked(gl, id) });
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
      <mesh name="garden-ground" rotation={[-Math.PI / 2, 0, 0]} position={[GROUND.cx, 0.008, GROUND.cz]} material={groundMat} renderOrder={1}>
        <planeGeometry args={[GROUND.w, GROUND.d]} />
      </mesh>
      <Instances name="snow-drifts" geo={drifts.geo} mat={snowBaked} list={drifts.list} lights={snowLights} shadow={false} />
      {!hide.has('benches') && <MergedMeshes merged={elements.benches} mats={mats} name="benches" />}
      {!hide.has('chair') && <MergedMeshes merged={elements.chair} mats={mats} name="storyteller-chair" />}
      {!hide.has('sign') && (
        <group name="sign">
          <MergedMeshes merged={elements.sign} mats={mats} name="sign-board" />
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
      <Instances name="exposed-stones" geo={exposedGeo} mat={stone} list={rocks.exposed} shadow={false} />
      {/* dry-stone edge (always: it is the garden's outline from afar) */}
      <Instances name="stone-edge" geo={edgeStone} mat={edge} list={edgeData.stones} lights={lights} />
      <mesh name="stone-edge-snow" geometry={capBaked} material={snowBaked} receiveShadow />
      {!hide.has('lanterns') && (
        <group name="lanterns">
          <MergedMeshes merged={lantern.mounts} mats={mats} name="lantern-mounts" />
          <Instances key={`pillars-${props ? 1 : 0}`} geo={rockGeo(0)} mat={rockMat(0)} list={lantern.pillars} lights={lights} />
          <Instances geo={lantern.geo.frame} mat={mats.iron} list={lantern.matrices} />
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
        <group name="pine-cones">
          <Instances geo={cones.dusted.geo} mat={cone} list={cones.dusted.list} lights={snowLights} shadow={false} />
          <Instances geo={cones.dry.geo} mat={cone} list={cones.dry.list} lights={snowLights} shadow={false} />
        </group>
      )}
      {props && !hide.has('chair') && props.pots.map((p, i) => <primitive key={i} object={p} position={[cfg.pots[i].x, 0, cfg.pots[i].z]} rotation={[0, i * 2.1, 0]} />)}
      {/* close version only: small lived-in details */}
      <group ref={close} name="close">
        {!hide.has('stones') && <MergedMeshes merged={elements.stones} mats={mats} name="stone-details" />}
        {props && !hide.has('stones') && props.cups.map((c, i) => (
          <primitive key={i} object={c} position={[t.x + Math.sin(t.rot * DEG) * 0.02 + (i ? -0.11 : -0.02), t.size[1] - 0.025, t.z + (i ? 0.07 : -0.08)]} rotation={[0, i * 1.9, 0]} />
        ))}
        {props && <primitive object={props.basket} position={[b.x, 0, b.z]} rotation={[0, b.rot * DEG, 0]} />}
        <Instances name="footprints" geo={planes.foot} mat={footMat} list={steps} shadow={false} order={1} />
        {snowfall && (
          <Falling count={quality === 'low' ? Math.round(cfg.snowfall.count / 2) : cfg.snowfall.count} color="#f4f7ff" size={cfg.snowfall.size}
            speed={cfg.snowfall.speed} height={7} area={GARDEN_SNOW_AREA} />
        )}
      </group>
    </group>
  );
}

const R = GARDEN.snowfall.radius;
const GARDEN_SNOW_AREA: [number, number, number, number] = [-R, R, -R - 3, R - 3];
