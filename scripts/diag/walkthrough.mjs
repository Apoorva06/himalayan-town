// Where can the avatar stand inside something solid? (14 Dec 2026) Samples every opaque mesh at body height (0.45-1.6 m
// above the ground) and asks the town's collision whether the avatar's centre may be there. Groups what gets through.
//     node scripts/diag/walkthrough.mjs <out.json> [url=http://localhost:5220/?town=new&layout=suggested&anim=town]
// WRITE=1 also rewrites src/world/config/solidSpots.json (the solid things the town then blocks). Run it again after
// anything outdoors moves. It loads the town with &solid=0, so the list is always made from scratch.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [out = 'walkthrough.json', url = 'http://localhost:5220/?town=new&layout=suggested&anim=town'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.setDefaultTimeout(600000)
await page.goto(url + '&test' + (process.env.WRITE ? '&solid=0' : ''), { waitUntil: 'domcontentloaded', timeout: 240000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed && window.__town.store.getState().distantPending === 0, null, { timeout: 300000, polling: 500 })
await page.waitForTimeout(5000)
const result = await page.evaluate(async () => {
  // the app's own ground hook (set by ?test) must be taken before any import: an import here can be a second copy of a
  // module, so the town's collision world is handed to it explicitly
  const groundHeight = window.__groundHeight
  const { blocked, BOUNDS, setCollisionWorld, collisionWorld } = await import('/src/physics/collision.ts')
  if (!window.__town.collision || !groundHeight) return { error: 'no collision or ground handle' }
  setCollisionWorld(window.__town.collision)
  const THREE = await import('/node_modules/.vite/deps/three.js')
  const scene = window.__town.scene
  if (!scene) return { error: 'no scene handle' }
  scene.updateMatrixWorld(true)
  const bounds = collisionWorld()?.bounds ?? BOUNDS
  const cells = new Map() // 0.25 m cell -> { x, z, name, n }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), m = new THREE.Matrix4()
  const label = (o) => { const path = []; for (let q = o; q && path.length < 4; q = q.parent) if (q.name) path.push(q.name); const mat = Array.isArray(o.material) ? o.material[0] : o.material; const n = path.reverse().join('/') + ' [' + (mat?.name || mat?.type) + ']'
    if (path.length > 1) return n
    // an unnamed mesh: say what it looks like
    o.geometry.computeBoundingBox(); const s = o.geometry.boundingBox.getSize(new THREE.Vector3())
    return `${n} ${o.geometry.type} size ${[s.x, s.y, s.z].map((v) => v.toFixed(1))} #${mat?.color?.getHexString?.() ?? ''} x${o.isInstancedMesh ? o.count : 1}` }
  const add = (name) => {
    if (p.x < bounds.minX || p.x > bounds.maxX || p.z < bounds.minZ || p.z > bounds.maxZ) return
    const h = p.y - groundHeight(p.x, p.z)
    if (h < 0.45 || h > 1.6) return
    const key = Math.round(p.x * 4) + ',' + Math.round(p.z * 4)
    const cell = cells.get(key)
    if (cell) { cell.names.add(name); return }
    if (blocked(p.x, p.z)) return
    cells.set(key, { x: Math.round(p.x * 4) / 4, z: Math.round(p.z * 4) / 4, names: new Set([name]) })
  }
  const tri = (name) => {
    const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y)
    if (maxY < 0.45 || minY > 14) return
    const n = Math.min(60, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / 0.2)))
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n
      p.set(a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v)
      add(name)
    }
  }
  let meshes = 0
  scene.traverse((o) => {
    // far-detail stand-ins are only drawn from a distance
    for (let q = o; q; q = q.parent) if (q.name === 'house-of-fortune/far' || /\/far$/.test(q.name)) return
    if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh) return
    // not drawn at all (e.g. the old spring stand-in); venue parts hidden only until the visitor is near still count
    for (let q = o; q; q = q.parent) if (!q.visible) { let venue = false; for (let r = o; r; r = r.parent) if (/venue|mountain|chitthi|fortune|shop/.test(r.name)) venue = true; if (!venue) return; break }
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    // see-through things (glass, snow, smoke, foliage cards) are not solid
    if (mats.every((x) => !x || !x.visible || x.transparent || x.alphaTest > 0 || x.colorWrite === false)) return
    const g = o.geometry, pos = g?.attributes.position
    if (!pos) return
    meshes++
    const name = label(o), idx = g.index, count = idx ? idx.count : pos.count
    const copies = o.isInstancedMesh ? o.count : 1
    for (let k = 0; k < copies; k++) {
      let world = o.matrixWorld
      if (o.isInstancedMesh) { o.getMatrixAt(k, m); world = m.premultiply(o.matrixWorld) }
      for (let i = 0; i + 2 < count; i += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(world)
        b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(world)
        c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(world)
        tri(name)
      }
    }
  })
  // only what a visitor can walk to: flood the town from where they arrive, with the same collision
  const R = 4, reach = new Set(), at = window.__town.spawn ?? { x: 0, z: 20 }
  const queue = [[Math.round(at.x * R), Math.round(at.z * R)]]
  reach.add(queue[0].join(','))
  for (let h = 0; h < queue.length; h++) {
    const [i, j] = queue[h]
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = i + di, v = j + dj, k = u + ',' + v
      if (reach.has(k) || blocked(u / R, v / R)) continue
      reach.add(k); queue.push([u, v])
    }
  }
  for (const k of [...cells.keys()]) if (!reach.has(k)) cells.delete(k)
  // join neighbouring cells into objects
  const seen = new Set(), groups = []
  for (const [key, first] of cells) {
    if (seen.has(key)) continue
    seen.add(key)
    const stack = [first], names = new Map()
    let n = 0, sx = 0, sz = 0
    while (stack.length) {
      const cell = stack.pop()
      n++; sx += cell.x; sz += cell.z
      cell.names.forEach((s) => names.set(s, (names.get(s) ?? 0) + 1))
      const [i, j] = [cell.x * 4, cell.z * 4]
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = Math.round(i + di) + ',' + Math.round(j + dj)
        if (cells.has(k) && !seen.has(k)) { seen.add(k); stack.push(cells.get(k)) }
      }
    }
    groups.push({ x: +(sx / n).toFixed(1), z: +(sz / n).toFixed(1), cells: n, names: [...names].sort((u, v) => v[1] - u[1]).slice(0, 3).map((e) => e[0]) })
  }
  // the things to block: posts, boards, signs and woodwork outdoors (never ground, water, foliage or hanging ribbons)
  const SOLID = /town\/lanterns|xmas-timber|xmas-sign|wishing-board|BufferGeometry size 2\.8,2\.5|BoxGeometry size 0\.6,5\.0|shop:[^ ]*close|venue-chitthi_ghar\/chitthi-ghar\/(porch|wall)|venue-mountain_table\/the-mountain-table\/wall|landscape-structures/
  const spots = [...cells.values()].filter((v) => [...v.names].some((n) => SOLID.test(n))).map((v) => [v.x, v.z]).sort((u, v) => u[0] - v[0] || u[1] - v[1])
  return { spots, meshes, reachable: reach.size, cells: cells.size, groups: groups.sort((u, v) => v.cells - u.cells) }
})
writeFileSync(out, JSON.stringify(result, null, 1))
if (process.env.WRITE && !result.error) writeFileSync('src/world/config/solidSpots.json', JSON.stringify({ comment: 'Made by scripts/diag/walkthrough.mjs (WRITE=1) for the suggested layout: points [x, z] where something solid stands', radius: 0.08, spots: result.spots }) + '\n')
console.log(JSON.stringify({ error: result.error, meshes: result.meshes, reachable: result.reachable, cells: result.cells, spots: result.spots?.length, groups: result.groups?.length }))
await browser.close()
