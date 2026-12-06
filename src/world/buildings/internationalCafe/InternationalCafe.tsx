import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAFE_INTERIOR, IC, IC_OUTER } from '../../config/internationalCafe';
import { isClosed } from '../../areas';
import { PARAMS, TEST } from '../../../app/testMode';
import { buildCafe, T } from './build';
import { icView } from './view';
import { BAKED, cafeLights, closedSignTexture, createCafeMaterials, createWaterMaterial, DEFAULT_EXTRAS, glowTexture, signTexture, worldMapTexture, type CafeMaterials } from './materials';
import { CAFE_LOOK } from './look';
import { PerfProbe } from '../../../dev/PerfProbe';
import { SalonInterior, salonReplaces, type SalonSurfaces } from './salon/Salon';

/** The travellers' sitting room inside (default since 5 Dec 2026); ?cafe=classic shows the earlier interior (the fallback). */
const SALON = CAFE_INTERIOR === 'salon';

const WALLS = ['wallN', 'wallS', 'wallW', 'wallE'] as const;
const HIDDEN_INDOORS = ['roof', 'ceil', 'gallery', 'upper', 'signs'];
const place = (u: number, v: number) => ({ x: u - IC.interior.w / 2, z: v - IC.interior.d / 2 });
const AREA = 'cafe_balcony';

/** The shell: walls, roof, gallery, glass gable and doors, built in Blender (tools/blender/build_cafe.py). */
export const SHELL_URL = `${import.meta.env.BASE_URL}assets/models/buildings/cafe_international.glb`;
/** glTF material name -> café material key: the shell carries plain colours; the app attaches the shared textured materials. */
const SHELL_MATERIALS: Record<string, string> = {
  stone: 'stone', deodar_dark: 'timber', deodar_warm: 'carved', slate: 'slate', snow: 'snow', shadow_gap: 'gap',
  WINDOW_GLOW: 'glow', WINDOW_GLOW_DIM: 'glowDim', window_pane: 'glass',
};

/** Light baked in Blender from the lamps and the bukhari fire (v5): floor, unrolled walls, ceiling boards. */
const BAKED_URL = `${import.meta.env.BASE_URL}assets/textures/cafe-international/`;
const BAKED_FILES: Record<(typeof BAKED)[number], string> = { floor: 'cafe-floor_light.jpg', plaster: 'cafe-walls_light.jpg', ceilBoard: 'cafe-ceiling_light.jpg' };

export interface CafeHandles { materials: CafeMaterials; water: THREE.MeshStandardMaterial; spill: THREE.MeshBasicMaterial }
type Anchors = Record<string, THREE.Vector3>;

export function Shell({ mats, register, onAnchors }: { mats: CafeMaterials; register: (group: string, o: THREE.Object3D) => () => void; onAnchors: (a: Anchors) => void }) {
  const gltf = useLoader(GLTFLoader, SHELL_URL, (loader) => { (loader as GLTFLoader).setMeshoptDecoder(MeshoptDecoder); });
  const { groups, anchors } = useMemo(() => {
    const groups = new Map<string, THREE.Group>();
    const anchors: Anchors = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const group = o.name.split('_')[0];
        const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
        const copy = new THREE.Mesh(mesh.geometry, mats[SHELL_MATERIALS[source.name]] ?? source);
        copy.name = o.name;
        copy.applyMatrix4(o.matrixWorld);
        if (!groups.has(group)) groups.set(group, Object.assign(new THREE.Group(), { name: group }));
        groups.get(group)!.add(copy);
      } else if (/^(LANTERN|SIGN|DOOR|SMOKE)/.test(o.name)) {
        anchors[o.name] = o.getWorldPosition(new THREE.Vector3());
      }
    });
    return { groups, anchors };
  }, [gltf, mats]);
  useEffect(() => {
    const undo = [...groups].map(([name, g]) => register(name, g));
    onAnchors(anchors);
    return () => undo.forEach((u) => u());
  }, [groups, anchors, register, onAnchors]);
  return <>{[...groups].map(([name, g]) => <primitive key={name} object={g} />)}</>;
}

