/**
 * The town-wide natural snow and footpath material: one material, parameters per class (presets), masks generated
 * with the terrain for both variants, and the shader chunk's contract (uniforms, the low-tier switch).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import presets from '../../src/world/config/groundPresets.json'
import metaA from '../../src/world/config/terrain/A.json'
import metaB from '../../src/world/config/terrain/B.json'
import { NATURAL_GROUND_GLSL, presetUniforms } from '../../src/world/terrain/naturalGround'

describe('natural ground presets', () => {
  it('has the seven classes with every parameter, matte grey-earthy stone tints (not yellow)', () => {
    expect(presets.order).toEqual(['open', 'street', 'square', 'lane', 'courtyard', 'garden', 'trail'])
    for (const k of presets.order) {
      const p = (presets.presets as Record<string, { stoneScale: number; paved: number; tint: number[]; relief: number }>)[k]
      expect(p.stoneScale).toBeGreaterThan(0.1)
      expect(p.paved).toBeGreaterThanOrEqual(0); expect(p.paved).toBeLessThanOrEqual(1)
      const [r, g, b] = p.tint
      expect(r - b, `${k}: warm cast`).toBeLessThan(0.07) // grey-earthy, never yellow
      expect(p.relief, `${k}: subtle relief`).toBeLessThanOrEqual(0.2)
    }
    const u = presetUniforms()
    expect(u.NG0.length).toBe(7); expect(u.NG1.length).toBe(7); expect(u.NG2.length).toBe(7)
  })
  it('the shader chunk declares its uniforms and has a low-tier path', () => {
    for (const s of ['uGround', 'uClasses', 'uNG0[7]', 'naturalGround(', 'NG_LOW']) expect(NATURAL_GROUND_GLSL).toContain(s)
  })
  it('both terrain variants carry their masks, matching the recorded hashes', () => {
    for (const meta of [metaA, metaB] as unknown as { ground: { file: string; classes: string }; sha256: Record<string, string> }[]) {
      for (const [k, f] of [['ground', meta.ground.file], ['classes', meta.ground.classes]] as const) {
        expect(existsSync(`public/${f}`)).toBe(true)
        expect(createHash('sha256').update(readFileSync(`public/${f}`)).digest('hex')).toBe(meta.sha256[k])
      }
    }
  })
})
