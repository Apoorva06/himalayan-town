import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { IC } from '../../../config/internationalCafe';
import { BALCONY_CANDLES, BALCONY_TABLE_TOP, PALETTE, SALON_LAMPS } from '../../../config/cafeSalon';
import { getTextureSet } from '../../../../playground/materials/textures';
import { buildSalon, floorShadowTexture, local, rugTexture, spineTexture } from './build';
import { createIndoorUniforms, indoorMaterial, type IndoorUniforms } from './indoorLight';
import { SalonProps, type Footprint } from './SalonProps';
import { VenueDetail } from '../../../detail/VenueDetail';

/** Café groups from the existing build that the sitting room replaces (the old interior, its floor and the balcony furniture). */
export const SALON_REPLACES = new Set(['furniture', 'floor', 'balconyProps']);
/** Single pieces the sitting room replaces inside groups it keeps: the old heavy ceiling timbers and the glowing balcony boxes. */
export const salonReplaces = (group: string, mat: string) => SALON_REPLACES.has(group) || (group === 'ceil' && mat === 'timber') || (group === 'balcony' && mat === 'lamp');

export const salonView = { animate: true };
/** Floor: wide matte planks (chosen 5 Dec 2026); ?floor=oak shows the alternative quiet oak boards. */
const FLOOR_CHOICE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('floor') === 'oak' ? 'oak' : 'planks'; // planks chosen by the user (5 Dec 2026)

