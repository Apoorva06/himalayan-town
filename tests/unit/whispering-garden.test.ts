import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BENCH_DEPTH, COLLIDERS, GARDEN, blockedLocal, blockedWorld, colliders, gardenAnchors, gardenErrors, gardenLightSource, inQuietZone,
  irregularity, layoutSlotsToLocal, localToWorld, parseGardenConfig, resolveGarden, seatPolar, worldToLocal, type LayoutSlot, COLLIDERS_ANGITHI, routeWidth,
} from '../../src/world/config/whisperingGarden';
import { buildElements, conePlacements, edgeStones, lanternGeometry, pineCone } from '../../src/world/places/whisperingGarden/build';
import { reviewErrors } from '../../src/world/places/whisperingGarden/review';

const ROOT = path.resolve(__dirname, '../..');
const plan = JSON.parse(readFileSync(path.join(ROOT, 'docs/layout/proposal/drawing_plan.json'), 'utf-8')).whisperingGarden;
const localSlots: LayoutSlot[] = layoutSlotsToLocal(plan.slots, plan.centre);

describe('whispering garden: config', () => {
  it('parses and validates', () => {
    expect(gardenErrors(GARDEN)).toEqual([]);
    expect(() => parseGardenConfig({ ...GARDEN, seats: [] })).toThrow();
    expect(gardenErrors({ ...GARDEN, zone: { ...GARDEN.zone, musicAllowance: 0.3 } })[0]).toMatch(/quiet/);
    expect(gardenErrors({ ...GARDEN, seats: [{ ...GARDEN.seats[1], style: 'throne' }] }).join()).toMatch(/bench style/);
    expect(gardenErrors({ ...GARDEN, lightSource: { ...GARDEN.lightSource, lantern: 'nope' } }).join()).toMatch(/lightSource/);
  });

  it('is a quiet zone matching the layout block (music 0)', () => {
    expect(GARDEN.zone.zoneTags).toContain('quiet');
    expect(GARDEN.zone.musicAllowance).toBe(0);
    expect(plan.musicAllowance).toBe(0);
    expect(plan.quietZone).toBe(true);
    expect(GARDEN.layoutCentre).toEqual(plan.centre);
    // the adopted ellipse (user, 5 Dec): centre (0, -2.6) local, 10 x 7.5; it covers every seat
    expect(GARDEN.zone.centre).toEqual([0, -2.6]);
    expect(GARDEN.zone.radius).toEqual([10, 7.5]);
    const at = { x: plan.centre[0], z: plan.centre[1], rotY: 0.7 };
    const a = gardenAnchors(at).sound_quiet_zone;
    expect(a.musicAllowance).toBe(0);
    for (const s of gardenAnchors(at).seats) expect(inQuietZone(s.x, s.z, at)).toBe(true);
    const [fx, fz] = localToWorld(0, -2.6 + 7.6, at);
    expect(inQuietZone(fx, fz, at)).toBe(false);
  });

  it('matches the layout slots (config = drawing_plan minus the centre) and fills given slots', () => {
    const own = resolveGarden(), filled = resolveGarden(localSlots);
    expect(filled.seats.length).toBe(9);
    // the config follows the drawn slots, nudged at most 0.3 m / 4 degrees for irregularity (seatsNote)
    filled.seats.forEach((s, i) => {
      expect(s.kind).toBe(own.seats[i].kind);
      expect(Math.hypot(s.x - own.seats[i].x, s.z - own.seats[i].z)).toBeLessThan(0.31);
      expect(Math.abs(s.rot - own.seats[i].rot)).toBeLessThanOrEqual(4);
    });
    expect(Math.hypot(filled.storyteller.x - own.storyteller.x, filled.storyteller.z - own.storyteller.z)).toBeLessThan(0.02);
    expect(filled.lanterns.slice(0, 3).map((l) => [l.x, l.z])).toEqual(own.lanterns.slice(0, 3).map((l) => [l.x, l.z]));
    // bench styles stay different when slots move; pines, grass and cones are kept
    expect(new Set(filled.seats.filter((s) => s.style).map((s) => s.style)).size).toBe(4);
    expect(filled.plants).toEqual(GARDEN.plants); // pass 2: the garden's clusters replace the layout's tree and shrub slots
    // modelled pine cones: clusters under every blue pine, on the wall, on the log bench and a heap in the basket
    const cones = conePlacements(filled, GARDEN);
    expect(cones.length).toBeGreaterThanOrEqual(15);
    expect(cones.filter((c) => !c.dusted).length).toBeGreaterThanOrEqual(GARDEN.basket.cones);
    // a moved slot moves the seat
    const moved = resolveGarden(localSlots.map((s) => (s.kind === 'sheltered_bench' ? { ...s, x: s.x + 1 } : s)));
    expect(moved.seats[1].x).toBeCloseTo(own.seats[1].x + 1, 2);
  });
});

