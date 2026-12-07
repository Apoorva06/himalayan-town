/**
 * The light director (V04 performance): every point light in the town (venues' interior lamps and fires, bonfires, the
 * tree, the stage) plus the road lanterns is a *source*; only a small fixed pool of real three.js point lights is drawn,
 * each copying one of the sources nearest the camera (colour, intensity with its flicker, reach, position), fading in and
 * out when the set changes.
 *
 * Why: three.js lights every pixel of every lit material with every light, and compiles a shader per light count.
 * The town had 18 point lights (12-35 fps in the square on the laptop) and each venue arriving or hiding its lights
 * recompiled every material (freezes of tens of seconds on the D3D11 driver). With the director the count never changes.
 * The original lights are taken out of rendering with layers (not `visible`), so the venues' own code is untouched.
 */
import * as THREE from 'three';

export const POOL_SIZE = 5;
/**
 * Stabilisation D1/A4 (6 Dec 2026): what the pool lights follows the *visitor* (the focus), not the camera, so a room looks
 * the same from its doorway as from inside and nothing changes as the camera swings or pulls in. The sources of the room the
 * visitor is in or about to enter are reserved first (up to ROOM_SLOTS). A light already in the pool keeps its place until
 * another beats it by KEEP metres (no swapping back and forth at a tie), and a slot that changes source fades the old one
 * out before fading the new one in (never an instant drop to dark).
 */
export const ROOM_SLOTS = 3;
const KEEP = 1.5, FADE_IN = 3, FADE_OUT = 5;
export interface Focus { x: number; y: number; z: number; /** a source belongs to the room the visitor is in or entering */ inRoom?: (x: number, y: number, z: number) => boolean }

export interface Source { x: number; y: number; z: number; color: THREE.Color; intensity: number; distance: number; decay: number; light?: THREE.PointLight }

