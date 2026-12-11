import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { applySnow, applySurface, createSnowUniforms, createSurfaceMaterial, type Surface } from '../../../playground/materials/builders';
import { HOUSES } from '../../../playground/materials/houses';
import { getTextureSet } from '../../../playground/materials/textures';
import { ANCHORS, BELL } from '../../config/temple';
import { bellGeometry, buildTemple, pendantGeometry, type Part } from './build';
import { glowTexture, panelTexture, scrollTexture } from './carving';
import { sharedKtx2Loader } from '../../../materials/ktx2';

/** Preview switches: `animate` false stills the lamp flicker for repeatable screenshots. */
export const templeView = { animate: true };

/** Two local lights only (the town has a budget of eight): the doorway lantern glow and the lamp inside. */
const LIGHT = { porch: 5, lamp: 2.2 };

/**
 * Old deodar weathers to a grey-brown, not orange: this mutes the (orange) carved-wood texture towards grey after it
 * is sampled. `keep` is how much of the original colour stays (1 = unchanged).
 */
function weathered(m: THREE.MeshStandardMaterial, keep: number) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>\n  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, ${keep.toFixed(2)});`);
  };
  m.customProgramCacheKey = () => `temple-weathered-${keep}`;
  return m;
}

const BASE: Surface = {
  texture: null, color: '#ffffff', brightness: 1, saturation: 1, tileMetres: 2, angleDeg: 0, roughness: 1, polish: 0,
  depth: 1, age: 0, cracks: 0, knots: 0, scratches: 0, moss: 0, moisture: 0, fade: 0, roof: 0,
};

/**
 * Materials from the town's shared CC0 textures (docs/assets/LIBRARY.md): lime plaster whitewash, dark timber,
 * weathered deodar planks for the roofs, rustic stone for the platform. Roofs take the town's snow settings.
 */
function useMaterials(): Record<Part, THREE.Material> & { pendant: THREE.Material } {
  const { gl } = useThree();
  const mats = useMemo(() => {
    const snow = createSnowUniforms();
    applySnow(snow, HOUSES.find((h) => h.id === 'heritage-house')!.snow);
    const surf = (name: string, s: Partial<Surface>, seed: number) => {
      const m = createSurfaceMaterial(name, snow);
      applySurface(m, { ...BASE, ...s }, seed);
      m.vertexColors = true;
      return m;
    };
    const white = surf('temple_whitewash', { texture: 'plaster-lime', color: '#f6f3ec', brightness: 1.18, saturation: 0.55, tileMetres: 2.4, roughness: 0.96, depth: 0.55, age: 0.3, cracks: 0.18, moss: 0.04, moisture: 0.12, fade: 0.1 }, 41);
    const timber = surf('temple_timber', { texture: 'timber-dark', color: '#7e6c5e', brightness: 0.8, saturation: 0.6, tileMetres: 2.2, roughness: 0.9, depth: 0.9, age: 0.55, cracks: 0.3, knots: 0.4, scratches: 0.1, fade: 0.2 }, 42);
    const roof = surf('temple_roof_planks', { texture: 'timber-weathered', color: '#b4aba0', brightness: 0.9, saturation: 0.5, tileMetres: 1.6, angleDeg: 90, roughness: 0.95, depth: 1.0, age: 0.3, cracks: 0.3, knots: 0.3, moss: 0.04, moisture: 0.05, fade: 0.25, roof: 1 }, 43);
    const stone = surf('temple_stone', { texture: 'stone-rustic', color: '#cfc8bb', brightness: 1.0, tileMetres: 2.2, roughness: 0.95, depth: 0.8, age: 0.3, moss: 0.02, moisture: 0.05, fade: 0.15 }, 44);
    const paving = surf('temple_paving', { texture: 'rock-surface', color: '#c4bdb2', brightness: 0.98, tileMetres: 1.7, roughness: 0.92, depth: 0.6, age: 0.3, cracks: 0.12, moss: 0, moisture: 0.1, fade: 0.12 }, 45);
    for (const m of [white, timber, stone]) { m.roughnessMap = null; } // matte, like the café and the Letter House

    const carvedWood = getTextureSet('carved-wood');
    const wood = (bump: THREE.Texture, mapRepeat: number): THREE.MeshStandardMaterial => {
      const map = carvedWood.color.clone();
      map.repeat.set(mapRepeat, mapRepeat);
      map.needsUpdate = true;
      return weathered(new THREE.MeshStandardMaterial({ name: 'temple_carved', map, color: '#9c8a7a', bumpMap: bump, bumpScale: 2.2, aoMap: bump, aoMapIntensity: 0.7, roughness: 0.9, vertexColors: true }), 0.42);
    };
    const scroll = scrollTexture(), panel = panelTexture();
    const carved = wood(scroll, 1 / 1.2);
    const panelM = wood(panel, 1);
    // turned pendants: grain runs along each bead at its real size (the lathe's UVs are 0..1 around and along)
    const beadMap = carvedWood.color.clone();
    beadMap.repeat.set(0.2, 0.32);
    beadMap.needsUpdate = true;
    const pendant = weathered(new THREE.MeshStandardMaterial({ name: 'temple_pendant', map: beadMap, color: '#8c7a6a', roughness: 0.92 }), 0.38);
    const soffit = new THREE.MeshStandardMaterial({ name: 'temple_soffit', color: '#3a2c22', roughness: 1, side: THREE.DoubleSide, vertexColors: true });
    const metal = new THREE.MeshStandardMaterial({ name: 'temple_metal', color: '#5d6266', metalness: 0.55, roughness: 0.48, vertexColors: true, side: THREE.DoubleSide });
    const brass = new THREE.MeshStandardMaterial({ name: 'temple_brass', color: '#b98a45', metalness: 0.55, roughness: 0.42, emissive: '#3a2208', emissiveIntensity: 0.4, vertexColors: true, side: THREE.DoubleSide });
    const dark = new THREE.MeshStandardMaterial({ name: 'temple_inside', color: '#1a120c', roughness: 1, emissive: '#3b1e0a', emissiveIntensity: 0.35, vertexColors: true });
    return { white, timber, roof, soffit, stone, paving, carved, panel: panelM, metal, brass, dark, pendant };
  }, []);
  // reflections for the metal cone, finial and bell
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    for (const m of [mats.metal, mats.brass] as THREE.MeshStandardMaterial[]) { m.envMap = env; m.envMapIntensity = m === mats.brass ? 0.3 : 0.55; m.needsUpdate = true; }
    return () => { env.dispose(); pmrem.dispose(); };
  }, [gl, mats]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

function Pendants({ matrices, tints, material }: { matrices: THREE.Matrix4[]; tints: number[]; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => pendantGeometry(), []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const c = new THREE.Color();
    matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setRGB(tints[i] * 1.02, tints[i], tints[i] * 0.97)); });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, tints]);
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={false} />;
}

/**
 * A brass temple bell on a short chain under the tie beam, with a red cloth tied to the clapper rope. The group is
 * named so the shared interaction phase can swing it from its hanging point.
 */
function Bell({ at, material }: { at: THREE.Vector3; material: THREE.Material }) {
  const bell = useMemo(() => bellGeometry(), []);
  const rim = BELL.rimY - BELL.hangY, rope = BELL.rimY - BELL.ropeEndY - 0.07;
  return (
    <group position={at} name="temple-bell">
      <mesh position={[0, -BELL.chain / 2, 0]}><cylinderGeometry args={[0.012, 0.012, BELL.chain, 6]} /><meshStandardMaterial color="#4a3f33" metalness={0.6} roughness={0.5} /></mesh>
      <mesh geometry={bell} material={material} position={[0, rim, 0]} />
      <mesh position={[0, rim + 0.08 - (rope + 0.08) / 2, 0]}><cylinderGeometry args={[0.008, 0.008, rope + 0.08, 5]} /><meshStandardMaterial color="#d9ccb0" roughness={1} /></mesh>
      <mesh position={[0.02, BELL.ropeEndY - BELL.hangY + 0.07, 0.01]} rotation={[0, 0, 0.2]}><boxGeometry args={[0.06, 0.14, 0.01]} /><meshStandardMaterial color="#8e2a1e" roughness={1} /></mesh>
    </group>
  );
}

/** Brass lanterns (shared CC0 model) hanging from the front corner posts, with a soft glow (no extra light). */
function Lanterns({ spots, glow }: { spots: THREE.Vector3[]; glow: THREE.Texture }) {
  const gl = useThree((s) => s.gl);
  const gltf = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}assets/models/props/lantern-brass.glb`, (l) => { (l as GLTFLoader).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl)); });
  // scaled to 0.4 m tall, hung by its top
  const { model, height, scale } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const s = 0.4 / Math.max(1e-3, box.max.y - box.min.y);
    return { model: gltf.scene, height: box.max.y * s, scale: s };
  }, [gltf]);
  return (
    <>
      {spots.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, -0.15, 0]}><cylinderGeometry args={[0.01, 0.01, 0.3, 5]} /><meshStandardMaterial color="#3e352c" metalness={0.6} roughness={0.5} /></mesh>
          <primitive object={i === 0 ? model : model.clone()} scale={scale} position={[0, -0.3 - height, 0]} />
          <sprite position={[0, -0.3 - height * 0.45, 0]} scale={[0.9, 0.9, 1]}>
            <spriteMaterial map={glow} color="#ffb86a" transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </>
  );
}

