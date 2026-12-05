/**
 * Slots for components other agents are building (layout revision 2, 5 Dec 2026), with simple markers until they land:
 *
 * - The Whispering Garden: the garden agent's component is `WhisperingGarden({ slots })`, exported from
 *   src/world/gardens/WhisperingGarden.tsx (or src/world/gardens/whisperingGarden/index.tsx). `slots` are in town
 *   metres (x east, z south; rot in degrees, 0 = facing +z): stone_seat, sheltered_bench, storyteller_chair, lantern_glow
 *   (fake glow only: emissive + sprite, never a real light), deodar, snowy_shrub. The place is a quiet zone (music 0).
 * - The wishing tree: the Christmas tree agent's component is `WishingTree({ slot, ring, board })`, exported from
 *   src/world/landmarks/WishingTree.tsx (or src/world/landmarks/wishingTree/index.tsx). `slot` = trunk spot, height and
 *   crown width; `ring` = the visitors' ribbon ring (paved bay of the square); `board` = the "Wishes from the town" board.
 *
 * Each is found with import.meta.glob at build time: when the file exists it replaces the markers, nothing else to change.
 * The light rule holds either way: these add no real lights (the town's light count must never change).
 */
import { lazy, Suspense, useEffect, useMemo, type ComponentType } from 'react';
import * as THREE from 'three';
import { createEmissiveMaterial, createTownMaterial } from '../../materials';
import { glowTexture } from './TownDressing';
import type { GardenSlot, WishingTreeData } from './ground';

type GardenModule = { WhisperingGarden: ComponentType<{ slots: GardenSlot[] }> };
type WishingModule = { WishingTree: ComponentType<Pick<WishingTreeData, 'slot' | 'ring' | 'board'>> };
const GARDEN = import.meta.glob<GardenModule>(['../gardens/WhisperingGarden.tsx', '../gardens/whisperingGarden/index.tsx']);
const WISHING = import.meta.glob<WishingModule>(['../landmarks/WishingTree.tsx', '../landmarks/wishingTree/index.tsx']);
const gardenKey = Object.keys(GARDEN)[0], wishingKey = Object.keys(WISHING)[0];
const RealGarden = gardenKey ? lazy(() => GARDEN[gardenKey]().then((m) => ({ default: m.WhisperingGarden }))) : null;
const RealWishing = wishingKey ? lazy(() => WISHING[wishingKey]().then((m) => ({ default: m.WishingTree }))) : null;
/** Which slot components are real (for the report and the checks). */
export const slotComponents = { whisperingGarden: RealGarden ? 'component' : 'markers', wishingTree: RealWishing ? 'component' : 'markers' };

const DEG = Math.PI / 180;

/** A few warm sprite glows (additive points; no light). */
function Glows({ at, size = 1.3, colour = '#ffc27a', opacity = 0.5 }: { at: [number, number, number][]; size?: number; colour?: string; opacity?: number }) {
  const points = useMemo(() => {
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3));
    const mat = new THREE.PointsMaterial({ map: glowTexture(), size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, color: colour });
    return new THREE.Points(geo, mat);
  }, [at, size, colour, opacity]);
  useEffect(() => () => { points.geometry.dispose(); (points.material as THREE.Material).dispose(); }, [points]);
  return <primitive object={points} />;
}

/* ---------- the Whispering Garden ---------- */

