import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ANCHOR_IDS, HOF, HX, HZ, atlasUV, blockedLocal, blockedWorld, cameraPose, colliders, cutawayFor, doorwayWidths, overlaps, roomAt, routeReport, toLocal, toWorld,
} from '../../src/world/config/houseOfFortune';
import { MATERIAL_MAP } from '../../src/world/buildings/houseOfFortune/materialMap';
import { checkOverride } from '../../src/materials/rules';
import { CATALOGUE, getMaterial } from '../../src/materials/catalogue';
import tarot from '../../src/world/config/tarotCards.json';
import fortunes from '../../src/world/config/mithuFortunes.json';
import { ATLAS, TITLES, cellUV } from '../../src/world/props/books/spines';
import { fillShelf, flatStack } from '../../src/world/props/books/layout';
import { BODY_FRONT, T, wallBoxes, collideCamera, inWall } from '../../src/world/config/houseOfFortune';

const DEVANAGARI = /[ऀ-ॿ]/;
const ROOT = resolve(__dirname, '../..');

describe('House of Fortune config', () => {
  it('parses: footprint, site, heights and zones are sane', () => {
    expect(HOF.footprint.width).toBeGreaterThan(HOF.site.layoutFootprint.width);
    expect(HOF.footprint.width * HOF.footprint.depth).toBeLessThanOrEqual(9 * 7);   // the agreed upper bound
    expect(HOF.site.rotationYDeg).toBeCloseTo(87.88, 1);                            // same facing as fortune_cabin (E)
    expect(HOF.heights.ceiling).toBeLessThan(HOF.heights.wall);
    expect(HOF.heights.eaveFront).toBeGreaterThan(2.2);                              // head room at the veranda edge
    for (const z of Object.values(HOF.zones)) {
      const [x0, x1, z0, z1] = z.box;
      expect(x0).toBeGreaterThanOrEqual(-HX - 1e-6); expect(x1).toBeLessThanOrEqual(HX + 1e-6);
      expect(z0).toBeGreaterThanOrEqual(-HZ - 1e-6); expect(z1).toBeLessThanOrEqual(HZ + 1e-6);
    }
  });

  it('keeps the spot: the front line (door) stays where the layout put it', () => {
    const rot = (HOF.site.rotationYDeg * Math.PI) / 180;
    const front = toWorld(0, HZ, { x: HOF.site.centre[0], z: HOF.site.centre[1], rotY: rot });
    const lr = rot, ld = HOF.site.layoutFootprint.depth / 2;
    const layoutFront = { x: HOF.site.layoutCentre[0] + Math.sin(lr) * ld, z: HOF.site.layoutCentre[1] + Math.cos(lr) * ld };
    // the same front plane (along the facing) within 5 cm; sideways within 0.6 m
    const f = { x: Math.sin(rot), z: Math.cos(rot) };
    const d = { x: front.x - layoutFront.x, z: front.z - layoutFront.z };
    expect(Math.abs(d.x * f.x + d.z * f.z)).toBeLessThan(0.05);
    expect(Math.abs(d.x * f.z - d.z * f.x)).toBeLessThan(0.6);
  });

  it('world and local frames round-trip for any placement', () => {
    for (const at of [{ x: -11.77, z: 24.95, rotY: 1.53 }, { x: 3, z: -7, rotY: -0.4 }, { x: 0, z: 0, rotY: 0 }]) {
      const w = toWorld(1.2, -2.3, at), l = toLocal(w.x, w.z, at);
      expect(l.x).toBeCloseTo(1.2, 9); expect(l.z).toBeCloseTo(-2.3, 9);
      expect(blockedWorld(w.x, w.z, at)).toBe(blockedLocal(1.2, -2.3));
    }
  });

  it('every required interaction anchor is present, inside its zone and not inside furniture', () => {
    for (const id of ANCHOR_IDS) expect(HOF.anchors).toHaveProperty(id);
    for (const k of ['mithu', 'chest_card_slot', 'perch', 'delivery']) expect(HOF.anchors.mithu_station, k).toHaveProperty(k);
    const a = HOF.anchors;
    expect(roomAt(a.tarot_room.reader_seat.x, a.tarot_room.reader_seat.z)).toBe('tarot_room');
    expect(roomAt(a.tarot_room.visitor_seat.x, a.tarot_room.visitor_seat.z)).toBe('tarot_room');
    expect(roomAt(a.astrology_room.astrologer_seat.x, a.astrology_room.astrologer_seat.z)).toBe('astrology_room');
    expect(roomAt(a.astrology_room.visitor_seat.x, a.astrology_room.visitor_seat.z)).toBe('astrology_room');
    expect(roomAt(a.mithu_station.x, a.mithu_station.z)).toBe('veranda');
    expect(roomAt(a.free_tarot_station.x, a.free_tarot_station.z)).toBe('veranda');
    expect(roomAt(a.booking_point.x, a.booking_point.z)).toBe('veranda');
    expect(a.waiting_seats.length).toBeGreaterThanOrEqual(4);
    // where people stand must be walkable
    for (const p of [a.mithu_station.visitor, a.free_tarot_station.visitor, a.booking_point, a.queue_start]) expect(blockedLocal(p.x, p.z)).toBe(false);
    // the free attractions are public, the consultation rooms private
    expect(HOF.zones.veranda.public).toBe(true);
    expect(HOF.zones.tarot_room.public || HOF.zones.astrology_room.public).toBe(false);
    // reader and visitor face each other
    expect(Math.abs(a.tarot_room.reader_seat.faceDeg - a.tarot_room.visitor_seat.faceDeg)).toBe(180);
    const sounds = a.sounds.map((s) => s.id);
    for (const s of ['parrot_chirp', 'brass_bell', 'card_shuffle_public', 'page_turn', 'wind']) expect(sounds).toContain(s);
  });

  it('doorways are at least 1.0 m clear', () => {
    for (const d of doorwayWidths()) expect(d.width, d.id).toBeGreaterThanOrEqual(HOF.clearance.doorway);
  });

  it('walkways are at least 1.2 m clear (secondary routes 0.9 m)', () => {
    for (const r of routeReport()) expect(r.width, `${r.id} ${r.width}`).toBeGreaterThanOrEqual(r.need);
  });

  it('no furniture overlaps another piece or a wall', () => {
    expect(overlaps()).toEqual([]);
  });

  it('colliders block the walls and leave the door gaps open', () => {
    expect(colliders().length).toBeGreaterThan(20);
    expect(blockedLocal(-HX + 0.1, -1)).toBe(true);                     // side wall
    for (const d of HOF.doors) expect(blockedLocal((d.x0 + d.x1) / 2, 1.1, 0.3)).toBe(false);   // doorway
    expect(blockedLocal(0, 3.7)).toBe(false);                            // veranda front opening
  });

  it('the indoor camera stays inside the room and below the ceiling; the roof hides only when it would block', () => {
    const inRoom = cameraPose(-2.6, -2.0, Math.PI);
    expect(roomAt(inRoom.pos[0], inRoom.pos[2])).toBe('tarot_room');
    expect(inRoom.pos[1]).toBeLessThan(HOF.heights.ceiling);
    expect(inRoom.hideRoof).toBe(false);
    expect(cutawayFor(0, 6, 0)).toEqual({ roof: true, ceiling: true });      // a town camera looking down into the house
    expect(cutawayFor(0, 4, 12).roof).toBe(false);                           // outside on the street
    const outside = cameraPose(0, 9, Math.PI);
    expect(outside.pos[1]).toBe(HOF.camera.outdoorHeight);
  });

  it('the camera never passes through the front wall: walking through either door, both ways', () => {
    const wallZ = BODY_FRONT - T / 2;
    for (const d of HOF.doors) {
      const x = (d.x0 + d.x1) / 2;
      for (const heading of [Math.PI, 0]) {
        for (let z = 3.5; z > -1.6; z -= 0.05) {
          const p = cameraPose(x, z, heading).pos;
          const crossing = (p[2] - wallZ) * (z - wallZ) < 0;
          if (crossing) {
            // on the other side of the wall the camera must look through the opening: inside the door gap, below the lintel
            expect(p[0], `x ${heading} ${z}`).toBeGreaterThan(d.x0); expect(p[0]).toBeLessThan(d.x1);
            expect(p[1], `y ${heading} ${z}`).toBeLessThan(d.height);
          }
          // and never inside a wall box below the wall top
          const inWall = wallBoxes().some(([x0, x1, z0, z1]) => p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1);
          expect(inWall && p[1] < HOF.heights.wall, `in wall at walker z ${z}`).toBe(false);
        }
      }
    }
  });

  it('camera collision stops short of walls and lintels', () => {
    // walker in the tarot room, a wanted camera out on the veranda beside the door: it must stop inside the room
    const p = collideCamera([-1.6, 1.5, -0.5], [-0.8, 2.3, 2.5]);
    expect(inWall(...p)).toBe(false);
    expect(p[2]).toBeLessThan(BODY_FRONT - T);
    // through the open door below the lintel it may pass
    const q = collideCamera([-2.3, 1.5, -0.3], [-2.3, 1.8, 2.3]);
    expect(q[2]).toBeCloseTo(2.3, 5);
  });

  it('the roof cutaway has hysteresis: it does not blink at the threshold', () => {
    let state = { roof: false, ceiling: false };
    const seen: boolean[] = [];
    for (let i = 0; i < 40; i++) { state = cutawayFor(0, 2.85 + Math.sin(i) * 0.04, 3.6, state); seen.push(state.roof); }
    const toggles = seen.slice(1).filter((v, i) => v !== seen[i]).length;
    expect(toggles).toBeLessThanOrEqual(1);
  });

  it('tarot atlas cells are inside the texture and distinct', () => {
    const seen = new Set<string>();
    for (let i = 0; i <= HOF.tarotAtlas.back; i++) {
      const [u0, v0, u1, v1] = atlasUV(i);
      for (const v of [u0, v0, u1, v1]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(u1).toBeGreaterThan(u0); expect(v1).toBeGreaterThan(v0);
      seen.add(`${u0.toFixed(4)},${v0.toFixed(4)}`);
    }
    expect(seen.size).toBe(79);
    expect(existsSync(resolve(ROOT, 'public/assets', HOF.tarotAtlas.file))).toBe(true);
  });

  it('every venue material maps to a library material with an override inside the library limits', () => {
    for (const [key, m] of Object.entries(MATERIAL_MAP)) {
      expect(() => getMaterial(m.library), key).not.toThrow();
      if (m.override) expect(checkOverride(getMaterial(m.library), m.override, CATALOGUE.stats), key).toEqual([]);
    }
  });

  it('signs carry the approved wording, with Devanagari', () => {
    expect(HOF.signs.main.en).toBe('The House of Fortune');
    expect(HOF.signs.main.hi).toBe('किस्मत का पिटारा');
    expect(HOF.signs.main.line).toBe('Tarot · Astrology · Parrot Fortunes');
    expect(HOF.signs.mithu.title).toBe('Meet Mithu — The Little Oracle');
    expect(HOF.signs.card.title).toBe('Your Card for the Evening');
    // the six wayfinding signs (English first, then Devanagari) and their prompts
    const six: [string, string][] = [[HOF.signs.mainTitle.en, HOF.signs.mainTitle.hi], [HOF.signs.mithuTag.en, HOF.signs.mithuTag.hi], [HOF.signs.freeCard.en, HOF.signs.freeCard.hi],
      [HOF.signs.rooms.tarot_room.en, HOF.signs.rooms.tarot_room.hi], [HOF.signs.rooms.astrology_room.en, HOF.signs.rooms.astrology_room.hi], [HOF.signs.bookingArea.en, HOF.signs.bookingArea.hi]];
    expect(six.map(([en]) => en)).toEqual(['The House of Fortune — Kismat Ka Pitara', 'Mithu — The Little Oracle', 'Complimentary Tarot Card', 'Private Tarot Reading', 'Astrology Consultation', 'Booking and Waiting Area']);
    for (const [, hi] of six) expect(hi).toMatch(/[ऀ-ॿ]/);
    expect(HOF.prompts.map((p) => p.id).sort()).toEqual(['astrology_room', 'booking_point', 'free_tarot_station', 'mithu_station', 'tarot_room']);
    for (const p of HOF.prompts) expect(blockedLocal(p.at[0], p.at[1], 0.3), p.id).toBe(false);
    for (const d of doorwayWidths()) expect(d.width, d.id).toBeGreaterThanOrEqual(1.1);
  });
});

describe('free tarot card texts', () => {
  it('has all 78 Rider-Waite-Smith cards, each with English and Hindi upright text, marked as a draft', () => {
    expect(tarot.status).toMatch(/draft, to be reviewed by a professional reader/);
    expect(tarot.cards).toHaveLength(78);
    expect(new Set(tarot.cards.map((c) => c.id)).size).toBe(78);
    const suits = { major: 22, wands: 14, cups: 14, swords: 14, pentacles: 14 };
    for (const [suit, n] of Object.entries(suits)) expect(tarot.cards.filter((c) => c.id.startsWith(`${suit}-`))).toHaveLength(n);
    for (const c of tarot.cards) {
      expect(c.name.en.length, c.id).toBeGreaterThan(2);
      expect(c.name.hi, c.id).toMatch(DEVANAGARI);
      expect(c.upright.en.split(/[.?!](\s|$)/).filter((s) => s && s.trim().length > 3).length, c.id).toBeGreaterThanOrEqual(2);
      expect(c.upright.hi, c.id).toMatch(DEVANAGARI);
      expect(c.upright.hi.length, c.id).toBeGreaterThan(40);
    }
  });

  it('frames the texts as reflection, without health, money, legal or remedy claims or predictions', () => {
    const banned = /\b(will (get|receive|win|marry|meet|find|become)|guarantee|cure|disease|illness|medicine|lottery|invest|profit|lawsuit|court case|remedy|gemstone|you will)\b/i;
    for (const c of tarot.cards) expect(c.upright.en, c.id).not.toMatch(banned);
    for (const f of fortunes.fortunes) expect(f.en, f.id).not.toMatch(banned);
  });

  it('matches the deck record: every card id has a public-domain source file', () => {
    const sources = JSON.parse(readFileSync(resolve(ROOT, 'docs/fortune/tarot_sources.json'), 'utf8')) as { cards: { id: string; publicDomain: boolean }[] };
    const ids = new Set(sources.cards.filter((c) => c.publicDomain).map((c) => c.id));
    for (const c of tarot.cards) expect(ids.has(c.id), c.id).toBe(true);
  });
});

describe("Mithu's fortunes", () => {
  it('about 30 short fortunes, English and Hindi, marked as a draft', () => {
    expect(fortunes.status).toMatch(/draft/);
    expect(fortunes.fortunes.length).toBeGreaterThanOrEqual(28);
    for (const f of fortunes.fortunes) {
      expect(f.en.length, f.id).toBeLessThan(200);
      expect(f.hi, f.id).toMatch(DEVANAGARI);
    }
  });
});

describe('shared book library', () => {
  it('has 63 distinct titles and a page cell; cells tile the atlas', () => {
    expect(TITLES.length).toBe(ATLAS.pagesCell);
    expect(new Set(TITLES.map((t) => t.title)).size).toBe(TITLES.length);
    const c = cellUV(ATLAS.pagesCell);
    expect(c.u + c.w).toBeLessThanOrEqual(1); expect(c.v).toBeGreaterThanOrEqual(0);
  });
  it('fills a shelf with varied books inside its bounds, never repeating a neighbour', () => {
    const books = fillShelf({ x0: 0, x1: 2.5, y: 0, z: 0, maxH: 0.36, depth: 0.28, seed: 7 });
    expect(books.length).toBeGreaterThan(25);
    for (const b of books) { expect(b.h).toBeLessThanOrEqual(0.36 + 1e-9); expect(b.x).toBeGreaterThan(-0.05); expect(b.x).toBeLessThan(2.6); }
    const upright = books.filter((b) => b.rz === 0);
    expect(new Set(upright.map((b) => b.h.toFixed(3))).size).toBeGreaterThan(10);
    expect(books.some((b) => b.rz !== 0 && Math.abs(b.rz) < 1)).toBe(true);    // some lean
    for (let i = 1; i < books.length; i++) expect(books[i].cell === books[i - 1].cell && books[i].rz === 0 && books[i - 1].rz === 0).toBe(false);
    expect(flatStack(0, 0, 0, 0, 4, 1)).toHaveLength(4);
  });
});
