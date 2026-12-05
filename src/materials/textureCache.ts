/**
 * One texture cache for the whole library (ML1). Each map file is loaded once; materials that tile it differently get a
 * clone that shares the same image source, so the GPU keeps one copy (three.js uploads per source, not per clone).
 * Colour spaces follow rules.ts COLOUR_SPACE: colour maps sRGB, normal and ORM maps linear (NoColorSpace).
 */
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { CATALOGUE, TEXTURE_ROOT } from './catalogue';
import { COLOUR_SPACE, mapFile } from './rules';
import type { MapRole } from './types';

export type LibraryFormat = 'ktx2' | 'jpg';

interface Entry { texture: THREE.Texture; ready: Promise<THREE.Texture>; bytes: number; started: number; ms: number }

const cache = new Map<string, Entry>();
let ktx2: KTX2Loader | null = null;
let format: LibraryFormat = 'ktx2';
let anisotropy = 4;
const listeners = new Set<() => void>();

/** Call once with the renderer. transcoderPath: where three's Basis transcoder is served. */
export function initLibraryTextures(renderer: THREE.WebGLRenderer, options: { format?: LibraryFormat; transcoderPath?: string } = {}): void {
  format = options.format ?? 'ktx2';
  anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (format === 'ktx2' && !ktx2) ktx2 = new KTX2Loader().setTranscoderPath(options.transcoderPath ?? '/node_modules/three/examples/jsm/libs/basis/').detectSupport(renderer);
}

export function libraryFormat(): LibraryFormat {
  return format;
}

/** Called whenever a texture finishes loading (e.g. to re-render on demand). */
export function onLibraryTextureLoaded(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function libraryTextureUrl(set: string, role: MapRole, f: LibraryFormat = format): string {
  const def = CATALOGUE.sets[set];
  if (!def) throw new Error(`unknown texture set "${set}"`);
  return `${import.meta.env.BASE_URL}${TEXTURE_ROOT}/${mapFile(set, role, def.size, f)}`;
}

function setup(t: THREE.Texture, role: MapRole): void {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = COLOUR_SPACE[role] === 'srgb' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
}

function mipBytes(t: THREE.Texture): number {
  const ct = t as THREE.CompressedTexture;
  if (ct.isCompressedTexture && ct.mipmaps?.length) return ct.mipmaps.reduce((s, m) => s + (m as { data: ArrayBufferView }).data.byteLength, 0);
  const img = t.image as { width?: number; height?: number } | undefined;
  return img?.width && img.height ? Math.round(img.width * img.height * 4 * (4 / 3)) : 0;
}

/** The shared base texture of one map (loads it on first use). */
export function libraryMap(set: string, role: MapRole): Entry {
  const url = libraryTextureUrl(set, role);
  let entry = cache.get(url);
  if (entry) return entry;
  const started = performance.now();
  let texture: THREE.Texture;
  let ready: Promise<THREE.Texture>;
  if (format === 'ktx2') {
    if (!ktx2) throw new Error('initLibraryTextures() first');
    // the entry's texture is replaced by the transcoded one when it arrives; materials only ever receive loaded maps
    texture = new THREE.CompressedTexture([], 1, 1);
    ready = ktx2.loadAsync(url).then((loaded) => {
      setup(loaded, role);
      entry!.texture = loaded;
      return loaded;
    });
  } else {
    texture = new THREE.Texture();
    ready = new THREE.TextureLoader().loadAsync(url).then((loaded) => {
      setup(loaded, role);
      entry!.texture = loaded;
      return loaded;
    });
  }
  const e: Entry = { texture, ready, bytes: 0, started, ms: 0 };
  entry = e;
  ready.then((t) => {
    e.bytes = mipBytes(t);
    e.ms = performance.now() - started;
    listeners.forEach((fn) => fn());
  }).catch(() => { /* reported by the caller through ready */ });
  cache.set(url, e);
  return e;
}

/** A clone of a shared map with its own repeat (same GPU copy), made once the map has loaded (no placeholder reaches the GPU). */
export function tiledMap(set: string, role: MapRole, repeat: number | [number, number]): Promise<THREE.Texture> {
  return libraryMap(set, role).ready.then((t) => {
    const clone = t.clone();
    const [ru, rv] = typeof repeat === 'number' ? [repeat, repeat] : repeat;
    clone.repeat.set(ru, rv);
    clone.needsUpdate = true;
    return clone;
  });
}

/** Starts loading every map in the list (a venue's load-on-demand list); resolves when all are ready. */
export function preloadLibraryMaps(maps: { set: string; role: MapRole }[]): Promise<THREE.Texture[]> {
  return Promise.all(maps.map(({ set, role }) => libraryMap(set, role).ready));
}

/** GPU memory of the loaded library textures (exact mip sizes for KTX2; RGBA8 + mipmaps for JPEG). */
export function libraryTextureStats(): { count: number; bytes: number; loadMs: number[]; urls: string[] } {
  const entries = [...cache.entries()].filter(([, e]) => e.bytes > 0);
  return { count: entries.length, bytes: entries.reduce((s, [, e]) => s + e.bytes, 0), loadMs: entries.map(([, e]) => e.ms), urls: entries.map(([u]) => u) };
}

/** Frees every library texture (e.g. when leaving a venue). Materials keep working once maps are loaded again. */
export function disposeLibraryTextures(): void {
  for (const e of cache.values()) e.texture.dispose();
  cache.clear();
}
