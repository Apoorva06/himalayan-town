// P2 environment additions: town-wide gentle snowfall, snow accumulation on surfaces, tree sway (stand-in; the
// vegetation library gets the same wind through AnimHub vegUniforms), wind chimes, and falling harsingar flowers.
// All GPU-driven from the shared uniforms; CPU only for the chime trigger (10 Hz) and the snow-cover ramp (10 Hz).
import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import type { Quality } from '../../app/settings/sanitise'
import { useAnimTask } from '../ambient'
import { rng } from '../random'
import { QUALITY_ANIM, type AnimTask } from '../scheduler'
import { patchAmbient } from '../shaders'
import { animUniforms, townWind } from '../town'
import { ChimeTrigger, snowCoverAt } from './weather'

// ---- snowfall --------------------------------------------------------------------------------------------------
const SNOW_VS = /* glsl */ `
uniform float uTime, uWind, uScale, uFall;
uniform vec2 uWindDir;
uniform vec3 uCam, uBox;
attribute float aSeed;
varying float vA;
#include <fog_pars_vertex>
void main() {
  // each flake falls through a box that follows the camera (wrap-around), drifting with the wind and fluttering
  vec3 p = position;
  p.y -= uTime * uFall * (0.75 + 0.5 * aSeed);
  p.xz += uWindDir * uWind * uTime * 0.6;
  p.x += sin(uTime * (0.7 + aSeed) + aSeed * 40.0) * 0.25;
  p.z += cos(uTime * (0.6 + aSeed * 0.8) + aSeed * 23.0) * 0.25;
  vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 w = uCam + rel;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = (0.025 + 0.02 * aSeed) * uScale / max(0.2, -mvPosition.z);
  vA = 0.85 * smoothstep(uBox.x * 0.5, uBox.x * 0.3, length(rel.xz));
  #include <fog_vertex>
}`
const SNOW_FS = /* glsl */ `
varying float vA;
#include <fog_pars_fragment>
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(0.94, 0.96, 1.0, (1.0 - r * r) * vA);
  #include <fog_fragment>
}`

/** Snow per tier from TECHNICAL_SPEC §5.8: 800 / 2,000 / 4,000 flakes. */
export const SNOW_COUNT: Record<Quality, number> = { low: 800, medium: 2000, high: 4000 }

export function Snowfall({ quality, intensity = 1, box = [36, 18, 36] }: { quality: Quality; intensity?: number; box?: [number, number, number] }) {
  const camera = useThree((s) => s.camera)
  const height = useThree((s) => s.size.height)
  const dpr = useThree((s) => s.viewport.dpr)
  const max = SNOW_COUNT.high
  const { geo, mat } = useMemo(() => {
    const r = rng(77)
    const pos = new Float32Array(max * 3), seed = new Float32Array(max)
    for (let i = 0; i < max; i++) { pos[i * 3] = r() * box[0]; pos[i * 3 + 1] = r() * box[1]; pos[i * 3 + 2] = r() * box[2]; seed[i] = r() }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir,
        uScale: { value: 800 }, uFall: { value: 0.55 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) } },
      vertexShader: SNOW_VS, fragmentShader: SNOW_FS, fog: true, transparent: true, depthWrite: false,
    })
    return { geo, mat }
  }, [max, box])
  useEffect(() => { geo.setDrawRange(0, Math.round(SNOW_COUNT[quality] * Math.min(1, intensity))) }, [geo, quality, intensity])
  useEffect(() => { mat.uniforms.uScale.value = (height * dpr) / (2 * Math.tan((((camera as THREE.PerspectiveCamera).fov ?? 50) * Math.PI) / 360)) }, [height, dpr, camera, mat])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  // the box follows the camera: one vector copy per frame
  const task = useMemo<AnimTask>(() => ({ id: 'snowfall', tier: 'frame', priority: 5, update: () => { mat.uniforms.uCam.value.copy(camera.position) } }), [mat, camera])
  useAnimTask(task)
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

// ---- snow cover ------------------------------------------------------------------------------------------------
/** Shared snow cover (0..1) for every patched surface, plus the vegetation library's uSnow through the hook below. */
export const snowUniforms = { uSnowCover: { value: 0.15 }, uSnowTint: { value: new THREE.Color('#eef3f8') } }

