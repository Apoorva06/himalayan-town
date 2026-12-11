/**
 * Low and Medium picture quality load copies of the models whose pictures stay compressed in graphics memory
 * (tools/textures/glb_ktx2.py writes them and the list). High loads the originals. Done by URL on three's loading manager,
 * so no venue has to know; every GLTFLoader that may meet one has the shared KTX2 loader set.
 */
import * as THREE from 'three';
import copies from '../world/config/smallModels.json';

const SMALL = new Map(Object.entries(copies as Record<string, string>));

/** The copy to load instead of `url`, or the url itself (pure; `base` is the app's base path). */
export function smallUrl(url: string, base: string = import.meta.env.BASE_URL): string {
  const root = `${base}assets/`;
  const copy = url.startsWith(root) ? SMALL.get(url.slice(root.length)) : undefined;
  return copy ? root + copy : url;
}

/** Switch the swap on or off; call before models are requested. */
export function useSmallModels(on: boolean): void {
  THREE.DefaultLoadingManager.setURLModifier(on ? (url) => smallUrl(url) : undefined);
}
