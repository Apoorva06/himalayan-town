/**
 * MP-05…MP-07: a real room server and real clients (the browser library running in Node).
 * Covers T17's basics without a browser: two guests see each other, the server rejects
 * a teleport, and a dropped guest reconnects with the same identity.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { startServer } from '../../server/index';
import type { Roster, Snapshot } from '../../src/net/protocol';

const PORT = 2591;
let server: Awaited<ReturnType<typeof startServer>>;
const until = async (ok: () => boolean, ms = 4000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};

function watch(room: Room) {
  const seen = { snap: null as Snapshot | null, roster: {} as Roster, history: [] as Roster[] };
  room.onMessage('snap', (s: Snapshot) => (seen.snap = s));
  room.onMessage('roster', (r: Roster) => {
    seen.roster = r;
    seen.history.push(r);
  });
  room.onMessage('welcome', () => {});
  room.onMessage('pong', () => {});
  room.send('hello');
  return seen;
}

beforeAll(async () => {
  server = await startServer(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});

describe('room server', () => {
  it('MP-05 two guests see each other move; names are cleaned', async () => {
    const a = await new Client(`ws://localhost:${PORT}`).joinOrCreate('town', { name: 'Asha\u202e' });
    const b = await new Client(`ws://localhost:${PORT}`).joinOrCreate('town', { name: 'Ben' });
    const sa = watch(a);
    const sb = watch(b);
    await until(() => Object.keys(sa.roster).length === 2);
    expect(Object.values(sb.roster).sort()).toEqual(['Asha', 'Ben']);
    await until(() => (sb.snap?.p.length ?? 0) === 2);

    const start = sb.snap!.p.find(([id]) => id === a.sessionId)!;
    a.send('move', { x: start[1] + 0.5, z: start[2], h: 1, m: 1 });
    await until(() => sb.snap!.p.some(([id, x]) => id === a.sessionId && Math.abs(x - (start[1] + 0.5)) < 0.01));

    // a teleport across the town is refused; the old position stays
    a.send('move', { x: -50, z: -70, h: 0, m: 1 });
    await new Promise((r) => setTimeout(r, 250));
    const now = sb.snap!.p.find(([id]) => id === a.sessionId)!;
    expect(now[1]).toBeCloseTo(start[1] + 0.5, 2);

    await a.leave();
    await until(() => Object.keys(sb.roster).length === 1);
    await b.leave();
  });

  it('MP-06 a dropped guest reconnects as the same person', async () => {
    const a = await new Client(`ws://localhost:${PORT}`).joinOrCreate('town', { name: 'Chitra' });
    const b = await new Client(`ws://localhost:${PORT}`).joinOrCreate('town', { name: 'Dev' });
    watch(a);
    const sb = watch(b);
    await until(() => Object.keys(sb.roster).length === 2);
    a.reconnection.minUptime = 0; // the test drops straight after joining
    let reconnected = false;
    a.onReconnect(() => (reconnected = true));
    void a.leave(false); // close without consent: the server treats it as a drop (this promise never settles)
    await until(() => reconnected, 8000);
    await until(() => sb.roster[a.sessionId] === 'Chitra');
    expect(sb.history.some((r) => !(a.sessionId in r))).toBe(true); // hidden while away
    await a.leave();
    await b.leave();
  }, 15000);

  it('MP-07 round trip on this machine', async () => {
    const a = await new Client(`ws://localhost:${PORT}`).joinOrCreate('town', { name: 'Esha' });
    let rtt = NaN;
    a.onMessage('pong', (t: number) => (rtt = performance.now() - t));
    a.onMessage('roster', () => {});
    a.onMessage('welcome', () => {});
    a.send('ping', performance.now());
    await until(() => !Number.isNaN(rtt));
    expect(rtt).toBeLessThan(100);
    await a.leave();
  });
});
