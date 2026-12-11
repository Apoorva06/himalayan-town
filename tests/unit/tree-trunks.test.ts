// Trees are solid (11 Dec 2026): every tree the town plants has a trunk collider as wide as its model's trunk, shrubs do not.
import { describe, expect, it } from 'vitest'
import { townPlacements, townTrees, townTrunks } from '../../src/world/landscape/townVegetation'
import { trunkRadius } from '../../src/world/vegetation/trunks'
import catalogue from '../../src/world/config/vegetation/catalogue.json'
import { townCameraSolid, trunkPosts } from '../../src/world/town/colliders'

describe('tree colliders', () => {
  it('every tree item of the library has a trunk size; shrubs and ground plants have none', () => {
    for (const s of Object.values((catalogue as unknown as { species: Record<string, { items: { id: string; archetype: string }[] }> }).species)) {
      for (const i of s.items) {
        if (/_hero$|_fallen$/.test(i.id)) continue // the square's two trees have their own colliders
        expect(trunkRadius(i.id) > 0, i.id).toBe(/conifer|broadleaf/.test(i.archetype))
      }
    }
  })
  it('every planted tree, and each conifer of the stream layout, blocks', () => {
    const trees = townTrees()
    expect(townTrunks().length).toBe(trees.length)
    expect(townPlacements(() => 0).length).toBeGreaterThan(trees.length)
    expect(townTrunks().some((t) => Math.hypot(t.x - 41.2, t.z + 27) < 0.1)).toBe(true)
  })
  it('the camera keeps out of a trunk but may look past it', () => {
    const posts = trunkPosts([{ x: 0, z: 0, r: 1, trunk: true }, { x: 5, z: 0, r: 1 }])
    expect(posts.length).toBe(1)
    expect(townCameraSolid(posts, 0, 2, 0)).toBe(true)
    expect(townCameraSolid(posts, 0, 2, 0, 0.3, true)).toBe(false)
  })
})
