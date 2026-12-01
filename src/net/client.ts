/**
 * Browser side of multiplayer (S01). Only runs when the page is opened with `?mp=1`.
 *
 * - Joins the town room and sends our position 12 times a second (only when it changed,
 *   plus once a second as a heartbeat).
 * - Keeps a short history of everyone else's positions for smooth drawing (interpolate.ts).
 *   That per-frame data lives in plain objects, outside React; React only hears about
 *   joins, leaves and connection status (the small zustand store below).
 * - If the connection drops, the library reconnects automatically; the server keeps our
 *   place for 20 seconds.
 */
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { create } from 'zustand';
import { player, spawnOverride } from '../player/input';
import { SPAWN } from '../world/config/landmarks';
import { pushSample, type Sample } from './interpolate';
import { ROOM_NAME, SEND_HZ, round2, sanitizeName, type Move, type Roster, type Snapshot } from './protocol';

export type Status = 'off' | 'connecting' | 'connected' | 'reconnecting' | 'failed';

/** Per-frame data: sample buffers of other players, keyed by session id. */
export const remotes = new Map<string, Sample[]>();
export const netInfo = { selfId: '', roomId: '', rttMs: NaN, spawn: null as null | { x: number; z: number; h: number } };
// browser tests and the console can inspect the connection (only exists with ?mp=1)
(globalThis as Record<string, unknown>).__mp = { remotes, netInfo, player };

type NetState = { status: Status; roster: Roster; error: string };
export const useNet = create<NetState>(() => ({ status: 'off', roster: {}, error: '' }));

/** Same-origin endpoint: the dev and preview servers forward /mp to the room server. */
export function defaultEndpoint(loc: Pick<Location, 'protocol' | 'host'> = location): string {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/mp`;
}

type Source = { x: number; z: number; heading: number; moving: () => boolean };

let active: Promise<() => void> | null = null;

/** One connection per page: repeated calls (e.g. a component mounting twice) share it. */
export function ensureMultiplayer(source: Source, opts: { name?: string; endpoint?: string } = {}) {
  active ??= startMultiplayer(source, opts);
  return active;
}

export async function startMultiplayer(source: Source, opts: { name?: string; endpoint?: string } = {}) {
  useNet.setState({ status: 'connecting', error: '' });
  const client = new Client(opts.endpoint ?? defaultEndpoint());
  let room: Room;
  try {
    room = await client.joinOrCreate(ROOM_NAME, { name: sanitizeName(opts.name) });
  } catch (e) {
    useNet.setState({ status: 'failed', error: String((e as Error)?.message ?? e) });
    return () => {};
  }
  netInfo.selfId = room.sessionId;
  netInfo.roomId = room.roomId;
  room.reconnection.minUptime = 1000; // library default is 5 s; reconnect sooner after an early drop
  useNet.setState({ status: 'connected' });

  room.onMessage('welcome', (w: { id: string; x: number; z: number; h: number }) => {
    netInfo.selfId = w.id;
    netInfo.spawn = { x: w.x, z: w.z, h: w.h };
    if (!spawnOverride.value) {
      spawnOverride.value = { x: w.x, z: w.z, heading: w.h };
      if (player.x === SPAWN.x && player.z === SPAWN.z) Object.assign(player, spawnOverride.value); // not walking yet
    }
  });
  room.onMessage('roster', (r: Roster) => {
    for (const id of remotes.keys()) if (!(id in r)) remotes.delete(id);
    useNet.setState({ roster: r });
  });
  room.onMessage('snap', (s: Snapshot) => {
    const t = performance.now();
    for (const [id, x, z, h, m] of s.p) {
      if (id === netInfo.selfId) continue;
      let buf = remotes.get(id);
      if (!buf) remotes.set(id, (buf = []));
      pushSample(buf, { t, x, z, h, m });
    }
  });
  room.onMessage('pong', (t: number) => {
    const rtt = performance.now() - t;
    netInfo.rttMs = Number.isNaN(netInfo.rttMs) ? rtt : netInfo.rttMs * 0.8 + rtt * 0.2;
  });
  room.send('hello'); // handlers are ready: ask for the welcome and the guest list
  room.onDrop(() => useNet.setState({ status: 'reconnecting' }));
  room.onReconnect(() => useNet.setState({ status: 'connected' }));
  let closing = false;
  room.onLeave(() => {
    stop();
    if (!closing) useNet.setState({ status: 'failed', error: 'left the room' });
  });

  let lastSent: Move | null = null;
  let lastAt = 0;
  const sendTimer = setInterval(() => {
    if (useNet.getState().status !== 'connected') return;
    const move: Move = { x: round2(source.x), z: round2(source.z), h: round2(source.heading), m: source.moving() ? 1 : 0 };
    const now = performance.now();
    const same = lastSent && lastSent.x === move.x && lastSent.z === move.z && lastSent.h === move.h && lastSent.m === move.m;
    if (same && now - lastAt < 1000) return;
    room.send('move', move);
    lastSent = move;
    lastAt = now;
  }, 1000 / SEND_HZ);
  const pingTimer = setInterval(() => {
    if (useNet.getState().status === 'connected') room.send('ping', performance.now());
  }, 2000);

  function stop() {
    clearInterval(sendTimer);
    clearInterval(pingTimer);
  }
  return () => {
    closing = true;
    active = null;
    stop();
    void room.leave();
    remotes.clear();
    useNet.setState({ status: 'off', roster: {} });
  };
}
