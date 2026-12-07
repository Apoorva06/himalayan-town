// Pooled snow puffs: one Points object with a fixed ring buffer of particles for every source. A 10 Hz task asks the
// schedule which sources are due, writes one small block of attributes per puff (partial GPU upload), and the vertex
// shader does the falling. Sources far from the camera are skipped; the low tier makes puffs rarer and smaller.
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { townBus } from '../../events/bus'
import type { Quality } from '../../app/settings/sanitise'
import { preset, useAnimTask, type PuffDef } from '../ambient'
import { QUALITY_ANIM, type AnimTask } from '../scheduler'
import { animUniforms } from '../town'
import { fillPuff, PuffSchedule, type PuffSource } from './snow'

const VS = /* glsl */ `
uniform float uTime, uWind, uLife, uScale;
uniform vec2 uWindDir;
attribute vec3 aVel;
attribute float aBirth, aSize;
varying float vA;
#include <fog_pars_vertex>
void main() {
  float age = uTime - aBirth;
  if (age < 0.0 || age > uLife) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float k = 2.2;                       // air drag: powder reaches a slow fall speed quickly
  float e = (1.0 - exp(-k * age)) / k;
  vec3 p = position + aVel * e;
  p.y -= 0.9 * (age - e) + 1.2 * e * e; // terminal speed about 0.9 m/s
  p.xz += uWindDir * uWind * 0.5 * age;
  p.x += sin(age * 3.0 + aBirth * 11.0) * 0.04 * age;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = aSize * (1.0 + age * 0.4) * uScale / max(0.1, -mvPosition.z);
  vA = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(uLife * 0.55, uLife, age)) * 0.85;
  #include <fog_vertex>
}`
const FS = /* glsl */ `
varying float vA;
#include <fog_pars_fragment>
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(0.93, 0.95, 0.98, (1.0 - r * r) * vA);
  #include <fog_fragment>
}`

export function SnowPuffs({ sources, quality, seed = 11 }: { sources: PuffSource[]; quality: Quality; seed?: number }) {
  const camera = useThree((s) => s.camera)
  const height = useThree((s) => s.size.height)
  const dpr = useThree((s) => s.viewport.dpr)
  const defs = useMemo<PuffDef[]>(() => sources.map((s) => preset(s.kind === 'roof' ? 'snow.roof' : 'snow.branch', 'puff')), [sources])
  const per = Math.max(...defs.map((d) => d.particles), 1)
  const slots = Math.max(3, Math.min(8, sources.length))
  const pool = slots * per
  const { geo, mat, attrs } = useMemo(() => {
    const attrs = { start: new Float32Array(pool * 3), vel: new Float32Array(pool * 3), birth: new Float32Array(pool).fill(-1e6), size: new Float32Array(pool) }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(attrs.start, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aVel', new THREE.BufferAttribute(attrs.vel, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aBirth', new THREE.BufferAttribute(attrs.birth, 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aSize', new THREE.BufferAttribute(attrs.size, 1).setUsage(THREE.DynamicDrawUsage))
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4) // particles move in the shader: never cull
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: animUniforms.uTime, uWind: animUniforms.uWind, uWindDir: animUniforms.uWindDir, uLife: { value: 3 }, uScale: { value: 800 } },
      vertexShader: VS, fragmentShader: FS, fog: true, transparent: true, depthWrite: false,
    })
    return { geo, mat, attrs }
  }, [pool])
  useEffect(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 50
    mat.uniforms.uScale.value = (height * dpr) / (2 * Math.tan((fov * Math.PI) / 360))
  }, [height, dpr, camera, mat])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])

  const task = useMemo<AnimTask>(() => {
    const sched = new PuffSchedule(sources.length, defs, seed, 0)
    const due: number[] = []
    let slot = 0, n = 0
    return {
      id: 'snow-puffs', tier: 10, priority: 30,
      update: (_dt, t) => {
        const q = QUALITY_ANIM[quality]
        sched.due(t, q.counts, due)
        for (const i of due) {
          const s = sources[i], d = defs[i]
          const c = camera.position
          if (Math.hypot(c.x - s.x, c.y - s.y, c.z - s.z) > animUniforms.uAnimFar.value) continue
          const count = Math.max(4, Math.round(d.particles * (0.5 + 0.5 * q.counts)))
          const at = slot * per
          fillPuff(attrs, at, count, s, d, t, seed * 7919 + ++n)
          for (let k = count; k < per; k++) attrs.birth[at + k] = -1e6
          for (const name of ['position', 'aVel', 'aBirth', 'aSize']) {
            const a = geo.getAttribute(name) as THREE.BufferAttribute
            a.clearUpdateRanges()
            a.addUpdateRange(at * a.itemSize, per * a.itemSize)
            a.needsUpdate = true
          }
          mat.uniforms.uLife.value = Math.max(mat.uniforms.uLife.value, d.life)
          slot = (slot + 1) % slots
          townBus.emit('snow.puff', { pos: { x: s.x, y: s.y, z: s.z }, origin: 'local' })
        }
      },
    }
  }, [sources, defs, seed, quality, camera, attrs, geo, mat, per, slots])
  useAnimTask(task)
  return <points geometry={geo} material={mat} frustumCulled={false} />
}
