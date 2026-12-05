/**
 * The square's wishing tree, pure part (tested): a mature Himalayan wild cherry (padam) from the vegetation library
 * (wishcherry_hero), shown at `scale`, with the wishing ritual's TreeShape on its real limbs and twigs, the reachable tie
 * ring, the stone kerb and the named anchors other systems travel to. User decision 5 Dec 2026: the wishing tree is
 * separate from the Christmas fir, beside the main stage.
 */
import anchorsFile from '../../config/vegetation/anchors/wishcherry_hero.json';
import configFile from '../../config/wishingTree.json';
import { REACH, rng, type TreeShape, type Vec3, type WishSlot } from '../../../ritual/logic';
import { findItem } from '../../vegetation/library/catalogue';
import { pickLod, type Lod } from '../../vegetation/library/lod';
import { anchorSet, reachSamples, treeShape, type HeroAnchors } from '../treeAnchors';

export const WISH = configFile;
const S = WISH.scale;
const raw = anchorsFile as HeroAnchors;
const scalePts = (pts: number[][]) => pts.map((p) => [p[0] * S, p[1] * S, p[2] * S, ...p.slice(3)]);
/** The cherry's anchors at the scale it is shown. */
export const CHERRY: HeroAnchors = {
  ...raw, height: raw.height * S, trunkRadius: raw.trunkRadius * S, crownBase: raw.crownBase * S,
  tiers: raw.tiers.map((t) => ({ y0: t.y0 * S, height: t.height * S, radius: t.radius * S })),
  tips: scalePts(raw.tips), shell: scalePts(raw.shell), boughs: scalePts(raw.boughs),
};
const SET = anchorSet(CHERRY, false);
export const cherryRadiusAt = SET.crownRadiusAt;
/** Height of the cherry's crown top (the ceremony wave runs base to top). */
export const CHERRY_TOP = (findItem(WISH.item)?.item.height ?? raw.height) * S;

/** The reachable tying ring: limb, twig and blossom points within a standing visitor's reach (ritual REACH band). */
export function tieRing(): WishSlot[] {
  return reachSamples(SET, WISH.reachInset);
}

let shape: TreeShape | null = null;
/** The wishing ritual's TreeShape on the real cherry (placeWishes / placeRibbons / nearestFreeRibbon use it). */
export function wishingShape(): TreeShape {
  shape ??= treeShape(SET, tieRing());
  return shape;
}

export interface NamedAnchor { id: string; position: Vec3; lookAt?: Vec3; radius?: number; facing?: number }
/**
 * Named anchors in world space for a tree standing at `origin`, turned by `facing` (radians about +Y): quick travel's
 * targets (wishing_tree.arrival, wishing_tree.tie_ring, wishes_board).
 */
export function namedAnchors(origin: Vec3 = WISH.worldSlot.position as Vec3, facing = WISH.worldSlot.facing): NamedAnchor[] {
  const c = Math.cos(facing), s = Math.sin(facing);
  const w = (p: number[]): Vec3 => [origin[0] + p[0] * c + p[2] * s, origin[1] + p[1], origin[2] - p[0] * s + p[2] * c];
  const a = WISH.anchors;
  return [
    { id: 'wishing_tree.arrival', position: w(a['wishing_tree.arrival'].position), lookAt: w(a['wishing_tree.arrival'].lookAt) },
    { id: 'wishing_tree.tie_ring', position: w(a['wishing_tree.tie_ring'].position), radius: a['wishing_tree.tie_ring'].radius },
    { id: 'wishes_board', position: w(a.wishes_board.position), facing: facing + a.wishes_board.facing },
  ];
}

export interface Stone { position: Vec3; size: Vec3; yaw: number; seed: number }
/** A low ring of rounded river stones round the trunk (the tree's own small surround). */
export function kerbStones(seed = 4): Stone[] {
  const r = rng(seed), { kerbRadius: R, kerbHeight: H, stones: n } = WISH.base, out: Stone[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.25) / n) * Math.PI * 2, len = ((2 * Math.PI * R) / n) * (1.05 + 0.2 * r());
    out.push({ position: [Math.cos(a) * R, H * 0.45, Math.sin(a) * R], size: [len, H * (0.8 + 0.35 * r()), 0.3 * (0.85 + 0.3 * r())], yaw: -a + Math.PI / 2, seed: r() });
  }
  return out;
}

/** Glow per flower for `count` wishes on this small tree: 1 up to 40, then 1/sqrt(count/40), never below 0.3. */
export function crowdGlow(count: number): number {
  return Math.max(0.3, Math.min(1, Math.sqrt(40 / Math.max(count, 1))));
}

export const WISH_LOD: readonly [number, number] = [WISH.lod.medium, WISH.lod.far];
export function wishingLod(distance: number, previous: Lod | null, scale = 1): 0 | 1 | 2 {
  return pickLod(distance, WISH_LOD, previous, scale, WISH.lod.hysteresis) as 0 | 1 | 2;
}

export { REACH };
