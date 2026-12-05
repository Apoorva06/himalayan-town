// The hero crochet rose: "rose" by yingxuee (Sketchfab), CC BY 4.0
// (https://sketchfab.com/3d-models/rose-33e20ae850bb44f5892712c02c78bf93). Source (not committed):
// assets-src/crochet/rose/extracted/scene.gltf. Output: public/assets/models/props/crochet-rose.glb (geometry only,
// node transforms baked, welded, two levels of detail as two meshes "hero" and "jewel", meshopt-compressed).
// The texture goes separately through tools/shops/make_crochet_textures.mjs (albedo normalised) and toktx -> KTX2.
//   node tools/shops/process_hero_rose.mjs
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, simplify, dedup, prune, meshopt, flatten } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SRC = path.join(ROOT, 'assets-src', 'crochet', 'rose', 'extracted', 'scene.gltf')
const OUT = path.join(ROOT, 'public', 'assets', 'models', 'props', 'crochet-rose.glb')
await MeshoptSimplifier.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const make = async (ratio, error) => {
  const doc = await io.read(SRC)
  for (const t of doc.getRoot().listTextures()) t.dispose()   // the texture ships separately as KTX2
  await doc.transform(flatten(), weld({ tolerance: 0.0001 }), simplify({ simplifier: MeshoptSimplifier, ratio, error }), dedup(), prune())
  return doc
}
const hero = await make(0.17, 0.03), jewel = await make(0.025, 0.2)
// merge the jewel mesh into the hero document under its own node
const root = hero.getRoot(), jm = jewel.getRoot().listMeshes()[0], hm = root.listMeshes()[0]
hm.setName('hero')
const prim = jm.listPrimitives()[0], buf = root.listBuffers()[0]
const copyAcc = (a) => hero.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buf)
const p2 = hero.createPrimitive().setIndices(copyAcc(prim.getIndices())).setMaterial(hm.listPrimitives()[0].getMaterial())
for (const s of prim.listSemantics()) p2.setAttribute(s, copyAcc(prim.getAttribute(s)))
const jnode = hero.createNode('jewel').setMesh(hero.createMesh('jewel').addPrimitive(p2))
const srcNode = root.listNodes().find((n) => n.getMesh() === hm)
jnode.setMatrix(srcNode.getWorldMatrix())
root.listScenes()[0].addChild(jnode)
await hero.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
await io.write(OUT, hero)
const tris = (m) => m.listPrimitives()[0].getIndices().getCount() / 3
console.log(`hero ${tris(hm)} tris, jewel ${tris(jnode.getMesh())} tris -> ${OUT}`)
