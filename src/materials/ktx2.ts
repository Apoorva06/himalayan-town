import type * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

/**
 * The one KTX2 (Basis) texture loader for the whole app (stabilisation A7, 6 Dec 2026).
 *
 * Before, six modules made their own loader, and five pointed at `/node_modules/three/examples/jsm/libs/basis/`, which
 * exists only on the dev server: in a production build their textures failed to load. Each loader also started its own
 * transcoder web workers ("Multiple active KTX2 loaders"). Everything now shares this loader and the self-hosted decoder
 * copied to `public/decoders/basis/` (served under the app's base path). Never dispose it.
 */
export const BASIS_PATH = `${import.meta.env.BASE_URL}decoders/basis/`;
let shared: KTX2Loader | null = null;

export function sharedKtx2Loader(renderer: THREE.WebGLRenderer): KTX2Loader {
  if (!shared) shared = new KTX2Loader().setTranscoderPath(BASIS_PATH).detectSupport(renderer);
  return shared;
}
