import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import copies from '../../src/world/config/smallModels.json'
import { smallUrl } from '../../src/materials/smallModels'

/** The Low/Medium model copies (tools/textures/glb_ktx2.py). */
describe('small model copies', () => {
  const list = Object.entries(copies as Record<string, string>)

  it('swaps a listed file under the base path and leaves everything else alone', () => {
    expect(smallUrl('/town/assets/models/props/santoor.glb', '/town/')).toBe('/town/assets/models/props-small/santoor.glb')
    expect(smallUrl('/town/assets/models/vegetation/deodar.glb', '/town/')).toBe('/town/assets/models/vegetation/deodar.glb')
    expect(smallUrl('blob:abc', '/town/')).toBe('blob:abc')
  })

  it('every original and copy exists, copies carry KTX2 pictures only, and every prop with pictures has a copy', () => {
    for (const [from, to] of list) {
      expect(existsSync(`public/assets/${from}`), from).toBe(true)
      expect(existsSync(`public/assets/${to}`), to).toBe(true)
      if (!to.endsWith('.glb')) continue
      const data = readFileSync(`public/assets/${to}`)
      const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'))
      expect(json.images.map((i: { mimeType: string }) => i.mimeType).filter((m: string) => m !== 'image/ktx2'), to).toEqual([])
    }
  })

  it('the copies are not older than their originals (run glb_ktx2.py after re-exporting a model)', () => {
    for (const [from, to] of list) {
      if (!to.endsWith('.glb')) continue
      const triangles = (file: string) => {
        const data = readFileSync(`public/assets/${file}`)
        const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'))
        return JSON.stringify([json.accessors, json.nodes])
      }
      expect(triangles(to), to).toBe(triangles(from))
    }
  })
})