/** Test-only people for checking proportions (?test=1&figures=1): a 1.75 m man and a 1.62 m woman (typical adult heights). */
function ScaleFigures() {
  const people = [
    { x: -2.6, z: 4.5 + 1.6, h: 1.75, colour: '#3d4f63' }, { x: -0.8, z: 4.5 + 1.9, h: 1.62, colour: '#7a3b3b' },
    { x: 7.6, z: 1.3, h: 1.62, colour: '#5c6b3a' }, { x: 1.2, z: 1.0, h: 1.75, colour: '#4b3d63' },
  ];
  return (
    <group name="scale-figures">
      {people.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, (p.h - 0.24) / 2, 0]}><capsuleGeometry args={[0.17, p.h - 0.24 - 0.34, 4, 10]} /><meshStandardMaterial color={p.colour} roughness={0.9} /></mesh>
          <mesh position={[0, p.h - 0.12, 0]}><sphereGeometry args={[0.11, 14, 10]} /><meshStandardMaterial color="#b98a6a" roughness={0.8} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** The International café: a Kath-Kuni stone-and-timber house with a glass gable, a balcony over the stream, and the stream itself. */
export function InternationalCafe({ onReady }: { onReady?: (h: CafeHandles) => void }) {
  const built = useMemo(() => buildCafe(), []);
  const mats = useMemo(() => createCafeMaterials(), []);
  const water = useMemo(() => createWaterMaterial(), []);
  // baked light: soft warm pools the lanterns and windows throw on the wall and the snow, drawn additively (no real lights)
  const spill = useMemo(() => new THREE.MeshBasicMaterial({ map: glowTexture(), color: CAFE_LOOK === 'v5' ? '#ffd2a4' : '#ffb066', transparent: true, opacity: DEFAULT_EXTRAS.lightSpill, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), []);
  const tex = useMemo(() => ({ sign: signTexture(), glow: glowTexture(), map: worldMapTexture(), closed: closedSignTexture(IC.host.areas[AREA].signText) }), []);
  const groups = useRef(new Map<string, Set<THREE.Object3D>>());
  const [anchors, setAnchors] = useState<Anchors>({});
  const [surfaces, setSurfaces] = useState<SalonSurfaces | null>(null);
  const fire = useRef<THREE.PointLight>(null);
  const room = useRef<THREE.PointLight>(null);

  // v5: the baked lamp and fire light (a missing file just leaves the surface without it)
  useEffect(() => {
    if (CAFE_LOOK !== 'v5' || SALON) return; // the sitting room lights its own surfaces
    const w = window as unknown as { __cafeLightMaps?: number };
    if (TEST) w.__cafeLightMaps = 0; // test scripts wait until all three have arrived
    const loader = new THREE.TextureLoader();
    const loaded: THREE.Texture[] = [];
    for (const key of BAKED) {
      loader.load(BAKED_URL + BAKED_FILES[key], (t) => {
        t.channel = 1;
        t.colorSpace = THREE.SRGBColorSpace;
        const m = mats[key] as THREE.MeshStandardMaterial;
        m.lightMap = t;
        m.needsUpdate = true;
        loaded.push(t);
        if (TEST) w.__cafeLightMaps = loaded.length;
      });
    }
    return () => loaded.forEach((t) => t.dispose());
  }, [mats]);
  const lanternSprites = useRef<THREE.Sprite[]>([]);
  const steamSprites = useRef<THREE.Sprite[]>([]);
  const t = useRef(0);

  const register = useCallback((name: string, o: THREE.Object3D) => {
    const set = groups.current.get(name) ?? groups.current.set(name, new Set()).get(name)!;
    set.add(o);
    return () => { set.delete(o); };
  }, []);

  useEffect(() => { onReady?.({ materials: mats, water: water.material, spill }); }, [onReady, mats, water, spill]);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const hide = icView.hideRoof;
    for (const name of HIDDEN_INDOORS) groups.current.get(name)?.forEach((g) => { g.visible = !hide; });
    // a wall between the camera and the room drops to a stub, so the room can be seen from above and outside
    const c = camera.position, o = IC_OUTER;
    const behind: Record<string, boolean> = { wallW: c.x < o.minX + T, wallE: c.x > o.maxX - T, wallN: c.z < o.minZ + T, wallS: c.z > o.maxZ - T };
    for (const w of WALLS) {
      const target = hide && behind[w] ? 0.3 : 1;
      groups.current.get(w)?.forEach((g) => { g.scale.y += (target - g.scale.y) * Math.min(1, dt * 8); });
    }
    // the host's switch: balcony open or closed
    const closed = isClosed(AREA);
    groups.current.get('balconyProps')?.forEach((g) => { g.visible = !closed; });
    groups.current.get('gate')?.forEach((g) => { g.visible = closed; });
    for (const s of lanternSprites.current) if (s) (s.material as THREE.SpriteMaterial).opacity = s.userData.balcony && closed ? 0.08 : s.userData.opacity;
    if (room.current) { room.current.color.copy(cafeLights.room); room.current.intensity = cafeLights.roomIntensity; }
    if (fire.current) { fire.current.color.copy(cafeLights.fire); fire.current.intensity = cafeLights.fireIntensity; }
    if (!TEST) {
      t.current += dt;
      if (fire.current) fire.current.intensity = cafeLights.fireIntensity * (0.88 + 0.08 * Math.sin(t.current * 9) + 0.05 * Math.sin(t.current * 23 + 1));
      water.ripples.offset.y -= dt * ((water.material.userData.flow as number | undefined) ?? 0.18);
      steamSprites.current.forEach((s, i) => {
        if (!s) return;
        const k = (t.current * 0.4 + i * 0.37) % 1;
        s.position.y = s.userData.y0 + k * 0.28;
        s.scale.setScalar(0.06 + k * 0.16);
        (s.material as THREE.SpriteMaterial).opacity = (1 - k) * 0.45 * (s.userData.balcony && closed ? 0 : 1);
      });
    }
  });

  const bukhari = IC.fixed.find((f) => f.name === 'bukhari')!;
  const bp = place(bukhari.x + bukhari.w / 2, bukhari.z + bukhari.d / 2);
  const mapBoard = IC.fixed.find((f) => f.name === 'world map')!;
  const mp = place(mapBoard.x + 0.07, mapBoard.z + mapBoard.d / 2);
  const gateA = place(IC.host.areas[AREA].gate[0][0], IC.host.areas[AREA].gate[0][1]);
  const gateB = place(IC.host.areas[AREA].gate[1][0], IC.host.areas[AREA].gate[1][1]);
  const gz = (gateA.z + gateB.z) / 2, gl = Math.abs(gateB.z - gateA.z);
  const sign = anchors.SIGN_BOARD;
  // layered light: lanterns at the door and on the gallery (from the shell's anchors), the balcony's lanterns, pendants inside
  const lanterns = [
    ...Object.entries(anchors).filter(([n]) => n.startsWith('LANTERN_DOOR')).map(([, p]) => ({ p, scale: 1.1, opacity: 0.8, balcony: false })),
    ...Object.entries(anchors).filter(([n]) => n.startsWith('LANTERN_GALLERY')).map(([, p]) => ({ p, scale: 0.8, opacity: 0.55, balcony: false })),
    // the sitting room's balcony has real brass lanterns instead of glowing boxes
    ...(SALON ? [] : built.balconyLanterns.map((l) => ({ p: new THREE.Vector3(l.x, l.y, l.z), scale: 0.9, opacity: 0.7, balcony: true }))),
  ];

  return (
    <group position={[IC.centre.x, 0, IC.centre.z]} name="international-cafe">
      <Suspense fallback={null}><Shell mats={mats} register={register} onAnchors={setAnchors} /></Suspense>
      {[...built.parts].filter(([group]) => !(SALON && salonReplaces(group, ''))).map(([group, byMaterial]) => (
        <group key={group} ref={(g) => { if (g) register(group, g); }} name={group}>
          {[...byMaterial].filter(([mat]) => !(SALON && salonReplaces(group, mat))).map(([mat, geometry]) => (
            <mesh key={mat} geometry={geometry} material={SALON && surfaces && (mat === 'plaster' || mat === 'ceilBoard') ? surfaces[mat] : mats[mat]} />
          ))}
        </group>
      ))}
      {SALON && <SalonInterior register={register} onSurfaces={setSurfaces} />}
      <mesh geometry={built.water} material={water.material} renderOrder={1} />
      <group name="light-spill">
        {Object.entries(anchors).filter(([n]) => n.startsWith('LANTERN_DOOR')).map(([n, p]) => (
          <mesh key={n} position={[p.x, p.y - 0.2, IC.outer.d / 2 + 0.14]} material={spill} renderOrder={2}><planeGeometry args={[2.4, 2.6]} /></mesh>
        ))}
        {[...IC.glass.south.map(([a, b]) => [a, b, IC.glass.sillSouth]), [IC.doors.main.span[0], IC.doors.main.span[1], 0]].map(([a, b], i) => (
          <mesh key={`g${i}`} position={[(a + b) / 2 - IC.interior.w / 2, 0.025, IC.outer.d / 2 + 1.1]} rotation={[-Math.PI / 2, 0, 0]} material={spill} renderOrder={2}>
            <planeGeometry args={[b - a + 1.6, 2.6]} />
          </mesh>
        ))}
      </group>

      {sign && (
        <group ref={(g) => { if (g) register('signs', g); }} name="signs">
          <mesh position={[sign.x, sign.y, sign.z + 0.012]}>
            <planeGeometry args={[2.75, 0.47]} />
            <meshStandardMaterial map={tex.sign} transparent alphaTest={0.05} roughness={0.55} metalness={0.15} emissive="#ffffff" emissiveIntensity={0.22} emissiveMap={tex.sign} />
          </mesh>
        </group>
      )}
      {!SALON && <mesh position={[mp.x + 0.03, 1.55, mp.z]} rotation={[0, Math.PI / 2, 0]} name="world-map">
        <planeGeometry args={[1.62, 1.04]} />
        <meshStandardMaterial map={tex.map} roughness={0.8} emissive="#2a1c0c" emissiveIntensity={0.25} emissiveMap={tex.map} />
      </mesh>}

      {/* the host's gate across the balcony door, with its small sign (the words are decided later) */}
      <group ref={(g) => { if (g) register('gate', g); }} name="gate" visible={false}>
        {[-gl / 2, gl / 2].map((dz, i) => (
          <mesh key={i} position={[gateA.x, 0.55, gz + dz]}><boxGeometry args={[0.1, 1.1, 0.1]} /><meshStandardMaterial color="#4a2e1a" roughness={0.9} /></mesh>
        ))}
        {[0.35, 0.7, 1.0].map((y) => (
          <mesh key={y} position={[gateA.x, y, gz]}><boxGeometry args={[0.05, 0.05, gl]} /><meshStandardMaterial color="#4a2e1a" roughness={0.9} /></mesh>
        ))}
        <mesh position={[gateA.x - 0.06, 0.78, gz]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.34, 0.5]} />
          <meshStandardMaterial map={tex.closed} roughness={0.8} emissive="#2a2012" emissiveIntensity={0.3} emissiveMap={tex.closed} />
        </mesh>
      </group>

      {/* soft glows: pendant lamps, lanterns, and steam from the cups */}
      {!SALON && built.pendants.map((l, i) => (
        <sprite key={`p${i}`} position={[l.x, l.y, l.z]} scale={[1.2, 1.2, 1]}>
          <spriteMaterial map={tex.glow} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
      {lanterns.map((l, i) => (
        <sprite key={`l${i}`} position={[l.p.x, l.p.y, l.p.z]} scale={[l.scale, l.scale, 1]} userData={{ balcony: l.balcony, opacity: l.opacity }}
          ref={(s) => { if (s) lanternSprites.current[i] = s; }}>
          <spriteMaterial map={tex.glow} transparent opacity={l.opacity} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
      {!SALON && [...built.steam.map((s) => ({ ...s, balcony: false })), ...built.steamDeck.map((s) => ({ ...s, balcony: true }))].map((s, i) => (
        <sprite key={`s${i}`} position={[s.x, s.y, s.z]} scale={[0.1, 0.1, 1]} userData={{ y0: s.y, balcony: s.balcony }}
          ref={(sp) => { if (sp) steamSprites.current[i] = sp; }}>
          <spriteMaterial map={tex.glow} color="#ffffff" transparent opacity={0.35} depthWrite={false} />
        </sprite>
      ))}
      {!SALON && <pointLight ref={fire} position={[bp.x, 1.0, bp.z + 0.4]} color="#ff8a3c" intensity={16} distance={9} decay={2} />}
      {!SALON && <pointLight ref={room} position={[0.5, 2.4, 0.4]} color="#ffc98a" intensity={11} distance={12} decay={2} />}
      {TEST && PARAMS.has('figures') && <ScaleFigures />}
      {TEST && PARAMS.has('perf') && <PerfProbe />}
    </group>
  );
}
