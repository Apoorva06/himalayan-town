// Packs GLBs for the shared animation library (docs/animation/LIBRARY.md).
//   node tools/anim/pack_clips.mjs clips <in.glb> <out.glb> "Src=dst,..."   animations only (no mesh, no texture): a clip file
//   node tools/anim/pack_clips.mjs body  <in.glb> <out.glb>                  a character body without clips
// Clip files keep only rotation tracks plus the Hips translation (other bones' translations would force one rig's
// proportions onto another body). Keyframes are resampled, quantized and meshopt-compressed.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, quantize, resample, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const [mode, input, output, spec] = process.argv.slice(2)
if (!['clips', 'body'].includes(mode) || !input || !output) { console.error('usage: pack_clips.mjs clips|body in.glb out.glb ["Src=dst,..."]'); process.exit(2) }
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input)
const root = doc.getRoot()
// glTF ignores a skinned mesh node's own transform; clear it so every viewer agrees (see AVATAR_ANIMATION_PLAN §4)
for (const node of root.listNodes()) if (node.getSkin() && node.getMesh()) node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1])

if (mode === 'clips') {
  const keep = new Map((spec ?? '').split(',').filter(Boolean).map((p) => p.split('=')))
  for (const a of root.listAnimations()) {
    const to = keep.get(a.getName())
    if (!to) { a.dispose(); continue }
    a.setName(to)
    for (const ch of a.listChannels()) {
      const path = ch.getTargetPath(), name = ch.getTargetNode()?.getName()
      if (path === 'scale' || (path === 'translation' && name !== 'Hips')) { ch.getSampler()?.dispose(); ch.dispose() }
    }
  }
  for (const n of root.listNodes()) { if (n.getMesh()) n.setMesh(null); n.setSkin(null) }
  for (const m of root.listMeshes()) m.dispose()
  for (const s of root.listSkins()) s.dispose()
  for (const t of root.listTextures()) t.dispose()
  for (const m of root.listMaterials()) m.dispose()
  await doc.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true }), dedup(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
} else {
  for (const a of root.listAnimations()) a.dispose()
  await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
}
await io.write(output, doc)
console.log(JSON.stringify({ output, clips: root.listAnimations().map((a) => `${a.getName()} ${a.listChannels().length}ch`) }))
