import { describe, it, expect } from 'vitest'
import { DEFAULTS, sanitise } from '../../src/app/settings/sanitise'

describe('settings validation', () => {
  it('uses defaults for missing or broken data', () => {
    for (const bad of [undefined, null, 'x', 5, {}]) expect(sanitise(bad)).toEqual(DEFAULTS)
  })
  it('clamps volumes and rejects wrong types', () => {
    const s = sanitise({ music: 9, ambient: -1, voice: NaN, quality: 'ultra', muted: 'yes', reducedMotion: true })
    expect(s).toEqual({ ...DEFAULTS, music: 1, ambient: 0, reducedMotion: true })
  })
})
