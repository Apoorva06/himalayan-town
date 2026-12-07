import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * The town's falling snow (stabilisation, 7 Dec 2026; the user: "the snow falling does not look like real snow").
 * One shared system for the whole town (the garden and venues use this, not their own).
 *
 * - Soft, round, slightly irregular flakes drawn in the shader (no texture, no square sprites), in mixed sizes: mostly
 *   small, a few large.
 * - Each flake falls at its own speed (bigger flakes a little faster, 0.45-1.3 m/s, like real snow), flutters on its own
 *   phase and drifts with a gusty wind.
 * - Depth: flakes live in volumes that move with the camera (a near layer of a few metres and a wider one round it), so
 *   there is snow between the camera and the scene, not only far away. Far flakes fade into the fog.
 * - Flakes near a lamp catch its warm light: the town's light pool (the 5 lights near the visitor) tints them.
 * - No snow indoors: flakes inside a building's footprint, below its roof, are not drawn (the town's roof boxes nearest
 *   the camera, passed as uniforms).
 * - All the motion is in the vertex shader: no per-flake work on the CPU and no buffer upload each frame (the old
 *   Falling moved 3,000 points in JavaScript every frame).
 * Counts per quality tier come from the caller (NewTown: QUALITY profile `snow`).
 */
export interface RoofBox { x: number; z: number; hw: number; hd: number; rot: number; top: number }
const MAX_ROOFS = 16, MAX_LIGHTS = 5;

const VERT = /* glsl */ `
uniform float uTime, uSize, uScale, uHalf, uHeight, uFogNear, uFogFar;
uniform vec3 uCam;
uniform vec2 uWind;
uniform vec4 uRoofA[${MAX_ROOFS}];
uniform vec2 uRoofB[${MAX_ROOFS}];
uniform vec3 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
attribute vec4 aSeed; // x, z in 0..1, size class 0..1, phase 0..1
varying float vAlpha, vSeed;
varying vec3 vWarm;
void main() {
  float s = aSeed.z;                              // 0 = smallest
  float speed = 0.45 + 0.85 * s;                  // big flakes fall a little faster
  float ph = aSeed.w * 6.2831;
  // fall, flutter on its own phase, drift with the gusty wind
  float y = uHeight - mod(uTime * speed + aSeed.w * uHeight, uHeight);
  vec3 p = vec3(aSeed.x * 2.0 * uHalf, y, aSeed.y * 2.0 * uHalf);
  float flutter = 0.18 + 0.25 * (1.0 - s);
  p.x += sin(uTime * (0.9 + s) + ph) * flutter + uWind.x * uTime * (0.6 + 0.4 * (1.0 - s));
  p.z += cos(uTime * (0.7 + 0.8 * s) + ph * 1.7) * flutter + uWind.y * uTime * (0.6 + 0.4 * (1.0 - s));
  // wrap the volume round the camera (flakes are always all round the viewer)
  p.xz = mod(p.xz - uCam.xz + uHalf, 2.0 * uHalf) - uHalf + uCam.xz;
  p.y += max(0.0, uCam.y - uHeight * 0.5);
  // indoors (inside a roof box, below its top): not drawn
  float hidden = 0.0;
  for (int i = 0; i < ${MAX_ROOFS}; i++) {
    vec4 a = uRoofA[i]; vec2 b = uRoofB[i];
    if (a.z <= 0.0) continue;
    vec2 d = p.xz - a.xy; float c = cos(b.x), sn = sin(b.x);
    vec2 l = vec2(d.x * c - d.y * sn, d.x * sn + d.y * c);
    if (abs(l.x) < a.z && abs(l.y) < a.w && p.y < b.y) hidden = 1.0;
  }
  // warm light from the lamps near the visitor
  vec3 warm = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) { vec3 d = p - uLightPos[i]; warm += uLightCol[i] / (1.0 + dot(d, d) * 0.35); }
  vWarm = warm;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  float size = uSize * mix(0.55, 2.4, s * s * s);  // mostly small, a few large
  gl_PointSize = hidden > 0.5 || dist < 0.25 ? 0.0 : clamp(size * uScale / dist, 0.0, 48.0);
  // fade with fog, and very close to the lens
  vAlpha = (1.0 - smoothstep(uFogNear, uFogFar, dist)) * smoothstep(0.25, 1.0, dist);
  vSeed = aSeed.w;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha, vSeed;
varying vec3 vWarm;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  // a soft round flake: a gaussian blob, only slightly out of round (a real flake seen at a distance blurs to this; no
  // star or lobes), fading to nothing before the sprite's edge
  float a = atan(q.y, q.x);
  float edge = 1.0 + 0.06 * sin(a * 3.0 + vSeed * 31.0) + 0.04 * sin(a * 2.0 - vSeed * 17.0);
  float rr = r / edge;
  float alpha = exp(-rr * rr * 3.2) * (1.0 - smoothstep(0.8, 1.0, rr)) * vAlpha;
  if (alpha < 0.02) discard;
  vec3 col = uColor + vWarm * 0.55;
  gl_FragColor = vec4(col, alpha * 0.9);
  #include <colorspace_fragment>
}`;

