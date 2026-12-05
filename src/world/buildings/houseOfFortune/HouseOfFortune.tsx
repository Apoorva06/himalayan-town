import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { useLoader } from '@react-three/fiber';
import { prepareLibraryProp } from './prepareLibraryProp';
import { HOF, ROT_Y, atlasUV, cutawayFor, roomAt, underRoof } from '../../config/houseOfFortune';
import { initLibraryTextures } from '../../../materials';
import { buildFar, buildHouse, FAR_SIGNS, type Glow } from './build';
import { createVenueMaterials, paneMaterials } from './materials';
import { Mithu } from './Mithu';
import { drawSignAtlas, fringeTexture, glowTexture, latticeTexture, loadSignFonts, regionUV } from './signs';
import { quad } from './kit';
import { Books } from '../../props/books/Books';

export interface HouseOfFortuneProps {
  /** World position of the footprint centre (default: the proposed site in houseOfFortune.json). */
  position?: [number, number, number];
  /** three.js rotation.y in radians (default: the proposed facing, front towards the naula). */
  rotationY?: number;
  /** Roof and ceilings: 'auto' hides them while the camera is under the roof; 'on' always hides (cutaway); 'off' never. */
  cutaway?: 'auto' | 'on' | 'off';
  /** The building's own snow (roof, sills, ridge); off when the town-wide snow system takes over. */
  ownSnow?: boolean;
  /** The two real lights (veranda + the room the camera is in). false = intensity 0 (they stay mounted: the town's light count never changes). */
  lights?: boolean;
  /** Mithu's idle head tilt and blink. */
  animate?: boolean;
  /** Beyond this distance (camera outside) the interior is not drawn. */
  cullDistance?: number;
  /** Beyond this distance the far version (shell, roof, signs, lantern glows) replaces the close one; 8% hysteresis. */
  farDistance?: number;
}

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
const MITHU_SIGNS = new Set(['mithu', 'mithuTag', 'fortune']);
let atlasLoader: KTX2Loader | null = null;

/** Soft additive quads: floor and table pools (flat) or halos around flames (camera-facing), one draw call each. */
function Glows({ spots, texture, facing, colour, scale = 1 }: { spots: Glow[]; texture: THREE.Texture; facing: boolean; colour: string; scale?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Matrix4(), []), q = useMemo(() => new THREE.Quaternion(), []), pq = useMemo(() => new THREE.Quaternion(), []);
  const flat = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), flat, new THREE.Vector3(s.size, s.size, 1)));
      mesh.setColorAt(i, new THREE.Color(colour).multiplyScalar(s.strength * scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots, colour, m, flat, scale]);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!facing || !mesh?.parent || !mesh.visible) return;
    mesh.parent.getWorldQuaternion(pq);
    q.copy(pq).invert().multiply(camera.quaternion);
    spots.forEach((s, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.size, s.size, 1))));
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={!facing} renderOrder={facing ? 4 : 2}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
    </instancedMesh>
  );
}

/** A shared glTF prop (KTX2 + meshopt) at a config placement; transmission stripped by prepareLibraryProp. */
function PropModel({ file, x, y, z, ryDeg }: { file: string; x: number; y: number; z: number; ryDeg: number }) {
  const gl = useThree((s) => s.gl);
  const gltf = useLoader(GLTFLoader, `${BASE}assets/${file}`, (l) => {
    atlasLoader ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    (l as GLTFLoader).setKTX2Loader(atlasLoader).setMeshoptDecoder(MeshoptDecoder);
  });
  const scene = useMemo(() => {
    const sc = prepareLibraryProp(gltf).scene.clone(true);
    sc.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.roughness = Math.max(m.roughness, 0.35); m.envMapIntensity = 0.6; } });
    return sc;
  }, [gltf]);
  return <primitive object={scene} position={[x, y, z]} rotation={[0, (ryDeg * Math.PI) / 180, 0]} />;
}

/**
 * The House of Fortune — Kismat Ka Pitara. One component, placeable at any position and rotation (V04 places it through an
 * adapter). Brings no sky, terrain or weather: only the building, its lantern light and Mithu.
 */
