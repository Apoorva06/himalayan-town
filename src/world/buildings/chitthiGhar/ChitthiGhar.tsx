import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createMaterials, edgeShadowTexture, glowTexture, rugTexture, smokeTexture, weaveTexture } from '../mountainTable/materials';
import { FabricProps } from '../../materials/FabricProps';
import { curtainLinenMaterial, kulluShawlMaterial } from '../../materials/textiles';
import { heritageInteriorMaterials, INSIDE_WARMTH, linenMaterial, windowGlass, woolMaterial } from '../../materials/heritageInterior';
import { fitScale } from '../mountainTable/placements';
import { CG, FLOOR, HX, HZ, IX, IZ, ROT_Y, STREET_MOUTH, T, WH } from '../../config/chitthiGhar';
import { buildChitthiGhar, type Model, type Plane, type Spot } from './build';
import { buildStreetMouth } from './streetMouth';
import { mergePlanes, packAtlas, type AtlasPlane } from './atlas';
import { chitthiView } from './view';
import { sharedKtx2Loader } from '../../../materials/ktx2';
import {
  boardBackTexture, clockTexture, envelopeTexture, invitationTexture, labelTexture, letterTexture, loadFonts, mainSignTexture, noteTexture, plaqueTexture,
  himalayanRugTexture, photoTexture, poemTexture, postboxTexture, postcardTexture, shawlTexture, signpostTexture, tagTexture, taglineTexture,
  wallEnvelopeTexture, wallNoteTexture, type POSTCARD_SCENES,
} from './textures';

const WALLS = ['wallN', 'wallS', 'wallW', 'wallE'] as const;
/** Kit groups that are inside the house: hidden together when the camera is far away and outside. */
const INTERIOR = new Set(['static', 'writer', 'ceil', 'fire', 'cat-cushion', 'cat-body', 'cat-head', 'cat-ear-l', 'cat-ear-r', 'cat-tail']); // the cat's parts: own groups so it can breathe
const HIDE_CUTAWAY = ['roof', 'ceil'];
/** Local lights only (the town's sun, sky and weather are global). Four of the town's eight. */
const LIGHT = { fire: 6, desk: 1.5, fill: 2.6, window: 1.9 };

function Decals({ spots, texture, additive, colour, opacity }: { spots: Spot[]; texture: THREE.Texture; additive: boolean; colour: string; opacity: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.size, s.size, 1)));
      mesh.setColorAt(i, new THREE.Color(colour).multiplyScalar(additive ? s.strength / opacity : 1));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots, colour, additive, opacity]);
  if (!spots.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} renderOrder={additive ? 2 : 1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} polygonOffset polygonOffsetFactor={-2} />
    </instancedMesh>
  );
}

/** All glows as one instanced mesh of camera-facing quads (one draw call instead of one sprite each). */
function Glows({ spots, texture, scale }: { spots: Spot[]; texture: THREE.Texture; scale: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const q = useMemo(() => new THREE.Quaternion(), []), pq = useMemo(() => new THREE.Quaternion(), []), m = useMemo(() => new THREE.Matrix4(), []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    spots.forEach((s, i) => mesh.setColorAt(i, new THREE.Color(1, 0.86, 0.66).multiplyScalar(s.strength * scale)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [spots, scale]);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!mesh?.parent) return;
    mesh.parent.getWorldQuaternion(pq);
    q.copy(pq).invert().multiply(camera.quaternion);
    spots.forEach((s, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.size, s.size, 1))));
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} frustumCulled={false} renderOrder={3}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  );
}

