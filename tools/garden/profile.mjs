// Rendering profile of the Whispering Garden, on its own (dev preview) and in the integrated town (?town=new).
//
//   node tools/garden/profile.mjs <label> [--town] [--q=high,medium,low] [--out=docs/renders/whispering-garden/profile]
//
// Per camera and quality tier, from the live renderer (no estimates):
//  - fps (rAF over 4 s), renderer.info draw calls and triangles (main + shadow passes);
//  - per category (trees, shrubs, ground plants, debris, ground, props, fx, town): draw calls and triangles of the meshes
//    in the camera frustum, and the shadow casters (draws, triangles);
//  - shadow-pass cost: fps with the shadow map re-rendered every frame vs frozen (shadowMap.autoUpdate = false);
//  - GPU memory: geometry bytes (unique buffers), texture bytes (compressed mip data or w x h x 4 x 4/3), shadow maps.
// Same cameras before and after an optimisation (preview: SHOTS; town: the walker placed at the garden).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const label = args.find((a) => !a.startsWith('-')) ?? 'run'
const town = args.includes('--town')
const tiers = (args.find((a) => a.startsWith('--q='))?.split('=')[1] ?? 'high,medium,low').split(',')
const out = args.find((a) => a.startsWith('--out='))?.split('=')[1] ?? 'docs/renders/whispering-garden/profile'
const shotsOnly = args.includes('--shots')
const noopt = args.includes('--noopt') ? '&gardenNoOpt=1' : ''
const URL = process.env.GARDEN_URL ?? 'http://localhost:5208/'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist', '--window-position=0,0', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })

// in-page measurement (THREE, scene, renderer and camera are exposed by the preview and the town adapter in dev)
const MEASURE = async () => {
  const T = window.__gardenTHREE, scene = window.__gardenScene, gl = window.__gardenGL, cam = window.__gardenCamera
  const fps = (ms) => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)) }; requestAnimationFrame(f) })
  cam.updateMatrixWorld()
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  const cat = (o) => {
    let n = o, inGarden = false, names = []
    while (n) { names.push(n.name || ''); if (n.name === 'whispering-garden') inGarden = true; n = n.parent }
    if (!inGarden) return 'town'
    const has = (k) => names.includes(k)
    if (has('vegetation')) {
      const sp = (o.name || '').split('_')[0]
      return ['deodar', 'bluepine', 'chinar', 'poplar', 'cherry', 'harsingar'].includes(sp) ? 'trees' : ['cotoneaster', 'rose', 'shrub'].includes(sp) ? 'shrubs' : 'ground plants'
    }
    if (has('buransh')) return 'shrubs'
    if (has('forest-floor') || has('pine-cones')) return 'debris'
    if (has('garden-natural-ground') || has('garden-ground') || has('snow-drifts') || o.name === 'garden-natural-ground') return 'ground'
    if (['mist', 'lantern-glow', 'lantern-pools', 'snowfall', 'branch-snow'].some(has)) return 'fx'
    return 'props'
  }
  const rows = {}, seenGeo = new Set(), seenTex = new Set()
  let geoBytes = 0, texBytes = 0
  const texSize = (t) => {
    if (!t || seenTex.has(t)) return 0
    seenTex.add(t)
    if (t.isRenderTargetTexture) return 0
    if (t.mipmaps?.length && t.mipmaps[0].data) return t.mipmaps.reduce((s, m) => s + (m.data?.byteLength ?? 0), 0)
    const img = t.image ?? t.source?.data
    const w = img?.width ?? 0, h = img?.height ?? 0
    return Math.round(w * h * 4 * 4 / 3)
  }
  scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints) return
    let vis = true
    for (let n = o; n; n = n.parent) if (!n.visible) { vis = false; break }
    const g = o.geometry
    if (g && !seenGeo.has(g)) { seenGeo.add(g); for (const a of Object.values(g.attributes)) geoBytes += a.array.byteLength; if (g.index) geoBytes += g.index.array.byteLength }
    for (const m of [].concat(o.material)) {
      if (!m) continue
      for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap', 'alphaMap']) texBytes += texSize(m[k])
      for (const u of Object.values(m.userData?.groundUniforms ?? {})) if (u?.value?.isTexture) texBytes += texSize(u.value)
    }
    if (!vis || !o.isMesh || !g) return
    if (!g.boundingSphere) g.computeBoundingSphere()
    const inView = !o.frustumCulled || frustum.intersectsSphere(g.boundingSphere.clone().applyMatrix4(o.matrixWorld))
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)
    const r = (rows[cat(o)] ??= { draws: 0, tris: 0, shadowDraws: 0, shadowTris: 0, instanced: 0 })
    if (inView) { r.draws++; r.tris += tris; if (o.isInstancedMesh) r.instanced++ }
    if (o.castShadow) { r.shadowDraws++; r.shadowTris += tris }
  })
  let shadowMapBytes = 0
  scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow?.mapSize) shadowMapBytes += o.shadow.mapSize.x * o.shadow.mapSize.y * 4 })
  for (const r of Object.values(rows)) { r.tris = Math.round(r.tris); r.shadowTris = Math.round(r.shadowTris) }
  await fps(1000)
  const info = gl.info.render
  const total = { calls: info.calls, triangles: info.triangles }
  const fpsOn = await fps(4000)
  gl.shadowMap.autoUpdate = false
  const fpsFrozen = await fps(4000)
  gl.shadowMap.autoUpdate = true
  return { fps: +fpsOn.toFixed(1), fpsShadowFrozen: +fpsFrozen.toFixed(1), shadowPassMs: +(1000 / fpsOn - 1000 / fpsFrozen).toFixed(2), total, rows,
    memory: { geometryMB: +(geoBytes / 1048576).toFixed(1), textureMB: +(texBytes / 1048576).toFixed(1), shadowMapMB: +(shadowMapBytes / 1048576).toFixed(1),
      geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0 } }
}

