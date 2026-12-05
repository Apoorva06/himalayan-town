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

export interface Source { x: number; y: number; z: number; color: THREE.Color; intensity: number; distance: number; decay: number; light?: THREE.PointLight }

/** The sources to light, best first: nearest to the camera, with far-reaching lights counting as nearer (pure). */
export function rankSources(sources: { x: number; y: number; z: number; distance: number }[], cx: number, cy: number, cz: number, k: number): number[] {
  return sources
    .map((s, i) => ({ i, score: Math.hypot(s.x - cx, s.y - cy, s.z - cz) - 0.5 * (s.distance || 10) }))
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

  update(camera: THREE.Camera, dt: number): void {
    const list = this.sources();
    if (this.frame++ % 6 === 0) {
      const wanted = rankSources(list, camera.position.x, camera.position.y, camera.position.z, this.size).map((i) => keyOf(list[i]));
      const next = assignSlots(this.slots, wanted);
      next.forEach((k, i) => { if (k !== this.slots[i]) this.fade[i] = 0; });
      this.slots = next;
    }
    const byKey = new Map(list.map((s) => [keyOf(s), s]));
    this.pool.forEach((p, i) => {
      const src = byKey.get(this.slots[i]);
      this.fade[i] = src ? Math.min(1, this.fade[i] + dt * 2.5) : 0;
      if (!src) { p.intensity = 0; return; }
      if (src.light) src.light.getWorldPosition(p.position); else p.position.set(src.x, src.y, src.z);
      p.color.copy(src.color);
      p.intensity = src.intensity * this.fade[i];
      p.distance = src.distance;
      p.decay = src.decay;
    });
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
