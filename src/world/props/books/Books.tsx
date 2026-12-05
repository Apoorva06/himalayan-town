import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { ATLAS, cellUV, drawSpineAtlas, loadBookFonts } from './spines';
import type { BookInstance } from './layout';

/**
 * Shared book library (VR.2): every book of a venue in ONE instanced draw call. A unit book (thickness x, height y,
 * depth z, spine facing +z, origin at the bottom centre) is scaled per instance; a per-instance atlas cell picks its spine.
 * The covers take the spine's own cloth colour (a narrow strip of its cell), the top, bottom and fore-edge the page cell.
 * Usage: <Books books={fillShelf({...})} />. Instances are static (set once).
 */
const BASE = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
let loader: KTX2Loader | null = null;
let shared: { texture: THREE.Texture | null; waiting: ((t: THREE.Texture) => void)[] } | null = null;

/** Unit book geometry with a per-vertex face kind: 0 spine, 1 cover, 2 pages. */
export function bookGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const n = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const face = new Float32Array(n.count);
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i), nz = n.getZ(i);
    face[i] = nz > 0.5 ? 0 : Math.abs(nx) > 0.5 ? 1 : 2;
    // pages: leaf lines run along the book's height on the fore-edge and across on top/bottom
    if (face[i] === 2 && Math.abs(n.getY(i)) < 0.5) uv.setXY(i, uv.getY(i), uv.getX(i));
  }
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 1));
  return g;
}

function bookMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'books_spines', color: '#8a6a4a', roughness: 0.82, metalness: 0 });
  const cell = cellUV(0), pages = cellUV(ATLAS.pagesCell);
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aFace;
attribute float aCell;
varying vec2 vBookUv;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
{
  float cell = aFace > 1.5 ? ${ATLAS.pagesCell.toFixed(1)} : aCell;
  vec2 origin = vec2(mod(cell, ${ATLAS.cols.toFixed(1)}) * ${cell.w.toFixed(6)}, 1.0 - (floor(cell / ${ATLAS.cols.toFixed(1)}) + 1.0) * ${cell.h.toFixed(6)});
  vec2 local = aFace > 0.5 && aFace < 1.5 ? vec2(0.04 + uv.x * 0.06, 0.2 + uv.y * 0.6) : uv;
  vBookUv = origin + local * vec2(${cell.w.toFixed(6)}, ${cell.h.toFixed(6)});
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBookUv;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  diffuseColor *= texture2D( map, vBookUv );
#endif`);
  };
  m.customProgramCacheKey = () => `books-${pages.u}`;
  return m;
}

/** The atlas, loaded once for every venue (KTX2; a canvas painted at runtime if the file is missing). */
function useAtlas(material: THREE.MeshStandardMaterial) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const use = (t: THREE.Texture) => { material.map = t; material.color.set('#ffffff'); material.needsUpdate = true; };
    if (shared?.texture) { use(shared.texture); return; }
    if (shared) { shared.waiting.push(use); return; }
    shared = { texture: null, waiting: [use] };
    const done = (t: THREE.Texture) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; shared!.texture = t; shared!.waiting.forEach((f) => f(t)); shared!.waiting = []; };
    loader ??= new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(gl);
    loader.load(`${BASE}assets/${ATLAS.file}`, done, undefined, () => {
      const c = document.createElement('canvas'); c.width = ATLAS.width; c.height = ATLAS.height;
      drawSpineAtlas(c); const t = new THREE.CanvasTexture(c); done(t);
      loadBookFonts().then(() => { drawSpineAtlas(c); t.needsUpdate = true; });
    });
  }, [gl, material]);
}

export function Books({ books, name = 'books' }: { books: BookInstance[]; name?: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = bookGeometry();
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(books.map((b) => b.cell)), 1));
    return g;
  }, [books]);
  const material = useMemo(() => bookMaterial(), []);
  useAtlas(material);
  useLayoutEffect(() => {
    const mesh = ref.current!, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    books.forEach((b, i) => {
      q.setFromEuler(e.set(0, b.ry, b.rz, 'YXZ'));
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.w, b.h, b.d)));
      mesh.setColorAt(i, new THREE.Color(b.tint, b.tint, b.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [books]);
  if (!books.length) return null;
  return <instancedMesh ref={ref} name={name} args={[geometry, material, books.length]} />;
}