/** Upward-facing surfaces turn white as uSnowCover rises (soft, noisy edge; slopes keep their colour longer). */
export function patchSnowCover<M extends THREE.MeshStandardMaterial>(mat: M): M {
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r)
    Object.assign(sh.uniforms, snowUniforms)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;\nvarying vec3 vSnowW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vSnowN = normalize(mat3(modelMatrix) * objectNormal);\n  vSnowW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowCover;\nuniform vec3 uSnowTint;\nvarying vec3 vSnowN;\nvarying vec3 vSnowW;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  float sn = fract(sin(dot(floor(vSnowW.xz * 9.0), vec2(12.9898, 78.233))) * 43758.5453) * 0.25;
  float up = smoothstep(0.35, 0.85, vSnowN.y + sn - (1.0 - uSnowCover) * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSnowTint, up * uSnowCover);`)
  }
  mat.customProgramCacheKey = () => 'anim-snowcover'
  return mat
}

/** Raises snow cover while it snows (`rate` per minute at full snowfall); optionally drives the vegetation's uSnow. */
export function useSnowAccumulation(snowing: boolean, rate = 0.04, start = 0.15, veg?: { uSnow: { value: number } }) {
  const task = useMemo<AnimTask>(() => {
    let minutes = 0
    return { id: 'snow-cover', tier: 10, priority: 6, update: (dt) => {
      if (!snowing) return
      minutes += dt / 60
      snowUniforms.uSnowCover.value = snowCoverAt(minutes, start, rate)
      if (veg) veg.uSnow.value = snowUniforms.uSnowCover.value
    } }
  }, [snowing, rate, start, veg])
  useAnimTask(task)
}

// ---- trees -------------------------------------------------------------------------------------------------------
/** Stand-in deodar whose sway follows the town wind (the real trees get it through vegUniforms.uWind). */
export function SwayingDeodar({ position = [0, 0, 0], height = 4.5 }: { position?: [number, number, number]; height?: number }) {
  const mats = useMemo(() => {
    const sway = { kind: 'sway' as const, amplitudeDeg: 1.2, period: 4.8, windResponse: 1.4 }
    return {
      leaf: patchSnowCover(patchAmbient(new THREE.MeshStandardMaterial({ color: '#2c4a36', roughness: 0.9, flatShading: true }), { sway })),
      flutter: patchAmbient(new THREE.MeshStandardMaterial({ color: '#36583f', roughness: 0.9, flatShading: true, side: THREE.DoubleSide }), { cloth: { kind: 'flutter', amplitude: 0.025, frequency: 3.5, ripple: 6, windResponse: 1.2, pin: 'top' } }),
    }
  }, [])
  // tiers pivot at the trunk top so they sway as a whole crown; tips flutter (the "rustle")
  const tiers = [0, 1, 2, 3, 4]
  return (
    <group position={position}>
      <mesh position={[0, height * 0.2, 0]}><cylinderGeometry args={[0.1, 0.18, height * 0.4, 7]} /><meshStandardMaterial color="#4a3627" /></mesh>
      <group position={[0, height * 0.3, 0]}>
        {tiers.map((i) => (
          <group key={i} position={[0, i * height * 0.15, 0]} rotation={[0, i * 0.9, 0]}>
            <mesh material={mats.leaf} position={[0, 0.3, 0]}><coneGeometry args={[1.5 - i * 0.26, 1.0, 9]} /></mesh>
            {[0, 1, 2].map((k) => <mesh key={k} material={mats.flutter} position={[Math.cos(k * 2.1) * (1.3 - i * 0.24), -0.05, Math.sin(k * 2.1) * (1.3 - i * 0.24)]} rotation={[0, -k * 2.1, 0]}><planeGeometry args={[0.3, 0.25, 2, 3]} /></mesh>)}
          </group>
        ))}
      </group>
    </group>
  )
}

// ---- wind chimes -------------------------------------------------------------------------------------------------
export function WindChimes({ position = [0, 2, 0], rods = 6, chimeKey = 'chime' }: { position?: [number, number, number]; rods?: number; chimeKey?: string }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => new THREE.CylinderGeometry(0.008, 0.008, 1, 8).translate(0, -0.5, 0), [])
  const mat = useMemo(() => patchAmbient(new THREE.MeshStandardMaterial({ color: '#b9a46a', metalness: 0.85, roughness: 0.3 }), { sway: { kind: 'sway', amplitudeDeg: 2.5, period: 1.6, windResponse: 1.0 } }), [])
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    for (let i = 0; i < rods; i++) {
      const a = (i / rods) * Math.PI * 2, len = 0.22 + 0.06 * ((i * 5) % rods) / rods
      m.compose(new THREE.Vector3(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07), q, s.set(1, len, 1))
      ref.current?.setMatrixAt(i, m)
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [rods])
  const task = useMemo<AnimTask>(() => {
    const trig = new ChimeTrigger(), r = rng(9)
    return { id: `chimes-${chimeKey}`, tier: 10, priority: 30, pos: { x: position[0], y: position[1], z: position[2] }, update: (_dt, t) => {
      const s = trig.update(t, townWind.gust, townWind.strength, r())
      if (s > 0) townBus.emit('chime.ring', { pos: { x: position[0], y: position[1], z: position[2] }, origin: 'local', data: { key: chimeKey, strength: s, note: Math.floor(r() * rods) } })
    } }
  }, [position, rods, chimeKey])
  useAnimTask(task)
  return (
    <group position={position}>
      <mesh><cylinderGeometry args={[0.1, 0.1, 0.02, 16]} /><meshStandardMaterial color="#5a4030" /></mesh>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.003, 0.003, 0.4, 4]} /><meshStandardMaterial color="#444" /></mesh>
      <instancedMesh ref={ref} args={[geo, mat, rods]} position={[0, -0.04, 0]} />
    </group>
  )
}

// ---- harsingar -------------------------------------------------------------------------------------------------
/** Night-jasmine flowers (white, orange tube) drift down from a crown, tumbling, and lie on the ground before fading. */
export function HarsingarFall({ position = [0, 0, 0], crown = 1.6, height = 3.2, quality }: { position?: [number, number, number]; crown?: number; height?: number; quality: Quality }) {
  const max = 40
  const geo = useMemo(() => {
    const petals: number[] = []
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      petals.push(0, 0, 0, Math.cos(a) * 0.012, 0, Math.sin(a) * 0.012, Math.cos(a + 0.5) * 0.012, 0, Math.sin(a + 0.5) * 0.012)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([...petals, 0, 0, 0, 0.002, -0.012, 0, -0.002, -0.012, 0], 3))
    const col: number[] = []
    for (let i = 0; i < 18; i++) col.push(0.97, 0.95, 0.9)
    for (let i = 0; i < 3; i++) col.push(0.92, 0.45, 0.12)
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    const seed = new Float32Array(max)
    for (let i = 0; i < max; i++) seed[i] = Math.random()
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1))
    return g
  }, [])
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, transparent: true })
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir, uCrown: { value: crown }, uH: { value: height } })
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime, uWind, uCrown, uH; uniform vec2 uWindDir; attribute float aSeed; varying float vFade;
mat3 rotAxis(vec3 a, float r) { float s = sin(r), c = cos(r), o = 1.0 - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  float life = 14.0;
  float ph = fract(uTime / life + aSeed * 7.31);
  float fall = clamp(ph / 0.55, 0.0, 1.0);            // falling for the first 55 %, then resting on the ground
  float ang = aSeed * 40.0;
  vec3 start = vec3(cos(ang), 0.0, sin(ang)) * uCrown * sqrt(fract(aSeed * 13.7)) + vec3(0.0, uH * (0.75 + 0.25 * fract(aSeed * 3.3)), 0.0);
  float tt = fall * life * 0.55;
  vec3 p = start;
  p.y = mix(start.y, 0.01, fall);
  p.xz += uWindDir * uWind * tt * 0.25 + vec2(sin(tt * 1.7 + aSeed * 9.0), cos(tt * 1.3 + aSeed * 5.0)) * 0.12 * (1.0 - fall * 0.5);
  float tumble = fall < 1.0 ? tt * (2.0 + aSeed * 2.0) : 0.0;
  transformed = rotAxis(normalize(vec3(aSeed, 1.0, 0.5 - aSeed)), tumble) * transformed;
  transformed += p;
  vFade = smoothstep(0.0, 0.04, ph) * (1.0 - smoothstep(0.85, 1.0, ph));`)
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a *= vFade;')
    }
    m.customProgramCacheKey = () => 'anim-harsingar'
    return m
  }, [crown, height])
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    if (!ref.current) return
    ref.current.count = Math.round(max * QUALITY_ANIM[quality].counts)
    ref.current.frustumCulled = false
  }, [quality])
  return <instancedMesh ref={ref} args={[geo, mat, max]} position={position} />
}