describe('whispering garden: an irregular semicircle', () => {
  it('no two neighbouring seats repeat the same angle step, spacing or turn', () => {
    const r = irregularity();
    expect(r.repeatedStep).toBe(false);
    expect(r.repeatedGap).toBe(false);
    expect(r.repeatedRot).toBe(false);
    // not a ring: the distances to the chair vary by more than 30 cm
    expect(Math.max(...r.distances) - Math.min(...r.distances)).toBeGreaterThan(0.3);
  });

  it('a symmetric ring is caught', () => {
    const ring = { ...resolveGarden(), seats: Array.from({ length: 7 }, (_, i) => {
      const a = (-60 + i * 20) * Math.PI / 180;
      return { kind: 'stone_seat' as const, x: 0.3 + 4 * Math.sin(a + Math.PI), z: -1.7 + 4 * Math.cos(a + Math.PI), rot: -60 + i * 20 };
    }) };
    const r = irregularity(ring);
    expect(r.repeatedStep || r.repeatedGap).toBe(true);
  });

  it('every listener faces the storyteller (within 35 degrees) and the chair faces the listeners', () => {
    const a = gardenAnchors();
    for (const l of a.listener_seats) {
      const want = Math.atan2(GARDEN.storyteller.x - l.x, GARDEN.storyteller.z - l.z);
      const diff = Math.abs(Math.atan2(Math.sin(want - l.facing), Math.cos(want - l.facing)));
      expect(diff).toBeLessThan(35 * Math.PI / 180);
    }
    const polar = seatPolar();
    // all seats lie behind the chair (the open side, +z, is towards the valley)
    expect(polar.every((p) => Math.abs(p.angle) > 90)).toBe(true);
    expect(a.storyteller_seat.facing).toBeCloseTo(Math.PI, 5);
    expect(a.listener_seats.length).toBeGreaterThanOrEqual(14);
  });
});

describe('whispering garden: colliders', () => {
  it('blockedWorld equals blockedLocal for any rotation (exact transform)', () => {
    let rnd = 7;
    const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
    for (const rotY of [0, 0.4, Math.PI / 2, 2.2, Math.PI, -1.1]) {
      const at = { x: -1.65, z: -34.5, rotY };
      for (let i = 0; i < 150; i++) {
        const lx = (rand() - 0.5) * 22, lz = (rand() - 0.5) * 18 - 3;
        const [wx, wz] = localToWorld(lx, lz, at);
        const [bx, bz] = worldToLocal(wx, wz, at);
        expect(bx).toBeCloseTo(lx, 9); expect(bz).toBeCloseTo(lz, 9);
        expect(blockedWorld(wx, wz, at, 0.3)).toBe(blockedLocal(lx, lz, 0.3));
      }
    }
  });

  it('matches three.js rotation.y (a bench box rotated in the scene)', () => {
    const s = GARDEN.seats[3]; // slate-roof bench
    const group = new THREE.Group(); group.position.set(5, 0, -20); group.rotation.y = 0.9; group.updateMatrixWorld();
    const bench = new THREE.Object3D(); bench.position.set(s.x, 0, s.z); bench.rotation.y = s.rot * Math.PI / 180; group.add(bench); bench.updateMatrixWorld();
    const at = { x: 5, z: -20, rotY: 0.9 };
    const half = (s.length ?? 1.5) / 2, depth = BENCH_DEPTH.slate_roof / 2;
    // just inside the bench's end along its own x, and just outside it
    const inside = new THREE.Vector3(half - 0.05, 0, 0).applyMatrix4(bench.matrixWorld), outside = new THREE.Vector3(half + 0.5, 0, 0).applyMatrix4(bench.matrixWorld);
    expect(blockedWorld(inside.x, inside.z, at, 0.01)).toBe(true);
    expect(blockedWorld(outside.x, outside.z, at, 0.01, COLLIDERS.filter((c) => c.id === 'bench_3'))).toBe(false);
    const front = new THREE.Vector3(0, 0, depth + 0.4).applyMatrix4(bench.matrixWorld);
    expect(blockedWorld(front.x, front.z, at, 0.3, COLLIDERS.filter((c) => c.id === 'bench_3'))).toBe(false);
  });

  it('keeps the seats reachable: the storyteller and every seat front are free to stand at', () => {
    const list = colliders();
    for (const l of gardenAnchors().listener_seats) {
      // where a visitor stands to sit down: 0.6 m in front of the spot
      const fx = l.x + Math.sin(l.facing) * 0.6, fz = l.z + Math.cos(l.facing) * 0.6;
      expect(blockedLocal(fx, fz, 0.2, list)).toBe(false);
    }
    // the centre of the circle and the entrance are open
    expect(blockedLocal(0.1, -3.6, 0.3, list)).toBe(false);
    expect(blockedLocal(GARDEN.entrance.via[0], GARDEN.entrance.via[1], 0.3, list)).toBe(false);
  });
});