function GardenMarkers({ slots }: { slots: GardenSlot[] }) {
  const m = useMemo(() => ({
    wood: createTownMaterial('deodar-aged'), stone: createTownMaterial('stone-wall'), roof: createTownMaterial('slate-roof'),
    iron: createTownMaterial('iron-wrought'), flame: createEmissiveMaterial('lamp-flame'),
    needles: new THREE.MeshStandardMaterial({ color: '#2c4a36', roughness: 0.95 }), snow: new THREE.MeshStandardMaterial({ color: '#e9eef4', roughness: 0.9 }),
  }), []);
  const glows = useMemo(() => slots.filter((s) => s.kind === 'lantern_glow').map((s) => [s.x, 1.25, s.z] as [number, number, number]), [slots]);
  return (
    <group name="whispering-garden-markers">
      {slots.map((s, i) => {
        const rot = (s.rot ?? 0) * DEG;
        switch (s.kind) {
          case 'stone_seat':
            return <mesh key={i} position={[s.x, 0.2, s.z]} rotation={[0, i * 1.7, 0]} scale={[1, 0.55, 0.85]} material={m.stone}><dodecahedronGeometry args={[0.38, 0]} /></mesh>;
          case 'sheltered_bench':
            return (
              <group key={i} position={[s.x, 0, s.z]} rotation={[0, rot, 0]}>
                <mesh position={[0, 0.45, 0]} material={m.wood}><boxGeometry args={[1.5, 0.08, 0.45]} /></mesh>
                <mesh position={[0, 0.8, -0.22]} material={m.wood}><boxGeometry args={[1.5, 0.6, 0.06]} /></mesh>
                {[-0.68, 0.68].map((x) => <mesh key={x} position={[x, 0.95, -0.25]} material={m.wood}><boxGeometry args={[0.08, 1.9, 0.08]} /></mesh>)}
                <mesh position={[0, 1.95, -0.05]} rotation={[0.35, 0, 0]} material={m.roof}><boxGeometry args={[1.8, 0.05, 0.8]} /></mesh>
              </group>
            );
          case 'storyteller_chair':
            return (
              <group key={i} position={[s.x, 0, s.z]} rotation={[0, rot, 0]}>
                <mesh position={[0, 0.48, 0]} material={m.wood}><boxGeometry args={[0.6, 0.08, 0.55]} /></mesh>
                <mesh position={[0, 1.0, -0.25]} material={m.wood}><boxGeometry args={[0.6, 1.0, 0.07]} /></mesh>
                {[[-0.26, 0.22], [0.26, 0.22], [-0.26, -0.22], [0.26, -0.22]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.24, z]} material={m.wood}><boxGeometry args={[0.06, 0.48, 0.06]} /></mesh>)}
              </group>
            );
          case 'lantern_glow':
            return (
              <group key={i} position={[s.x, 0, s.z]}>
                <mesh position={[0, 0.6, 0]} material={m.iron}><cylinderGeometry args={[0.03, 0.04, 1.2, 6]} /></mesh>
                <mesh position={[0, 1.25, 0]} material={m.flame}><boxGeometry args={[0.16, 0.22, 0.16]} /></mesh>
              </group>
            );
          case 'deodar':
            return (
              <group key={i} position={[s.x, 0, s.z]} scale={0.9 + (i % 3) * 0.12}>
                <mesh position={[0, 0.8, 0]} material={m.wood}><cylinderGeometry args={[0.12, 0.2, 1.6, 6]} /></mesh>
                {[0, 1, 2].map((k) => <mesh key={k} position={[0, 2.2 + k * 1.3, 0]} material={m.needles}><coneGeometry args={[1.6 - k * 0.45, 2.2, 8]} /></mesh>)}
              </group>
            );
          case 'snowy_shrub':
            return <mesh key={i} position={[s.x, 0.35, s.z]} scale={[1.1, 0.7, 1]} material={m.snow}><icosahedronGeometry args={[0.6, 1]} /></mesh>;
          default:
            return null;
        }
      })}
      <Glows at={glows} size={1.1} opacity={0.45} />
    </group>
  );
}

/** The Whispering Garden: the garden agent's component when present, else its slot markers. */
export function WhisperingGardenSlot({ slots }: { slots: GardenSlot[] }) {
  const markers = <GardenMarkers slots={slots} />;
  if (!RealGarden) return markers;
  return <Suspense fallback={markers}><RealGarden slots={slots} /></Suspense>;
}

/* ---------- the wishing tree ---------- */

function WishingMarkers({ slot, ring, board }: Pick<WishingTreeData, 'slot' | 'ring' | 'board'>) {
  const m = useMemo(() => ({
    bark: createTownMaterial('deodar-aged'), wood: createTownMaterial('wood-polished-walnut'),
    crown: new THREE.MeshStandardMaterial({ color: '#5d6b48', roughness: 1, transparent: true, opacity: 0.85 }),
    ribbon: new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.7 }), ringMat: new THREE.MeshBasicMaterial({ color: '#c9a66b', transparent: true, opacity: 0.55, depthWrite: false }),
  }), []);
  const ribbons = useMemo(() => Array.from({ length: 24 }, (_, i) => {
    const a = i * 2.399963, r = slot.crown / 2 * (0.55 + 0.35 * ((i * 0.618) % 1));
    return [slot.x + Math.cos(a) * r, 2.0 + (i % 5) * 0.25, slot.z + Math.sin(a) * r] as [number, number, number];
  }), [slot]);
  const trunkH = slot.height * 0.42;
  return (
    <group name="wishing-tree-markers">
      <mesh position={[slot.x, trunkH / 2, slot.z]} material={m.bark}><cylinderGeometry args={[0.32, 0.5, trunkH, 8]} /></mesh>
      <mesh position={[slot.x, trunkH + (slot.height - trunkH) / 2, slot.z]} scale={[1, (slot.height - trunkH) / slot.crown, 1]} material={m.crown}><icosahedronGeometry args={[slot.crown / 2, 1]} /></mesh>
      {ribbons.map((p, i) => <mesh key={i} position={p} material={m.ribbon}><boxGeometry args={[0.05, 0.5, 0.05]} /></mesh>)}
      <mesh position={[ring.centre[0], 0.045, ring.centre[1]]} rotation={[-Math.PI / 2, 0, 0]} material={m.ringMat}><ringGeometry args={[ring.r - 0.12, ring.r, 64]} /></mesh>
      <group position={[board.x, 0, board.z]} rotation={[0, board.rot * DEG, 0]}>
        {[-0.7, 0.7].map((x) => <mesh key={x} position={[x, 0.8, 0]} material={m.wood}><boxGeometry args={[0.1, 1.6, 0.1]} /></mesh>)}
        <mesh position={[0, 1.35, 0.03]} material={m.wood}><boxGeometry args={[1.6, 0.9, 0.06]} /></mesh>
      </group>
    </group>
  );
}

/** The wishing tree: the Christmas tree agent's component when present, else its markers. */
export function WishingTreeSlot(props: Pick<WishingTreeData, 'slot' | 'ring' | 'board'>) {
  const markers = <WishingMarkers {...props} />;
  if (!RealWishing) return markers;
  return <Suspense fallback={markers}><RealWishing {...props} /></Suspense>;
}
