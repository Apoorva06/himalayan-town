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
import { VegetationField } from '../../vegetation/library/field';
import { loadVegetation, type VegLibrary } from '../../vegetation/library/loader';
import { prepareLibraryProp } from '../../town/prepareLibraryProp';
import { boulder, buildElements, edgeStones, footprintMatrices, lanternGeometry, lanternMounts, lanternPose, mergeBuckets, signFace, type MatKey, type Merged } from './build';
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
const SPECIES = ['deodar', 'bluepine', 'sarcococca', 'shrub', 'grass', 'moss', 'litter', 'fern'];

/** Shared materials (library where it has one). Built once per renderer. */
function useMaterials() {
  const gl = useThree((s) => s.gl);
  return useMemo(() => {
    initLibraryTextures(gl);
    const snow = new THREE.MeshStandardMaterial({ name: 'garden_snow', color: '#f2f5fa', roughness: 0.92, metalness: 0 });
    const mats: Record<MatKey, THREE.Material> = {
      weathered: createTownMaterial('wood-weathered-exterior'),
      deodar: createTownMaterial('deodar-aged'),
      bark: createTownMaterial('deodar-aged', { override: { tint: '#7d6a58' } }),
      walnut: createTownMaterial('wood-polished-walnut', { override: { roughness: 0.62 } }),
      slate: createTownMaterial('slate-roof'),
      snow,
      wool: createTownMaterial('blanket-wool', { side: THREE.DoubleSide }),
      shawl: createTownMaterial('kullu-shawl-border', { side: THREE.DoubleSide }),
      iron: createTownMaterial('iron-wrought'),
      enamel: createTownMaterial('ceramic-glazed', { override: { tint: '#7c3328' } }),
    };
    const stone = createTownMaterial('stone-rock', { vertexColors: true, override: { brightness: 1.4 } });
    const edge = createTownMaterial('stone-wall');
    const pane = createEmissiveMaterial('lamp-flame', { scale: 0.55 });
    return { mats, stone, edge, pane };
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
  const wrap = new THREE.Group();
  wrap.add(scene);
  return wrap;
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

export function WhisperingGarden({ position = [0, 0, 0], rotationY = 0, slots, glow = 1, vegetation = 'own', snowfall = true, hidden = [],
  signVariant, quality = 'high', onReady }: WhisperingGardenProps) {
  const cfg: GardenConfig = GARDEN;
  const gl = useThree((s) => s.gl);
  const { mats, stone, edge, pane } = useMaterials();
  const g = useMemo(() => resolveGarden(slots), [slots]);
  const hide = new Set(hidden);
  const root = useRef<THREE.Group>(null!), close = useRef<THREE.Group>(null!);

  /* ---------- geometry (built once per layout) ---------- */
  const elements = useMemo(() => buildElements(g, cfg), [g, cfg]);
  const boulders = useMemo(() => [boulder(3), boulder(8)], []);
  const edgeStone = useMemo(() => boulder(21, 1, 0.9), []);
  const stoneInstances = useMemo(() => {
    // seat stones by shape, the tea stone and the lantern pillar stones
    const byShape: THREE.Matrix4[][] = [[], []];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const s of g.seats) if (s.kind === 'stone_seat') {
      const [w, h, d] = s.size ?? [0.6, 0.42, 0.5];
      byShape[s.shape ?? 0].push(m.compose(new THREE.Vector3(s.x, 0, s.z), q.setFromEuler(e.set(0, s.rot * DEG + 0.4, 0)), new THREE.Vector3(w / 2, h, d / 2)).clone());
    }
    const t = cfg.teaStone;
    byShape[1].push(m.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromEuler(e.set(0, t.rot * DEG, 0)), new THREE.Vector3(t.size[0] / 2, t.size[1], t.size[2] / 2)).clone());
    return byShape;
  }, [g, cfg]);
  const lantern = useMemo(() => {
    const geo = lanternGeometry();
    const poses = g.lanterns.map(lanternPose);
    const mounts = lanternMounts(g.lanterns);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    const matrices = poses.map((p) => m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.rot, 0)), one).clone());
    const pillars = mounts.pillars.map((p) => m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.rot, 0)), new THREE.Vector3(...p.s)).clone());
    // glow points at the pane centres; pools on the snow below (larger for the raised lanterns)
    const glowPos = new Float32Array(poses.length * 3), glowCol = new Float32Array(poses.length * 3);
    const warm = new THREE.Color('#ffb066');
    poses.forEach((p, i) => {
      glowPos.set([p.x, p.y + 0.14, p.z], i * 3);
      const k = g.lanterns[i].glow;
      glowCol.set([warm.r * k, warm.g * k, warm.b * k], i * 3);
    });
    const pools = poses.map((p, i) => {
      const size = (p.y > 0.5 ? 3.2 : 1.9) * (0.8 + 0.2 * g.lanterns[i].glow);
      return m.compose(new THREE.Vector3(p.x, 0.02 + i * 0.001, p.z), q.setFromEuler(e.set(-Math.PI / 2, 0, 0)), new THREE.Vector3(size, size, 1)).clone();
    });
    return { geo, matrices, mounts: mergeBuckets([mounts.buckets]), pillars, glowPos, glowCol, pools, poolLevels: g.lanterns.map((l) => l.glow) };
  }, [g]);
  const edgeData = useMemo(() => edgeStones(cfg), [cfg]);
  const steps = useMemo(() => footprintMatrices(cfg), [cfg]);
  const planes = useMemo(() => ({ pool: new THREE.PlaneGeometry(1, 1), foot: new THREE.PlaneGeometry(0.115, 0.29) }), []);
  const tex = useMemo(() => ({ radial: radialTexture(2.2), pool: radialTexture(1.6), foot: footprintTexture(), ground: groundTexture(g, cfg) }), [g, cfg]);
  const glowMat = useMemo(() => new THREE.PointsMaterial({ size: 1.25, map: tex.radial, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.9, fog: false }), [tex]);
  const poolMat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex.pool, color: '#ff9a4a', transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0.16, polygonOffset: true, polygonOffsetFactor: -2, fog: false }), [tex]);
  // lit decals (they darken with the evening like the snow under them): boot prints and the ground tone
  const footMat = useMemo(() => new THREE.MeshLambertMaterial({ alphaMap: tex.foot, color: '#6f7d9e', transparent: true, opacity: 0.5, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2 }), [tex]);
  const groundMat = useMemo(() => new THREE.MeshLambertMaterial({ map: tex.ground, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1 }), [tex]);
  useEffect(() => {
    // glow follows the time of day (pane brightness is the library's lamp-flame, set by setGlowForLight)
    glowMat.opacity = Math.min(1, 0.75 * glow); poolMat.opacity = 0.32 * glow;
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

  /* ---------- library props: two kahwa cups, the wicker basket ---------- */
  const [props, setProps] = useState<{ cups: THREE.Object3D[]; basket: THREE.Object3D } | null>(null);
  useEffect(() => {
    const loader = propLoader(gl);
    Promise.all([loader.loadAsync(`${BASE}assets/models/props/kahwa-cup.glb`), loader.loadAsync(`${BASE}assets/models/props/basket-wicker.glb`)])
      .then(([cup, basket]) => setProps({ cups: [fitProp(cup.scene, 0.085), fitProp(cup.scene.clone(), 0.085)], basket: fitProp(basket.scene, 0.34) }))
      .catch(() => setProps({ cups: [], basket: new THREE.Group() }));
  }, [gl]);

  /* ---------- vegetation from the shared library (instanced, its own close/medium/far) ---------- */
  const [veg, setVeg] = useState<{ lib: VegLibrary; field: VegetationField } | null>(null);
  useEffect(() => {
    if (vegetation !== 'own') return;
    let live = true, made: { lib: VegLibrary; field: VegetationField } | null = null;
    loadVegetation(gl, SPECIES).then((lib) => {
      if (!live) { lib.dispose(); return; }
      const placements = g.plants.map((p) => ({ item: p.item, x: p.x, z: p.z, rot: (p.rot ?? 0) * DEG, scale: p.scale ?? 1 }));
      // pine cones in the basket (a small heap, scaled down)
      placements.push({ item: 'litter_pinecones', x: cfg.basket.x, y: 0.1, z: cfg.basket.z, rot: 0.4, scale: 0.45 } as typeof placements[number]);
      const field = new VegetationField(lib, placements, { shadows: quality === 'high', blobShadows: quality === 'low', onFar: (id) => lib.ensureBaked(gl, id) });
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
  return (
    <group ref={root} name="whispering-garden" position={position} rotation={[0, rotationY, 0]}>
      {/* ground tone: trodden snow, entrance path, contact shadows */}
      <mesh name="garden-ground" rotation={[-Math.PI / 2, 0, 0]} position={[GROUND.cx, 0.008, GROUND.cz]} material={groundMat} renderOrder={1}>
        <planeGeometry args={[GROUND.w, GROUND.d]} />
      </mesh>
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
          {stoneInstances.map((list, i) => list.length > 0 && (
            <instancedMesh key={i} args={[boulders[i], stone, list.length]} castShadow receiveShadow
              ref={(m) => { if (m) { list.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
          ))}
        </group>
      )}
      {/* dry-stone edge (always: it is the garden's outline from afar) */}
      <instancedMesh name="stone-edge" args={[edgeStone, edge, edgeData.stones.length]} castShadow receiveShadow
        ref={(m) => { if (m) { edgeData.stones.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
      <mesh name="stone-edge-snow" geometry={edgeData.cap} material={mats.snow} receiveShadow />
      {!hide.has('lanterns') && (
        <group name="lanterns">
          <MergedMeshes merged={lantern.mounts} mats={mats} name="lantern-mounts" />
          {lantern.pillars.length > 0 && (
            <instancedMesh args={[boulders[0], stone, lantern.pillars.length]} castShadow
              ref={(m) => { if (m) { lantern.pillars.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
          )}
          <instancedMesh args={[lantern.geo.frame, mats.iron, lantern.matrices.length]} castShadow
            ref={(m) => { if (m) { lantern.matrices.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
          <instancedMesh args={[lantern.geo.pane, pane, lantern.matrices.length]}
            ref={(m) => { if (m) { lantern.matrices.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
          <points name="lantern-glow" material={glowMat} renderOrder={3}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[lantern.glowPos, 3]} />
              <bufferAttribute attach="attributes-color" args={[lantern.glowCol, 3]} />
            </bufferGeometry>
          </points>
          <instancedMesh name="lantern-pools" args={[planes.pool, poolMat, lantern.pools.length]} renderOrder={2}
            ref={(m) => { if (m) { lantern.pools.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
        </group>
      )}
      {!hide.has('plants') && veg && <primitive object={veg.field.root} />}
      {/* close version only: small lived-in details */}
      <group ref={close} name="close">
        {!hide.has('stones') && <MergedMeshes merged={elements.stones} mats={mats} name="stone-details" />}
        {props && !hide.has('stones') && props.cups.map((c, i) => (
          <primitive key={i} object={c} position={[t.x + Math.sin(t.rot * DEG) * 0.02 + (i ? -0.11 : -0.02), t.size[1] - 0.025, t.z + (i ? 0.07 : -0.08)]} rotation={[0, i * 1.9, 0]} />
        ))}
        {props && <primitive object={props.basket} position={[b.x, 0, b.z]} rotation={[0, b.rot * DEG, 0]} />}
        <instancedMesh name="footprints" args={[planes.foot, footMat, steps.length]} renderOrder={1}
          ref={(m) => { if (m) { steps.forEach((mx, k) => m.setMatrixAt(k, mx)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }} />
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
