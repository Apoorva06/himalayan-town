/**
 * Load test for the room server (S01.6): N simulated guests walk around and measure
 * what each one receives, plus round-trip time.
 *
 *   node tools/mp/bots.ts [guests=30] [seconds=60] [endpoint=ws://localhost:2567]
 *
 * Start the server first (npm run mp:server); it prints its own CPU and traffic every 30 s.
 */
import { Client } from '@colyseus/sdk';
import { pack } from 'msgpackr';

const [n = '30', secs = '60', endpoint = 'ws://localhost:2567'] = process.argv.slice(2);
const N = Number(n);
const rooms = [];
let bytes = 0;
let snaps = 0;
const rtts: number[] = [];
for (let i = 0; i < N; i++) {
  const room = await new Client(endpoint).joinOrCreate('town', { name: `Bot ${i + 1}` });
  room.onMessage('snap', (s) => { snaps++; bytes += pack(s).length; });
  room.onMessage('roster', () => {});
  room.onMessage('welcome', () => {});
  room.onMessage('pong', (t: number) => rtts.push(performance.now() - t));
  room.send('hello');
  const me = { x: (Math.random() - 0.5) * 20, z: 30 - Math.random() * 40, h: Math.random() * 6 };
  setInterval(() => {
    me.h += (Math.random() - 0.5) * 0.4;
    me.x = Math.max(-60, Math.min(60, me.x + Math.sin(me.h) * 4.5 / 12));
    me.z = Math.max(-80, Math.min(58, me.z + Math.cos(me.h) * 4.5 / 12));
    room.send('move', { x: me.x, z: me.z, h: me.h, m: 1 });
  }, 1000 / 12);
  setInterval(() => room.send('ping', performance.now()), 2000);
  rooms.push(room);
}
console.log(`${N} guests connected; running ${secs} s…`);
const t0 = performance.now();
await new Promise((r) => setTimeout(r, Number(secs) * 1000));
const dt = (performance.now() - t0) / 1000;
rtts.sort((a, b) => a - b);
console.log(`per guest: ${(bytes / N / dt / 1024).toFixed(1)} KB/s down (msgpack payloads), ${(snaps / N / dt).toFixed(1)} snapshots/s`);
console.log(`round trip: median ${rtts[Math.floor(rtts.length / 2)].toFixed(1)} ms, 95% ${rtts[Math.floor(rtts.length * 0.95)].toFixed(1)} ms (same machine)`);
for (const r of rooms) await r.leave();
process.exit(0);
