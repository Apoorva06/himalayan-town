import { Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHOP_DEFAULTS, getShop, resolveState, type ShopState } from '../../config/shops';
import { initLibraryTextures } from '../../../materials';
import { prepareLibraryProp } from '../../town/prepareLibraryProp';
import { bladeBoard, buildShop, type Glow } from './build';
import { GLB_PROPS, type Inst } from './goods';
import { goodsBatchFor, instMatrix, releaseGoodsBatch } from './goodsBatch';
import { shopMaterials } from './materials';
import { latticeTexture } from '../houseOfFortune/signs';
import { stoneVariantMaterial, type StoneVariant } from './stoneTest';
import { sharedKtx2Loader } from '../../../materials/ktx2';

export interface ShopProps {
  /** Shop id from shops.json. */
  id: string;
  /** World position of the footprint centre, y = street level at the front. */
  position: [number, number, number];
  /** three.js rotation.y in radians; the shop's front (+z local) faces the street. */
  rotationY?: number;
  /** open | opening_soon | link_out; omitted = the state in shops.json. */
  state?: ShopState;
  /** The shop's own snow (roofs, sills, shutters, canopy); false when the town-wide snow takes over. */
  ownSnow?: boolean;
  /** Beyond this distance (m) the far version (shell, signs, window glow) replaces the close one; 8% hysteresis. */
  farDistance?: number;
  /** Blade sign sway. */
  animate?: boolean;
  /** Stone study only (?venue=shops&stonetest=1): draw the stone with one of the candidate materials. */
  stoneVariant?: StoneVariant;
}

const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
let glowTex: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,232,200,1)'); grad.addColorStop(0.3, 'rgba(255,214,166,0.45)'); grad.addColorStop(0.65, 'rgba(255,200,150,0.1)'); grad.addColorStop(1, 'rgba(255,196,140,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
const glowMat = new Map<string, THREE.MeshBasicMaterial>();
function glowMaterial(flat: boolean): THREE.MeshBasicMaterial {
  const key = flat ? 'flat' : 'halo';
  let m = glowMat.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial({ name: `shops_glow_${key}`, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }); glowMat.set(key, m); }
  return m;
}
const unitPlane = new THREE.PlaneGeometry(1, 1);

/** Additive light sprites: flat pools on the ground and counter, camera-facing halos around the lamps (one draw call each). */
function Glows({ spots, colour, facing }: { spots: Glow[]; colour: string; facing: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Matrix4(), []), q = useMemo(() => new THREE.Quaternion(), []), pq = useMemo(() => new THREE.Quaternion(), []);
  const flat = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), flat, new THREE.Vector3(s.size, s.size, 1)));
      mesh.setColorAt(i, new THREE.Color(colour).multiplyScalar(s.strength));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots, colour, m, flat]);
  const wp = useMemo(() => new THREE.Vector3(), []), cc = useMemo(() => new THREE.Color(), []);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!facing || !mesh?.parent || !mesh.visible) return;
    mesh.parent.getWorldQuaternion(pq);
    q.copy(pq).invert().multiply(camera.quaternion);
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.size, s.size, 1)));
      // a halo right in front of the camera would blow out: fade it in from 0.8 m to 2.5 m
      const d = mesh.parent!.localToWorld(wp.set(s.x, s.y, s.z)).distanceTo(camera.position), k = Math.min(1, Math.max(0, (d - 0.8) / 1.7));
      mesh.setColorAt(i, cc.set(colour).multiplyScalar(s.strength * k * k));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[unitPlane, glowMaterial(!facing), spots.length]} frustumCulled={!facing} renderOrder={facing ? 4 : 2} />;
}

let latticeMat: THREE.MeshStandardMaterial | null = null;
function latticeMaterial(): THREE.MeshStandardMaterial {
  latticeMat ??= new THREE.MeshStandardMaterial({ name: 'shops_pinjrakari', map: latticeTexture(), color: '#d8b89a', roughness: 0.7, alphaTest: 0.5, side: THREE.DoubleSide });
  return latticeMat;
}