export function Snowfall({ count, color, half = 22, height = 18, size = 0.035, roofs, lights }: {
  count: number; color: string; half?: number; height?: number; size?: number;
  /** roof boxes near the camera (called every few frames) */
  roofs?: (x: number, z: number, out: RoofBox[]) => number;
  /** the town's pool lights (their position, colour and intensity tint nearby flakes) */
  lights?: THREE.PointLight[];
}) {
  const { camera, scene, size: view, viewport } = useThree();
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), seed = new Float32Array(count * 4);
    let h = 1234567;
    const rnd = () => ((h = (h * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); // unused (the shader places flakes)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }, [count]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uSize: { value: size }, uScale: { value: 1 }, uHalf: { value: half }, uHeight: { value: height },
      uFogNear: { value: 30 }, uFogFar: { value: 120 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(0.25, 0.08) },
      uColor: { value: new THREE.Color(color) },
      uRoofA: { value: Array.from({ length: MAX_ROOFS }, () => new THREE.Vector4()) },
      uRoofB: { value: Array.from({ length: MAX_ROOFS }, () => new THREE.Vector2()) },
      uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3(0, -999, 0)) },
      uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
    },
  }), [size, half, height]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { (material.uniforms.uColor.value as THREE.Color).set(color); }, [material, color]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const boxes = useRef<RoofBox[]>(Array.from({ length: MAX_ROOFS }, () => ({ x: 0, z: 0, hw: 0, hd: 0, rot: 0, top: 0 })));
  const frame = useRef(0), gust = useRef(0);
  useFrame((_, dt) => {
    const u = material.uniforms;
    u.uTime.value += Math.min(dt, 0.1);
    (u.uCam.value as THREE.Vector3).copy(camera.position);
    // point size in pixels per metre at 1 m: the canvas height over the view's height at 1 m
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 50;
    u.uScale.value = (view.height * viewport.dpr) / (2 * Math.tan((fov * Math.PI) / 360));
    const fog = scene.fog as THREE.Fog | null;
    if (fog) { u.uFogNear.value = fog.near * 0.6; u.uFogFar.value = fog.far * 0.7; }
    // gusts: the wind swells and drops slowly
    gust.current += dt;
    (u.uWind.value as THREE.Vector2).set(0.22 + 0.18 * Math.sin(gust.current * 0.21) * Math.sin(gust.current * 0.53), 0.06 + 0.05 * Math.sin(gust.current * 0.31));
    if (frame.current++ % 10 === 0) {
      const n = roofs ? roofs(camera.position.x, camera.position.z, boxes.current) : 0;
      boxes.current.forEach((b, i) => {
        (u.uRoofA.value[i] as THREE.Vector4).set(b.x, b.z, i < n ? b.hw : 0, b.hd);
        (u.uRoofB.value[i] as THREE.Vector2).set(b.rot, b.top);
      });
    }
    (lights ?? []).slice(0, MAX_LIGHTS).forEach((l, i) => {
      (u.uLightPos.value[i] as THREE.Vector3).copy(l.position);
      const k = l.intensity * 0.06;
      (u.uLightCol.value[i] as THREE.Vector3).set(l.color.r * k, l.color.g * k, l.color.b * k);
    });
  });
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={4} name="snowfall" />;
}
