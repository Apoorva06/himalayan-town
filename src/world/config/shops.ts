/**
 * The six entrance shops: typed config, validation and pure helpers (colliders, frames, light sources). No three.js, so the
 * unit tests and the V04 town can use it directly. Data: shops.json. Component: src/world/buildings/shops/Shop.tsx.
 */
import data from './shops.json';

export const SHOP_STATES = ['open', 'opening_soon', 'link_out'] as const;
export type ShopState = (typeof SHOP_STATES)[number];
export const SHOP_THEMES = ['pashmina', 'papier_mache', 'kahwa', 'woollens', 'crochet', 'popup'] as const;
export type ShopTheme = (typeof SHOP_THEMES)[number];
export const ANCHOR_IDS = ['counter', 'shopkeeper', 'display', 'sign', 'blade', 'link_anchor', 'artisan_note', 'visitor'] as const;
export type AnchorId = (typeof ANCHOR_IDS)[number];

export interface Bilingual { en: string; hi: string }
export interface ShopStyle {
  roof: 'gable-front' | 'gable-side';
  pitchDeg: number;
  overhang: number;
  sign: 'painted-green' | 'painted-red' | 'painted-cream' | 'carved-walnut' | 'painted-pastel' | 'painted-ivory' | 'painted-turquoise' | 'painted-terracotta';
  /** Which side of the counter the door is on (+1 right, -1 left, facing the shop). */
  door: 1 | -1;
  canopy: 'shutter-awning' | 'cloth' | 'cloth-stripe' | 'slate' | 'none';
  canopyColor: string;
  carving: number;
  loft: 'balcony' | 'window' | 'lattice' | 'gallery' | 'none';
  /** The storefront: glazed bay, open counter or door-and-window; hood; how the sign is mounted; the display furniture. */
  front: { front: 'bay' | 'counter' | 'doorWindow'; hood: 'timber' | 'cloth' | 'slate' | 'none'; signMount: 'fascia' | 'lintel' | 'hanging' | 'painted'; display: 'tables' | 'cabinets' | 'shelves' | 'racks' | 'arches' | 'panels' };
  /** The wall stone, from the stone study (B grey masonry, C dry-stacked, D dry-stacked greyer). */
  stone: 'B' | 'C' | 'D';
  /** 1, 1.5 (a low loft) or 2 (a full upper floor, exterior only). */
  storeys: 1 | 1.5 | 2;
  seed: number;
}
/** [x, y, z] or, for a person, [x, y, z, faceDeg] (0 = facing +z, the street). */
export type Anchor = [number, number, number] | [number, number, number, number];
export interface ShopDef {
  id: string;
  theme: ShopTheme;
  name: Bilingual;
  tagline: Bilingual;
  state: ShopState;
  footprint: { width: number; depth: number };
  style: ShopStyle;
  anchors: Record<AnchorId, Anchor> & Partial<Record<string, Anchor>>;
  /** Colour personality: warm-white light tint, inside wall, door/shutter paint, pool tint, goods accents. */
  palette: { feeling: string; glow: string; wall: string; door: string; pool: string; accents: string[] };
  /** Purchasing (future, data only). */
  purchase?: { enabled: boolean; note: string };
  /** The user's own brand (The Everlasting Garden). */
  brand?: { owner: string; note: string };
  partner: { label: string; url: string };
  popup?: { event: string; maker: Bilingual; goods: string[]; panels: { print: number }[]; easels: number[]; demo: string; featured: Bilingual };
  sounds: Record<string, string>;
  animations: Record<string, string>;
}
export interface ShopsFile {
  version: number;
  defaults: {
    state: ShopState; depth: number; groundHeight: number; loftHeight: number; upperHeight: number; plinth: number; counterHeight: number; counterFront: number;
    farDistance: number; light: { y: number; z: number; color: string; intensity: number; distance: number; decay: number };
  };
  text: { openingSoon: Bilingual; artisan: Bilingual & { line: string }; partner: Bilingual };
  shops: ShopDef[];
}

const EVENT = /^[a-z]+\.[a-z_]+$/;
const DEVANAGARI = /[ऀ-ॿ]/;