describe('whispering garden: vegetation identity and the proposed angithi', () => {
  it('pass 2 (7 Dec): deodars dominate in clusters, padam beside the chair, one harsingar, bare trees, no sweet box', () => {
    const items = GARDEN.plants.map((p) => p.item);
    expect(items.some((i) => /^sarcococca/.test(i))).toBe(false);
    const deodars = items.filter((i) => i.startsWith('deodar_')).length, pines = items.filter((i) => i.startsWith('bluepine_')).length;
    expect(deodars).toBeGreaterThanOrEqual(10);
    expect(deodars).toBeGreaterThan(pines * 2);
    // never a repeated identical tree: every deodar differs from the others in item, scale or turn
    const sig = GARDEN.plants.filter((p) => p.item.startsWith('deodar_')).map((p) => `${p.item}|${p.scale}|${p.rot}`);
    expect(new Set(sig).size).toBe(sig.length);
    expect(items.filter((i) => i === 'harsingar_mature').length).toBe(1);
    const padam = GARDEN.plants.filter((p) => p.item.startsWith('cherry_'));
    expect(padam.length).toBe(1);
    expect(Math.hypot(padam[0].x - GARDEN.storyteller.x, padam[0].z - GARDEN.storyteller.z)).toBeLessThan(2.5);
    expect(GARDEN.plants.filter((p) => /^(chinar|poplar)_/.test(p.item)).length).toBeGreaterThanOrEqual(2);
    // every big tree stands outside the perimeter walk (its 2 m band) or is the padam beside the chair
    const pr = GARDEN.route.perimeter;
    for (const p of GARDEN.plants.filter((q) => /^(deodar|bluepine|chinar|poplar|harsingar_mature)/.test(q.item)))
      expect(Math.hypot(p.x - pr.centre[0], p.z - pr.centre[1])).toBeGreaterThan(pr.radius + 1.3);
  });

  it('navigation: 1.8 m clear main route, no colliders on small decor, everything reachable (shared collision rules)', () => {
    // the main route with the angithi off (it is a proposal): at least 1.8 m clear everywhere
    expect(routeWidth(COLLIDERS).width).toBeGreaterThanOrEqual(1.8);
    // small decor never blocks: the cone bowl, cones, flowers, debris, small stones, the book, ground lanterns
    const ids = COLLIDERS.map((c) => c.id);
    expect(ids.some((i) => /basket|bowl|cone|flower|book|grass|litter|exposed/.test(i))).toBe(false);
    for (const l of GARDEN.lanterns.filter((q) => q.mount === 'ground')) expect(ids).not.toContain(`lantern_${l.id}`);
    // reachability on a 10 cm grid (a 0.3 m walker): every seat front, the chair and the angithi seats from the east entrance
    for (const on of [false, true]) {
      const list = on ? COLLIDERS_ANGITHI : COLLIDERS, a = gardenAnchors(undefined, undefined, undefined, { angithi: on });
      const step = 0.1, x0 = -13, z0 = -15, nx = 260, nz = 200, seen = new Uint8Array(nx * nz);
      const free = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < nz && !blockedLocal(x0 + i * step, z0 + j * step, 0.3, list);
      const start = [Math.round((3.05 - x0) / step), Math.round((2.3 - z0) / step)];
      const q = [start]; seen[start[1] * nx + start[0]] = 1;
      while (q.length) {
        const [i, j] = q.pop()!;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = i + di, jj = j + dj;
          if (free(ii, jj) && !seen[jj * nx + ii]) { seen[jj * nx + ii] = 1; q.push([ii, jj]); }
        }
      }
      const reach = (x: number, z: number) => {
        // any reached cell within 0.25 m (standing room in front of the seat)
        for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
          const i = Math.round((x - x0) / step) + di, j = Math.round((z - z0) / step) + dj;
          if (i >= 0 && j >= 0 && i < nx && j < nz && seen[j * nx + i]) return true;
        }
        return false;
      };
      for (const s of [...a.listener_seats, a.storyteller_seat, ...a.angithi_seats]) {
        const d = s.id === 'storyteller_seat' ? 0.75 : 0.6;
        expect(reach(s.x + Math.sin(s.facing) * d, s.z + Math.cos(s.facing) * d), `${s.id} angithi=${on}`).toBe(true);
      }
      // the whole perimeter walk
      const pr = GARDEN.route.perimeter;
      for (let k = 0; k <= 10; k++) {
        const ang = (pr.fromDeg + (k / 10) * (pr.toDeg - pr.fromDeg)) * Math.PI / 180;
        expect(reach(pr.centre[0] + pr.radius * Math.sin(ang), pr.centre[1] + pr.radius * Math.cos(ang)), `perimeter ${k}`).toBe(true);
      }
    }
  });

  it('the angithi is switchable: colliders, anchors and the light source only change when it is on', () => {
    const off = colliders(), on = colliders(resolveGarden(), GARDEN, { angithi: true });
    expect(off.some((c) => c.id === 'angithi')).toBe(false);
    expect(on.filter((c) => c.id.startsWith('angithi')).length).toBe(1 + GARDEN.angithi.seats.length);
    expect(gardenAnchors().angithi_seats.length).toBe(0);
    const a = gardenAnchors(undefined, undefined, undefined, { angithi: true });
    expect(a.angithi_seats.length).toBe(2);
    expect(a.fire_point).not.toBeNull();
    for (const s of a.angithi_seats) expect(blockedLocal(s.x + Math.sin(s.facing) * -0.55, s.z + Math.cos(s.facing) * -0.55, 0.2, on)).toBe(false);
    expect(gardenLightSource(undefined, undefined, undefined, { angithi: true }).y).toBeCloseTo(GARDEN.angithi.light.y);
    expect(GARDEN.angithi.proposed).toBe(true);
    expect(GARDEN.angithi.defaultOn).toBe(false);
  });

  it('leaves snow and paths to the town system (no garden-made snow ground)', () => {
    expect(GARDEN.ground).toEqual(expect.objectContaining({ drifts: false, trodden: false, footprints: false }));
  });
});

