/** Shared scene pieces for the ritual POC: lighting presets, the avatar stand-in, stars and the stats probe. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rng } from './logic';
import { wishUniforms } from './wishes';

export type LightName = 'dusk' | 'lantern' | 'night';
interface LightSetup { label: string; bg: string; fogNear: number; fogFar: number; sky: string; ground: string; hemi: number;
  sun: string; sunIntensity: number; sunPos: [number, number, number]; lanterns: number; glow: number; stars: number; exposure: number }

export const LIGHTS: Record<LightName, LightSetup> = {
  dusk: { label: 'Golden dusk', bg: '#b59a90', fogNear: 14, fogFar: 70, sky: '#ffd2a8', ground: '#2a3328', hemi: 0.95,
    sun: '#ffb36b', sunIntensity: 2.1, sunPos: [-20, 6, -12], lanterns: 0.15, glow: 0.75, stars: 0, exposure: 1 },
  lantern: { label: 'Lantern-lit evening', bg: '#3a4266', fogNear: 12, fogFar: 60, sky: '#8a94c4', ground: '#1a1c22', hemi: 0.75,
    sun: '#8ea4ff', sunIntensity: 0.35, sunPos: [-14, 8, -12], lanterns: 1, glow: 1.05, stars: 0.3, exposure: 1.1 },
  night: { label: 'Night', bg: '#090e1c', fogNear: 8, fogFar: 48, sky: '#34436e', ground: '#0a0c12', hemi: 0.55,
    sun: '#a9bcff', sunIntensity: 0.22, sunPos: [10, 20, -6], lanterns: 1, glow: 1.25, stars: 1, exposure: 1.15 },
};

/** Ambient and key lights only, plus a few lanterns: never a light per wish. */
export type Lantern = [number, number, number, boolean?]; // x, y, z, casts a real light
export function Lighting({ name, lanterns }: { name: LightName; lanterns: Lantern[] }) {
  const l = LIGHTS[name];
  const gl = useThree((s) => s.gl);
  useEffect(() => { gl.toneMappingExposure = l.exposure; wishUniforms.uGlow.value = l.glow; }, [gl, l]);
  return (
    <>
      <color attach="background" args={[l.bg]} />
      <fog attach="fog" args={[l.bg, l.fogNear, l.fogFar]} />
      <hemisphereLight args={[l.sky, l.ground, l.hemi]} />
      <directionalLight color={l.sun} intensity={l.sunIntensity} position={[l.sunPos[0], l.sunPos[1], l.sunPos[2] - 15]} />
      <LanternPosts lanterns={lanterns} glow={0.4 + 2.2 * l.lanterns} />
      {l.lanterns > 0.5 && lanterns.filter((p) => p[3]).map((p, i) => (
        <pointLight key={i} position={[p[0], p[1] + 0.15, p[2]]} color="#ffb060" intensity={10 * l.lanterns} distance={13} decay={2} />
      ))}
      <Stars amount={l.stars} />
    </>
  );
}

/** All lantern posts and lamp boxes as two instanced draws. */
function LanternPosts({ lanterns, glow }: { lanterns: Lantern[]; glow: number }) {
  const posts = useRef<THREE.InstancedMesh>(null), lamps = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const o = new THREE.Object3D();
    lanterns.forEach((p, i) => {
      o.position.set(p[0], p[1] - 1.1, p[2]); o.updateMatrix(); posts.current!.setMatrixAt(i, o.matrix);
      o.position.set(p[0], p[1] + 0.15, p[2]); o.updateMatrix(); lamps.current!.setMatrixAt(i, o.matrix);
    });
    posts.current!.instanceMatrix.needsUpdate = true; lamps.current!.instanceMatrix.needsUpdate = true;
    posts.current!.computeBoundingSphere(); lamps.current!.computeBoundingSphere();
  }, [lanterns]);
  return (
    <>
      <instancedMesh ref={posts} args={[undefined, undefined, lanterns.length]}><cylinderGeometry args={[0.05, 0.07, 2.2, 6]} /><meshStandardMaterial color="#2b211b" /></instancedMesh>
      <instancedMesh ref={lamps} args={[undefined, undefined, lanterns.length]}><boxGeometry args={[0.24, 0.32, 0.24]} /><meshStandardMaterial color="#3a2a1c" emissive="#ffb35a" emissiveIntensity={glow} /></instancedMesh>
    </>
  );
}

