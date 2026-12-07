import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import womanUrl from '../anim/playground/assets/quaternius-woman-test.glb?url';
import manUrl from '../anim/playground/assets/quaternius-man-test.glb?url';

/**
 * A synthetic crowd for the performance budget (stabilisation, 7 Dec 2026; ?crowd=N, N up to 80): N skinned, animated CC0
 * Quaternius avatars (the same rig family as the town's future NPCs and visitors) walking loops round the square and up
 * and down the artisan street. It measures what 50-60 people will cost on top of the town: one skinned draw per avatar
 * part, a skeleton per avatar, a mixer per avatar.
 *
 * Skinning LOD (the "cheap, invisible win"): avatars near the camera animate every frame; from 15 m every 2nd frame, from
 * 30 m every 4th, beyond 60 m their pose is frozen (they still move along the path). At those distances a pose updated
 * at 15 or 7 Hz is not visible. ?crowdlod=0 animates every avatar every frame (for the A/B).
 */
export const crowdStats = { avatars: 0, mixersUpdated: 0, mixerMs: 0 };

const LOD = [{ within: 15, every: 1 }, { within: 30, every: 2 }, { within: 60, every: 4 }];

export function Crowd({ count, lod = true }: { count: number; lod?: boolean }) {
  const woman = useGLTF(womanUrl), man = useGLTF(manUrl);
  const camera = useThree((s) => s.camera);
  const people = useMemo(() => {
    // each test model's own units: measured as drawn (skinned), scaled to a 1.65 m adult
    const unit = (g: { scene: THREE.Object3D }) => { g.scene.scale.setScalar(1); g.scene.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g.scene, true); return 1.65 / Math.max(1e-3, b.max.y - b.min.y); };
    const units = new Map([[woman, unit(woman)], [man, unit(man)]]);
    const out: { root: THREE.Object3D; mixer: THREE.AnimationMixer; loop: (t: number) => [number, number, number]; speed: number; phase: number }[] = [];
    for (let i = 0; i < count; i++) {
      const src = i % 2 ? man : woman;
      const root = cloneSkinned(src.scene);
      root.scale.setScalar(units.get(src)!);
      root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.frustumCulled = true; m.castShadow = false; } });
      const mixer = new THREE.AnimationMixer(root);
      const walk = src.animations.find((c) => /walk/i.test(c.name)) ?? src.animations[0];
      if (walk) mixer.clipAction(walk).play().time = (i * 0.37) % (walk.duration || 1);
      // half round the square (radius 8-12 m about the tree), half up and down the street (x about 0, z 14-48)
      const r = 8 + (i % 5), speed = 1.1 + (i % 7) * 0.05, phase = i * 0.61;
      const loop = i % 2
        ? (t: number): [number, number, number] => { const a = phase + (t * speed) / r; return [Math.sin(a) * r, Math.atan2(Math.cos(a), -Math.sin(a)), -1.5 + Math.cos(a) * r]; }
        : (t: number): [number, number, number] => { const s = ((phase * 10 + t * speed) % 68), up = s < 34, z = up ? 14 + s : 48 - (s - 34); return [-1.4 + (i % 3) * 1.4, up ? 0 : Math.PI, z]; };
      out.push({ root, mixer, loop, speed, phase });
    }
    crowdStats.avatars = count;
    return out;
  }, [count, woman, man]);
  const group = useRef<THREE.Group>(null);
  useEffect(() => { const g = group.current; if (!g) return; people.forEach((p) => g.add(p.root)); return () => { people.forEach((p) => g.remove(p.root)); }; }, [people]);
  const frame = useRef(0), time = useRef(0), acc = useRef<number[]>([]);
  useFrame((_, dt) => {
    frame.current++; time.current += dt;
    if (acc.current.length !== people.length) acc.current = people.map(() => 0);
    const t0 = performance.now();
    let n = 0;
    people.forEach((p, i) => {
      const [x, h, z] = p.loop(time.current);
      p.root.position.set(x, 0, z); p.root.rotation.y = h;
      acc.current[i] += dt;
      const d = Math.hypot(camera.position.x - x, camera.position.z - z);
      const tier = !lod ? LOD[0] : LOD.find((l) => d < l.within);
      if (!tier) return; // beyond 60 m: pose frozen
      if ((frame.current + i) % tier.every === 0) { p.mixer.update(acc.current[i]); acc.current[i] = 0; n++; }
    });
    crowdStats.mixersUpdated = n;
    crowdStats.mixerMs = performance.now() - t0;
  });
  return <group ref={group} name="crowd" />;
}
