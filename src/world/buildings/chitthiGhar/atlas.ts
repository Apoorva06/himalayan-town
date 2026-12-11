import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Packs canvas textures into one atlas and merges every flat "plane" that uses them into one mesh: the signs, letters,
 * postcards and poems of The Letter House become one draw call per atlas instead of one per piece of paper.
 */
export type AtlasPlane = { tex: string; x: number; y: number; z: number; w: number; h: number; rot: [number, number, number];
  /** Euler order of `rot` (default XYZ); YXZ tilts a plane about its own horizontal axis after turning it. */
  order?: 'XYZ' | 'YXZ' };

export interface Atlas { texture: THREE.CanvasTexture; rects: Map<string, { u0: number; v0: number; u1: number; v1: number }> }

/** Shelf packing into a square atlas; images are scaled down evenly until they fit. */
export function packAtlas(images: Map<string, HTMLCanvasElement>, size = 2048, maxScale = 1): Atlas {
  const keys = [...images.keys()].sort((a, b) => images.get(b)!.height - images.get(a)!.height);
  const area = keys.reduce((s, k) => s + images.get(k)!.width * images.get(k)!.height, 0);
  let scale = Math.min(maxScale, Math.sqrt((0.82 * size * size) / Math.max(1, area)));
  const pad = 3;
  for (let attempt = 0; attempt < 12; attempt++, scale *= 0.92) {
    const place = new Map<string, [number, number, number, number]>();
    let x = 0, y = 0, shelf = 0, ok = true;
    for (const k of keys) {
      const im = images.get(k)!, w = Math.ceil(im.width * scale) + 2 * pad, h = Math.ceil(im.height * scale) + 2 * pad;
      if (x + w > size) { x = 0; y += shelf; shelf = 0; }
      if (y + h > size) { ok = false; break; }
      place.set(k, [x + pad, y + pad, w - 2 * pad, h - 2 * pad]);
      x += w; shelf = Math.max(shelf, h);
    }
    if (!ok) continue;
    const canvas = document.createElement('canvas');
    // only as tall as the pictures need (the rugs fill little more than a third of a square): same pixels, less memory
    const height = Math.min(size, Math.ceil((y + shelf) / 4) * 4);
    canvas.width = size;
    canvas.height = height;
    const c = canvas.getContext('2d')!;
    const rects = new Map<string, { u0: number; v0: number; u1: number; v1: number }>();
    for (const [k, [px, py, w, h]] of place) {
      const im = images.get(k)!;
      // draw with a 1-pixel bleed so mipmaps do not pick up neighbours' colours at the edges
      c.drawImage(im, px - 1, py - 1, w + 2, h + 2);
      c.drawImage(im, px, py, w, h);
      rects.set(k, { u0: px / size, v0: 1 - (py + h) / height, u1: (px + w) / size, v1: 1 - py / height });
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { texture, rects };
  }
  throw new Error('atlas: images do not fit');
}

/** One merged geometry for many planes, each mapped to its rectangle in the atlas. */
export function mergePlanes(planes: AtlasPlane[], atlas: Atlas): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const p of planes) {
    const r = atlas.rects.get(p.tex);
    if (!r) continue;
    const g = new THREE.PlaneGeometry(p.w, p.h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
    g.applyMatrix4(m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set(p.rot[0], p.rot[1], p.rot[2], p.order ?? 'XYZ')), new THREE.Vector3(1, 1, 1)));
    parts.push(g);
  }
  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return merged;
}