/** Poly Haven models (public/assets/models/props), one instanced mesh per model material. */
function Models({ list, env, name }: { list: Model[]; env: THREE.Texture | null; name: string }) {
  const ids = useMemo(() => [...new Set(list.map((p) => p.model))], [list]);
  const gl = useThree((s) => s.gl);
  const gltfs = useLoader(GLTFLoader, ids.map((id) => `${import.meta.env.BASE_URL}assets/models/props/${id}.glb`), (l) => { (l as GLTFLoader).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl)); });
  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    ids.forEach((id, k) => {
      const scene = gltfs[k].scene;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const mine = list.filter((p) => p.model === id), lit = mine.some((p) => p.lit);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const material = (mesh.material as THREE.MeshStandardMaterial).clone();
        // Glass with transmission (refraction) makes three.js render every solid object a second time each frame, for
        // the whole scene (it doubled this building's triangles). Plain transparent glass looks the same at this size.
        const phys = material as THREE.MeshPhysicalMaterial;
        if (phys.isMeshPhysicalMaterial && phys.transmission > 0) {
          phys.transmission = 0; phys.transparent = true; phys.opacity = Math.min(phys.opacity, 0.35); phys.depthWrite = false;
        }
        if (material.isMeshStandardMaterial) {
          material.envMap = env; material.envMapIntensity = 0.35; material.roughness = Math.max(material.roughness, 0.55);
          const glassy = /glass|flame|candle|bulb|light/i.test(material.name) || material.transparent;
          if (lit && glassy) { material.emissive.set('#ffbf6e'); material.emissiveIntensity = 0.9; }
          else if (!material.emissiveMap) { material.emissive.set(INSIDE_WARMTH.colour); material.emissiveIntensity = 0.2; }
        }
        const inst = new THREE.InstancedMesh(mesh.geometry, material, mine.length);
        inst.name = `${id}:${material.name}`;
        mine.forEach((p, i) => {
          const s = fitScale(size, p.fit), lift = p.anchor === 'centre' ? -centre.y : -box.min.y;
          inst.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry), new THREE.Vector3(1, 1, 1))
            .multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z)).multiply(new THREE.Matrix4().makeTranslation(-centre.x, lift, -centre.z)).multiply(mesh.matrixWorld));
          if (mine.some((q) => q.tint)) inst.setColorAt(i, new THREE.Color(p.tint ?? '#ffffff'));
        });
        inst.computeBoundingSphere();
        out.push(inst);
      });
    });
    return out;
  }, [gltfs, ids, list, env]);
  return <group name={name}>{meshes.map((m) => <primitive key={m.name + m.uuid} object={m} />)}</group>;
}

const insideHouse = (x: number, z: number) => Math.abs(x) < HX - 0.05 && Math.abs(z) < HZ - 0.05;

/** Canvas for one texture key (the atlas copies it; the canvas itself is then dropped). */
function canvasFor(key: string): HTMLCanvasElement {
  const [kind, arg = ''] = key.split(':');
  const t = (() => {
    switch (kind) {
      case 'main': return mainSignTexture();
      case 'tagline': return taglineTexture();
      case 'tagline-back': return boardBackTexture();
      case 'invite': return invitationTexture();
      case 'postbox': return postboxTexture();
      case 'signpost': return signpostTexture();
      case 'plaque': return plaqueTexture();
      case 'label': return labelTexture();
      case 'tag': return tagTexture(+arg);
      case 'note': return noteTexture(+arg);
      case 'clock': return clockTexture();
      case 'postcard': return postcardTexture(arg as typeof POSTCARD_SCENES[number]);
      case 'env': return envelopeTexture(+arg);
      case 'letter': return letterTexture(+arg);
      case 'letterhalf': return letterTexture(+arg, true);
      case 'poem': return poemTexture(+arg);
      case 'rug': return arg === 'pattu' || arg === 'tibetan' || arg === 'gudma' ? himalayanRugTexture(arg) : rugTexture(arg as Parameters<typeof rugTexture>[0]);
      case 'wenv': return wallEnvelopeTexture(+arg);
      case 'wnote': return wallNoteTexture(+arg);
      case 'photo': return photoTexture(+arg);
      default: throw new Error(`unknown texture ${key}`);
    }
  })();
  return t.image as HTMLCanvasElement;
}

function atlasMaterial(tex: THREE.Texture, glow: number, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: glow, roughness: rough, alphaTest: 0.5,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
}

export interface ChitthiGharProps {
  /** Height of the floor pad (the layout-D height model by default). */
  y?: number;
  /** Draw the signpost and pillar postbox where the artisan street meets the square. */
  streetMouth?: boolean;
  streetY?: number;
  /** The building's own snow (roof, sills, ground blanket); off when the town-wide snow system takes over. */
  ownSnow?: boolean;
  /** The building's own flames; off when the shared animated fire is placed at `fireAnchor`. */
  ownFire?: boolean;
  /** Interior lights (fire, desk lamp, fill, window); the town's sun and sky are separate. */
  interiorLights?: boolean;
  /** Beyond this distance (outside the house) the interior is not drawn at all. */
  cullDistance?: number;
  /** Show the placeholder writer. Off by default: the seat waits for the shared town character (see `writerSeat`). */
  writer?: boolean;
}