/** The sources to light, best first: nearest to the camera, with far-reaching lights counting as nearer (pure). */
export function rankSources(sources: { x: number; y: number; z: number; distance: number }[], cx: number, cy: number, cz: number, k: number,
  bonus: (i: number) => number = () => 0): number[] {
  return sources
    .map((s, i) => ({ i, score: Math.hypot(s.x - cx, s.y - cy, s.z - cz) - 0.5 * (s.distance || 10) - bonus(i) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, k)
    .map((e) => e.i);
}

/** Keeps sources in the slot they already have; new ones take the free slots (pure). Returns the source per slot (-1 = none). */
export function assignSlots(current: number[], wanted: number[]): number[] {
  const next = current.map((s) => (wanted.includes(s) ? s : -1));
  for (const w of wanted) if (!next.includes(w)) next[next.indexOf(-1)] = w;
  return next;
}

const world = new THREE.Vector3();

export class LightDirector {
  readonly pool: THREE.PointLight[] = [];
  private lights: THREE.PointLight[] = [];
  private virtual = new Map<string, Source[]>();
  private slots: number[];
  private fade: number[];
  /** per slot: the source still fading out before the new one comes in (-1 = none) */
  private leaving: number[];
  private frame = 0;
  readonly size: number;

  constructor(size = POOL_SIZE) {
    this.size = size;
    for (let i = 0; i < size; i++) {
      const l = new THREE.PointLight('#ffb066', 0, 8, 2);
      l.name = `light-pool-${i}`;
      l.userData.pool = true;
      this.pool.push(l);
    }
    this.slots = new Array(size).fill(-1);
    this.fade = new Array(size).fill(0);
    this.leaving = new Array(size).fill(-1);
  }

  /** Takes every point light under root (except the pool) out of rendering and makes it a source. */
  collect(root: THREE.Object3D): void {
    root.traverse((o) => {
      const l = o as THREE.PointLight;
      if (!l.isPointLight || l.userData.pool || this.lights.includes(l)) return;
      l.layers.disableAll();
      this.lights.push(l);
    });
  }

  /** Lights that exist only as data, by group (the road lanterns, the Kashmiri hall's 94 baked lamps). */
  setVirtual(group: string, sources: Source[]): void { this.virtual.set(group, sources); }

  get sourceCount(): number { let n = this.lights.length; for (const v of this.virtual.values()) n += v.length; return n; }

  private sources(): Source[] {
    const out: Source[] = [];
    for (const l of this.lights) {
      // a light its venue has switched off (hidden group) is not a source, unless the venue's adapter marked it as always
      // on (Chitthi Ghar culls its interior at 24 m, but its four lights keep glowing out of its windows)
      let on = true;
      if (!l.userData.alwaysSource) for (let n: THREE.Object3D | null = l; n; n = n.parent) if (!n.visible) { on = false; break; }
      if (!on || l.intensity <= 0) continue;
      l.getWorldPosition(world);
      out.push({ x: world.x, y: world.y, z: world.z, color: l.color, intensity: l.intensity, distance: l.distance, decay: l.decay, light: l });
    }
    for (const v of this.virtual.values()) for (const s of v) out.push(s);
    return out;
  }

  /** One frame. `focus`: the visitor (absent: the camera, as in the dev previews). */
  update(camera: THREE.Camera, dt: number, focus?: Focus): void {
    const list = this.sources();
    const f = focus ?? camera.position;
    if (this.frame++ % 6 === 0) {
      const held = new Set(this.slots);
      const inRoom = focus?.inRoom;
      const roomOf = inRoom ? list.map((s) => inRoom(s.x, s.y, s.z)) : null;
      const bonus = (i: number) => (held.has(keyOf(list[i])) ? KEEP : 0) + (roomOf?.[i] ? 100 : 0);
      const ranked = rankSources(list, f.x, f.y, f.z, this.size, bonus);
      // at most ROOM_SLOTS of the room's own lights are forced in; the rest compete as usual
      let forced = 0;
      const wanted = ranked.filter((i) => !roomOf?.[i] || forced++ < ROOM_SLOTS).map((i) => keyOf(list[i]));
      if (wanted.length < this.size) for (const i of rankSources(list, f.x, f.y, f.z, list.length, (j) => (held.has(keyOf(list[j])) ? KEEP : 0))) {
        if (wanted.length >= this.size) break;
        const k = keyOf(list[i]);
        if (!roomOf?.[i] && !wanted.includes(k)) wanted.push(k);
      }
      const next = assignSlots(this.slots, wanted);
      next.forEach((k, i) => { if (k !== this.slots[i] && this.slots[i] !== -1 && this.fade[i] > 0) this.leaving[i] = this.slots[i]; });
      this.slots = next;
    }
    const byKey = new Map(list.map((s) => [keyOf(s), s]));
    this.pool.forEach((p, i) => {
      // a slot handing over: the old light fades out first, then the new one fades in
      const out = this.leaving[i] !== -1 ? byKey.get(this.leaving[i]) : undefined;
      if (out && this.fade[i] > 0) { this.fade[i] = Math.max(0, this.fade[i] - dt * FADE_OUT); this.copy(p, out, this.fade[i], dt); return; }
      this.leaving[i] = -1;
      const src = byKey.get(this.slots[i]);
      this.fade[i] = src ? Math.min(1, this.fade[i] + dt * FADE_IN) : 0;
      if (!src) { p.intensity = 0; return; }
      this.copy(p, src, this.fade[i], dt);
    });
  }

  private copy(p: THREE.PointLight, src: Source, k: number, dt: number): void {
    if (src.light) src.light.getWorldPosition(p.position); else p.position.set(src.x, src.y, src.z);
    p.color.copy(src.color);
    // eased (about 0.12 s): a source's flicker reaches the scene as a breath, never a one-frame dip (stabilisation,
    // 7 Dec 2026: lit surfaces near flickering sources blinked); a slot taking a new source starts from its fade anyway
    const want = src.intensity * k;
    p.intensity = k === 0 || dt <= 0 ? want : p.intensity + (want - p.intensity) * (1 - Math.exp(-dt / 0.12));
    p.distance = src.distance;
    p.decay = src.decay;
  }
}

/** A stable key per source (light id, or a virtual source's position). */
const ids = new WeakMap<object, number>();
let nextId = 1;
function keyOf(s: Source): number {
  const o = s.light ?? s;
  let id = ids.get(o);
  if (!id) { id = nextId++; ids.set(o, id); }
  return id;
}
