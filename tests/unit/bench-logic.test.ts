import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { frameStats, houseLayout, pickLevel, type Level } from '../../tools/bench/logic'

describe('LOD-01 automatic level switching', () => {
  const limits: [number, number] = [25, 55]

  it('picks detail by distance', () => {
    expect(pickLevel(10, 0, limits, 0.08)).toBe(0)
    expect(pickLevel(30, 0, limits, 0.08)).toBe(1)
    expect(pickLevel(80, 0, limits, 0.08)).toBe(2)
  })

  it('does not flicker around a switching distance', () => {
    expect(pickLevel(24, 0, limits, 0.08)).toBe(0)
    expect(pickLevel(24, 1, limits, 0.08)).toBe(1) // already medium: stays until below 23 m
    expect(pickLevel(22.9, 1, limits, 0.08)).toBe(0)
    expect(pickLevel(52, 2, limits, 0.08)).toBe(2)
    expect(pickLevel(50, 2, limits, 0.08)).toBe(1)
  })

  it('matches THREE.LOD frame by frame while walking back and forth', () => {
    const lod = new THREE.LOD()
    lod.addLevel(new THREE.Group(), 0)
    lod.addLevel(new THREE.Group(), 25, 0.08)
    lod.addLevel(new THREE.Group(), 55, 0.08)
    lod.updateMatrixWorld()
    const camera = new THREE.PerspectiveCamera()
    let current: Level = 0
    lod.update(camera)
    for (let i = 0; i < 3000; i++) {
      const distance = 45 + 42 * Math.sin(i * 0.013) + 3 * Math.sin(i * 0.41)
      camera.position.set(distance, 0, 0)
      camera.updateMatrixWorld()
      lod.update(camera)
      current = pickLevel(distance, current, limits, 0.08)
      expect(current).toBe(lod.getCurrentLevel())
    }
  })
})

describe('benchmark helpers', () => {
  it('lays out the requested number of houses without overlap', () => {
    for (const n of [10, 20, 40]) {
      const spots = houseLayout(n)
      expect(spots).toHaveLength(n)
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          expect(Math.abs(spots[i].x - spots[j].x) >= 13 || Math.abs(spots[i].z - spots[j].z) >= 17).toBe(true)
        }
      }
    }
  })

  it('computes frame statistics', () => {
    const s = frameStats([...Array(99).fill(10), 110])
    expect(s.frames).toBe(100)
    expect(s.medianFrameMs).toBe(10)
    expect(s.averageFps).toBeCloseTo(90.9, 1)
    expect(s.onePercentLowFps).toBeCloseTo(9.09, 1)
    expect(s.shareOver20ms).toBeCloseTo(0.01)
  })
})
