// Packs a rigged character GLB for the avatar animation test (docs/animation/AVATAR_ANIMATION_PLAN.md):
// keeps only the named clips (renamed to the town's clip ids), resamples keyframes, prunes, quantizes, compresses
// with meshopt and the texture to WebP. Uses the project's gltf-transform dev dependency (JavaScript, not Python,
// because gltf-transform is the tool that writes meshopt).
//   node tools/anim/pack_avatar_test.mjs <in.glb> <out.glb> "Armature|Idle=idle,Armature|Walking=walk,..."
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, quantize, resample, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const [input, output, spec] = process.argv.slice(2)
if (!input || !output || !spec) { console.error('usage: pack_avatar_test.mjs in.glb out.glb "Src=dst,..."'); process.exit(2) }
const keep = new Map(spec.split(',').map((p) => p.split('=')))

await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input)
for (const a of doc.getRoot().listAnimations()) {
  const to = keep.get(a.getName())
  if (to) a.setName(to)
  else a.dispose()
}
// glTF ignores the transform of a skinned mesh's node; this file's mesh node carries an FBX export scale of 100 and a
// rotation. Clearing it removes the validator warning and keeps three.js and other viewers in agreement.
for (const node of doc.getRoot().listNodes()) {
  if (node.getSkin() && node.getMesh()) { node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]) }
}
await doc.transform(
  resample({ tolerance: 1e-4 }),
  prune(),
  dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
)
await io.write(output, doc)
const names = doc.getRoot().listAnimations().map((a) => a.getName())
console.log(JSON.stringify({ output, clips: names }))
