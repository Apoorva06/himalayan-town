/**
 * The town room (S01): guests see each other walk.
 *
 * The server keeps one position per guest, checks every move (acceptMove), and sends
 * everyone's positions to everyone 12 times a second. Names are sent separately, only
 * when someone joins, leaves or reconnects. A guest whose connection drops keeps their
 * place for 20 seconds.
 */
import { Room } from '@colyseus/core';
import type { Client } from '@colyseus/core';
import { MAX_PLAYERS, RECONNECT_SECONDS, SNAPSHOT_HZ, acceptMove, round2, sanitizeName } from '../src/net/protocol.ts';
import type { Roster, Snapshot } from '../src/net/protocol.ts';

type Guest = { name: string; x: number; z: number; h: number; m: 0 | 1; t: number; connected: boolean };

const SPAWN = { x: 0, z: 46 }; // welcome garden; spread out so arrivals don't stack

export const stats = { moves: 0, rejected: 0, snapshots: 0, bytesOut: 0 };

export class TownRoom extends Room {
  maxClients = MAX_PLAYERS;
  guests = new Map<string, Guest>();

  onCreate() {
    this.onMessage('move', (client: Client, m: unknown) => {
      const g = this.guests.get(client.sessionId);
      if (!g) return;
      const now = Date.now();
      const ok = acceptMove(g, m, now);
      stats.moves++;
      if (!ok) {
        stats.rejected++;
        return;
      }
      Object.assign(g, ok, { t: now });
    });
    this.onMessage('ping', (client: Client, t: unknown) => client.send('pong', t));
    // the browser says hello once its handlers are ready; anything sent earlier could be missed
    this.onMessage('hello', (client: Client) => {
      const g = this.guests.get(client.sessionId);
      if (g) client.send('welcome', { id: client.sessionId, x: g.x, z: g.z, h: g.h });
      client.send('roster', this.roster());
    });
    this.clock.setInterval(() => this.sendSnapshot(), 1000 / SNAPSHOT_HZ);
  }

  onJoin(client: Client, options?: { name?: unknown }) {
    const n = this.guests.size;
    const a = n * 2.39996; // golden-angle spiral
    const r = 1.2 * Math.sqrt(n);
    this.guests.set(client.sessionId, {
      name: sanitizeName(options?.name), x: round2(SPAWN.x + r * Math.cos(a)), z: round2(SPAWN.z + r * Math.sin(a)),
      h: Math.PI, m: 0, t: Date.now(), connected: true,
    });
    this.sendRoster(); // the newcomer gets theirs in reply to 'hello'
  }

  async onDrop(client: Client) {
    const g = this.guests.get(client.sessionId);
    if (g) g.connected = false;
    this.sendRoster();
    try {
      await this.allowReconnection(client, RECONNECT_SECONDS);
      this.markBack(client.sessionId);
    } catch {
      // not back in time (or the room is closing): onLeave removes the guest
    }
  }

  onReconnect(client: Client) {
    this.markBack(client.sessionId);
  }

  markBack(id: string) {
    const g = this.guests.get(id);
    if (!g || g.connected) return;
    g.connected = true;
    g.t = Date.now();
    this.sendRoster();
  }

  onLeave(client: Client) {
    this.guests.delete(client.sessionId);
    this.sendRoster();
  }

  roster(): Roster {
    const roster: Roster = {};
    for (const [id, g] of this.guests) if (g.connected) roster[id] = g.name;
    return roster;
  }

  sendRoster() {
    this.broadcast('roster', this.roster());
  }

  sendSnapshot() {
    if (this.guests.size < 2) return; // nobody to show anybody
    const snap: Snapshot = { p: [] };
    for (const [id, g] of this.guests) if (g.connected) snap.p.push([id, round2(g.x), round2(g.z), round2(g.h), g.m]);
    stats.snapshots++;
    stats.bytesOut += JSON.stringify(snap).length * this.clients.length; // rough upper bound (msgpack is smaller)
    this.broadcast('snap', snap);
  }
}
