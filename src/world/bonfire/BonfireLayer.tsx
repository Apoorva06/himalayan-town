/**
 * The two bonfires as one layer: used inside the town (&bonfire=1, until the user approves) and by the isolated previews.
 * Lays out both fires for the arrangement shown, draws them with their clearings and library vegetation, registers their
 * colliders (shared collision world), seats (shared seat registry), light sources (shared light pool) and sound (shared
 * audio engine). Quality follows the town's Picture quality setting.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { useSettings } from '../../app/settings/store';
import { townMap } from '../town/houseAssets';
import { setExtraColliders } from '../../physics/extraColliders';
import type { LightDirector } from '../town/lightDirector';
import { BONFIRES, fireColliders, layoutFire, tierFor, type FireLayout, type Quality, type Variant } from './config';
import { Bonfire, bonfireStats } from './Bonfire';
import { ClearingVegetation, clearingVegStats } from './ClearingVegetation';
import { SeatInteraction } from './SeatInteraction';
import { BonfireAudio, bonfireAudioStats } from './BonfireAudio';
import type { FireSource } from './light';
import type { MapLoader } from './materials';
import { playerSeat, allSeats, occupantOf } from '../../player/seat';
import { player } from '../../player/input';
import { rigStats } from '../../player/RigBody';

export interface BonfireLayerProps {
  variant: Variant;
  townPaths: { points: [number, number][]; width: number; kind?: string }[];
  director?: LightDirector | null;
  /** which fires (default both) */
  only?: string[];
  effects?: boolean;
  listener?: 'player' | 'camera';
  water?: { x: number; z: number } | null;
  quality?: Quality;
}

const load: MapLoader = (set, role) => townMap(set, role);

export function useFireLayouts(variant: Variant, only?: string[]): FireLayout[] {
  return useMemo(() => BONFIRES.fires.filter((f) => !only || only.includes(f.id)).map((f) => layoutFire(f, variant)).filter((l): l is FireLayout => !!l),
    [variant, only?.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function BonfireLayer({ variant, townPaths, director, only, effects = true, listener = 'player', water = null, quality }: BonfireLayerProps) {
  const setting = useSettings((s) => s.quality) as Quality;
  const q = quality ?? setting;
  const tier = tierFor(q);
  const layouts = useFireLayouts(variant, only);
  // colliders into the shared collision world (fire, seats, stones, stack, branches, trunks; trunks are camera solids too)
  useEffect(() => {
    for (const l of layouts) { const c = fireColliders(l); setExtraColliders(`bonfire:${l.def.id}`, { boxes: c.boxes, circles: c.circles }); }
    return () => { for (const l of layouts) setExtraColliders(`bonfire:${l.def.id}`, null); };
  }, [layouts]);
  const onLight = useCallback((id: string, s: FireSource | null) => { director?.setVirtual(`bonfire:${id}`, s ? [s] : []); }, [director]);
  useEffect(() => {
    (window as unknown as { __bonfire?: unknown }).__bonfire = {
      layouts: () => layouts.map((l) => ({ id: l.def.id, x: l.x, z: l.z, yaw: l.yaw, seats: l.seats, ring: l.ring.r })),
      stats: bonfireStats, veg: clearingVegStats, audio: bonfireAudioStats, rig: rigStats,
      seat: () => ({ phase: playerSeat.phase, seat: playerSeat.seat?.id ?? null, gesture: playerSeat.gesture, pending: playerSeat.pending }),
      occupancy: () => allSeats().map((s) => ({ id: s.id, who: occupantOf(s.id) })),
      /** test only: put the visitor (the light pool's focus) somewhere without walking there */
      focus: (x: number, z: number) => { player.x = x; player.z = z; },
    };
  }, [layouts]);
  return (
    <group name="bonfires">
      {layouts.map((l) => <Bonfire key={l.def.id} layout={l} tier={tier} load={load} townPaths={townPaths} onLight={onLight} effects={effects} />)}
      <ClearingVegetation layouts={layouts} quality={q} />
      <SeatInteraction layouts={layouts} />
      <BonfireAudio layouts={layouts} listener={listener} water={water} />
    </group>
  );
}