/**
 * The pagoda temple (Kullu style, inspired by the Hadimba Devi temple, Manali): a stone platform with steps and a
 * ramp, a Kath-Kuni shrine with a carved doorway, a veranda of timber posts, three plank roofs and a metal cone.
 * Local frame as in src/world/config/temple.ts: centre of the shrine, ground at y = 0, the door facing +z.
 */
export function Temple({ position = [0, 0, 0], rotationY = 0 }: { position?: [number, number, number]; rotationY?: number }) {
  const model = useMemo(() => buildTemple(), []);
  const mats = useMaterials();
  const glow = useMemo(() => glowTexture(), []);
  const lampLight = useRef<THREE.PointLight>(null);
  const flame = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    if (!templeView.animate) return;
    const t = clock.elapsedTime;
    const f = 1 + 0.12 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 23.7 + 1.3);
    if (lampLight.current) lampLight.current.intensity = LIGHT.lamp * f;
    if (flame.current) flame.current.scale.setScalar(0.32 * f);
  });
  useEffect(() => () => { Object.values(model.parts).forEach((g) => g!.dispose()); glow.dispose(); }, [model, glow]);
  return (
    <group position={position} rotation={[0, rotationY, 0]} name="temple">
      {(Object.keys(model.parts) as Part[]).map((p) => <mesh key={p} name={`temple-${p}`} geometry={model.parts[p]} material={mats[p]} />)}
      <Pendants matrices={model.pendants} tints={model.pendantTints} material={mats.pendant} />
      <Bell at={model.bell} material={mats.brass} />
      <Suspense fallback={null}><Lanterns spots={model.lanterns} glow={glow} /></Suspense>
      {/* the lamp inside, its flame, and the warm light that spills out of the door */}
      <sprite ref={flame} position={[model.lamp.x, model.lamp.y + 0.06, model.lamp.z]} scale={[0.32, 0.32, 1]}>
        <spriteMaterial map={glow} color="#ffc070" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight ref={lampLight} position={[model.lamp.x, model.lamp.y + 0.25, model.lamp.z + 0.3]} color="#ffae5c" intensity={LIGHT.lamp} distance={7} decay={1.6} />
      <pointLight position={[0, model.lanterns[0].y - 0.4, model.lanterns[0].z + 0.6]} color="#ffc48e" intensity={LIGHT.porch} distance={9} decay={1.8} />
      {/* interaction anchors (src/world/config/temple.ts ANCHORS): empty markers for the shared interaction phase */}
      {ANCHORS.map((a) => <object3D key={a.id} name={`anchor-${a.id}`} position={a.at} userData={{ anchor: a }} />)}
    </group>
  );
}
