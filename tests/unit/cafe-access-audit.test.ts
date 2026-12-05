/**
 * International café access audit (2 Dec 2026): doorways, diagonal approaches and floor clearance, measured with the real
 * collision data and the real movement rule (Player.tsx: try the full step, then x only, then z only).
 * AUDIT=1 also writes docs/cafe/v6/clearance.svg (free floor at the current and at a candidate avatar radius).
 */
import { describe, expect, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { BOXES, ROUNDED, CIRCLES, PLAYER_R, type Box, type Circle } from '../../src/physics/collision';
import { IC_WALLS as WALLS } from '../../src/world/config/internationalCafe';
import { IC, IC_OUTER, IC_WALLS, ROOM, toWorld } from '../../src/world/config/internationalCafe';
import { slideMove } from '../../src/physics/move';

/** The same tests as blocked(), for any radius, with the café walls either square-cornered (as now) or rounded. */
function makeBlocked(r: number, roundWalls: boolean) {
  const walls = new Set(IC_WALLS);
  // the town now rounds the café walls; for the 'square' variant they are taken back out of ROUNDED and tested as boxes
  const boxes: Box[] = [...BOXES, ...(roundWalls ? [] : WALLS)];
  const rounded: Box[] = ROUNDED.filter((b) => roundWalls || !walls.has(b));
  return (x: number, z: number) => {
    for (const b of boxes) if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    for (const b of rounded) { const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ); if (dx * dx + dz * dz < r * r) return true; }
    for (const c of CIRCLES as Circle[]) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < (c.r + r) ** 2) return true; }
    return false;
  };
}

/** Walks straight at a target with the app's rule; returns how many steps made no progress at all (a "stall"). */
function walk(blocked: (x: number, z: number) => boolean, from: [number, number], to: [number, number], steps = 400, slide = false) {
  let [x, z] = from, stalls = 0;
  const dt = 1 / 60, speed = 4.5;
  for (let i = 0; i < steps; i++) {
    const dx = to[0] - x, dz = to[1] - z, d = Math.hypot(dx, dz);
    if (d < 0.1) return { arrived: true, stalls };
    const sx = (dx / d) * speed * dt, sz = (dz / d) * speed * dt;
    if (slide) { const [nx, nz] = slideMove(x, z, sx, sz, blocked); if (nx === x && nz === z) stalls++; x = nx; z = nz; continue; }
    if (!blocked(x + sx, z + sz)) { x += sx; z += sz; } else if (!blocked(x + sx, z)) x += sx; else if (!blocked(x, z + sz)) z += sz; else stalls++;
  }
  return { arrived: false, stalls, at: [x, z] };
}

const DOORS = {
  front: { a: toWorld(IC.doors.main.span[0], 0).x, b: toWorld(IC.doors.main.span[1], 0).x, along: 'x', wall: IC_OUTER.maxZ - IC.wall / 2 },
  rear: { a: toWorld(IC.doors.rear.span[0], 0).x, b: toWorld(IC.doors.rear.span[1], 0).x, along: 'x', wall: IC_OUTER.minZ + IC.wall / 2 },
  balcony: { a: toWorld(0, IC.doors.balcony.span[0]).z, b: toWorld(0, IC.doors.balcony.span[1]).z, along: 'z', wall: IC_OUTER.maxX - IC.wall / 2 },
} as const;

/** Free width of a doorway at the middle of the wall, for a given blocked function. */
function laneWidth(blocked: (x: number, z: number) => boolean, door: (typeof DOORS)[keyof typeof DOORS]) {
  let free = 0;
  for (let s = door.a - 0.5; s <= door.b + 0.5; s += 0.01) if (!(door.along === 'x' ? blocked(s, door.wall) : blocked(door.wall, s))) free += 0.01;
  return +free.toFixed(2);
}

