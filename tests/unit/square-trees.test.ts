// The square's two trees (5 Dec 2026): the Christmas fir (decorative) and the separate wishing tree (wild cherry, the ritual).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dist, minPairDistance, placeRibbons, placeWishes, REACH } from '../../src/ritual/logic';
import { createWishLayer } from '../../src/ritual/wishes';
import { createTreeBus } from '../../src/world/landmarks/treeEvents';
import { CHERRY, CHERRY_TOP, kerbStones, namedAnchors, tieRing, WISH, wishingLod, wishingShape } from '../../src/world/landmarks/wishingTree/layout';
import { baseLanterns, crownCentreAt, crownRadiusAt, fairyLights, HERO, placeOrnaments, RING, treeLod, XMAS } from '../../src/world/landmarks/xmasTree/layout';
import { createGlowPoints } from '../../src/world/landmarks/xmasTree/lights';

const shape = wishingShape();
const CHERRY_REACH = Math.max(...[...CHERRY.boughs, ...CHERRY.tips, ...CHERRY.shell].map((p) => Math.hypot(p[0], p[2])));
const samples = shape.samples!;
const near = (p: [number, number, number], pts: { position: [number, number, number] }[], d: number) => pts.some((s) => dist(s.position, p) <= d);

describe('wishing tree (wild cherry): wish placement on the real tree', () => {
  it('uses the generated cherry, about 6-8 m tall', () => {
    expect(WISH.item).toBe('wishcherry_hero');
    expect(CHERRY_TOP).toBeGreaterThan(6);
    expect(CHERRY_TOP).toBeLessThan(8.5);
    expect(samples.crown.length).toBeGreaterThan(300);
    expect(samples.reach.length).toBeGreaterThan(60);
  });

  for (const n of [0, 50, 200, 500]) {
    it(`${n} light-flowers: on the tree, no overlaps, cover the whole crown`, () => {
      const { slots, spacing } = placeWishes(n, shape);
      expect(slots).toHaveLength(n);
      if (n < 2) return;
      expect(minPairDistance(slots)).toBeGreaterThanOrEqual(spacing - 1e-9);
      expect(spacing).toBeGreaterThanOrEqual(n >= 500 ? 0.2 : 0.3);
      for (const s of slots) expect(near(s.position, samples.crown, 0.45)).toBe(true); // beside a real blossom or twig
      const sectors = new Set(slots.map((s) => Math.floor(((Math.atan2(s.position[2], s.position[0]) + Math.PI) / (2 * Math.PI)) * 8) % 8));
      const thirds = new Set(slots.map((s) => Math.min(2, Math.floor((s.position[1] / CHERRY_TOP) * 3))));
      if (n >= 50) { expect(sectors.size).toBe(8); expect(thirds.size).toBe(3); }
    });
  }

  for (const n of [50, 200, 500]) {
    it(`${n} ribbons: in the reachable ring, no overlaps`, () => {
      const { slots, spacing } = placeRibbons(n, shape);
      expect(minPairDistance(slots)).toBeGreaterThanOrEqual(spacing - 1e-9);
      expect(spacing).toBeGreaterThanOrEqual(n >= 500 ? 0.12 : 0.2);
      for (const s of slots) {
        expect(s.position[1]).toBeGreaterThanOrEqual(REACH.minY);
        expect(s.position[1]).toBeLessThanOrEqual(REACH.maxY);
        const r = Math.hypot(s.position[0], s.position[2]);
        expect(r).toBeGreaterThan(0.4);
        expect(r).toBeLessThanOrEqual(CHERRY_REACH + 0.6); // on the tree's own low limbs, not in the air
        expect(near(s.position, samples.reach, 0.55)).toBe(true); // jitter: 0.45 m along the bough, 0.2 m up or down
      }
    });
  }

  it('tie ring points all lie in the reach band and round the trunk', () => {
    const ring = tieRing();
    for (const s of ring) { expect(s.position[1]).toBeGreaterThanOrEqual(REACH.minY); expect(s.position[1]).toBeLessThanOrEqual(REACH.maxY); }
    const sectors = new Set(ring.map((s) => Math.floor(((Math.atan2(s.position[2], s.position[0]) + Math.PI) / (2 * Math.PI)) * 4) % 4));
    expect(sectors.size).toBe(4);
  });

  it('named anchors for quick travel: arrival faces the tree, tie ring, wishes board', () => {
    const a = namedAnchors([10, 0, 5], 0);
    expect(a.map((x) => x.id)).toEqual(['wishing_tree.arrival', 'wishing_tree.tie_ring', 'wishes_board']);
    const arrival = a[0];
    expect(Math.hypot(arrival.position[0] - 10, arrival.position[2] - 5)).toBeGreaterThan(3.5);
    expect(arrival.lookAt![0]).toBeCloseTo(10); expect(arrival.lookAt![2]).toBeCloseTo(5);
    const turned = namedAnchors([0, 0, 0], Math.PI / 2)[0].position; // facing +x: the arrival spot turns with the tree
    expect(turned[0]).toBeCloseTo(WISH.anchors['wishing_tree.arrival'].position[2]);
    expect(kerbStones()).toHaveLength(WISH.base.stones);
  });

  it('wish layer: constant objects (draw calls) for 0, 200 and 500 wishes', () => {
    const layer = createWishLayer();
    const counts = [0, 200, 500].map((n) => {
      layer.set(placeWishes(n, shape).slots, placeRibbons(n, shape).slots, new Array(n).fill(-1000));
      return layer.group.children.length;
    });
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBe(4);
    layer.dispose();
  });

  it('LOD switches close -> medium -> far with hysteresis', () => {
    expect(wishingLod(10, null)).toBe(0);
    expect(wishingLod(50, 0)).toBe(1);
    expect(wishingLod(200, 1)).toBe(2);
    expect(wishingLod(WISH.lod.far - 1, 2)).toBe(2); // not back until clearly inside
    expect(wishingLod(WISH.lod.far * 0.8, 2)).toBe(1);
  });
});

