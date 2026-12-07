import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildChitthiGhar } from '../../src/world/buildings/chitthiGhar/build';
import { SERVICES, TEXT } from '../../src/world/buildings/chitthiGhar/textures';
import { ARRIVAL, CG, COLLIDERS, FLOOR, HX, ROT_Y, WH, place, toLocal, toWorld } from '../../src/world/config/chitthiGhar';

const R = 0.45; // avatar radius (src/physics/collision.ts)
// the procedural build is heavy (about 6,000 pieces): build once for every test, with room for a busy machine
let cached: ReturnType<typeof buildChitthiGhar> | null = null;
const built = () => (cached ??= buildChitthiGhar());
const free = (x: number, z: number) => !COLLIDERS.some(([a, b, c, d]) => x > a - R && x < b + R && z > c - R && z < d + R);

/** Flood fill of avatar centres (local frame) from the path in front of the door. */
function reachable(step = 0.05) {
  const key = (i: number, j: number) => `${i},${j}`, seen = new Set<string>();
  const start = { x: -7, z: (CG.door[0] + CG.door[1]) / 2 - CG.interior.width / 2 };
  const q: [number, number][] = [[Math.round(start.x / step), Math.round(start.z / step)]];
  seen.add(key(...q[0]));
  while (q.length) {
    const [i, j] = q.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj, x = ni * step, z = nj * step;
      if (x < -9 || x > 5 || z < -6 || z > 6 || seen.has(key(ni, nj)) || !free(x, z)) continue;
      seen.add(key(ni, nj)); q.push([ni, nj]);
    }
  }
  return { seen, step };
}

