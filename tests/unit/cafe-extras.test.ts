import { describe, expect, it } from 'vitest'
import { EXTRA_PARAMS, parseExtrasFile, sanitiseExtra, sanitiseExtras, toExtrasFile } from '../../src/playground/materials/cafeExtras'
import { DEFAULT_EXTRAS } from '../../src/world/buildings/internationalCafe/materials'
import cafeFile from '../../src/world/config/materials/cafe.json'

describe('café finishes (Material Playground control)', () => {
  it('has a control for every default value, and a default for every control', () => {
    expect(EXTRA_PARAMS.map((p) => p.key).sort()).toEqual(Object.keys(cafeFile.extras).sort())
  })

  it('keeps every default inside its own range', () => {
    for (const p of EXTRA_PARAMS) {
      const v = DEFAULT_EXTRAS[p.key]
      if (p.type === 'number') { expect(v as number).toBeGreaterThanOrEqual(p.min!); expect(v as number).toBeLessThanOrEqual(p.max!) }
      else expect(v as string).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('clamps numbers and rejects bad colours', () => {
    const glow = EXTRA_PARAMS.find((p) => p.key === 'glassGlow')!
    expect(sanitiseExtra(glow, 99, 1)).toBe(4)
    expect(sanitiseExtra(glow, -3, 1)).toBe(0)
    expect(sanitiseExtra(glow, 'abc', 1.5)).toBe(1.5)
    expect(sanitiseExtra(glow, Number.NaN, 1.5)).toBe(1.5)
    const colour = EXTRA_PARAMS.find((p) => p.key === 'waterColor')!
    expect(sanitiseExtra(colour, '#ABCDEF', '#000000')).toBe('#abcdef')
    expect(sanitiseExtra(colour, 'red', '#123456')).toBe('#123456')
    expect(sanitiseExtra(colour, '#12345', '#123456')).toBe('#123456')
  })

  it('drops unknown keys and fills the rest from the defaults', () => {
    const out = sanitiseExtras({ glassGlow: 2, hack: 'x', __proto__: { glassGlow: 9 } })
    expect(out.glassGlow).toBe(2)
    expect(out).not.toHaveProperty('hack')
    expect(out.lampGlow).toBe(DEFAULT_EXTRAS.lampGlow)
    expect(sanitiseExtras('nonsense')).toEqual(DEFAULT_EXTRAS)
    expect(sanitiseExtras(null)).toEqual(DEFAULT_EXTRAS)
    expect(sanitiseExtras([1, 2])).toEqual(DEFAULT_EXTRAS)
  })

  it('round-trips through the export file, and refuses anything else', () => {
    const edited = { ...DEFAULT_EXTRAS, glassGlow: 2.5, waterColor: '#336699' }
    const result = parseExtrasFile(toExtrasFile(edited))
    expect(result).toEqual({ ok: true, extras: edited })
    expect(parseExtrasFile('{').ok).toBe(false)
    expect(parseExtrasFile('[]').ok).toBe(false)
    expect(parseExtrasFile('{"a":1}').ok).toBe(false)
    expect(parseExtrasFile('x'.repeat(70 * 1024)).ok).toBe(false)
  })
})
