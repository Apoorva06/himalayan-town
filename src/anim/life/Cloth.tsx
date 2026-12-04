// Cloth in the wind: prayer flags (one InstancedMesh per string), banners, curtains and shawls (ClothPanel).
// The flutter runs in the vertex shader from the town wind (patchAmbient cloth), pinned along the top or left edge.
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { preset } from '../ambient'
import { patchAmbient } from '../shaders'

/** Lung-ta colours in their traditional order: blue, white, red, green, yellow (sun-faded, not saturated). */
const LUNGTA = ['#3d6a9e', '#e9e4d6', '#a8433a', '#4f7d4a', '#d6b24a']

export interface FlagLine { from: [number, number, number]; to: [number, number, number]; sag: number; count: number; seed?: number }

/** Points along a sagging string: a parabola approximation of the catenary, fine for short spans. */
export function flagPositions(l: FlagLine): [number, number, number][] {
  const out: [number, number, number][] = []
  for (let i = 0; i < l.count; i++) {
    const u = (i + 0.5) / l.count
    out.push([
      l.from[0] + (l.to[0] - l.from[0]) * u,
      l.from[1] + (l.to[1] - l.from[1]) * u - 4 * l.sag * u * (1 - u),
      l.from[2] + (l.to[2] - l.from[2]) * u,
    ])
  }
  return out
}

export function PrayerFlags({ line, segments = 6 }: { line: FlagLine; segments?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const span = Math.hypot(line.to[0] - line.from[0], line.to[2] - line.from[2])
  const w = Math.min(0.24, (span / line.count) * 0.86), h = w * 1.25
  const geo = useMemo(() => new THREE.PlaneGeometry(w, h, Math.max(2, segments >> 1), segments).translate(0, -h / 2, 0), [w, h, segments])
  const mat = useMemo(() => patchAmbient(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), { cloth: preset('cloth.prayerFlag', 'flutter') }), [])
  const string = useMemo(() => {
    const pts = [line.from, ...flagPositions({ ...line, count: 12 }), line.to].map((p) => new THREE.Vector3(...p))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.004, 3)
  }, [line])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const yaw = Math.atan2(-(line.to[2] - line.from[2]), line.to[0] - line.from[0])
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), c = new THREE.Color()
    flagPositions(line).forEach((p, i) => {
      const k = 0.92 + ((i * 7919 + (line.seed ?? 0)) % 13) / 100 // hand-cut: sizes differ a little
      m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(0, yaw, ((i % 3) - 1) * 0.03)), s.set(k, k, 1))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.set(LUNGTA[i % 5]).multiplyScalar(0.88 + ((i * 31) % 10) / 80))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [line])
  return (
    <group>
      <instancedMesh ref={ref} args={[geo, mat, line.count]} />
      <mesh geometry={string}><meshStandardMaterial color="#6b5a45" roughness={1} /></mesh>
    </group>
  )
}

/** A hanging cloth panel (banner, curtain, shawl on a rail): the top edge is at the group origin. */
export function ClothPanel({ width, height, color, presetName = 'cloth.banner', map, position, rotation }: {
  width: number; height: number; color: string; presetName?: string; map?: THREE.Texture
  position?: [number, number, number]; rotation?: [number, number, number]
}) {
  const def = preset(presetName, 'flutter')
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, Math.max(2, Math.round(width * 8)), Math.max(4, Math.round(height * 10)))
    return def.pin === 'top' ? g.translate(0, -height / 2, 0) : g.translate(width / 2, 0, 0)
  }, [width, height, def.pin])
  const mat = useMemo(() => patchAmbient(new THREE.MeshStandardMaterial({ color, roughness: 0.92, side: THREE.DoubleSide, ...(map ? { map } : {}) }), { cloth: def }), [color, map, def])
  return <mesh geometry={geo} material={mat} position={position} rotation={rotation} />
}
