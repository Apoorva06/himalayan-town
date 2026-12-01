/**
 * Other guests in the town (S01): one simple avatar with a name tag per person.
 * Positions come from the small per-frame buffers in client.ts; React re-renders only
 * when someone joins or leaves.
 */
import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { Avatar } from '../player/Avatar';
import { input, player } from '../player/input';
import { DELAY_MS, sampleAt } from './interpolate';
import { ensureMultiplayer, netInfo, remotes, useNet } from './client';

const PARAMS = new URLSearchParams(window.location.search);
/** Multiplayer is off unless the page is opened with ?mp=1 (optionally &name=Asha). */
export const MP_ON = PARAMS.get('mp') === '1';

function RemoteGuest({ id, name }: { id: string; name: string }) {
  const body = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const walk = useRef(0);
  useFrame((_, dt) => {
    const buf = remotes.get(id);
    const s = buf && sampleAt(buf, performance.now() - DELAY_MS);
    body.current.visible = !!s;
    if (!s) return;
    body.current.position.set(s.x, 0, s.z);
    body.current.rotation.y = s.h;
    walk.current += s.m ? Math.min(dt, 0.05) * 8 : 0;
    const swing = s.m ? Math.sin(walk.current) * 0.6 : 0;
    legL.current.rotation.x = swing;
    legR.current.rotation.x = -swing;
  });
  return (
    <group ref={body} visible={false}>
      <Avatar legL={legL} legR={legR} />
      <Billboard position={[0, 2.55, 0]}>
        <Text fontSize={0.32} color="#ffffff" outlineWidth={0.03} outlineColor="#2b2140" anchorX="center">{name}</Text>
      </Billboard>
    </group>
  );
}

/** Inside the Canvas: draws everyone else. (The connection is owned by MultiplayerStatus, outside the
 * Canvas, because React may hide and re-show 3D content while something loads, re-running its effects.) */
export function RemoteGuests() {
  const roster = useNet((s) => s.roster);
  return (
    <>
      {Object.entries(roster).filter(([id]) => id !== netInfo.selfId).map(([id, name]) => <RemoteGuest key={id} id={id} name={name} />)}
    </>
  );
}

const STATUS_TEXT = { off: 'off', connecting: 'connecting…', connected: 'connected', reconnecting: 'reconnecting…', failed: 'not connected' };

/** Outside the Canvas: a small status line, e.g. "Multiplayer: connected · 3 in town". */
export function MultiplayerStatus() {
  const { status, roster, error } = useNet();
  useEffect(() => {
    const moving = () => Math.abs(input.forward + input.joyForward) > 0.05;
    const source = { get x() { return player.x; }, get z() { return player.z; }, get heading() { return player.heading; }, moving };
    void ensureMultiplayer(source, { name: PARAMS.get('name') ?? undefined });
    // the connection lasts as long as the page; closing the tab ends it
  }, []);
  const count = Object.keys(roster).length;
  const style: CSSProperties = {
    position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', padding: '6px 10px', borderRadius: 8, background: '#1d1b3acc',
    color: status === 'connected' ? '#bfe8b0' : status === 'failed' ? '#ffb3a7' : '#f3e9d8', fontFamily: 'system-ui, sans-serif', fontSize: 13,
  };
  return (
    <div style={style} data-testid="mp-status" data-status={status} data-count={count} title={error}>
      Multiplayer: {STATUS_TEXT[status]}{status === 'connected' ? ` · ${count} in town` : ''}
    </div>
  );
}