const results = []
let centre = null
for (const q of tiers) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } })
  if (town) await ctx.addInitScript((qq) => localStorage.setItem('himalayan-town-settings', JSON.stringify({ state: { quality: qq, cameraMode: 'close' }, version: 1 })), q)
  const page = await ctx.newPage()
  page.setDefaultTimeout(300000)
  const cams = town ? ['garden-entrance', 'garden-seats', 'garden-from-square'] : ['entrance', 'seated', 'overview', 'far']
  for (const c of cams) {
    if (town) {
      // the garden is in layout revision 2's ground (layout=suggested); a fixed town camera (&cam=) at the garden, found
      // from the garden's placed group on a first load
      if (!centre) {
        await page.goto(`${URL}?town=new&layout=suggested&test=1&light=twilight${noopt}`)
        await page.waitForFunction(() => typeof window.__town?.ready === 'function', null, { timeout: 300000 })
        await page.evaluate(() => window.__town.ready())
        await page.waitForFunction(() => window.__gardenScene?.getObjectByName('whispering-garden'), null, { timeout: 300000 })
        centre = await page.evaluate(() => { const p = window.__gardenScene.getObjectByName('whispering-garden').position; return [p.x, p.y, p.z] })
      }
      const [x, y, z] = centre
      const camAt = { 'garden-entrance': [x + 3.0, y + 1.7, z + 3.6, x, y + 0.8, z - 3.4], 'garden-seats': [x - 1.05, y + 1.2, z - 5.75, x + 0.3, y + 0.85, z - 1.5],
        'garden-from-square': [x + 4, y + 4, z + 34, x, y + 1, z - 3] }[c]
      await page.goto(`${URL}?town=new&layout=suggested&test=1&light=twilight&cam=${camAt.map((v) => v.toFixed(2)).join(',')}${noopt}`)
      await page.waitForFunction(() => typeof window.__town?.ready === 'function', null, { timeout: 300000 })
      await page.evaluate(() => window.__town.ready())
      await page.waitForFunction(() => window.__gardenScene?.getObjectByName('whispering-garden'), null, { timeout: 300000 })
      await page.waitForTimeout(8000)
    } else {
      await page.goto(`${URL}?venue=garden&clean=1&time=evening&shot=${c}&q=${q}${noopt}`)
      await page.waitForFunction(() => window.__garden?.ready === true && window.__gardenCamera)
      await page.waitForTimeout(3000)
    }
    if (shotsOnly || q === 'high') await page.screenshot({ path: join(out, `${label}__${town ? 'town-' : ''}${c}__${q}.jpg`), quality: 85 })
    if (shotsOnly) continue
    const m = await page.evaluate(MEASURE)
    results.push({ q, camera: c, ...m })
    console.log(q, c, m.fps, 'fps', m.total.calls, 'calls', m.total.triangles, 'tris', 'shadow', m.shadowPassMs, 'ms', JSON.stringify(Object.fromEntries(Object.entries(m.rows).map(([k, v]) => [k, [v.draws, v.tris, v.shadowDraws, v.shadowTris]]))), JSON.stringify(m.memory))
  }
  await ctx.close()
}
if (!shotsOnly) writeFileSync(join(out, `${label}${town ? '-town' : ''}.json`), JSON.stringify({ date: new Date().toISOString(), label, town, results }, null, 1))
await browser.close()
