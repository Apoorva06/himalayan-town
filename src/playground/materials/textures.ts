/**
 * Shared tiling textures, loaded once per variant and reused by every material that names them.
 * Variants: the original JPEGs, or KTX2 (GPU-compressed, transcoded in the browser to what the GPU supports).
 */
import * as THREE from 'three';
import { sharedKtx2Loader, BASIS_PATH } from '../../materials/ktx2';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import library from '../../world/config/materials/library.json';

export type TextureVariant = 'jpeg' | 'ktx2' | 'etc1s' | 'etc1s-all' | 'uastc';
export type MapName = 'color' | 'normal' | 'orm';
export interface TextureSet { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture }

/** Dev server path of three's Basis transcoder (the production app will self-host it in V04.1). */
export const TRANSCODER_PATH = BASIS_PATH;

const cache = new Map<string, TextureSet>();
const loadTimes: number[] = [];
let variant: TextureVariant = 'jpeg';
let anisotropy = 4;
let ktx2: KTX2Loader | null = null;
let onLoaded: () => void = () => {};

export function textureUrl(set: string, map: MapName, v: TextureVariant = variant): string {
  const name = `${set}_${map}_${library.textureSize}`;
  if (v === 'jpeg') return `${import.meta.env.BASE_URL}${library.textureRoot}/${set}/${name}.jpg`;
  if (v === 'ktx2') return `${import.meta.env.BASE_URL}${library.textureRoot}/${set}/${name}.ktx2`;
  return `/assets-src/compare/${v}/textures/${set}/${name}.ktx2`; // comparison variants (dev server only)
}

/** Must be called once with the renderer so KTX2 can pick the GPU format. */
export function initTextures(renderer: THREE.WebGLRenderer, changed: () => void): void {
  anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  ktx2 = sharedKtx2Loader(renderer);
  onLoaded = changed;
}

export function setTextureVariant(v: TextureVariant): void {
  variant = v;
}

function load(url: string, colour: boolean): THREE.Texture {
  const started = performance.now();
  const done = (t: THREE.Texture) => {
    loadTimes.push(performance.now() - started);
    t.needsUpdate = true;
    onLoaded();
  };
  // materials keep a reference to the returned texture, or a clone of it with their own tiling: every clone made before
  // the picture has arrived is remembered and updated with it. Until then a clone's needsUpdate is ignored (a compressed
  // texture with no mipmaps cannot be uploaded: it threw in the town, and the clone stayed empty for good)
  const compressed = url.endsWith('.ktx2');
  if (compressed && !ktx2) throw new Error('initTextures() first');
  let loaded = false;
  const clones: THREE.Texture[] = [];
  const follow = (t: THREE.Texture) => {
    const clone = t.clone;
    t.clone = function (this: THREE.Texture) {
      const c = clone.call(this);
      if (loaded) return c;
      Object.defineProperty(c, 'needsUpdate', { configurable: true, set: () => {} });
      clones.push(c);
      follow(c);
      return c;
    } as typeof t.clone;
  };
  const arrived = (t: THREE.Texture) => {
    loaded = true;
    for (const c of clones) {
      if (compressed) {
        const from = t as THREE.CompressedTexture;
        Object.assign(c, { image: from.image, mipmaps: from.mipmaps, format: from.format, type: from.type,
          generateMipmaps: false, minFilter: from.minFilter, magFilter: from.magFilter });
      }
      delete (c as { needsUpdate?: boolean }).needsUpdate;
      c.needsUpdate = true;
    }
    done(t);
  };
  let texture: THREE.Texture;
  if (compressed) {
    // placeholder until transcoded; the content is copied in on load
    texture = new THREE.CompressedTexture([], 1, 1);
    ktx2!.load(url, (from) => {
      Object.assign(texture, { image: from.image, mipmaps: from.mipmaps, format: from.format, type: from.type,
        generateMipmaps: false, minFilter: from.minFilter, magFilter: from.magFilter });
      arrived(texture);
    });
  } else {
    texture = new THREE.TextureLoader().load(url, arrived);
  }
  follow(texture);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function getTextureSet(id: string): TextureSet {
  const key = `${variant}:${id}`;
  let set = cache.get(key);
  if (!set) {
    set = { color: load(textureUrl(id, 'color'), true), normal: load(textureUrl(id, 'normal'), false), orm: load(textureUrl(id, 'orm'), false) };
    cache.set(key, set);
  }
  return set;
}

/** Frees the GPU copies of textures no longer in use (e.g. after switching variant). */
export function disposeOtherVariants(): void {
  for (const [key, set] of cache) {
    if (key.startsWith(`${variant}:`)) continue;
    Object.values(set).forEach((t) => t.dispose());
    cache.delete(key);
  }
}

/** Bytes per pixel on the GPU for the compressed formats KTX2Loader may pick. */
function bytesPerPixel(t: THREE.Texture): number {
  const f = t.format as number;
  const half = [THREE.RGB_S3TC_DXT1_Format, THREE.RGBA_S3TC_DXT1_Format, THREE.RGB_ETC1_Format, THREE.RGB_ETC2_Format,
    THREE.RGB_PVRTC_4BPPV1_Format, THREE.RGBA_PVRTC_4BPPV1_Format] as number[];
  if ((t as THREE.CompressedTexture).isCompressedTexture) return half.includes(f) ? 0.5 : 1;
  return 4;
}

/** Graphics memory of the loaded textures: exact for KTX2 (sum of mip levels), RGBA8 + 1/3 for mipmaps for JPEG. */
export function textureMemoryBytes(): { bytes: number; count: number; format: string } {
  let bytes = 0;
  let count = 0;
  const formats = new Set<string>();
  for (const set of cache.values()) {
    for (const t of [set.color, set.normal, set.orm]) {
      const ct = t as THREE.CompressedTexture;
      if (ct.isCompressedTexture && ct.mipmaps?.length) {
        bytes += ct.mipmaps.reduce((sum, m) => sum + (m as { data: ArrayBufferView }).data.byteLength, 0);
        formats.add(bytesPerPixel(t) === 0.5 ? 'BC1/ETC (0.5 B/px)' : 'BC7/ASTC (1 B/px)');
        count += 1;
      } else {
        const image = t.image as { width?: number; height?: number } | undefined;
        if (image?.width && image.height && !ct.isCompressedTexture) {
          bytes += image.width * image.height * 4 * (4 / 3);
          formats.add('RGBA8');
          count += 1;
        }
      }
    }
  }
  return { bytes, count, format: [...formats].join(' + ') };
}

export function textureLoadTimes(): number[] {
  return [...loadTimes];
}