describe('Christmas tree (hero silver fir): decorative only', () => {
  it('is the vegetation library fir, 14-18 m, with room for a ring of people', () => {
    expect(XMAS.item).toBe('xmasfir_hero');
    expect(HERO.height).toBeGreaterThanOrEqual(14);
    expect(HERO.height).toBeLessThanOrEqual(18);
    expect(crownRadiusAt(1.7)).toBeLessThan(RING - 0.6); // the 6 m ring stays clear of the boughs
  });

  it('carries no wish system (user decision 5 Dec 2026)', () => {
    const src = readFileSync('src/world/landmarks/xmasTree/XmasTree.ts', 'utf8');
    expect(src).not.toMatch(/createWishLayer|placeWishes|placeRibbons/);
    expect(XMAS.sign.lines).toEqual(['Christmas Tree']);
  });

  it('ornaments: sparse, spaced, all kinds, deterministic', () => {
    for (const [d, n] of Object.entries(XMAS.ornaments.density)) {
      const o = placeOrnaments(n);
      expect(o, d).toHaveLength(n);
      expect(new Set(o.map((x) => x.kind)).size).toBe(7);
      let min = Infinity;
      for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) min = Math.min(min, dist(o[i].position, o[j].position));
      expect(min).toBeGreaterThan(0.3);
      for (const x of o) if (x.kind === 'bundle') expect(x.position[1]).toBeLessThanOrEqual(XMAS.ornaments.bundleMaxY);
    }
    expect(placeOrnaments(220)).toEqual(placeOrnaments(220));
  });

  it('fairy lights stay inside the crown; the glow layer is one object with a fixed size', () => {
    for (const n of [XMAS.lights.high, XMAS.lights.low]) {
      const bulbs = fairyLights(n);
      expect(bulbs).toHaveLength(n + XMAS.lights.underside);
      for (const b of bulbs) { // within the real foliage's reach at that height, measured from the crown's own centre
        const [cx, cz] = crownCentreAt(b.position[1]);
        const local = Math.max(...[...HERO.shell, ...HERO.tips].filter((p) => Math.abs(p[1] - b.position[1]) < 0.6).map((p) => Math.hypot(p[0] - cx, p[2] - cz)));
        expect(Math.hypot(b.position[0] - cx, b.position[2] - cz)).toBeLessThanOrEqual(local + 0.2);
      }
      for (const b of bulbs) expect(1 / b.speed).toBeGreaterThanOrEqual(XMAS.lights.twinkleSeconds[0] - 1e-9); // slow, never disco
      const glow = createGlowPoints(bulbs, [0, 16, 0], baseLanterns(), '#ffb35c', '#ffd9a0');
      expect(glow.points.geometry.getAttribute('position').count).toBe(n + XMAS.lights.underside + 1 + XMAS.base.lanterns);
      expect(glow.points.frustumCulled).toBe(false);
      glow.dispose();
    }
  });

  it('LOD switches close -> medium -> far with hysteresis', () => {
    expect(treeLod(20, null)).toBe(0);
    expect(treeLod(60, 0)).toBe(1);
    expect(treeLod(150, 1)).toBe(2);
    expect(treeLod(XMAS.lod.far - 2, 2)).toBe(2);
    expect(treeLod(30, 1)).toBe(0);
  });
});

describe('both trees: lights and events', () => {
  it('no real light on either tree (only the optional pool light as data)', () => {
    for (const f of ['src/world/landmarks/xmasTree/XmasTree.ts', 'src/world/landmarks/wishingTree/WishingTree.ts', 'src/world/landmarks/xmasTree/lights.ts']) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/new THREE\.(Point|Spot|RectArea|Directional)Light/);
    }
    expect(XMAS.lightSource.intensity).toBeGreaterThan(0);
  });

  it('events: wish.tie, wish.bloom, closing.glow (ceremony.glow alias), ritual.tieHere', () => {
    const bus = createTreeBus();
    const seen: string[] = [];
    bus.on('closing.glow', (p) => seen.push(`glow ${p.active}`));
    bus.on('ritual.tieHere', (p) => seen.push(`tie ${p.visitor.join(',')}`));
    bus.on('wish.tie', () => seen.push('tie'));
    bus.emit('ceremony.glow', { at: 1, active: true });
    bus.emit('closing.glow', { at: 2, active: false });
    bus.emit('ritual.tieHere', { visitor: [1, 0, 2] });
    bus.emit('wish.tie', { index: 0, position: [0, 1, 0], at: 0 });
    expect(seen).toEqual(['glow true', 'glow false', 'tie 1,0,2', 'tie']);
  });
});