/** Samovar steam: a few soft sprites rising, swelling and fading (additive; positions updated per frame, no React state). */
function Steam({ at }: { at: [number, number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const N = 7, m = useMemo(() => new THREE.Matrix4(), []), q = useMemo(() => new THREE.Quaternion(), []), pq = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []), sc = useMemo(() => new THREE.Vector3(), []), c = useMemo(() => new THREE.Color(), []);
  useFrame(({ camera, clock }) => {
    const mesh = ref.current;
    if (!mesh?.parent) return;
    mesh.parent.getWorldQuaternion(pq);
    q.copy(pq).invert().multiply(camera.quaternion);
    for (let i = 0; i < N; i++) {
      const t = (clock.elapsedTime * 0.22 + i / N) % 1;
      v.set(at[0] + Math.sin(t * 5 + i) * 0.035 * t, at[1] + t * 0.55, at[2] + Math.cos(t * 4 + i) * 0.02);
      mesh.setMatrixAt(i, m.compose(v, q, sc.setScalar(0.08 + t * 0.32)));
      mesh.setColorAt(i, c.setScalar(0.16 * Math.sin(Math.PI * t) * (1 - t * 0.4)));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[unitPlane, steamMaterial(), N]} frustumCulled={false} renderOrder={5} />;
}
let steamMat: THREE.MeshBasicMaterial | null = null;
function steamMaterial(): THREE.MeshBasicMaterial {
  steamMat ??= new THREE.MeshBasicMaterial({ name: 'shops_steam', map: glowTexture(), color: '#e8eef2', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  return steamMat;
}

/** Library GLB props among the goods (the pop-up's baskets, the art shop's carved plate): loaded once, cloned. */
function GlbProps({ list }: { list: Inst[] }) {
  const urls = useMemo(() => [...new Set(list.map((i) => GLB_PROPS[i.kind]))].map((p) => `${BASE}assets/${p}`), [list]);
  const gl = useThree((s) => s.gl);
  const gltfs = useLoader(GLTFLoader, urls, (l) => { (l as GLTFLoader).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl)); });
  const objects = useMemo(() => list.map((i) => {
    const g = gltfs[urls.indexOf(`${BASE}assets/${GLB_PROPS[i.kind]}`)];
    prepareLibraryProp(g);
    const o = g.scene.clone(true);
    o.matrixAutoUpdate = false;
    instMatrix(i, o.matrix);
    return o;
  }), [gltfs, list, urls]);
  return <>{objects.map((o, i) => <primitive key={i} object={o} />)}</>;
}

/**
 * One of the six entrance shops (shared Kath-Kuni shopfront kit, data in shops.json). No real lights: emissive lamps,
 * baked warm pools and glow sprites; the town's light pool may take over its one declared source (shopLightSource()).
 */
export function Shop({ id, position, rotationY = 0, state: stateProp, ownSnow = true, farDistance = SHOP_DEFAULTS.farDistance, animate = true, stoneVariant }: ShopProps) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useMemo(() => initLibraryTextures(gl), [gl]);
  const state = resolveState(id, stateProp);
  const built = useMemo(() => buildShop(id, state, stoneVariant === 'A' ? { courseUV: false, neutralStone: false } : {}), [id, state, stoneVariant]);
  const blade = useMemo(() => bladeBoard(id), [id]);
  const mats = useMemo(() => shopMaterials(gl), [gl]);
  const stoneMat = mats.outside[`stone-${getShop(id).style.stone}`];
  const glbs = useMemo(() => built.goods.filter((i) => i.kind.startsWith('glb:')), [built]);
  // Kashmiri pinjrakari lattice over the upper windows (the House of Fortune's own-work lattice texture, alpha-tested)
  const pinjra = useMemo(() => {
    if (!built.lattice.length) return null;
    return mergeGeometries(built.lattice.map((l) => { const g = new THREE.PlaneGeometry(l.w, l.h); const uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * l.w) / 0.24, (uv.getY(i) * l.h) / 0.24); return g.translate(l.x, l.y, l.z); }), false);
  }, [built]);
  // the Everlasting Garden's lace curtain: alpha-tested crochet lace, UVs at 22 cm per repeat
  const lace = useMemo(() => {
    if (!built.garden) return null;
    const list = built.garden.lace.map((l) => {
      const g = new THREE.PlaneGeometry(l.w, l.h);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * l.w) / 0.22, (uv.getY(i) * l.h) / 0.22);
      return g.rotateY(l.ry).translate(l.x, l.y, l.z);
    });
    return mergeGeometries(list, false);
  }, [built]);
  const root = useRef<THREE.Group>(null), close = useRef<THREE.Group>(null), far = useRef<THREE.Group>(null), sway = useRef<THREE.Group>(null);
  const uid = useId(), key = `${id}:${uid}`;
  const [px, py, pz] = position;
  const isFar = useRef(false), isMid = useRef(false);
  const local = useMemo(() => new THREE.Vector3(), []);
  const seedPhase = useMemo(() => getShop(id).style.seed * 0.37, [id]);

  // goods: batched across shops in world space (re-registered when the placement or the state changes)
  useLayoutEffect(() => {
    const batch = goodsBatchFor(scene, mats.goods);
    batch.users++;
    return () => { batch.remove(key); releaseGoodsBatch(scene); };
  }, [scene, mats, key]);
  useLayoutEffect(() => {
    const r = root.current!;
    r.updateWorldMatrix(true, false);
    const batch = goodsBatchFor(scene, mats.goods);
    batch.set(key, built.goods, r.matrixWorld, getShop(id).palette.glow);
    batch.setVisible(key, !isFar.current);
  }, [scene, mats, key, built, id, px, py, pz, rotationY]);

  useFrame(({ camera, clock }) => {
    const r = root.current;
    if (!r) return;
    r.worldToLocal(local.copy(camera.position));
    const dist = Math.hypot(local.x, local.z);
    const was = isFar.current;
    isFar.current = was ? dist > farDistance * 0.92 : dist > farDistance;
    if (was !== isFar.current) {
      if (close.current) close.current.visible = !isFar.current;
      if (far.current) far.current.visible = isFar.current;
      goodsBatchFor(scene, mats.goods).setVisible(key, !isFar.current);
    }
    const midNow = dist > 14;
    if (midNow !== isMid.current && Math.abs(dist - 14) > 0.6) { isMid.current = midNow; goodsBatchFor(scene, mats.goods).setDetail(key, midNow); }
    goodsBatchFor(scene, mats.goods).flush();
    if (animate && sway.current && !isFar.current) sway.current.rotation.z = Math.sin(clock.elapsedTime * 0.9 + seedPhase) * 0.035 + Math.sin(clock.elapsedTime * 2.3 + seedPhase) * 0.008;
  });

  const meshes = (group: 'shell' | 'interior' | 'snow' | 'far' | 'farSnow', set: Record<string, THREE.Material>) =>
    [...(built.parts.get(group) ?? new Map<string, THREE.BufferGeometry>())].map(([mat, geometry]) => (
      <mesh key={`${group}:${mat}`} geometry={geometry} material={mat === 'stone' && group !== 'interior' ? (stoneVariant ? stoneVariantMaterial(stoneVariant) : stoneMat) : set[mat] ?? mats.outside[mat]} />
    ));

  useEffect(() => () => { for (const byMat of built.parts.values()) for (const g of byMat.values()) g.dispose(); }, [built]);

  return (
    <group ref={root} position={position} rotation={[0, rotationY, 0]} name={`shop:${id}`} userData={{ shop: id, state, chimney: built.chimney }}>
      <group ref={close} name="close">
        {meshes('shell', mats.outside)}
        {meshes('interior', mats.inside)}
        {ownSnow && meshes('snow', mats.outside)}
        <group ref={sway} position={[built.blade.x, built.blade.y, built.blade.z]} name="blade">
          <mesh geometry={blade.board} material={mats.outside.carved} />
          <mesh geometry={blade.faces} material={mats.outside.atlas} />
        </group>
        <Glows spots={built.halos} colour={built.haloColour} facing />
        <Glows spots={built.pools} colour={built.poolColour} facing={false} />
        {built.steam && <Steam at={built.steam} />}
        {lace && <mesh geometry={lace} material={mats.inside.lace} />}
        {pinjra && <mesh geometry={pinjra} material={latticeMaterial()} />}
        {glbs.length > 0 && <Suspense fallback={null}><GlbProps list={glbs} /></Suspense>}
      </group>
      <group ref={far} name="far" visible={false}>
        {meshes('far', mats.outside)}
        {ownSnow && meshes('farSnow', mats.outside)}
        <Glows spots={built.halos.slice(1)} colour={built.haloColour} facing />
      </group>
    </group>
  );
}
