// Real pine swags for a venue's porch (venues.json kind "swag"): needle cards from the vegetation library's atlas and
// its foliage material (snow, shade, needle flutter in the wind), each swag swinging gently about the line between its
// ends, with a few twinkling fairy bulbs (emissive only: no lights). Added as children of the venue group, in its frame.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { VEG_CATALOGUE, VEG_SETTINGS } from '../../world/vegetation/library/catalogue'
import { createVegMaterial } from '../../world/vegetation/library/material'
import { animUniforms, townWind } from '../town'
import { patchAmbient } from '../shaders'
import { useAnimTask } from '../ambient'
import type { AnimTask } from '../scheduler'
import { swagAngle, swagGeometry, type SwagPath } from './swag'

let atlasPromise: Promise<THREE.Texture> | null = null
function loadAtlas(renderer: THREE.WebGLRenderer): Promise<THREE.Texture> {
  if (!atlasPromise) {
    const ktx2 = new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(renderer)
    atlasPromise = ktx2.loadAsync(`${import.meta.env.BASE_URL}assets/${VEG_CATALOGUE.atlas.file}.ktx2`).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.flipY = false
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
      return t
    })
  }
  return atlasPromise
}

/** `glow`: up to four warm points in the venue's frame [x, y, z, strength] (the porch lanterns, the bulbs) that light
 *  the needles as the library's lantern glow does: emissive only, no lights. */
export function Swags({ paths, ampDeg = 2.5, glow = [], onReady }: { paths: SwagPath[]; ampDeg?: number; glow?: number[][]; onReady?: (cards: number) => void }) {
  const root = useRef<THREE.Group>(null)
  const lanterns = useMemo(() => ({ value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -100, 0, 0)) }), [])
  const gl = useThree((s) => s.gl)
  const [atlas, setAtlas] = useState<THREE.Texture | null>(null)
  useEffect(() => { let live = true; void loadAtlas(gl).then((t) => { if (live) setAtlas(t) }); return () => { live = false } }, [gl])
  const built = useMemo(() => paths.map((p, i) => ({ p, ...swagGeometry({ seed: 17 + i * 31, ...p }, VEG_CATALOGUE.atlas) })), [paths])
  const needles = useMemo(() => {
    if (!atlas) return null
    const m = createVegMaterial('foliage', { map: atlas, alphaTest: VEG_SETTINGS.foliage.alphaTest })
    // own wind and clock (the library's shared wind is off by default); needles right by the camera are kept
    const prev = m.onBeforeCompile
    m.onBeforeCompile = (shader, r) => { prev.call(m, shader, r); shader.uniforms.uTime = animUniforms.uTime; shader.uniforms.uWind = { value: 0.45 }; shader.uniforms.uNearFade = { value: 0.35 }; shader.uniforms.uLanterns = lanterns }
    m.name = 'swag-needles'
    return m
  }, [atlas, lanterns])
  const bulb = useMemo(() => patchAmbient(new THREE.MeshStandardMaterial({ name: 'swag-fairy', color: '#fff2d0', emissive: '#ffcf7a', emissiveIntensity: 3.2, roughness: 0.4 }),
    { twinkle: { depth: 0.35, rate: 0.05 }, phase: 'vertex' }), [])
  const groups = useMemo(() => built.map(() => new THREE.Group()), [built])
  useEffect(() => { if (needles) onReady?.(built.reduce((s, b) => s + b.cards, 0)) }, [needles, built, onReady])
  useEffect(() => () => { for (const b of built) { b.needles.dispose(); b.bulbs?.dispose() } }, [built])
  useEffect(() => () => needles?.dispose(), [needles])
  const task = useMemo<AnimTask>(() => {
    const axes = built.map((b) => new THREE.Vector3(...b.p.to).sub(new THREE.Vector3(...b.p.from)).normalize())
    const mid = built[0] ? new THREE.Vector3(...built[0].p.from) : new THREE.Vector3()
    return { id: `swags-${built.length}-${Math.round(mid.x * 10)}`, tier: 30, update: (_dt, t) => {
      const v = new THREE.Vector3()
      glow.slice(0, 4).forEach(([x, y, z, k], i) => { if (root.current) { root.current.localToWorld(v.set(x, y, z)); lanterns.value[i].set(v.x, v.y, v.z, k) } })
      if (!animUniforms.uAnimOn.value) return
      groups.forEach((g, i) => g.quaternion.setFromAxisAngle(axes[i], swagAngle(t, townWind.strength, townWind.gust, i * 2.1, ampDeg)))
    } }
  }, [built, groups, ampDeg, glow, lanterns])
  useAnimTask(task)
  if (!needles) return null
  return (
    <group ref={root}>
      {built.map((b, i) => (
        <primitive key={i} object={groups[i]} position={b.p.from}>
          <mesh geometry={b.needles} material={needles} name="swag-needles" />
          {b.bulbs && <mesh geometry={b.bulbs} material={bulb} name="swag-fairy" />}
        </primitive>
      ))}
    </group>
  )
}