describe('International café access audit', () => {
  // 'now' = the town before the access audit: radius 0.45, square café wall corners, axis-only slides
  const now = makeBlocked(0.45, false);
  const report: string[] = [];

  it('uses a person-sized avatar radius in the town', () => { expect(PLAYER_R).toBe(0.3); });

  it('measures each doorway lane (current radius and a person-sized radius)', () => {
    for (const [name, d] of Object.entries(DOORS)) {
      const width = +(d.b - d.a).toFixed(2);
      const lane45 = laneWidth(now, d), lane30 = laneWidth(makeBlocked(0.3, true), d);
      report.push(`${name} door ${width} m: walkable lane ${lane45} m at r 0.45 (square corners), ${lane30} m at r 0.30 (rounded)`);
      expect(lane45).toBeGreaterThan(0);
    }
  });

  it('counts stalls on straight and diagonal approaches to the front door, both directions', () => {
    // a visitor steers like a person: lines up in front of the door, then walks through; plus true diagonal crossings
    const c = (DOORS.front.a + DOORS.front.b) / 2, w = IC_OUTER.maxZ - IC.wall / 2;
    const routes: [string, [number, number][]][] = [];
    for (const off of [0, 1.2, 2.5, -1.2, -2.5]) {
      routes.push([`in from ${off} m to the side`, [[c + off, w + 2.6], [c, w + 1.1], [c, w - 1.6]]]);
      routes.push([`out to ${off} m to the side`, [[c, w - 1.6], [c, w + 1.1], [c + off, w + 2.6]]]);
    }
    for (const s of [1, -1]) {
      // the walkthrough's route from the square: a 52-degree line straight through the door, no lining up
      routes.push([`diagonal in, 52 degrees (${s > 0 ? 'from the east' : 'from the west'})`, [[c + s * 2.7, w + 2.3], [c - s * 0.7, w - 2.1]]]);
      routes.push([`diagonal out, 52 degrees (${s > 0 ? 'to the east' : 'to the west'})`, [[c - s * 0.7, w - 2.1], [c + s * 2.7, w + 2.3]]]);
      routes.push([`diagonal in, 40 degrees (${s > 0 ? 'from the east' : 'from the west'})`, [[c + s * 1.3, w + 1.5], [c - s * 1.0, w - 1.4]]]);
      routes.push([`diagonal out, 40 degrees (${s > 0 ? 'to the east' : 'to the west'})`, [[c - s * 1.0, w - 1.4], [c + s * 1.3, w + 1.5]]]);
    }
    const variants = [['r 0.45 square, axis slides (now)', now, false], ['r 0.45 square, slideMove', now, true],
      ['r 0.30 rounded, slideMove', makeBlocked(0.3, true), true]] as const;
    for (const [label, variant, slide] of variants) {
      let stalls = 0, failed = 0;
      const bad: string[] = [];
      for (const [name, pts] of routes) {
        let ok = true, here = pts[0];
        for (const next of pts.slice(1)) { const r = walk(variant, here, next, 400, slide); stalls += r.stalls; if (!r.arrived) { ok = false; bad.push(`${name} (stopped at ${r.at?.map((v) => v.toFixed(2))})`); break; } here = next; }
        if (!ok) failed++;
      }
      report.push(`front door, ${routes.length} walks (straight and diagonal, in and out), ${label}: ${failed} did not get through, ${stalls} stalled frames`);
      if (bad.length) report.push(`   stuck: ${bad.join('; ')}`);
      // the town as it is (person-sized radius, rounded corners, slideMove): every walk must get through (4 Dec 2026)
      if (variant !== now) expect(bad).toEqual([]);
    }
  }, 60000);

  it('maps the free floor inside the café', () => {
    const variants = [makeBlocked(0.45, false), makeBlocked(0.3, true)];
    const area = [0, 0], step = 0.05, cells: string[] = [];
    const x0 = IC_OUTER.minX + IC.wall, x1 = IC_OUTER.maxX - IC.wall, z0 = IC_OUTER.minZ + IC.wall, z1 = IC_OUTER.maxZ - IC.wall;
    for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
      const f = variants.map((b) => !b(x + step / 2, z + step / 2));
      if (f[0]) area[0] += step * step;
      if (f[1]) area[1] += step * step;
      const colour = f[0] ? '#7fb37a' : f[1] ? '#e8c45a' : '#5a4a3c';
      cells.push(`<rect x="${((x - x0) * 60).toFixed(1)}" y="${((z - z0) * 60).toFixed(1)}" width="3.2" height="3.2" fill="${colour}"/>`);
    }
    const room = (x1 - x0) * (z1 - z0);
    report.push(`interior ${room.toFixed(1)} m²: walkable ${area[0].toFixed(1)} m² (${((area[0] / room) * 100).toFixed(0)}%) at r 0.45; ${area[1].toFixed(1)} m² (${((area[1] / room) * 100).toFixed(0)}%) at r 0.30`);
    if (process.env.AUDIT) {
      mkdirSync('docs/cafe/v6', { recursive: true });
      const w = (x1 - x0) * 60, h = (z1 - z0) * 60;
      writeFileSync('docs/cafe/v6/clearance.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h + 40}" font-family="sans-serif" font-size="13">` +
        `<rect width="100%" height="100%" fill="#fff"/>${cells.join('')}<text x="4" y="${h + 16}">Green: walkable now (avatar radius 0.45 m). Yellow: also walkable at 0.30 m (a 1.75 m adult) with rounded wall corners. Brown: furniture, walls and their margins.</text>` +
        `<text x="4" y="${h + 34}">International café interior seen from above, north at the top (front door at the bottom, bukhari upper middle, piano lower right).</text></svg>`);
    }
    if (process.env.AUDIT) writeFileSync('docs/cafe/v6/access-audit.txt', report.join('\n') + '\n');
    expect(area[1]).toBeGreaterThan(area[0]);
  }, 60000);
});

