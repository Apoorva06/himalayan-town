// Optimise the downloaded Poly Haven props into small GLB files (uses the already-installed @gltf-transform libraries).
//
//     node tools/models/process.mjs            # all models in tools/models/models.json
//     node tools/models/process.mjs chair-painted
//
// Reads assets-src/models/polyhaven/<id>/<name>.gltf (from fetch.py), writes public/assets/models/props/<id>.glb and
// tools/models/stats.json. Steps: drop the normal map where models.json says normal: false, merge duplicate data,
// weld vertices, reduce dense models to the `simplify` share of triangles, join parts that share a material, resize textures and encode them as WebP, compress geometry with meshopt.
// This step is JavaScript because gltf-transform is a JavaScript library; fetching and the manifest stay in Python.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, flatten, join as joinMeshes, meshopt, metalRough, prune, simplify, textureCompress, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const project = join(here, '..', '..')
const config = JSON.parse(readFileSync(join(here, 'models.json'), 'utf8'))
const only = process.argv.slice(2)
const out = join(project, 'public', 'assets', 'models', 'props')
mkdirSync(out, { recursive: true })

await MeshoptEncoder.ready
await MeshoptDecoder.ready
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })

const stats = {}
for (const m of config.models) {
  if (only.length && !only.includes(m.id)) continue
  // Poly Haven sources come from fetch.py; Sketchfab ones (source: 'sketchfab', CC-BY) are unzipped by hand into their own folder
  const dir = join(project, 'assets-src', 'models', m.source === 'sketchfab' ? 'sketchfab' : 'polyhaven', m.id)
  const gltf = readdirSync(dir).find((f) => f.endsWith('.gltf'))
  const doc = await io.read(join(dir, gltf))
  const root = doc.getRoot()
  if (!m.normal) for (const mat of root.listMaterials()) mat.setNormalTexture(null)
  await doc.transform(
    // older specular-glossiness materials (some Sketchfab files) become standard metal-rough, which three.js reads
    ...(root.listExtensionsUsed().some((e) => e.extensionName === 'KHR_materials_pbrSpecularGlossiness') ? [metalRough()] : []),
    dedup(),
    flatten(),
    joinMeshes(),
    weld(),
    ...(m.simplify ? [simplify({ simplifier: MeshoptSimplifier, ratio: m.simplify, error: m.simplifyError ?? 0.002 })] : []),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [m.textureSize, m.textureSize], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  )
  const file = join(out, `${m.id}.glb`)
  writeFileSync(file, await io.writeBinary(doc))
  let triangles = 0
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices()
    triangles += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3
  }
  const textures = root.listTextures().map((t) => t.getSize()?.join('x'))
  stats[m.id] = { bytes: statSync(file).size, triangles: Math.round(triangles), materials: root.listMaterials().length, meshes: root.listMeshes().length, textures }
  console.log(`${m.id.padEnd(22)} ${(stats[m.id].bytes / 1024).toFixed(0).padStart(5)} KB  ${String(stats[m.id].triangles).padStart(6)} tris  ${stats[m.id].materials} mat  textures ${textures.join(', ')}`)
}
const statsFile = join(here, 'stats.json')
let previous = {}
try { previous = JSON.parse(readFileSync(statsFile, 'utf8')) } catch { /* first run */ }
writeFileSync(statsFile, JSON.stringify({ ...previous, ...stats }, null, 2) + '\n')
