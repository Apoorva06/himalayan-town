import { useEffect, useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SALON_PROPS, balconyPlacements, type Placement } from '../../../config/cafeSalon';
import { indoorMaterial, type IndoorUniforms } from './indoorLight';
import { local } from './build';
import { sharedKtx2Loader } from '../../../../materials/ktx2';

const url = (id: string) => `${import.meta.env.BASE_URL}assets/models/props/${id}.glb`;

/** Every placement: the room's, and the balcony's tables and chairs. (The books are built in build.ts.) */
export function salonPlacements(): Placement[] {
  return [...SALON_PROPS, ...balconyPlacements()];
}

/** Emissive only where the base colour is pale and unsaturated (linen shades), not on the brass. */
function glowWhites(m: THREE.MeshStandardMaterial, color: string, intensity: number) {
  m.emissive.set(color);
  m.emissiveIntensity = intensity;
  const prior = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    prior?.call(m, shader, r);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float lum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
        float sat = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) - min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
        totalEmissiveRadiance *= smoothstep( 0.45, 0.7, lum ) * ( 1.0 - smoothstep( 0.08, 0.2, sat ) );
      }`);
  };
}

export type Footprint = { u: number; v: number; w: number; d: number; turn: number; dark: number };

/**
 * The library models in the sitting room. Each model is loaded once; every copy of it is one instanced mesh per material
 * (one draw call per model material, however many armchairs). Materials are copied before changing them (the same files
 * are shared with other venues), get the indoor lighting, soft reflections, and the palette tint per copy. Shades, candle
 * flames and lantern glass glow when the placement says the lamp is lit.
 */
export function SalonProps({ env, uniforms, onFootprints }: { env: THREE.Texture | null; uniforms: IndoorUniforms; onFootprints?: (f: Footprint[]) => void }) {
  const list = useMemo(() => salonPlacements(), []);
  const ids = useMemo(() => [...new Set(list.map((p) => p.model))], [list]);
  const gl = useThree((s) => s.gl);
  const gltfs = useLoader(GLTFLoader, ids.map(url), (loader) => { (loader as GLTFLoader).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(sharedKtx2Loader(gl)); });

  const { meshes, footprints } = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    const feet: Footprint[] = [];
    ids.forEach((id, k) => {
      const scene = gltfs[k].scene;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const scaleOf = (p: Placement) => {
        const s = p.fit.w ? p.fit.w / size.x : p.fit.h ? p.fit.h / size.y : p.fit.d ? p.fit.d / size.z : 1;
        return new THREE.Vector3(s, p.fit.h && p.fit.w ? p.fit.h / size.y : s, s);
      };
      // rows (books): the model repeated side by side along its front, centred on the placement
      const mine = list.filter((p) => p.model === id).flatMap((p) => {
        if (!p.row) return [p];
        const step = size.x * scaleOf(p).x, n = Math.max(1, Math.floor(p.row / step));
        const du = Math.cos(p.facing), dv = -Math.sin(p.facing);
        return Array.from({ length: n }, (_, i) => { const t = (i - (n - 1) / 2) * step; return { ...p, u: p.u + du * t, v: p.v + dv * t, row: undefined }; });
      });
      for (const p of mine) {
        if ((p.y ?? 0) > 0.05) continue;
        const s = scaleOf(p);
        feet.push({ u: p.u, v: p.v, w: size.x * s.x, d: size.z * s.z, turn: p.facing, dark: 0.42 });
      }
      const lit = mine.some((p) => p.lit);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const source = mesh.material as THREE.MeshStandardMaterial;
        const material = source.clone();
        const phys = material as unknown as THREE.MeshPhysicalMaterial;
        if (phys.isMeshPhysicalMaterial && phys.transmission > 0) { // never transmission (see LOADING_STALLS.md)
          phys.transmission = 0; phys.transparent = true; phys.opacity = Math.min(phys.opacity, 0.35); phys.depthWrite = false;
        }
        if (material.isMeshStandardMaterial) {
          material.envMap = env;
          material.envMapIntensity = 0.45;
          const glowing = /glass|flame|candle|bulb|light|shade|lamp|fabric|cloth/i.test(material.name) || material.transparent;
          if (lit && glowing) {
            material.emissive.set(/glass|flame|candle|bulb/i.test(material.name) ? '#ffbf6e' : '#ffd6a8');
            material.emissiveIntensity = /glass|flame|candle|bulb/i.test(material.name) ? 1.4 : 0.75;
            if (!material.emissiveMap && material.map) material.emissiveMap = material.map;
          }
          // the chandelier is one material (brass and linen shades in one texture): only its pale, unsaturated parts glow
          // (and it is not lit by its own virtual lamp: at a few centimetres from the bulbs its brass arms would burn white)
          if (lit && id.startsWith('chandelier')) glowWhites(material, '#ffd2a0', 0.9);
          else indoorMaterial(material, uniforms);
        }
        const inst = new THREE.InstancedMesh(mesh.geometry, material, mine.length);
        inst.name = `${id}:${source.name}`;
        mine.forEach((p, i) => {
          const s = scaleOf(p), w = local(p.u, p.v);
          const m = new THREE.Matrix4().compose(new THREE.Vector3(w.x, 0.04 + (p.y ?? 0), w.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.facing), new THREE.Vector3(1, 1, 1))
            .multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z))
            .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z))
            .multiply(mesh.matrixWorld);
          inst.setMatrixAt(i, m);
          if (mine.some((q) => q.tint)) inst.setColorAt(i, new THREE.Color(p.tint ?? '#ffffff'));
        });
        inst.computeBoundingSphere();
        out.push(inst);
      });
    });
    return { meshes: out, footprints: feet };
  }, [gltfs, ids, list, env, uniforms]);

  useEffect(() => { onFootprints?.(footprints); }, [footprints, onFootprints]);
  // test helper: which material names each model has (to check what glows)
  useEffect(() => { (window as unknown as { __salonMaterials?: string[] }).__salonMaterials = meshes.map((m) => m.name); }, [meshes]);

  return <group name="salon-props">{meshes.map((m) => <primitive key={m.uuid} object={m} />)}</group>;
}