/** Validation errors for a shops file (empty = valid). Pure, used by the tests and at load time in dev. */
export function shopsErrors(f: ShopsFile): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  if (!SHOP_STATES.includes(f.defaults.state)) out.push(`defaults.state "${f.defaults.state}"`);
  for (const t of [f.text.openingSoon, f.text.artisan, f.text.partner]) if (!t.en || !DEVANAGARI.test(t.hi)) out.push(`text "${t.en}" needs EN and Devanagari`);
  for (const s of f.shops) {
    const at = `shop ${s.id}`;
    if (ids.has(s.id)) out.push(`${at}: duplicate id`);
    ids.add(s.id);
    if (!SHOP_THEMES.includes(s.theme)) out.push(`${at}: theme "${s.theme}"`);
    if (!SHOP_STATES.includes(s.state)) out.push(`${at}: state "${s.state}"`);
    if (!s.name?.en || !DEVANAGARI.test(s.name?.hi ?? '')) out.push(`${at}: name needs EN and Devanagari`);
    const { width, depth } = s.footprint;
    if (!(width >= 3.2 && width <= 6) || !(depth >= 3.5 && depth <= 6)) out.push(`${at}: footprint ${width} x ${depth} outside 3.2-6 x 3.5-6 m`);
    if (!(s.style.pitchDeg >= 18 && s.style.pitchDeg <= 40)) out.push(`${at}: pitch ${s.style.pitchDeg}`);
    for (const id of ANCHOR_IDS) {
      const a = s.anchors[id];
      if (!a || a.length < 3 || a.some((v) => !Number.isFinite(v))) { out.push(`${at}: anchor ${id} missing`); continue; }
      // every anchor sits within the footprint plus the street apron (3.2 m in front, 0.5 m at the sides)
      if (Math.abs(a[0]) > width / 2 + 0.5 || a[2] < -depth / 2 || a[2] > depth / 2 + 3.2 || a[1] < 0 || a[1] > 6) out.push(`${at}: anchor ${id} outside the shop`);
    }
    for (const [k, v] of [...Object.entries(s.sounds), ...Object.entries(s.animations)]) if (!EVENT.test(v)) out.push(`${at}: event name ${k}="${v}" (area.event)`);
    if (!s.sounds.bell) out.push(`${at}: no bell sound`);
    if (s.theme === 'popup' && !s.popup) out.push(`${at}: pop-up needs its event block`);
    if (!s.palette || !/^#[0-9a-f]{6}$/i.test(s.palette.glow) || !/^#[0-9a-f]{6}$/i.test(s.palette.door)) out.push(`${at}: palette`);
    if (s.style.door !== 1 && s.style.door !== -1) out.push(`${at}: door side`);
    if (!['B', 'C', 'D'].includes(s.style.stone)) out.push(`${at}: stone`);
    if (![1, 1.5, 2].includes(s.style.storeys) || (s.style.storeys === 1) !== (s.style.loft === 'none')) out.push(`${at}: storeys / loft`);
  }
  return out;
}

export const SHOPS_FILE = data as unknown as ShopsFile;
export const SHOPS: ShopDef[] = SHOPS_FILE.shops;
export const SHOP_DEFAULTS = SHOPS_FILE.defaults;
export const SHOP_TEXT = SHOPS_FILE.text;

export function getShop(id: string): ShopDef {
  const s = SHOPS.find((x) => x.id === id);
  if (!s) throw new Error(`unknown shop "${id}"`);
  return s;
}

/** The state to draw: an explicit prop wins, then the config, then the default (opening_soon). */
export function resolveState(id: string, override?: ShopState | null): ShopState {
  if (override && SHOP_STATES.includes(override)) return override;
  const s = SHOPS.find((x) => x.id === id)?.state;
  return s && SHOP_STATES.includes(s) ? s : SHOP_DEFAULTS.state;
}

/** What each state shows (pure; the component and the tests read this). */
export function stateFeatures(state: ShopState) {
  return {
    fullDisplay: state !== 'opening_soon',
    shopkeeperSeat: state !== 'opening_soon',
    shuttersHalfClosed: state === 'opening_soon',
    crates: state === 'opening_soon',
    teaser: state === 'opening_soon',
    openingSoonBoard: state === 'opening_soon',
    artisanNote: state === 'opening_soon',
    partnerLabel: state === 'link_out',
    linkAnchor: state === 'link_out' || state === 'opening_soon',
  };
}

/* ---------- frames ---------- */

export interface Placement { x: number; z: number; rotY: number }

/** Local (x, z) to world for a placement (three.js rotation.y convention). */
export function toWorld(x: number, z: number, at: Placement): { x: number; z: number } {
  const c = Math.cos(at.rotY), s = Math.sin(at.rotY);
  return { x: at.x + c * x + s * z, z: at.z - s * x + c * z };
}

export function toLocal(wx: number, wz: number, at: Placement): { x: number; z: number } {
  const dx = wx - at.x, dz = wz - at.z, c = Math.cos(at.rotY), s = Math.sin(at.rotY);
  return { x: c * dx - s * dz, z: s * dx + c * dz };
}

/* ---------- collision ---------- */

/** Local box [minX, maxX, minZ, maxZ]. */
export type LBox = [number, number, number, number];

/** Front face of the counter (local z): visitors browse up to here. */
export const counterFace = () => SHOP_DEFAULTS.counterFront + 0.12;

/**
 * Everything that blocks walking, local frame: the body (walls, counter, interior) as one box up to the counter face, the
 * plinth step lip, and in opening_soon the easel board in front. Shops are browsed from the street; nobody walks inside.
 */
