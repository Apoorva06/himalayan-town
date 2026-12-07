// Avatar benchmark: N animated characters (alternating CC0 bodies) doing a mix of library clips, each mixer run as a
// distance-tier task. /?anim=gallery&bench=10|30|60&tier=high|low. Stats go to window.__benchStats.
import { Suspense, useEffect, useMemo, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { AnimHub } from '../AnimHub'
import { useAnimTask } from '../ambient'
import type { Character } from '../library/character'
import { useCharacter } from '../library/loader'
import type { AnimTask } from '../scheduler'
import { townScheduler } from '../town'
import womanUrl from '../playground/assets/quaternius-woman-test.glb?url'
import manUrl from '../playground/assets/quaternius-man-test.glb?url'

const MIX = ['breath', 'walk', 'talk.gesture', 'listen.nod', 'clap', 'walk.b', 'idle.b', 'drink.cup', 'sit.sofa', 'wave.hello']
const all: Character[] = []
const live = { frames: 0, fps: 0, calls: 0 }

function One({ i, cols }: { i: number; cols: number }) {
  const ch = useCharacter(i % 2 ? manUrl : womanUrl, `bench-${i}`)
  const pos = useMemo(() => ({ x: (i % cols) * 1.3 - (cols * 1.3) / 2, y: 0, z: -Math.floor(i / cols) * 1.6 }), [i, cols])
  useEffect(() => {
    ch.model.position.set(pos.x, 0, pos.z)
    ch.play(MIX[i % MIX.length], { loop: true, fade: 0 })
    ch.mixer.update((i * 0.37) % 3) // different phases
    all.push(ch)
    return () => { all.splice(all.indexOf(ch), 1) }
  }, [ch, i, pos])
  const task = useMemo<AnimTask>(() => ({ id: `bench-${i}`, tier: 'distance', priority: 25, pos, update: (dt) => ch.update(dt) }), [ch, i, pos])
  useAnimTask(task)
  return <primitive object={ch.model} />
}

function Stats() {
  const gl = useThree((s) => s.gl)
  useFrame(() => { live.frames++; live.calls = gl.info.render.calls })
  useEffect(() => {
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      live.fps = (live.frames * 1000) / (now - last); live.frames = 0; last = now
    }, 1000)
    return () => clearInterval(id)
  }, [])
  return null
}

export default function Bench({ count, tier }: { count: number; tier: 'high' | 'low' }) {
  const cols = Math.ceil(Math.sqrt(count * 1.5))
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id) }, [])
  const mixerAvg = all.length ? all.reduce((s, c) => s + c.mixerMs, 0) / all.length : 0
  const stats = { count, loaded: all.length, tier, fps: Math.round(live.fps), drawCalls: live.calls, animCpuMs: +townScheduler.stats.cpuMsAvg.toFixed(3), mixerMsPerAvatar: +mixerAvg.toFixed(4), frozen: townScheduler.stats.frozen }
  ;(window as unknown as { __benchStats: unknown }).__benchStats = stats
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#3c4860' }}>
      <Canvas camera={{ position: [0, 6, 9], fov: 50 }} dpr={tier === 'low' ? 1 : [1, 1.5]}>
        <AnimHub quality={tier} />
        <Stats />
        <hemisphereLight args={['#c8d4e8', '#5a5048', 1.2]} />
        <directionalLight position={[3, 6, 4]} intensity={1.4} />
        <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[80, 80]} /><meshStandardMaterial color="#d9dfe6" /></mesh>
        <Suspense fallback={null}>{Array.from({ length: count }, (_, i) => <One key={i} i={i} cols={cols} />)}</Suspense>
        <OrbitControls target={[0, 0.8, -4]} />
        <fog attach="fog" args={['#3c4860', 15, 70]} />
      </Canvas>
      <div style={{ position: 'absolute', top: 8, left: 8, color: '#fff', font: '12px monospace', background: 'rgba(0,0,0,0.5)', padding: 6 }}>{JSON.stringify(stats)}</div>
    </div>
  )
}
void THREE