function vintageMap(): THREE.Texture {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/textures/maps/world-vintage.jpg`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The sitting room's own materials: matte floor, smooth lime plaster, oiled walnut, slate, brass, linen shades. */
function salonMaterials(u: IndoorUniforms, env: THREE.Texture | null) {
  const tex = (set: string) => getTextureSet(set);
  const std = (o: THREE.MeshStandardMaterialParameters, indoor = true) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
    return indoor ? indoorMaterial(m, u) : m;
  };
  const floorSet = tex(FLOOR_CHOICE === 'planks' ? 'floor-planks-matte' : 'floor-oak-quiet'), oak = tex('floor-oak-quiet'), plasterSet = tex('plaster-lime'), slate = tex('slate-tiles');
  const boards = tex('boards-whitewash'), knit = tex('wool-knit'), herring = tex('wool-herringbone');
  const m: Record<string, THREE.Material> = {
    // matte, low-contrast boards: the texture's own colour, a little cooled and darkened; roughness from its map, high
    floor: std({ name: 'salon-floor', map: floorSet.color, normalMap: floorSet.normal, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.88, color: FLOOR_CHOICE === 'planks' ? '#e4dcd4' : '#b3a395' }), // matte, no gloss map
    // limewash: an even cream with only the plaster's relief (its colour map read as stains at room scale)
    plaster: std({ name: 'salon-plaster', color: PALETTE.plaster, normalMap: plasterSet.normal, normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.96, vertexColors: true }),
    ceilBoard: std({ name: 'salon-ceiling', map: boards.color, normalMap: boards.normal, normalScale: new THREE.Vector2(0.4, 0.4), color: '#f6f1e8', roughness: 0.92, vertexColors: true }),
    // oiled walnut: the quiet oak grain, stained (not the carved-door texture)
    walnut: std({ name: 'salon-walnut', map: oak.color, normalMap: oak.normal, normalScale: new THREE.Vector2(0.25, 0.25), color: '#7a5a44', roughness: 0.55, vertexColors: true }),
    // ceiling beams: a lighter oiled walnut, so they read as fine timber against the boards, not heavy dark bars
    beam: std({ name: 'salon-beam', map: oak.color, normalMap: oak.normal, normalScale: new THREE.Vector2(0.25, 0.25), color: '#8e6c52', roughness: 0.7, vertexColors: true }),
    walnutDark: std({ name: 'salon-walnut-dark', map: oak.color, normalMap: oak.normal, normalScale: new THREE.Vector2(0.25, 0.25), color: '#4f3a2c', roughness: 0.62, vertexColors: true }),
    slate: std({ name: 'salon-slate', normalMap: slate.normal, normalScale: new THREE.Vector2(0.3, 0.3), color: '#666a6e', roughness: 0.68, vertexColors: true }),
    iron: std({ name: 'salon-iron', color: PALETTE.iron, roughness: 0.55, metalness: 0.55, envMap: env, envMapIntensity: 0.4 }),
    brass: std({ name: 'salon-brass', color: PALETTE.brass, roughness: 0.32, metalness: 0.9, envMap: env, envMapIntensity: 0.9 }),
    fabric: std({ name: 'salon-wool', normalMap: knit.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1, vertexColors: true }),
    pianoWood: std({ name: 'salon-piano', map: oak.color, color: '#3d2a1f', roughness: 0.28, envMap: env, envMapIntensity: 0.6 }),
    pianoBlack: std({ name: 'salon-piano-black', color: '#141110', roughness: 0.3 }),
    keys: std({ name: 'salon-keys', color: '#efe9dc', roughness: 0.35 }),
    // the library's vintage world map (own work from Natural Earth data; also used by The Mountain Table)
    map: std({ name: 'salon-map', map: vintageMap(), roughness: 0.85 }),
    // linen shades lit from inside: a soft warm glow, never a white disc
    shade: new THREE.MeshStandardMaterial({ name: 'salon-shade', color: PALETTE.linen, emissive: '#ffcf9a', emissiveIntensity: 0.85, roughness: 1, side: THREE.DoubleSide }),
    shadeInside: new THREE.MeshStandardMaterial({ name: 'salon-shade-inside', color: '#fff3e0', emissive: '#ffd9b0', emissiveIntensity: 1.2, roughness: 1, side: THREE.DoubleSide }),
    bulb: new THREE.MeshBasicMaterial({ name: 'salon-bulb', color: new THREE.Color('#ffe7c4').multiplyScalar(1.6), toneMapped: true }),
    fireGlass: new THREE.MeshStandardMaterial({ name: 'salon-fire', color: '#1a0d06', emissive: '#ff8a3a', emissiveIntensity: 1.6, roughness: 0.2 }),
    books: std({ name: 'salon-books', map: spineTexture(), roughness: 0.8, vertexColors: true }),
    pages: std({ name: 'salon-pages', color: '#e9e0cc', roughness: 0.95 }),
    // balcony storm lanterns: clear glass (never transmission: see LOADING_STALLS.md) and a cream wax candle lit from inside
    glass: new THREE.MeshStandardMaterial({ name: 'salon-glass', color: '#fff8ee', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMap: env, envMapIntensity: 1.2 }),
    wax: std({ name: 'salon-wax', color: '#efe3cc', roughness: 0.7, emissive: '#ff9a4a', emissiveIntensity: 0.35 }),
    rug: std({ name: 'salon-rug', map: rugTexture(), normalMap: herring.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1 }),
  };
  return m;
}

/** Indoor light balance. The preview can try others: ?fill=0.4&lamps=1.5&range=1.2 (prototype comparison only). */
const LIGHT = (() => {
  const q = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  const num = (k: string, d: number) => { const v = Number(q.get(k)); return q.has(k) && Number.isFinite(v) ? v : d; };
  return { fill: num('fill', 0.3), lamps: num('lamps', 1), range: num('range', 1) };
})();

/** The walls' and ceiling's materials in the sitting room (the café shell's own parts use them instead of its old ones). */
export type SalonSurfaces = { plaster: THREE.Material; ceilBoard: THREE.Material };

/**
 * The travellers' sitting room: the International café's interior (approved for the town 5 Dec 2026). Drawn inside the café's
 * group (café-local coordinates) by InternationalCafe.tsx, which keeps the building, balcony, stream and signs and leaves out
 * what this replaces (SALON_REPLACES). The beams register as part of the ceiling, so they hide with it.
 */
export function SalonInterior({ register, onSurfaces }: { register: (group: string, o: THREE.Object3D) => () => void; onSurfaces: (s: SalonSurfaces) => void }) {
  const { gl } = useThree();
  const env = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const t = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    return t;
  }, [gl]);
  const toWorld = useCallback((u: number, v: number) => { const p = local(u, v); return { x: IC.centre.x + p.x, z: IC.centre.z + p.z }; }, []);
  // the fill stands for light bounced round the room; kept low (round 2) so the lamps make pools and the corners stay dim
  const uniforms = useMemo(() => createIndoorUniforms(SALON_LAMPS, toWorld, '#f3e2cb', LIGHT.fill, LIGHT.lamps, LIGHT.range), [toWorld]);
  const salon = useMemo(() => buildSalon(), []);
  const mats = useMemo(() => salonMaterials(uniforms, env), [uniforms, env]);
  useEffect(() => { onSurfaces({ plaster: mats.plaster, ceilBoard: mats.ceilBoard }); }, [mats, onSurfaces]);
  const [propFeet, setPropFeet] = useState<Footprint[]>([]);
  const shadow = useMemo(() => floorShadowTexture([...salon.footprints, ...propFeet]), [salon, propFeet]);
  useEffect(() => {
    const floor = mats.floor as THREE.MeshStandardMaterial;
    floor.aoMap = shadow; floor.aoMapIntensity = 1; floor.needsUpdate = true;
  }, [mats, shadow]);

  const fire = useRef<THREE.PointLight>(null);
  const t = useRef(0);
  // the balcony candles: each flame its own small mesh, so each flickers on its own (never in step: that reads mechanical)
  const candles = useMemo(() => BALCONY_CANDLES().map((c, i) => ({ ...c, phase: i * 1.7 + 0.4, lamp: SALON_LAMPS.findIndex((l) => l.name === `balcony candle ${i + 1}`) })), []);
  const flames = useRef<THREE.Group[]>([]);
  const flameMats = useMemo(() => ({
    outer: new THREE.MeshBasicMaterial({ name: 'salon-flame', color: new THREE.Color('#ff9a3c').multiplyScalar(1.4), transparent: true, opacity: 0.85, depthWrite: false }),
    core: new THREE.MeshBasicMaterial({ name: 'salon-flame-core', color: new THREE.Color('#ffe2a8').multiplyScalar(1.6) }),
  }), []);
  useFrame((_, dt) => {
    if (!salonView.animate) return;
    t.current += Math.min(dt, 0.05);
    const k = 0.9 + 0.07 * Math.sin(t.current * 7.3) + 0.04 * Math.sin(t.current * 13.1 + 1.3);
    if (fire.current) fire.current.intensity = 3.5 * k;
    (mats.fireGlass as THREE.MeshStandardMaterial).emissiveIntensity = 1.6 * k;
    uniforms.uLampColor.value[4].set(SALON_LAMPS[4].color).multiplyScalar(SALON_LAMPS[4].power * LIGHT.lamps * k);
    // candle flicker: slow and gentle (mostly a 4–5 s breath, a little 1–2 s waver, very little fast flutter), as calming
    // candlelight is; fast or regular blinking is what excites
    candles.forEach((c, i) => {
      const s = t.current, f = 1 + 0.05 * Math.sin(s * 1.35 + c.phase) + 0.03 * Math.sin(s * 3.1 + c.phase * 2) + 0.012 * Math.sin(s * 8.3 + c.phase * 3);
      if (c.lamp >= 0) uniforms.uLampColor.value[c.lamp].set(SALON_LAMPS[c.lamp].color).multiplyScalar(SALON_LAMPS[c.lamp].power * LIGHT.lamps * f);
      const g = flames.current[i];
      if (g) { g.scale.set(1, 0.9 + (f - 1) * 3, 1); g.rotation.z = 0.06 * Math.sin(s * 0.9 + c.phase); }
    });
  });

  const firePos = local(6.1, 0.95), tablePos = local(3.3, 4.95);
  return (
    <group name="salon">
      {[...salon.parts].filter(([group]) => group !== 'candles').map(([group, byMaterial]) => (
        <group key={group} name={`salon-${group}`} ref={group === 'beams' ? (g) => { if (g) register('ceil', g); } : undefined}>
          {[...byMaterial].map(([mat, geometry]) => <mesh key={mat} geometry={geometry} material={mats[mat]} />)}
        </group>
      ))}
      <mesh geometry={salon.rugs} material={mats.rug} name="salon-rugs" />
      <group name="salon-candle-flames">
        {candles.map((c, i) => { const p = local(c.u, c.v); return (
          <group key={i} position={[p.x, 0.04 + BALCONY_TABLE_TOP + 0.016 + 0.08 + 0.004, p.z]} ref={(g) => { if (g) flames.current[i] = g; }}>
            <mesh material={flameMats.outer} position={[0, 0.022, 0]} scale={[0.011, 0.026, 0.011]}><sphereGeometry args={[1, 12, 8]} /></mesh>
            <mesh material={flameMats.core} position={[0, 0.014, 0]} scale={[0.005, 0.011, 0.005]}><sphereGeometry args={[1, 8, 6]} /></mesh>
          </group>
        ); })}
      </group>
      {/* the props only: not drawn from far away (town-wide far detail, src/world/config/venueDetail.ts) */}
      {/* the candles stand on the props (the piano, the tables): they go with them, or they float when the props are not
          drawn from far away (the user saw candles floating over the piano, 7 Dec 2026) */}
      <VenueDetail id="internationalCafe" cards={[]}>
        <Suspense fallback={null}><SalonProps env={env} uniforms={uniforms} onFootprints={setPropFeet} /></Suspense>
        {[...salon.parts].filter(([group]) => group === 'candles').map(([group, byMaterial]) => (
          <group key={group} name={`salon-${group}`}>
            {[...byMaterial].map(([mat, geometry]) => <mesh key={mat} geometry={geometry} material={mats[mat]} />)}
          </group>
        ))}
      </VenueDetail>
      {/* the café's two real lights (the town's budget): the fire, and the chandelier over the social table */}
      <pointLight ref={fire} position={[firePos.x, 0.55, firePos.z + 0.25]} color="#ff9b52" intensity={3.5} distance={5} decay={2} />
      <pointLight position={[tablePos.x, 1.5, tablePos.z]} color="#ffd9b0" intensity={4} distance={6} decay={2} />
    </group>
  );
}