export function HouseOfFortune({ position, rotationY = ROT_Y, cutaway = 'auto', ownSnow = true, lights = true, animate = true, cullDistance = 30, farDistance = 28 }: HouseOfFortuneProps) {
  const gl = useThree((s) => s.gl);
  const pos = position ?? [HOF.site.centre[0], HOF.site.pad, HOF.site.centre[1]];
  useMemo(() => initLibraryTextures(gl), [gl]);
  const built = useMemo(() => buildHouse(), []);
  const far = useMemo(() => buildFar(), []);
  const mats = useMemo(() => createVenueMaterials(), []);
  const matsIn = useMemo(() => createVenueMaterials(true), []);
  const panes = useMemo(() => paneMaterials(), []);
  const lattice = useMemo(() => {
    const t = latticeTexture();
    return new THREE.MeshStandardMaterial({ name: 'hof_pinjrakari', map: t, color: '#c49a78', roughness: 0.7, alphaTest: 0.5, side: THREE.DoubleSide });
  }, []);
  const glowTex = useMemo(() => glowTexture(), []);

  // signs: one atlas, baked offline to KTX2 (tools/fortune/bake_signs.mjs: 5.6 MB of GPU memory instead of a 22 MB canvas,
  // and the fonts are already in the pixels); if the file is missing, the same atlas is painted on a canvas at runtime
  const signMat = useMemo(() => new THREE.MeshStandardMaterial({ name: 'hof_signs', color: '#5a4030', roughness: 0.78, emissive: '#ffffff', emissiveIntensity: 0.06, polygonOffset: true, polygonOffsetFactor: -1 }), []);
  useEffect(() => {
    const use = (t: THREE.Texture) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; signMat.map = t; signMat.emissiveMap = t; signMat.color.set('#ffffff'); signMat.needsUpdate = true; };
    atlasLoader ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    atlasLoader.load(`${BASE}assets/${HOF.signAtlas}`, use, undefined, () => {
      const c = document.createElement('canvas'); c.width = c.height = 2048; drawSignAtlas(c);
      const t = new THREE.CanvasTexture(c); use(t);
      loadSignFonts().then(() => { drawSignAtlas(c); t.needsUpdate = true; });
    });
  }, [gl, signMat]);
  const fringeMat = useMemo(() => new THREE.MeshStandardMaterial({ name: 'hof_fringe', map: fringeTexture(), roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide }), []);
  const signGeo = useMemo(() => {
    const parts = built.signs.filter((s) => !MITHU_SIGNS.has(s.region)).map((s) => quad(s.w, s.h, s.x, s.y, s.z, s.rx ?? 0, s.ry, s.rz ?? 0, regionUV(s.region)));
    return mergeQuadList(parts);
  }, [built]);
  // Mithu's signs glow a little more (lamp-lit paint, not a light box): a second material on the same atlas
  const mithuSignGeo = useMemo(() => mergeQuadList(built.signs.filter((s) => MITHU_SIGNS.has(s.region)).map((s) => quad(s.w, s.h, s.x, s.y, s.z, s.rx ?? 0, s.ry, s.rz ?? 0, regionUV(s.region)))), [built]);
  const mithuSignMat = useMemo(() => { const m = signMat.clone(); m.emissiveIntensity = 0.32; m.emissive.set('#ffe6c4'); return m; }, [signMat]);
  useEffect(() => { const sync = () => { mithuSignMat.map = signMat.map; mithuSignMat.emissiveMap = signMat.map; mithuSignMat.color.copy(signMat.color); mithuSignMat.needsUpdate = true; }; const id = window.setInterval(() => { if (signMat.map) { sync(); window.clearInterval(id); } }, 200); return () => window.clearInterval(id); }, [signMat, mithuSignMat]);
  const farSignGeo = useMemo(() => mergeQuadList(built.signs.filter((s) => FAR_SIGNS.has(s.region)).map((s) => quad(s.w, s.h, s.x, s.y, s.z, s.rx ?? 0, s.ry, s.rz ?? 0, regionUV(s.region)))), [built]);

  // tarot cards: one KTX2 atlas (78 public-domain Rider-Waite-Smith cards + our card back), one merged mesh
  const cardMat = useMemo(() => new THREE.MeshStandardMaterial({ name: 'hof_tarot_cards', color: '#e6d7bd', roughness: 0.72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), []);
  useEffect(() => {
    atlasLoader ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    atlasLoader.load(`${BASE}assets/${HOF.tarotAtlas.file}`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      cardMat.map = t; cardMat.color.set('#ffffff'); cardMat.needsUpdate = true;
    }, undefined, () => { /* keeps the parchment colour if the atlas is missing */ });
  }, [gl, cardMat]);
  // the shared snow set (public/assets/textures/snow, CC0: colour + normal; fine grain and sparkle) on the roof snow
  useEffect(() => {
    const snow = mats.snow as THREE.MeshStandardMaterial;
    atlasLoader ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    // normal map only: the set's colour map has grey crevices that read as dirt at roof scale; the colour stays bluish white
    for (const [role, slot] of [['normal', 'normalMap']] as const) {
      atlasLoader.load(`${BASE}assets/textures/snow/snow_${role}_1k.ktx2`, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.5, 2.5); t.anisotropy = 4;
        t.colorSpace = THREE.NoColorSpace;
        (snow as unknown as Record<string, THREE.Texture>)[slot] = t;
        if (role === 'normal') snow.normalScale.set(0.5, 0.5);
        snow.needsUpdate = true;
      }, undefined, () => { /* plain bluish-white snow if the set is missing */ });
    }
  }, [gl, mats]);
  const cardGeo = useMemo(() => mergeQuadList(built.cards.map((c) => quad(c.w, c.h, c.x, c.y, c.z, c.rx, c.ry, c.rz, atlasUV(c.faceUp ? c.index : HOF.tarotAtlas.back)))), [built]);

  const root = useRef<THREE.Group>(null);
  const groups = useRef<Record<string, THREE.Object3D | null>>({});
  const roomLight = useRef<THREE.PointLight>(null);
  const verandaLight = useRef<THREE.PointLight>(null);
  const local = useMemo(() => new THREE.Vector3(), []);
  const isFar = useRef(false);
  const cutState = useRef({ roof: false, ceiling: false });
  // the moving room light: which room it serves and its fade (0..1); it fades out, moves, fades in (no jump)
  const roomFade = useRef({ at: 'tarot' as 'tarot' | 'astrology', level: 1 });

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (!root.current) return;
    root.current.worldToLocal(local.copy(camera.position));
    const inside = underRoof(local.x, local.z, 0.4) && local.y < HOF.heights.ridge + 0.5;
    const cut = (cutState.current = cutawayFor(local.x, local.y, local.z, cutState.current));
    if (groups.current.roof) groups.current.roof.visible = !(cutaway === 'on' || (cutaway === 'auto' && cut.roof));
    if (groups.current.ceiling) groups.current.ceiling.visible = !(cutaway === 'on' || (cutaway === 'auto' && cut.ceiling));
    const dist = Math.hypot(local.x, local.z);
    // close <-> far version, with hysteresis so it does not flicker at the boundary
    const wasFar = isFar.current;
    isFar.current = cutaway !== 'on' && !inside && (wasFar ? dist > farDistance * 0.92 : dist > farDistance);
    if (wasFar !== isFar.current) {
      if (groups.current.close) groups.current.close.visible = !isFar.current;
      if (groups.current.far) groups.current.far.visible = isFar.current;
    }
    const near = (inside || dist < cullDistance || cutaway === 'on') && !isFar.current;
    if (groups.current.interior) groups.current.interior.visible = near;
    // the second real light follows the camera into a room (the other room keeps its lantern glow and baked pools).
    // It cross-fades: dims to 0 in about 0.15 s, moves, comes back up, so the lighting never jumps between frames.
    if (roomLight.current) {
      const room = roomAt(local.x, local.z);
      const want = room === 'astrology_room' ? 'astrology' : room === 'tarot_room' ? 'tarot' : local.x > 0.6 ? 'astrology' : local.x < -0.6 ? 'tarot' : roomFade.current.at;
      const f = roomFade.current, step = Math.min(1, dt * 7);
      if (want !== f.at) { f.level = Math.max(0, f.level - step); if (f.level === 0) f.at = want; } else f.level = Math.min(1, f.level + step);
      roomLight.current.position.set(...HOF.lights.room[f.at]);
      roomLight.current.intensity = lights && near ? HOF.lights.room.intensity * f.level : 0;
    }
    if (verandaLight.current) verandaLight.current.intensity = lights ? HOF.lights.veranda.intensity : 0;
  });

  const partGroup = (group: string) => {
    const byMat = built.parts.get(group as never);
    if (!byMat) return null;
    return (
      <group key={group} name={group} ref={(g) => { groups.current[group] = g; }}>
        {[...byMat].filter(([mat]) => ownSnow || (mat !== 'snow' && mat !== 'ice')).map(([mat, geometry]) => (
          <mesh key={mat} name={`${group}:${mat}`} geometry={geometry} material={(group === 'interior' || group === 'ceiling' ? matsIn : mats)[mat]} />
        ))}
      </group>
    );
  };
  const L = HOF.lights;
  const mithu = HOF.anchors.mithu_station.mithu;

  return (
    <group ref={root} position={pos} rotation={[0, rotationY, 0]} name="house-of-fortune">
      <group name="close" ref={(g) => { groups.current.close = g; }}>
        {partGroup('shell')}
        {partGroup('roof')}
        {partGroup('veranda')}
        <mesh name="lattice" geometry={built.lattices.geometry} material={lattice} />
        <mesh name="signs" geometry={signGeo} material={signMat} />
        <mesh name="signs-mithu" geometry={mithuSignGeo} material={mithuSignMat} />
        <mesh name="cards" geometry={cardGeo} material={cardMat} />
        <mesh name="fringes" geometry={built.fringes} material={fringeMat} />
        <group position={[mithu.x, mithu.y, mithu.z]} rotation={[0, 0.5, 0]}><Mithu animate={animate} rim /></group>
      </group>
      <group name="far" visible={false} ref={(g) => { groups.current.far = g; }}>
        {[...far].flatMap(([group, byMat]) => [...byMat].filter(([mat]) => ownSnow || (mat !== 'snow' && mat !== 'ice')).map(([mat, geometry]) => <mesh key={`${group}:${mat}`} geometry={geometry} material={mats[mat]} />))}
        <mesh name="far-signs" geometry={farSignGeo} material={signMat} />
      </group>
      <mesh name="window-glow" geometry={built.panes.warm} material={panes.warm} />
      <Glows spots={built.pools.filter((p) => p.z > HOF.zones.veranda.box[2])} texture={glowTex} facing={false} colour="#ffe4c4" scale={0.6} />
      <Glows spots={built.flames.filter((p) => p.z > HOF.zones.veranda.box[2])} texture={glowTex} facing colour="#fff0dc" scale={0.7} />
      <group name="interior" ref={(g) => { groups.current.interior = g; }}>
        {partGroup('interior')}
        {partGroup('ceiling')}
        <Books books={built.books} name="hof-books" />
        <Suspense fallback={null}>{Object.entries(HOF.props).map(([id, p]) => <PropModel key={id} {...p} />)}</Suspense>
        <mesh name="snow-windows" geometry={built.panes.cool} material={panes.cool} />
        <Glows spots={built.pools.filter((p) => p.z <= HOF.zones.veranda.box[2])} texture={glowTex} facing={false} colour="#ffe4c4" scale={0.6} />
        <Glows spots={built.flames.filter((p) => p.z <= HOF.zones.veranda.box[2])} texture={glowTex} facing colour="#fff0dc" scale={0.7} />
      </group>
      {/* exactly two real point lights, always mounted, outside every group that is hidden or culled */}
      <pointLight ref={verandaLight} name="veranda-light" position={[L.veranda.x, L.veranda.y, L.veranda.z]} color={L.veranda.color} intensity={L.veranda.intensity} distance={L.veranda.distance} decay={2} />
      <pointLight ref={roomLight} name="room-light" position={L.room.tarot} color={L.room.color} intensity={L.room.intensity} distance={L.room.distance} decay={2} />
    </group>
  );
}

function mergeQuadList(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  if (!list.length) return out;
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const name of ['position', 'normal', 'uv'] as const) {
    const size = name === 'uv' ? 2 : 3;
    const arr = new Float32Array(parts.reduce((s, g) => s + g.getAttribute(name).count * size, 0));
    let o = 0;
    for (const g of parts) { const a = g.getAttribute(name).array as Float32Array; arr.set(a, o); o += a.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}
