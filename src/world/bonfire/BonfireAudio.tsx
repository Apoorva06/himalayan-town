/**
 * The fires' sound through the town's one audio engine (townAudio). Starts on the visitor's first click or key (browser
 * rule). If no other part of the town has set a soundscape (the venue life layer does, with ?anim=town), this keeps the
 * engine's listener at the visitor itself, with no outdoor beds of its own: the bonfire adds only its own sounds.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { townAudio, unlockOnGesture } from '../../anim/town/TownSound';
import { activeGround } from '../town/ground';

/** Inside the Whispering Garden (its ellipse, with a 2 m margin)? Pure. */
export function inQuietGarden(x: number, z: number): boolean {
  const g = activeGround().whisperingGarden;
  if (!g) return false;
  const [cx, cz] = g.centre, [rx, rz] = g.radius as [number, number];
  return ((x - cx) / (rx + 2)) ** 2 + ((z - cz) / (rz + 2)) ** 2 <= 1;
}
import type { Voice } from '../../audio/engine';
import { animUniforms } from '../../anim/town';
import { player } from '../../player/input';
import type { FireLayout } from './config';
import { CRACKLE_POOLS, due, timeline, type FireSoundEvent, type Timeline } from './sound';
import { bonfireStats } from './Bonfire';

export const bonfireAudioStats = { unlocked: false, played: { crackle: 0, pop: 0, settle: 0, hiss: 0 } as Record<string, number>, beds: 0, lastDistance: {} as Record<string, number> };

interface Bed { id: string; sound: string; pos: { x: number; z: number }; gainDb: number; ref: number; roll: number; reach: number; voice: Voice | null }

export function BonfireAudio({ layouts, listener = 'player', water = null }: {
  layouts: FireLayout[];
  /** where the ears are: the visitor (town) or the camera (previews) */
  listener?: 'player' | 'camera';
  /** the spring's water (previews only; in the town the stream plays its own) */
  water?: { x: number; z: number } | null;
}) {
  const { camera } = useThree();
  const state = useRef({ tls: new Map<string, Timeline>(), out: [] as FireSoundEvent[], owns: false });
  const beds = useMemo<Bed[]>(() => {
    const list: Bed[] = [];
    for (const l of layouts) {
      const a = l.def.audio;
      list.push({ id: `${l.def.id}:bed`, sound: l.def.purpose === 'gather' ? 'fire.bonfire.large' : 'fire.bonfire.small', pos: { x: l.x, z: l.z }, gainDb: a.bedGainDb, ref: a.refDistance, roll: a.rolloff, reach: a.maxDistance, voice: null });
      if (a.wind) list.push({ id: `${l.def.id}:wind`, sound: 'amb.wind.deodar_gusty', pos: { x: l.x, z: l.z }, gainDb: -22, ref: 8, roll: 0.6, reach: a.maxDistance + 10, voice: null });
    }
    if (water) {
      list.push({ id: 'spring:trickle', sound: 'water.spring.trickle', pos: water, gainDb: -12, ref: 3, roll: 1, reach: 20, voice: null });
      list.push({ id: 'spring:stream', sound: 'water.stream.calm', pos: { x: water.x + 1.5, z: water.z + 4 }, gainDb: -16, ref: 4, roll: 1, reach: 22, voice: null });
      list.push({ id: 'spring:forest', sound: 'amb.forest.winter_night', pos: water, gainDb: -22, ref: 10, roll: 0.5, reach: 30, voice: null });
    }
    return list;
  }, [layouts, water]);

  useEffect(() => {
    const off = unlockOnGesture(() => {
      bonfireAudioStats.unlocked = true;
      for (const id of [...CRACKLE_POOLS, 'fire.pop', 'fire.settle', 'fire.hiss']) void townAudio.load(id);
    });
    (window as unknown as { __bonfireAudio?: unknown }).__bonfireAudio = { stats: bonfireAudioStats, unlock: () => townAudio.unlock().then(() => { bonfireAudioStats.unlocked = true; }), engine: townAudio };
    return () => { off(); for (const b of beds) { b.voice?.stop(0.5); b.voice = null; } };
  }, [beds]);

  const fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const ctx = townAudio.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const s = state.current;
    const ear = listener === 'player' ? { x: player.x, z: player.z } : { x: camera.position.x, z: camera.position.z };
    camera.getWorldDirection(fwd);
    // keep the engine's listener on the visitor when nothing else drives it
    const hasScape = !!(townAudio as unknown as { cfg: unknown }).cfg;
    if (!hasScape) {
      const l = ctx.listener, now = ctx.currentTime;
      if (l.positionX) {
        l.positionX.setTargetAtTime(ear.x, now, 0.03); l.positionY.setTargetAtTime(1.6, now, 0.03); l.positionZ.setTargetAtTime(ear.z, now, 0.03);
        l.forwardX.setTargetAtTime(fwd.x, now, 0.03); l.forwardY.setTargetAtTime(0, now, 0.03); l.forwardZ.setTargetAtTime(fwd.z, now, 0.03);
      } else { l.setPosition(ear.x, 1.6, ear.z); l.setOrientation(fwd.x, 0, fwd.z, 0, 1, 0); }
    }
    // the Whispering Garden is a quiet zone: no fire is heard inside it (the main fire's 24 m reach touched its south-west
    // edge at 20 m; stabilisation check, 8 Dec 2026)
    const hush = inQuietGarden(ear.x, ear.z);
    // beds: started when within reach, stopped (faded) beyond it
    let nb = 0;
    for (const b of beds) {
      const d = hush ? Infinity : Math.hypot(ear.x - b.pos.x, ear.z - b.pos.z);
      if (d < b.reach && !b.voice) b.voice = townAudio.play(b.sound, { bus: 'ambient', loop: true, pos: b.pos, gainDb: b.gainDb, refDistance: b.ref, rolloffFactor: b.roll });
      else if (d > b.reach + 4 && b.voice) { b.voice.stop(1.5); b.voice = null; }
      if (b.voice) nb++;
    }
    bonfireAudioStats.beds = nb;
    // generative one-shots, scheduled 0.25 s ahead on the audio clock
    const now = ctx.currentTime;
    for (const l of layouts) {
      const a = l.def.audio;
      const d = Math.hypot(ear.x - l.x, ear.z - l.z);
      bonfireAudioStats.lastDistance[l.def.id] = d;
      let tl = s.tls.get(l.def.id);
      if (!tl) { tl = timeline(now, (l.x * 1000) ^ (animUniforms.uTime.value * 1e3), a); s.tls.set(l.def.id, tl); }
      if (hush || d > a.maxDistance) { tl.nextCrackle = Math.max(tl.nextCrackle, now + 0.5); tl.nextPop = Math.max(tl.nextPop, now + 1); continue; }
      const heat = bonfireStats[l.def.id]?.flicker ?? 1;
      for (const e of due(tl, now + 0.25, a, heat, l.def.fire.coalRadius * 1.2, s.out)) {
        townAudio.play(e.sound, { bus: 'ambient', when: Math.max(now, e.t), pos: { x: l.x + e.dx, z: l.z + e.dz }, gainDb: e.gainDb, rate: e.rate, refDistance: a.refDistance, rolloffFactor: a.rolloff });
        bonfireAudioStats.played[e.kind]++;
      }
    }
  });
  return null;
}
