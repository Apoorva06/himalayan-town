// Build the shared river-rock set from the CC0 Poly Haven scans in assets-src/rocks (see fetch_rocks.py):
// node tools/stream/build_rocks.mjs  ->  public/assets/models/props/rocks-river.glb
// Each chosen scan is welded, simplified with meshoptimizer to ~380 triangles, centred, set on its base (y = 0) and scaled to
// a 1 m footprint radius. UVs and materials are dropped: the town draws them with the library stone material, box-projected.
import { Document, NodeIO } from '@gltf-transform/core'
import { simplify, weld, dedup, prune, getBounds } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import fs from 'node:fs'

const PICK = [
  ['rock_moss_set_01', 0], ['rock_moss_set_01', 2], ['rock_moss_set_01', 4],
  ['rock_moss_set_02', 1], ['rock_moss_set_02', 3], ['rock_moss_set_02', 5],
  ['boulder_01', 0], ['rock_07', 0], ['stone_01', 0],
]
const TARGET = 380
await MeshoptSimplifier.ready
const io = new NodeIO()
const out = new Document()
const buffer = out.createBuffer()
const scene = out.createScene('rocks')
const report = []
for (const [id, index] of PICK) {
  const doc = await io.read(`assets-src/rocks/${id}/${id}_geo.gltf`)
  const mesh = doc.getRoot().listMeshes()[index]
  // keep only this mesh, baked into world space via its node
  const node = doc.getRoot().listNodes().find((n) => n.getMesh() === mesh)
  const prim = mesh.listPrimitives()[0]
  const pos = prim.getAttribute('POSITION')
  const m = node.getWorldMatrix()
  const src = []
  for (let i = 0; i < pos.getCount(); i++) {
    const [x, y, z] = pos.getElement(i, [])
    src.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14])
  }
  const tmp = new Document()
  const tb = tmp.createBuffer()
  const p = tmp.createPrimitive()
    .setAttribute('POSITION', tmp.createAccessor().setType('VEC3').setArray(new Float32Array(src)).setBuffer(tb))
    .setIndices(tmp.createAccessor().setType('SCALAR').setArray(new Uint32Array(prim.getIndices().getArray())).setBuffer(tb))
  const tmesh = tmp.createMesh('m').addPrimitive(p)
  tmp.createScene().addChild(tmp.createNode('n').setMesh(tmesh))
  await tmp.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET / (prim.getIndices().getCount() / 3)), error: 0.02, lockBorder: false }))
  const sp = tmp.getRoot().listMeshes()[0].listPrimitives()[0]
  const P = sp.getAttribute('POSITION').getArray(), I = sp.getIndices().getArray()
  // centre on x/z, base at y = 0, footprint radius 1
  let minY = Infinity, cx = 0, cz = 0
  for (let i = 0; i < P.length; i += 3) { minY = Math.min(minY, P[i + 1]); cx += P[i]; cz += P[i + 2] }
  cx /= P.length / 3; cz /= P.length / 3
  let r = 0, h = 0
  for (let i = 0; i < P.length; i += 3) { r = Math.max(r, Math.hypot(P[i] - cx, P[i + 2] - cz)); h = Math.max(h, P[i + 1] - minY) }
  const pos2 = new Float32Array(P.length)
  for (let i = 0; i < P.length; i += 3) { pos2[i] = (P[i] - cx) / r; pos2[i + 1] = (P[i + 1] - minY) / r; pos2[i + 2] = (P[i + 2] - cz) / r }
  const name = `${id}_${index}`
  const prim2 = out.createPrimitive()
    .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(pos2).setBuffer(buffer))
    .setIndices(out.createAccessor().setType('SCALAR').setArray(new Uint16Array(I)).setBuffer(buffer))
  scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim2)))
  report.push({ name, triangles: I.length / 3, heightToRadius: +(h / r).toFixed(2), sourceTriangles: prim.getIndices().getCount() / 3 })
}
await out.transform(dedup(), prune())
fs.mkdirSync('public/assets/models/props', { recursive: true })
await io.write('public/assets/models/props/rocks-river.glb', out)
console.log(JSON.stringify(report, null, 1), fs.statSync('public/assets/models/props/rocks-river.glb').size)
void getBounds
