/**
 * Room server for the town (S01). Start it with `npm run mp:server` from the project root
 * (or `node index.ts` here). Port 2567; the dev and preview servers forward /mp to it.
 */
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOM_NAME } from '../src/net/protocol.ts';
import { TownRoom, stats } from './room.ts';

export async function startServer(port = Number(process.env.MP_PORT ?? 2567)) {
  const server = new Server({ transport: new WebSocketTransport() });
  server.define(ROOM_NAME, TownRoom);
  await server.listen(port);
  return server;
}

if (import.meta.main) {
  const server = await startServer();
  console.log('Town room server listening on port', process.env.MP_PORT ?? 2567);
  // every 30 s: traffic and CPU, for S01.6
  let last = { ...stats, cpu: process.cpuUsage(), at: Date.now() };
  setInterval(() => {
    const now = Date.now();
    const secs = (now - last.at) / 1000;
    const cpu = process.cpuUsage(last.cpu);
    console.log(`[stats] moves/s ${((stats.moves - last.moves) / secs).toFixed(1)}, rejected ${stats.rejected - last.rejected}, ` +
      `out ~${((stats.bytesOut - last.bytesOut) / secs / 1024).toFixed(1)} KB/s, cpu ${(((cpu.user + cpu.system) / 1e6 / secs) * 100).toFixed(1)}%`);
    last = { ...stats, cpu: process.cpuUsage(), at: now };
  }, 30_000).unref();
  const stop = () => server.gracefullyShutdown(true);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
