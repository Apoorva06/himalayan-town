/**
 * The new town's three evening lights (V04 dreamy pass): golden dusk, blue twilight and starry night.
 * A gradient sky dome (one cheap shader: horizon glow toward the setting sun, zenith colour), stars, fog matched to the
 * horizon so distance melts into the sky, a low sun, a sky/ground fill and a faint room environment for the library
 * materials' reflections. Window glow follows the sky (library byLight factors).
 */
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setGlowForLight } from '../../materials';
import { setFarGlow } from './lookMaterials';
import type { Light } from './store';

export interface SkySetup {
  zenith: string; horizon: string; glow: string; glowStrength: number;
  fog: string; fogNear: number; fogFar: number;
  sun: string; sunIntensity: number; sunPos: [number, number, number];
  hemiSky: string; hemiGround: string; hemi: number; env: number; stars: number; windowGlow: number; snowfall: string;
  exposure: number;
}

/** Tuned in the town (screenshots in docs/renders/v04). The sun sets in the west-north-west, behind the bonfire hill. */
export const SKIES: Record<Light, SkySetup> = {
  dusk: {
    zenith: '#5d6fa8', horizon: '#f2b38a', glow: '#ffb46b', glowStrength: 0.9, fog: '#d8a89a', fogNear: 45, fogFar: 230,
    sun: '#ffb066', sunIntensity: 2.1, sunPos: [-80, 22, -45], hemiSky: '#ffd2a8', hemiGround: '#3a2f4a', hemi: 0.85, env: 0.3,
    stars: 0, windowGlow: 1.0, snowfall: '#fff4ea', exposure: 1.0,
  },
  twilight: {
    zenith: '#16204a', horizon: '#6b7fc0', glow: '#e7907a', glowStrength: 0.45, fog: '#5d6ca6', fogNear: 35, fogFar: 200,
    sun: '#9fb2ff', sunIntensity: 0.6, sunPos: [-80, 10, -50], hemiSky: '#6f82c8', hemiGround: '#1b1a2c', hemi: 0.7, env: 0.16,
    stars: 0.45, windowGlow: 1.4, snowfall: '#dfe6ff', exposure: 1.05,
  },
  night: {
    zenith: '#03050f', horizon: '#1c2850', glow: '#2a3466', glowStrength: 0.25, fog: '#141c38', fogNear: 25, fogFar: 170,
    sun: '#a9bcff', sunIntensity: 0.5, sunPos: [40, 60, -20], hemiSky: '#33457e', hemiGround: '#0b0d18', hemi: 0.6, env: 0.06,
    stars: 1, windowGlow: 1.8, snowfall: '#c9d4ff', exposure: 1.1,
  },
};

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const FRAG = /* glsl */ `
uniform vec3 uZenith, uHorizon, uGlow, uSunDir;
uniform float uGlowStrength;
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.75, h), 0.6));
  float toward = max(dot(normalize(vec3(vDir.x, 0.0, vDir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
  col += uGlow * uGlowStrength * pow(toward, 6.0) * exp(-max(h, 0.0) * 7.0);
  col = mix(col, uHorizon * 0.8, smoothstep(0.0, -0.2, vDir.y)); // below the horizon: haze
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function Stars({ amount }: { amount: number }) {
  const geometry = useMemo(() => {
    const points: number[] = [], sizes: number[] = [];
    let s = 12345;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const theta = rnd() * Math.PI * 2, y = 0.06 + Math.pow(rnd(), 0.8) * 0.94, r = Math.sqrt(1 - y * y);
      points.push(Math.cos(theta) * r * 400, y * 400, Math.sin(theta) * r * 400);
      sizes.push(rnd());
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  }, []);
  if (!amount) return null;
  return (
    <points geometry={geometry} renderOrder={-1}>
      <pointsMaterial color="#f4f6ff" size={1.5} sizeAttenuation={false} transparent opacity={0.9 * amount} fog={false} depthWrite={false} />
    </points>
  );
}

export function TownSky({ light }: { light: Light }) {
  const l = SKIES[light];
  const { gl, scene } = useThree();
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uGlowStrength: { value: 1 } },
  }), []);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);

  useEffect(() => {
    const u = material.uniforms;
    (u.uZenith.value as THREE.Color).set(l.zenith);
    (u.uHorizon.value as THREE.Color).set(l.horizon);
    (u.uGlow.value as THREE.Color).set(l.glow);
    (u.uSunDir.value as THREE.Vector3).set(...l.sunPos).normalize();
    u.uGlowStrength.value = l.glowStrength;
    scene.fog = new THREE.Fog(l.fog, l.fogNear, l.fogFar);
    scene.environmentIntensity = l.env;
    gl.toneMappingExposure = l.exposure;
    setGlowForLight(light);
    setFarGlow(l.windowGlow);
    return () => { scene.fog = null; };
  }, [l, light, material, scene, gl]);

  return (
    <>
      <mesh material={material} renderOrder={-2} frustumCulled={false}>
        <sphereGeometry args={[450, 32, 16]} />
      </mesh>
      <Stars amount={l.stars} />
      <hemisphereLight args={[l.hemiSky, l.hemiGround, l.hemi]} />
      <directionalLight position={l.sunPos} intensity={l.sunIntensity} color={l.sun} />
      <ambientLight intensity={0.08} />
    </>
  );
}
