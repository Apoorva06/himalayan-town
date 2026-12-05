import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MT, MT_OUTER } from '../../config/mountainTable';
import { PARAMS, TEST } from '../../../app/testMode';
import { Crowd } from './Crowd';
import { buildMountainTable, HD, HEAD, HW, SILL, T, type Plane, type Spot } from './build';
import {
  cardTexture, chalkboardTexture, chessTexture, createMaterials, edgeShadowTexture, glowTexture, ludoTexture, mapTexture, plaqueTexture, postcardFrontTexture,
  rugTexture, sheepskinTexture, signTexture, smokeTexture, ticTacToeTexture,
} from './materials';
import { Props } from './PropModels';
import { cafeView } from './view';
import { VenueDetail, type WindowCard } from '../../detail/VenueDetail';

const WALLS = ['wallN', 'wallS', 'wallW', 'wallE'] as const;
const HIDE_INDOORS = ['roof', 'ceil', 'porchTop', 'signs'];
const LIGHT = { fire: 15, room: 10 }; // softened in the third review: less fire, a little more even room light
const IW = MT.interior.w, ID = MT.interior.d;
/** Groups of the build that are only inside the room (the rest is walls, porch, roof and the outdoor dressing). */
const INTERIOR_GROUPS = new Set(['static', 'ceil']);
/** Inside the walls (building frame): what is hidden with the interior when seen from far away. */
const indoors = (p: { x: number; z: number }) => Math.abs(p.x) < HW - T && Math.abs(p.z) < HD - T;
const outdoors = (p: { x: number; z: number }) => !indoors(p);
/** Lit-window cards just inside every window and the doorway (they stand in for the room when seen from far away). */
const CARDS: WindowCard[] = (() => {
  const inner = 0.03, grow = 0.06, h = HEAD - SILL + grow * 2, y = (SILL + HEAD) / 2;
  const out: WindowCard[] = MT.windows.map((w) => {
    const len = w.span[1] - w.span[0] + grow * 2, mid = (w.span[0] + w.span[1]) / 2;
    if (w.wall === 'south') return { x: mid - IW / 2, y, z: HD - T - inner, w: len, h, ry: 0 };
    if (w.wall === 'north') return { x: mid - IW / 2, y, z: -(HD - T - inner), w: len, h, ry: Math.PI };
    if (w.wall === 'west') return { x: -(HW - T - inner), y, z: mid - ID / 2, w: len, h, ry: -Math.PI / 2 };
    return { x: HW - T - inner, y, z: mid - ID / 2, w: len, h, ry: Math.PI / 2 };
  });
  const [d0, d1] = MT.entrance.z, dh = MT.entrance.height + grow;
  out.push({ x: -(HW - T - inner), y: dh / 2, z: (d0 + d1) / 2 - ID / 2, w: d1 - d0 + grow * 2, h: dh, ry: -Math.PI / 2 });
  return out;
})();

/** Many soft quads (contact shadows or warm light pools) in one draw call. */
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
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} renderOrder={additive ? 2 : 1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending}
        polygonOffset polygonOffsetFactor={-2} />
    </instancedMesh>
  );
}