/**
 * The Letter House — Chitthi Ghar. Placed on its layout-D site (front toward the Christmas tree). Brings no sky,
 * terrain, mountains or weather of its own: only the building, its local lights and the signpost.
 */
export function ChitthiGhar({ y = CG.site.pad, streetMouth = true, streetY = y, ownSnow = true, ownFire = true, interiorLights = true, cullDistance = 24, writer = false }: ChitthiGharProps) {
  const gl = useThree((s) => s.gl);
  const [fonts, setFonts] = useState(false);
  useEffect(() => { loadFonts().then(() => setFonts(true)); }, []);
  const env = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const t = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return t;
  }, [gl]);
  const built = useMemo(() => buildChitthiGhar(), []);
  const street = useMemo(() => buildStreetMouth(), []);
  const mats = useMemo(() => {
    const m: Record<string, THREE.Material> = { ...createMaterials(env), ...heritageInteriorMaterials() };
    // less orange everywhere: the shared interior materials carry a warm self-light; keep it, but quieter and neutral
    for (const mat of Object.values(m)) {
      const s = mat as THREE.MeshStandardMaterial;
      if (s.isMeshStandardMaterial && s.emissive?.getHexString() === '201409') { s.emissive.set(INSIDE_WARMTH.colour); s.emissiveIntensity = INSIDE_WARMTH.intensity; }
    }
    const glow = (m.glow as THREE.MeshStandardMaterial).clone(); glow.emissiveIntensity = 1.0; m.glow = glow;
    const fire = (m.fire as THREE.MeshStandardMaterial).clone(); fire.emissiveIntensity = 1.05; fire.emissive.set('#ff6a1a'); m.fire = fire;
    m.glass = windowGlass(m.glass as THREE.MeshStandardMaterial, env);
    m.shawl = new THREE.MeshStandardMaterial({ name: 'shawl', vertexColors: true, map: shawlTexture(), roughness: 0.97, emissive: INSIDE_WARMTH.colour, emissiveIntensity: 0.2 });
    m.linen = linenMaterial(weaveTexture());
    m.wool = woolMaterial();
    m.skin = new THREE.MeshStandardMaterial({ name: 'skin', vertexColors: true, roughness: 0.6, emissive: '#2a140a', emissiveIntensity: 0.3 });
    return m;
  }, [env]);

  // shared cloth-simulated fabric models: their parts take these materials by name (rings and cord have no baked shading)
  const fabricMats = useMemo<Record<string, THREE.Material>>(() => ({
    linen: curtainLinenMaterial(),
    brass: new THREE.MeshStandardMaterial({ name: 'ring-brass', color: '#b08a3e', metalness: 0.85, roughness: 0.38, envMap: env, envMapIntensity: 0.6 }),
    cord: new THREE.MeshStandardMaterial({ name: 'cord', color: '#7e3f34', roughness: 0.9, emissive: INSIDE_WARMTH.colour, emissiveIntensity: 0.14 }),
    'shawl-oatmeal': kulluShawlMaterial('oatmeal'), 'shawl-charcoal': kulluShawlMaterial('charcoal'),
    'shawl-madder': kulluShawlMaterial('madder'), 'shawl-sage': kulluShawlMaterial('sage'),
  }), [env]);

  // planes: signs outside, paper inside, rugs; each set packed into one atlas and merged into one mesh
  const papers = useMemo(() => {
    if (!fonts) return null;
    const asPlane = (p: Plane): AtlasPlane => p;
    const outside = built.planes.filter((p) => !insideHouse(p.x, p.z)).map(asPlane);
    const inside = built.planes.filter((p) => insideHouse(p.x, p.z)).map(asPlane);
    const rugs: AtlasPlane[] = built.rugs.map((r, i) => ({ tex: `rug:${r.style}`, x: r.x, y: FLOOR + 0.004 + i * 0.0008, z: r.z, w: r.w, h: r.d, rot: [-Math.PI / 2, 0, r.ry] }));
    const pack = (planes: AtlasPlane[], size: number) => {
      const images = new Map<string, HTMLCanvasElement>();
      for (const p of planes) if (!images.has(p.tex)) images.set(p.tex, canvasFor(p.tex));
      return packAtlas(images, size);
    };
    const signAtlas = pack([...outside, ...street.planes], 2048), paperAtlas = pack(inside, 2048), rugAtlas = pack(rugs, 2048), wallAtlas = pack(built.wallPlanes, 2048);
    return {
      signs: { geometry: mergePlanes(outside, signAtlas), street: mergePlanes(street.planes, signAtlas), material: atlasMaterial(signAtlas.texture, 0.12) },
      paper: { geometry: mergePlanes(inside, paperAtlas), material: atlasMaterial(paperAtlas.texture, 0.06) },
      rugs: { geometry: mergePlanes(rugs, rugAtlas), material: atlasMaterial(rugAtlas.texture, 0.05, 1) },
      wall: { geometry: mergePlanes(built.wallPlanes, wallAtlas), material: atlasMaterial(wallAtlas.texture, 0.06) },
    };
  }, [fonts, built, street]);

  const tex = useMemo(() => ({ glow: glowTexture(), dark: glowTexture('0,0,0'), cool: glowTexture('150,175,235'), edge: edgeShadowTexture(), smoke: smokeTexture() }), []);
  const split = useMemo(() => ({
    shadowsIn: built.shadows.filter((s) => insideHouse(s.x, s.z)), shadowsOut: built.shadows.filter((s) => !insideHouse(s.x, s.z)),
    spillsIn: built.spills.filter((s) => insideHouse(s.x, s.z)), spillsOut: built.spills.filter((s) => !insideHouse(s.x, s.z)),
    modelsIn: built.models.filter((m) => insideHouse(m.x, m.z)), modelsOut: built.models.filter((m) => !insideHouse(m.x, m.z)),
  }), [built]);
  // soft shadow along the foot of the inside walls, as one mesh
  const edges = useMemo(() => {
    const parts = ([[0, -IZ / 2 + 0.2, IX, 0], [0, IZ / 2 - 0.2, IX, Math.PI], [-IX / 2 + 0.2, 0, IZ, -Math.PI / 2], [IX / 2 - 0.2, 0, IZ, Math.PI / 2]] as const)
      .map(([x, z, len, ry]) => new THREE.PlaneGeometry(len, 0.4).rotateX(-Math.PI / 2).rotateY(ry).translate(x, FLOOR + 0.007, z));
    return mergeGeometries(parts, false);
  }, []);

  const root = useRef<THREE.Group>(null);
  const interior = useRef<THREE.Group>(null);
  const lights = useRef<THREE.Group>(null);
  const refs = useRef<Record<string, THREE.Object3D | null>>({});
  const fire = useRef<THREE.PointLight>(null);
  const smoke = useRef<THREE.Group>(null);
  const t = useRef(0);
  const local = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const cut = chitthiView.cutaway;
    for (const g of HIDE_CUTAWAY) if (refs.current[g]) refs.current[g]!.visible = !cut;
    if (root.current) root.current.worldToLocal(local.copy(camera.position));
    // visibility culling: nobody outside and far away can see into the room
    const near = insideHouse(local.x, local.z) || Math.hypot(local.x, local.z) < cullDistance || cut;
    if (interior.current) interior.current.visible = near;
    if (lights.current) lights.current.visible = near && interiorLights;
    const behind: Record<string, boolean> = { wallW: local.x < -HX + T, wallE: local.x > HX - T, wallN: local.z < -HZ + T, wallS: local.z > HZ - T };
    for (const w of WALLS) {
      const g = refs.current[w];
      if (!g) continue;
      const target = cut && behind[w] ? 0.3 : 1;
      g.scale.y += (target - g.scale.y) * Math.min(1, dt * 8);
    }
    if (!chitthiView.animate) return;
    t.current += dt;
    if (fire.current) fire.current.intensity = LIGHT.fire * (0.88 + 0.08 * Math.sin(t.current * 9) + 0.05 * Math.sin(t.current * 23 + 1));
    smoke.current?.children.forEach((s, i) => {
      const life = (t.current * 0.12 + i / 6) % 1;
      s.position.set(Math.sin(life * 3 + i) * 0.25 + life * 0.6, life * 2.6, Math.cos(life * 2 + i) * 0.15);
      s.scale.setScalar(0.5 + life * 1.6);
      ((s as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0.3 * Math.sin(life * Math.PI);
    });
  });

  const kitGroup = (group: string, byMaterial: Map<string, THREE.BufferGeometry>) => (
    <group key={group} ref={(g) => { refs.current[group] = g; }} name={group} visible={(group !== 'fire' || ownFire) && (group !== 'writer' || writer)}>
      {[...byMaterial].filter(([mat]) => ownSnow || mat !== 'snow').map(([mat, geometry]) => <mesh key={mat} geometry={geometry} material={mats[mat]} />)}
    </group>
  );
  const sign = STREET_MOUTH.signpost;
  const parts = [...built.parts];

  return (
    <>
      <group ref={root} position={[CG.site.centre[0], y, CG.site.centre[1]]} rotation={[0, ROT_Y, 0]} name="chitthi-ghar">
        {parts.filter(([g]) => !INTERIOR.has(g)).map(([g, m]) => kitGroup(g, m))}
        <Suspense fallback={null}><Models list={split.modelsOut} env={env} name="models-outside" /></Suspense>
        {papers?.signs.geometry && <mesh name="signs" geometry={papers.signs.geometry} material={papers.signs.material} renderOrder={1} />}
        <Decals spots={split.shadowsOut} texture={tex.dark} additive={false} colour="#000000" opacity={0.4} />
        <Decals spots={split.spillsOut} texture={tex.glow} additive colour="#ffc98a" opacity={0.2} />
        <Glows spots={built.halos} texture={tex.glow} scale={0.55} />
        <group ref={smoke} position={[built.smoke.x, built.smoke.y, built.smoke.z]}>
          {Array.from({ length: 6 }, (_, i) => (
            <sprite key={i} position={[i * 0.1, i * 0.4, 0]} scale={[0.8 + i * 0.25, 0.8 + i * 0.25, 1]}>
              <spriteMaterial map={tex.smoke} transparent opacity={chitthiView.animate ? 0 : 0.14} depthWrite={false} />
            </sprite>
          ))}
        </group>

        {/* everything inside: hidden from far away (visibility culling) */}
        <group ref={interior} name="interior">
          {parts.filter(([g]) => INTERIOR.has(g)).map(([g, m]) => kitGroup(g, m))}
          <Suspense fallback={null}><Models list={split.modelsIn} env={env} name="models-inside" /></Suspense>
          <Suspense fallback={null}><FabricProps list={built.fabrics} materials={fabricMats} name="fabrics" /></Suspense>
          {papers?.paper.geometry && <mesh name="paper" geometry={papers.paper.geometry} material={papers.paper.material} renderOrder={1} />}
          {papers?.rugs.geometry && <mesh name="rugs" geometry={papers.rugs.geometry} material={papers.rugs.material} />}
          {papers?.wall.geometry && <mesh name="letter-wall-faces" geometry={papers.wall.geometry} material={papers.wall.material} renderOrder={1} />}
          <Decals spots={split.shadowsIn} texture={tex.dark} additive={false} colour="#000000" opacity={0.4} />
          <Decals spots={split.spillsIn} texture={tex.glow} additive colour="#ffcf98" opacity={0.2} />
          <Decals spots={built.coolSpills} texture={tex.cool} additive colour="#a8bcf0" opacity={0.16} />
          <mesh geometry={edges} renderOrder={1}><meshBasicMaterial map={tex.edge} transparent opacity={0.5} depthWrite={false} /></mesh>
        </group>

        {/* local lights only; the town's sun and sky are global */}
        <group ref={lights} name="local-lights">
          <pointLight ref={fire} position={built.lights.fire} color="#ff9a52" intensity={LIGHT.fire} distance={7} decay={2} />
          <pointLight position={built.lights.desk} color="#ffdcb0" intensity={LIGHT.desk} distance={4.5} decay={2} />
          <pointLight position={[0.3, WH - 0.35, 0.2]} color="#ffeedd" intensity={LIGHT.fill} distance={11} decay={1.5} />
          <pointLight position={built.lights.window} color="#a9bdf5" intensity={LIGHT.window} distance={5.5} decay={2} />
        </group>
      </group>

      {streetMouth && (
        <group position={[sign.x, streetY, sign.z]} name="letter-house-signpost">
          {[...street.parts].map(([group, byMaterial]) => (
            <group key={group}>{[...byMaterial].filter(([mat]) => ownSnow || mat !== 'snow').map(([mat, geometry]) => <mesh key={mat} geometry={geometry} material={mats[mat]} />)}</group>
          ))}
          {papers?.signs.street && <mesh geometry={papers.signs.street} material={papers.signs.material} />}
          <Glows spots={street.halos} texture={tex.glow} scale={0.55} />
        </group>
      )}
    </>
  );
}