export function shopColliders(id: string, state?: ShopState): LBox[] {
  const s = getShop(id), w = s.footprint.width / 2, d = s.footprint.depth / 2;
  const out: LBox[] = [[-w, w, -d, counterFace()]];
  if (stateFeatures(resolveState(id, state)).openingSoonBoard) {
    const [ex, , ez] = easelSpot(s);
    out.push([ex - 0.36, ex + 0.36, ez - 0.3, ez + 0.3]);
  }
  return out;
}

/** Where the opening-soon easel stands: in front, on the side away from the blade sign. */
export function easelSpot(s: ShopDef): [number, number, number] {
  const side = s.anchors.blade[0] > 0 ? -1 : 1;
  return [side * (s.footprint.width / 2 - 0.55), 0, counterFace() + 0.62];
}

export function blockedLocal(id: string, x: number, z: number, r = 0.35, state?: ShopState): boolean {
  return shopColliders(id, state).some(([x0, x1, z0, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r);
}

/** World-space test for any placement (exact for any rotation: the point is turned into the shop's local frame). */
export function blockedWorld(id: string, wx: number, wz: number, at: Placement, r?: number, state?: ShopState): boolean {
  const l = toLocal(wx, wz, at);
  return blockedLocal(id, l.x, l.z, r, state);
}

/**
 * Camera clearance (pure): false when a camera at world (wx, wy, wz) would sit inside a shop's body or inside the
 * storefront zone under its hood, awning, blade sign and lantern (where it would clip through cloth and timber or sit
 * against a lamp). The zone is the frontage up to 1.25 m into the street, from 1.8 m up to the roof.
 */
export function cameraClear(id: string, wx: number, wy: number, wz: number, at: Placement, groundY = 0): boolean {
  const s = getShop(id), l = toLocal(wx, wz, at), y = wy - groundY, hw = s.footprint.width / 2;
  if (blockedLocal(id, l.x, l.z, 0.25)) return false;
  return !(Math.abs(l.x) < hw + 0.2 && l.z > counterFace() - 0.2 && l.z < counterFace() + 1.25 && y > 1.8 && y < 6.5);
}

/** Pulls a wanted camera position towards the head until it is clear of every shop (pure; 16 steps along the line). */
export function pullCamera(head: [number, number, number], want: [number, number, number], shops: { id: string; at: Placement }[]): [number, number, number] {
  for (let i = 16; i >= 0; i--) {
    const t = i / 16, p: [number, number, number] = [head[0] + (want[0] - head[0]) * t, head[1] + (want[1] - head[1]) * t, head[2] + (want[2] - head[2]) * t];
    if (shops.every((s) => cameraClear(s.id, p[0], p[1], p[2], s.at))) return p;
  }
  return head;
}

/** An anchor in world coordinates (y relative to the placement's ground; faceDeg turned with the shop). */
export function anchorWorld(id: string, anchor: AnchorId, at: Placement): { x: number; y: number; z: number; faceDeg?: number } {
  const a = getShop(id).anchors[anchor];
  const p = toWorld(a[0], a[2], at);
  return { x: p.x, y: a[1], z: p.z, ...(a.length > 3 ? { faceDeg: (a[3] as number) + (at.rotY * 180) / Math.PI } : {}) };
}

/* ---------- light source (data only; the town's light pool may take it over) ---------- */

export interface LightSourceData { id: string; x: number; y: number; z: number; color: string; intensity: number; distance: number; decay: number }

/** One warm source per shop, in front of the shelves under the lintel; dimmer while opening soon (still alive). */
export function shopLightSource(id: string, at: Placement, groundY = 0, state?: ShopState): LightSourceData {
  const L = SHOP_DEFAULTS.light, p = toWorld(0, L.z, at);
  const k = resolveState(id, state) === 'opening_soon' ? 0.7 : 1;
  return { id: `shop:${id}`, x: p.x, y: groundY + L.y, z: p.z, color: L.color, intensity: L.intensity * k, distance: L.distance, decay: L.decay };
}

/* ---------- sign bake key ---------- */

/** Every text the sign atlas carries, in drawing order (the bake key is a hash of this). */
export function signTexts(): string[] {
  const t = SHOP_TEXT;
  return [t.openingSoon.en, t.openingSoon.hi, t.artisan.en, t.artisan.hi, t.artisan.line, t.partner.en, t.partner.hi,
    ...SHOPS.flatMap((s) => [s.id, s.name.en, s.name.hi, s.tagline.en, s.tagline.hi, s.partner.label, s.popup?.maker.en ?? '', s.popup?.maker.hi ?? '', s.popup?.event ?? '', s.popup?.featured.en ?? '', s.popup?.featured.hi ?? ''])];
}

/** Short stable hash (FNV-1a, hex) of the sign texts: the baked atlas file carries it in its name. */
export function signKey(texts = signTexts()): string {
  let h = 0x811c9dc5;
  for (const ch of texts.join('\u0001')) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0').slice(0, 6);
}