/** A board, card, plaque or map. */
function Board({ p, map }: { p: Plane; map: THREE.Texture }) {
  return (
    <mesh position={[p.x, p.y, p.z]} rotation={p.rot} renderOrder={1}>
      <planeGeometry args={[p.w, p.h]} />
      <meshStandardMaterial map={map} roughness={0.75} emissive="#ffffff" emissiveIntensity={0.08} emissiveMap={map} side={THREE.DoubleSide}
        alphaTest={0.4} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

/** The Mountain Table (Khel Khilona): Kath-Kuni stone-and-timber games café at the south-east corner of the square. */
export function MountainTable() {
  const gl = useThree((s) => s.gl);
  // a small built-in room environment gives brass, copper, glaze and glass something to reflect (no file download)
  const env = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const t = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return t;
  }, [gl]);
  const built = useMemo(() => buildMountainTable(), []);
  // inside and outside pieces (the inside ones are hidden with the interior from far away)
  const [inside, outside] = useMemo(() => [indoors, outdoors].map((f) => ({
    planes: built.planes.filter(f), halos: built.halos.filter(f), shadows: built.shadows.filter(f), spills: built.spills.filter(f),
  })), [built]);
  const mats = useMemo(() => createMaterials(env), [env]);
  const tex = useMemo(() => {
    const cache = new Map<string, THREE.Texture>();
    const get = (key: string): THREE.Texture => {
      if (!cache.has(key)) {
        const cut = key.indexOf(':'), kind = cut < 0 ? key : key.slice(0, cut), text = cut < 0 ? '' : key.slice(cut + 1);
        cache.set(key, kind === 'chess' ? chessTexture() : kind === 'ludo' ? ludoTexture() : kind === 'tictactoe' ? ticTacToeTexture()
          : kind === 'map' ? mapTexture() : kind === 'plaque' ? plaqueTexture(text) : kind === 'chalkboard' ? chalkboardTexture() : kind === 'sheepskin' ? sheepskinTexture()
            : kind === 'postcard-front' ? postcardFrontTexture(text as 'mountains' | 'sea' | 'desert' | 'city')
            : kind === 'stories' ? cardTexture('stories-face', text) : kind === 'postcard' ? cardTexture('postcard-face', text)
              : cardTexture(kind as 'stories-back' | 'postcard-back'));
      }
      return cache.get(key)!;
    };
    return {
      get, sign: signTexture(), glow: glowTexture(), dark: glowTexture('0,0,0'), smoke: smokeTexture(), edge: edgeShadowTexture(),
      map: get('map'), rugs: built.rugs.map((r) => rugTexture(r.style)),
    };
  }, [built]);

  const refs = useRef<Record<string, THREE.Object3D | null>>({});
  const fire = useRef<THREE.PointLight>(null);
  const smoke = useRef<THREE.Group>(null);
  const t = useRef(0);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const hide = cafeView.hideRoof;
    for (const g of HIDE_INDOORS) if (refs.current[g]) refs.current[g]!.visible = !hide;
    // a wall between the camera and the room drops to a stub, so the room can be seen from above and outside
    const c = camera.position, o = MT_OUTER;
    const behind: Record<string, boolean> = { wallW: c.x < o.minX + T, wallE: c.x > o.maxX - T, wallN: c.z < o.minZ + T, wallS: c.z > o.maxZ - T };
    for (const w of WALLS) {
      const g = refs.current[w];
      if (!g) continue;
      const target = hide && behind[w] ? 0.3 : 1;
      g.scale.y += (target - g.scale.y) * Math.min(1, dt * 8);
    }
    if (TEST) return;
    t.current += dt;
    if (fire.current) fire.current.intensity = LIGHT.fire * (0.88 + 0.08 * Math.sin(t.current * 9) + 0.05 * Math.sin(t.current * 23 + 1));
    smoke.current?.children.forEach((s, i) => { // slow rising puffs that fade out
      const life = (t.current * 0.12 + i / 6) % 1;
      s.position.set(Math.sin(life * 3 + i) * 0.25 + life * 0.6, life * 2.6, Math.cos(life * 2 + i) * 0.15);
      s.scale.setScalar(0.5 + life * 1.6);
      ((s as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0.32 * Math.sin(life * Math.PI);
    });
  });

  const hearth = { x: MT.hearth.x - IW / 2 - 0.4, z: MT.hearth.z - ID / 2 };
  // soft shadow along the foot of the inside walls (a cheap stand-in for ambient occlusion)
  const edges: [number, number, number, number][] = [ // x, z, length, rotation
    [0, -ID / 2 + 0.2, IW, 0], [0, ID / 2 - 0.2, IW, Math.PI], [-IW / 2 + 0.2, 0, ID, -Math.PI / 2], [IW / 2 - 0.2, 0, ID, Math.PI / 2],
  ];

  return (
    <group position={[MT.centre.x, MT.elevation, MT.centre.z]} name="the-mountain-table">
      {[...built.parts].filter(([group]) => !INTERIOR_GROUPS.has(group)).map(([group, byMaterial]) => (
        <group key={group} ref={(g) => { refs.current[group] = g; }} name={group}>
          {[...byMaterial].map(([mat, geometry]) => <mesh key={mat} geometry={geometry} material={mats[mat]} />)}
        </group>
      ))}
      <Suspense fallback={null}><Props env={env} where={outdoors} /></Suspense>
      <Decals spots={outside.shadows} texture={tex.dark} additive={false} colour="#000000" opacity={0.42} />
      <Decals spots={outside.spills} texture={tex.glow} additive colour="#ffdcb0" opacity={0.26} />
      {outside.planes.map((p, i) => <Board key={i} p={p} map={tex.get(p.tex)} />)}

      <group ref={(g) => { refs.current.signs = g; }} name="signs">
        <mesh position={[-HW - 0.105, 3.75, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[2.4, 0.9]} />
          <meshStandardMaterial map={tex.sign} roughness={0.7} emissive="#ffffff" emissiveIntensity={0.12} emissiveMap={tex.sign} />
        </mesh>
        {outside.halos.map((h, i) => (
          <sprite key={i} position={[h.x, h.y, h.z]} scale={[h.size, h.size, 1]}>
            <spriteMaterial map={tex.glow} transparent opacity={h.strength} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        ))}
        <group ref={smoke} position={[built.smoke.x, built.smoke.y, built.smoke.z]}>
          {Array.from({ length: 6 }, (_, i) => (
            <sprite key={i} position={[i * 0.1, i * 0.4, 0]} scale={[0.8 + i * 0.25, 0.8 + i * 0.25, 1]}>
              <spriteMaterial map={tex.smoke} transparent opacity={TEST ? 0.14 : 0} depthWrite={false} />
            </sprite>
          ))}
        </group>
      </group>

      {/* everything only inside the room: not drawn from far away (town-wide rule, src/world/config/venueDetail.ts) */}
      <VenueDetail id="mountainTable" cards={CARDS}>
      {[...built.parts].filter(([group]) => INTERIOR_GROUPS.has(group)).map(([group, byMaterial]) => (
        <group key={group} ref={(g) => { refs.current[group] = g; }} name={group}>
          {[...byMaterial].map(([mat, geometry]) => <mesh key={mat} geometry={geometry} material={mats[mat]} />)}
        </group>
      ))}
      <Suspense fallback={null}><Props env={env} where={indoors} /></Suspense>
      {TEST && PARAMS.has('crowd') && <Crowd />}

      {/* boards, cards, plaques and the map */}
      {inside.planes.map((p, i) => <Board key={i} p={p} map={tex.get(p.tex)} />)}
      {inside.halos.map((h, i) => (
        <sprite key={i} position={[h.x, h.y, h.z]} scale={[h.size, h.size, 1]}>
          <spriteMaterial map={tex.glow} transparent opacity={h.strength} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
      <mesh position={[built.globe.x, built.globe.y, built.globe.z]} rotation={[0.41, 0.8, 0]}>
        <sphereGeometry args={[built.globe.r, 32, 20]} />
        <meshStandardMaterial map={tex.map} roughness={0.35} envMap={env} envMapIntensity={0.5} emissive="#1d1915" emissiveIntensity={0.3} />
      </mesh>

      {/* Himalayan rugs */}
      {built.rugs.map((r, i) => (
        <mesh key={i} position={[r.x, 0.054 + i * 0.0008, r.z]} rotation={[-Math.PI / 2, 0, r.ry]}>
          <planeGeometry args={[r.w, r.d]} />
          <meshStandardMaterial map={tex.rugs[i]} roughness={1} alphaTest={0.5} emissive="#ffffff" emissiveIntensity={0.06} emissiveMap={tex.rugs[i]} />
        </mesh>
      ))}

      {/* contact shadows, soft shadow at the foot of the walls, and warm light on the floor and on the snow */}
      <Decals spots={inside.shadows} texture={tex.dark} additive={false} colour="#000000" opacity={0.42} />
      <Decals spots={inside.spills} texture={tex.glow} additive colour="#ffdcb0" opacity={0.26} />
      {edges.map(([x, z, len, ry], i) => (
        <mesh key={i} position={[x, 0.057, z]} rotation={[-Math.PI / 2, 0, ry]} renderOrder={1}>
          <planeGeometry args={[len, 0.4]} />
          <meshBasicMaterial map={tex.edge} transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}

      </VenueDetail>

      {/* two point lights, so the town's limit of 8 still has room: the fire, and a soft warm light for the room */}
      <pointLight ref={fire} position={[hearth.x, 0.9, hearth.z]} color="#ffb27c" intensity={LIGHT.fire} distance={8} decay={2} />
      <pointLight position={[-0.6, 2.3, 0]} color="#ffeedd" intensity={LIGHT.room} distance={10} decay={2} />
    </group>
  );
}