function Stars({ amount }: { amount: number }) {
  const geometry = useMemo(() => {
    const r = rng(12345), pts: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const th = r() * Math.PI * 2, y = 0.1 + r() * 0.9, rr = Math.sqrt(1 - y * y);
      pts.push(Math.cos(th) * rr * 200, y * 200, Math.sin(th) * rr * 200);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  if (!amount) return null;
  return <points geometry={geometry}><pointsMaterial color="#ffffff" size={1.5} sizeAttenuation={false} transparent opacity={0.8 * amount} fog={false} /></points>;
}

/** A simple person stand-in: woollen shawl, Kullu cap with a green band, one arm reaching forward to hold a ribbon. */
export function Avatar({ ghost = false, handRef }: { ghost?: boolean; handRef?: React.RefObject<THREE.Object3D | null> }) {
  const dim = ghost ? 0.55 : 1;
  const c = (hex: string) => new THREE.Color(hex).multiplyScalar(dim);
  const side = ghost ? THREE.DoubleSide : THREE.FrontSide;
  return (
    <group>
      <mesh position={[0, 0.82, 0]}><capsuleGeometry args={[0.21, 0.95, 4, 12]} /><meshStandardMaterial color={c('#7a2630')} roughness={0.95} side={side} /></mesh>
      <mesh position={[0, 1.3, 0]} scale={[1.25, 0.5, 1.1]}><sphereGeometry args={[0.22, 12, 8]} /><meshStandardMaterial color={c('#d8cfc0')} roughness={1} side={side} /></mesh>
      <mesh position={[0, 1.58, 0]}><sphereGeometry args={[0.13, 16, 12]} /><meshStandardMaterial color={c('#b07a58')} roughness={0.7} side={side} /></mesh>
      <mesh position={[0, 1.69, 0]}><cylinderGeometry args={[0.125, 0.135, 0.09, 16]} /><meshStandardMaterial color={c('#d9d2c4')} side={side} /></mesh>
      <mesh position={[0, 1.665, 0]}><cylinderGeometry args={[0.137, 0.137, 0.03, 16]} /><meshStandardMaterial color={c('#2f5d3a')} side={side} /></mesh>
      <group position={[0.2, 1.28, 0]} rotation={[-0.9, 0, -0.15]}>
        <mesh position={[0, -0.24, 0]}><capsuleGeometry args={[0.05, 0.38, 4, 8]} /><meshStandardMaterial color={c('#7a2630')} side={side} /></mesh>
        <object3D ref={handRef} position={[0, -0.5, 0]} />
      </group>
    </group>
  );
}

/** Live numbers written by the render loop (kept out of React state) and read by the overlay. */
export const stats = { fps: 0, frameMs: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, lights: 0, gpuMB: 0 };

function estimateGpuBytes(scene: THREE.Scene, extra: THREE.WebGLRenderTarget[]): number {
  const geos = new Set<THREE.BufferGeometry>(), texs = new Set<THREE.Texture>();
  let bytes = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh) bytes += inst.instanceMatrix.array.byteLength + (inst.instanceColor?.array.byteLength ?? 0);
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of mats) for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) texs.add(v as THREE.Texture);
  });
  for (const g of geos) {
    for (const a of Object.values(g.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
    if (g.index) bytes += g.index.array.byteLength;
  }
  for (const t of texs) {
    const img = t.image as { width?: number; height?: number } | undefined;
    if (img?.width && img.height) bytes += img.width * img.height * 4 * (t.generateMipmaps ? 1.33 : 1);
  }
  for (const rt of extra) bytes += rt.width * rt.height * (4 + 4); // colour + depth
  return bytes;
}

export function StatsProbe({ targets }: { targets?: () => THREE.WebGLRenderTarget[] }) {
  const { gl, scene } = useThree();
  const acc = useRef({ frames: 0, since: performance.now(), lastMem: 0 });
  useEffect(() => { gl.info.autoReset = false; return () => { gl.info.autoReset = true; }; }, [gl]);
  useFrame((state) => {
    wishUniforms.uTime.value = state.clock.elapsedTime;
    // info covers the whole previous frame, including the reflection pass
    stats.calls = gl.info.render.calls;
    stats.triangles = gl.info.render.triangles;
    stats.geometries = gl.info.memory.geometries;
    stats.textures = gl.info.memory.textures;
    gl.info.reset();
    const a = acc.current, now = performance.now();
    a.frames++;
    if (now - a.since >= 500) {
      stats.fps = (a.frames * 1000) / (now - a.since);
      stats.frameMs = (now - a.since) / a.frames;
      a.frames = 0; a.since = now;
      if (now - a.lastMem > 2000) {
        a.lastMem = now;
        let lights = 0;
        scene.traverse((o) => { if ((o as THREE.Light).isLight) lights++; });
        stats.lights = lights;
        stats.gpuMB = estimateGpuBytes(scene, targets?.() ?? []) / 1048576;
      }
    }
  });
  return null;
}
