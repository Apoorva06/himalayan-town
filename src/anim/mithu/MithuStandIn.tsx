// A light stand-in Mithu for the animation playground, built from separate parts (head, body, tail, wings, lids, card)
// so every idle channel shows. Same size and colours as the House of Fortune stand-in (fortune branch, Mithu.tsx):
// about 40 cm beak to tail tip, feet at the origin, facing +z. Calls onRig once with the groups for standInAdapter.
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { StandInRig } from './adapters'

export function MithuStandIn({ onRig }: { onRig: (rig: StandInRig) => void }) {
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null)
  const lids = useRef<THREE.Group>(null), tail = useRef<THREE.Group>(null), wingL = useRef<THREE.Group>(null)
  const wingR = useRef<THREE.Group>(null), card = useRef<THREE.Mesh>(null)
  const g = useMemo(() => {
    const body = new THREE.LatheGeometry([[0.001, 0], [0.024, 0.012], [0.037, 0.04], [0.042, 0.075], [0.038, 0.105], [0.03, 0.13], [0.022, 0.15], [0.001, 0.155]]
      .map(([r, h]) => new THREE.Vector2(r, h)), 14).scale(1, 1, 1.1)
    const wing = new THREE.SphereGeometry(1, 10, 8).scale(0.012, 0.075, 0.03).translate(0, -0.06, -0.012)
    const feather = (len: number, w: number) => new THREE.ConeGeometry(w, len, 4).scale(1, 1, 0.25).translate(0, -len / 2, 0)
    return {
      body, wing, head: new THREE.SphereGeometry(0.031, 16, 12).scale(0.95, 0.92, 1.05),
      beak: new THREE.ConeGeometry(0.011, 0.03, 8).rotateX(Math.PI / 2 + 0.7).translate(0, -0.008, 0.038),
      eyes: new THREE.SphereGeometry(0.0055, 8, 6), lid: new THREE.SphereGeometry(0.0068, 8, 6),
      ring: new THREE.TorusGeometry(0.031, 0.0035, 5, 18, Math.PI * 1.3).rotateX(Math.PI / 2 - 0.3).rotateY(Math.PI * 0.85),
      tail: [feather(0.22, 0.012), feather(0.18, 0.011), feather(0.14, 0.01)],
      card: new THREE.PlaneGeometry(0.05, 0.07).translate(0, -0.03, 0.05),
    }
  }, [])
  const m = useMemo(() => ({
    green: new THREE.MeshStandardMaterial({ color: '#5aa83a', roughness: 0.6 }),
    wing: new THREE.MeshStandardMaterial({ color: '#3f8a2e', roughness: 0.55 }),
    tail: new THREE.MeshStandardMaterial({ color: '#3d8a7a', roughness: 0.5 }),
    beak: new THREE.MeshStandardMaterial({ color: '#c42a1c', roughness: 0.35 }),
    black: new THREE.MeshStandardMaterial({ color: '#121212', roughness: 0.4 }),
    rose: new THREE.MeshStandardMaterial({ color: '#e48aa8', roughness: 0.6 }),
    card: new THREE.MeshStandardMaterial({ color: '#efe2c4', roughness: 0.8, side: THREE.DoubleSide }),
  }), [])
  useLayoutEffect(() => {
    onRig({ root: root.current!, body: body.current!, head: head.current!, lids: lids.current!, tail: tail.current!, wingL: wingL.current!, wingR: wingR.current!, card: card.current! })
  }, [onRig])
  return (
    <group ref={root}>
      <group ref={body} rotation={[0.42, 0, 0]} position={[0, 0.03, -0.012]}>
        <mesh geometry={g.body} material={m.green} />
        <group ref={wingL} position={[-0.034, 0.13, -0.01]}><mesh geometry={g.wing} material={m.wing} /></group>
        <group ref={wingR} position={[0.034, 0.13, -0.01]}><mesh geometry={g.wing} material={m.wing} /></group>
        <group ref={tail} position={[0, 0.01, -0.02]} rotation={[-0.35, 0, 0]}>
          <mesh geometry={g.tail[0]} material={m.tail} />
          <mesh geometry={g.tail[1]} material={m.tail} position={[-0.008, 0.005, 0]} rotation={[0, 0, 0.06]} />
          <mesh geometry={g.tail[2]} material={m.tail} position={[0.008, 0.005, 0]} rotation={[0, 0, -0.06]} />
        </group>
      </group>
      <group ref={head} position={[0, 0.18, 0.05]}>
        <mesh geometry={g.head} material={m.green} />
        <mesh geometry={g.beak} material={m.beak} />
        <mesh geometry={g.ring} material={m.black} position={[0, -0.025, -0.004]} />
        <mesh geometry={g.ring} material={m.rose} position={[0, -0.019, -0.008]} scale={0.98} />
        <mesh geometry={g.eyes} material={m.black} position={[-0.027, 0.006, 0.014]} />
        <mesh geometry={g.eyes} material={m.black} position={[0.027, 0.006, 0.014]} />
        <group ref={lids} visible={false}>
          <mesh geometry={g.lid} material={m.green} position={[-0.027, 0.006, 0.014]} />
          <mesh geometry={g.lid} material={m.green} position={[0.027, 0.006, 0.014]} />
        </group>
        <mesh ref={card} geometry={g.card} material={m.card} visible={false} rotation={[0.3, 0, 0]} />
      </group>
      {/* feet on the bar */}
      <mesh position={[-0.014, 0.008, 0]} material={m.black}><cylinderGeometry args={[0.004, 0.004, 0.02, 5]} /></mesh>
      <mesh position={[0.014, 0.008, 0]} material={m.black}><cylinderGeometry args={[0.004, 0.004, 0.02, 5]} /></mesh>
    </group>
  )
}