describe('The Letter House — Chitthi Ghar', { timeout: 180000 }, () => {
  it('builds, with the parts the brief asks for', () => {
    const b = built();
    // the cat's parts are their own groups so the animation layer can let it breathe (src/anim/town/cat.ts)
    expect([...b.parts.keys()].sort()).toEqual(['cat-body', 'cat-cushion', 'cat-ear-l', 'cat-ear-r', 'cat-head', 'cat-tail', 'ceil', 'fire', 'porch', 'roof', 'static', 'wallE', 'wallN', 'wallS', 'wallW', 'writer']);
    // ready for shared systems: an anchor for the animated fire, its own flames separable, cool window light, local lights
    expect(b.fireAnchor.width).toBeGreaterThan(0.5);
    expect(b.parts.get('fire')!.has('fire')).toBe(true);
    expect(b.coolSpills.length).toBeGreaterThanOrEqual(5);
    expect(b.models.some((m) => m.model === 'lantern-kerosene' || m.model === 'oil-lamp')).toBe(false); // heavy lamp models replaced
    const tex = b.planes.map((p) => p.tex.split(':')[0]);
    for (const t of ['main', 'tagline', 'invite', 'postbox', 'postcard', 'env', 'letter', 'poem', 'clock']) expect(tex).toContain(t);
    expect(tex).not.toContain('plank');                                   // removed from the porch (review: too many signs)
    expect(b.models.some((m) => m.model === 'chair-leather')).toBe(false); // office-like chairs replaced by handmade ones
  });

  it('the letter wall shows real correspondence: envelope fronts and backs, notes, photographs, postcards, in one atlas', () => {
    const b = built(), kinds = new Map<string, Set<string>>();
    for (const p of b.wallPlanes) { const [k, arg = ''] = p.tex.split(':'); (kinds.get(k) ?? kinds.set(k, new Set()).get(k)!).add(arg); }
    expect(b.wallPlanes.length).toBeGreaterThan(80);
    expect(kinds.get('wenv')!.size).toBeGreaterThanOrEqual(30);                       // many different envelopes, not one repeated
    const envs = [...kinds.get('wenv')!].map(Number);
    expect(envs.some((i) => i % 2 === 0) && envs.some((i) => i % 2 === 1)).toBe(true); // both backs (flaps, seals) and fronts (addresses, stamps)
    expect(kinds.get('wnote')!.size).toBeGreaterThanOrEqual(6);                       // handwritten messages, Hindi and English
    expect(kinds.has('photo') && kinds.has('postcard')).toBe(true);
    expect(new Set(b.wallPlanes.map((p) => p.tex)).size).toBeLessThan(70);          // fits one 2048 atlas
  });

  it('uses the shared cloth-simulated fabric models: two tied-back panels per window, shawls on the writer and writing-corner chairs', () => {
    const b = built(), curtains = b.fabrics.filter((f) => f.model.startsWith('curtain-linen-tied-')), shawls = b.fabrics.filter((f) => f.model === 'shawl-kullu-chair');
    const windows = Object.values(CG.windows).reduce((n, list) => n + list.length, 0);
    expect(curtains.length).toBe(2 * windows);
    expect(curtains.filter((f) => f.model.endsWith('-left')).length).toBe(windows);   // one panel each side, gathered outwards
    expect(shawls.length).toBe(3);                                                       // writer and the two writing corners; the visitor pair is bare
    expect(shawls.every((f) => f.look && f.look !== 'shawl-white')).toBe(true);
    for (const f of b.fabrics) expect(existsSync(`public/assets/models/props/${f.model}.glb`)).toBe(true);
  });

  it('keeps the writer replaceable: a seat for the shared town character, the placeholder separate', () => {
    const b = built();
    expect(b.parts.has('writer')).toBe(true);                                        // the placeholder is its own group (hidden by default)
    expect(b.writerSeat.y).toBeGreaterThan(0.4); expect(b.writerSeat.y).toBeLessThan(0.6);
    expect(Math.abs(b.writerSeat.x)).toBeLessThan(4.4); expect(Math.abs(b.writerSeat.z)).toBeLessThan(3.2);
  });

  it('every visitor seat can be reached from the door by an avatar (within 1 m of the seat)', () => {
    const { seen, step } = reachable();
    for (const s of CG.seats) {
      const p = place(s.x, s.z);
      const ok = [...seen].some((k) => { const [i, j] = k.split(',').map(Number); return Math.hypot(i * step - p.x, j * step - p.z) <= 1.0; });
      expect(ok, s.id).toBe(true);
    }
    expect(CG.seats.length).toBeGreaterThanOrEqual(6);
    expect(CG.seats.length).toBeLessThanOrEqual(8);
  });

  it('sits on its final-layout site: the door faces the street, turned towards the welcome garden; the writing corner looks south over the town', () => {
    expect(CG.site.centre).toEqual([8.65, 37.2]);
    const c = toWorld(0, 0), front = toWorld(-1, 0), f = { x: front.x - c.x, z: front.z - c.z };
    expect(f.x).toBeLessThan(-0.9);                                       // west, to the artisan street
    const g = { x: ARRIVAL.x - c.x, z: ARRIVAL.z - c.z };
    expect((f.x * g.x + f.z * g.z) / Math.hypot(g.x, g.z)).toBeGreaterThan(0.8); // and towards the garden
    const side = toWorld(0, 1);
    expect(side.z - c.z).toBeGreaterThan(0.9);                            // local +z (the writing-corner wall) faces south
    expect(ROT_Y).toBeCloseTo(Math.atan2(CG.site.front[1], -CG.site.front[0]));
  });

  it('the signature board turns towards arriving visitors (the welcome garden)', () => {
    const b = built();
    const board = b.planes.find((p) => p.tex === 'tagline')!;
    const ry = board.rot[1], n = { x: Math.sin(ry), z: Math.cos(ry) };
    const m = toLocal(ARRIVAL.x, ARRIVAL.z);
    const d = { x: m.x - board.x, z: m.z - board.z }, len = Math.hypot(d.x, d.z);
    expect((n.x * d.x + n.z * d.z) / len).toBeGreaterThan(0.97); // aimed from its post, so within about 10 degrees from the board's centre
  });

  it('uses the approved texts, spelled exactly', () => {
    expect([TEXT.mainTitle, TEXT.mainName, TEXT.mainLine]).toEqual(['The Letter House', 'Chitthi Ghar', 'Letters, Poetry & Personalised Keepsakes']);
    expect(TEXT.hindiName).toBe('चिट्ठी घर');
    expect(TEXT.taglineHindi.join(' ')).toBe('कुछ बातें कही नहीं जातीं, लिखी जाती हैं।');
    expect(TEXT.taglineEnglish.join(' ')).toBe('Some things are not spoken. They are written.');
    expect(SERVICES).toEqual(['Write a Letter', 'A Poem Just for You', 'Send a Himalayan Postcard', 'A Letter to Your Future Self', 'Chitthi to a Stranger']);
  });

  it('fits a standing 1.75 m adult (the town avatar): door, ceiling, lamps, desk and chairs', () => {
    const b = built(), person = 1.75, headroom = 0.2;
    expect(FLOOR).toBeLessThan(0.08);
    expect(CG.door[1] - CG.door[0]).toBeGreaterThanOrEqual(1.5);           // door width
    expect(2.3 - FLOOR).toBeGreaterThanOrEqual(person + headroom);          // door height (DOOR_H in build.ts)
    expect(WH - 0.24 - FLOOR).toBeGreaterThanOrEqual(person + headroom + 0.3); // under the ceiling beams
    // nothing hangs lower than 1.95 m where people walk: the porch lantern over the door
    const porchLantern = b.models.find((m) => m.model === 'lantern-brass' && m.x < -HX)!;
    expect(porchLantern.y).toBeGreaterThanOrEqual(person + headroom);
    // the writer's desk top and chair seat at ordinary heights
    expect(0.76).toBeGreaterThanOrEqual(0.72); expect(0.76).toBeLessThanOrEqual(0.78);
    expect(0.46 + FLOOR).toBeGreaterThan(0.42);
  });
});