describe('the open door leaves', () => {
  it('open inwards, flat to the inside wall and clear of every door opening', async () => {
    const { DOOR_LEAVES } = await import('../../src/world/config/internationalCafe');
    const mid = (IC_OUTER.minZ + IC_OUTER.maxZ) / 2;
    const front = DOOR_LEAVES.filter((c) => c.z > mid), rear = DOOR_LEAVES.filter((c) => c.z < mid);
    // inside the room, against the wall: nothing in front of the doors outside
    for (const c of DOOR_LEAVES) expect(c.z < IC_OUTER.maxZ - IC.wall && c.z > IC_OUTER.minZ + IC.wall).toBe(true);
    expect(front.length).toBe(8);
    expect(rear.length).toBe(5);
    for (const c of front) expect(c.x < DOORS.front.a || c.x > DOORS.front.b).toBe(true);
    for (const c of rear) expect(c.x < DOORS.rear.a || c.x > DOORS.rear.b).toBe(true);
  });
});

describe('circulation inside the café', () => {
  // Corridor WIDTHS (empty and occupied chairs) are measured by tools/cafe/circulation.py (docs/cafe/v7/). The old fixed
  // standing points here sat right next to the furniture, so they reported the spot, not the route. This guards reachability.
  it('reaches a standing spot beside every seat, the counter, the fireside, the piano and every door from the front door', () => {
    const blocked = makeBlocked(PLAYER_R, true), step = 0.05;
    const x0 = IC_OUTER.minX - 1.5, z0 = IC_OUTER.minZ - 1.5, nx = Math.ceil((IC_OUTER.maxX - x0 + 2.5) / step), nz = Math.ceil((IC_OUTER.maxZ - z0 + 3) / step);
    const seen = new Uint8Array(nx * nz), queue: number[] = [];
    const sx = Math.round(((DOORS.front.a + DOORS.front.b) / 2 - x0) / step), sz = Math.round((IC_OUTER.maxZ + 1.0 - z0) / step);
    queue.push(sx * nz + sz); seen[sx * nz + sz] = 1;
    while (queue.length) {
      const id = queue.pop()!, ix = Math.floor(id / nz), iz = id % nz;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= nx || jz >= nz || seen[jx * nz + jz]) continue;
        seen[jx * nz + jz] = 1;
        if (!blocked(x0 + jx * step, z0 + jz * step)) queue.push(jx * nz + jz); else seen[jx * nz + jz] = 2;
      }
    }
    const reach = (x: number, z: number, within: number) => {
      for (let jx = Math.floor((x - within - x0) / step); jx <= Math.ceil((x + within - x0) / step); jx++)
        for (let jz = Math.floor((z - within - z0) / step); jz <= Math.ceil((z + within - z0) / step); jz++)
          if (Math.hypot(x0 + jx * step - x, z0 + jz * step - z) <= within && seen[jx * nz + jz] === 1) return true;
      return false;
    };
    // the active interior (the sitting room by default; ?cafe=classic in the browser)
    const f = (n: string) => ROOM.fixed.find((x) => x.name === n)!;
    const wide = new Set(ROOM.seats.filter((s) => s.kind === 'armchair' || s.kind === 'sofa').map((s) => s.id));
    const targets: [string, number, number][] = [
      ...ROOM.seats.map((s) => { const w = toWorld(s.x, s.z); return [s.id, w.x, w.z] as [string, number, number]; }),
      ['piano', toWorld(f('piano').x + f('piano').w / 2, 0).x, toWorld(0, f('piano').z - 0.6).z],
      ['balcony door', toWorld(IC.interior.w - 0.4, 0).x, toWorld(0, (IC.doors.balcony.span[0] + IC.doors.balcony.span[1]) / 2).z],
      ['rear door', toWorld((IC.doors.rear.span[0] + IC.doors.rear.span[1]) / 2, 0).x, toWorld(0, 0.45).z],
    ];
    // armchairs are 0.38 m circles: their standing spot is a little further out
    // (the sofa's seats are inside its box: their standing spot is in front of it)
    const missed = targets.filter(([n, x, z]) => !reach(x, z, n.includes('FIRE') || wide.has(n) ? 0.85 : 0.6)).map(([n]) => n);
    expect(missed).toEqual([]);
    // somewhere along the counter's front a visitor can stand to order (the stools leave one end free)
    const c = f('coffee counter'), front = toWorld(0, c.z + c.d + 0.35).z;
    const orderAt = Array.from({ length: Math.round(c.w / 0.1) + 1 }, (_, i) => toWorld(c.x + i * 0.1, 0).x).filter((x) => reach(x, front, 0.3));
    expect(orderAt.length, 'free places at the counter front').toBeGreaterThan(0);
  }, 60000);
});