describe('whispering garden: lights and data', () => {
  it('creates no real lights (fake glow only) and declares exactly one light source as data', () => {
    const dir = path.join(ROOT, 'src/world/places/whisperingGarden');
    for (const f of readdirSync(dir)) {
      const src = readFileSync(path.join(dir, f), 'utf-8');
      expect(src, f).not.toMatch(/PointLight\(|<pointLight|SpotLight|<spotLight|createEmissiveLight|transmission/);
    }
    const s = gardenLightSource({ x: -1.65, z: -34.5, rotY: 0 });
    expect(s.distance).toBeLessThanOrEqual(8);
    expect(s.id).toBe('whispering-garden');
  });

  it('review file is valid', () => {
    expect(reviewErrors(JSON.parse(readFileSync(path.join(ROOT, 'src/world/config/whisperingGardenReview.json'), 'utf-8')))).toEqual([]);
    expect(reviewErrors({ items: { benches: { verdict: 'maybe', note: '' } } }).length).toBeGreaterThan(0);
  });

  it('builds: triangle counts per element (numbers for the report)', () => {
    const els = buildElements(resolveGarden(), GARDEN);
    const tris = (m: Record<string, THREE.BufferGeometry | undefined>) => Object.values(m).reduce((n, g) => n + (g ? g.getAttribute('position').count / 3 : 0), 0);
    const tri = (d: 'hero' | 'mid' | 'low') => pineCone(true, d).getAttribute('position').count / 3;
    expect(tri('hero')).toBeLessThan(4500); expect(tri('mid')).toBeLessThan(1500); expect(tri('low')).toBeLessThan(600);
    const counts = { coneHero: tri('hero'), coneMid: tri('mid'), coneLow: tri('low'), benches: tris(els.benches), chair: tris(els.chair), stones: tris(els.stones), sign: tris(els.sign), lantern: lanternGeometry().frame.getAttribute('position').count / 3, edgeStones: edgeStones(GARDEN).stones.length };
    console.log('whispering garden triangles', counts);
    expect(counts.benches).toBeGreaterThan(500);
    expect(counts.benches + counts.chair + counts.stones + counts.sign).toBeLessThan(60000);
    for (const m of Object.values(els)) for (const g of Object.values(m)) expect(Number.isFinite(g!.boundingSphere!.radius)).toBe(true);
  });
});
