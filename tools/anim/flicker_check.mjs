// Is each flame's flicker visible? For one lamp per place: aim the camera at it from ~1.6 m, take 6 frames 300 ms
// apart, and measure the brightness range of a small box round the lamp (and of a control box away from it).
// node tools/anim/flicker_check.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import fs from 'node:fs'
const base = process.argv[2] ?? 'http://localhost:5202', out = process.argv[3] ?? 'docs/animation/venue-life/flicker'
fs.mkdirSync(out, { recursive: true })
const SPOTS = [ // place, material regex, distance, look from: 'in' (towards the venue's origin) or 'out' (towards the town camera)
  ['Chitthi desk lantern', '^brass_diya_lantern_flame$', 1.0, 'in'],
  ['Kashmiri hall lantern', '^web_lamp_glow$', 2.2, 'in'], ['Temple corner lantern', '^brass_diya_lantern_flame$', 2.0, 'out'], ['HoF veranda lantern', '^ml_candle-flame$', 1.4, 'out'],
  ['IC candleholder', '^brass_candleholders_flame$', 0.9, 'in'], ['Shop lamp', '^shops_lamp_glass$', 1.6, 'out'], ['Road lantern', '^ml_lamp-flame$', 2.2, 'out'],
]
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 640, height: 400 } })
await p.goto(`${base}/?town=new&layout=suggested&anim=town&mute=1&light=twilight&detail=full&cam=0,40,60,0,0,0`, { timeout: 240000 })
await p.waitForFunction(() => window.__town?.scene, null, { timeout: 240000 })
await p.waitForFunction(() => { const s = Object.values(window.__townLife?.getState().status ?? {}); return s.length > 10 && s.every((v) => v.s !== 'waiting') }, null, { timeout: 240000, polling: 2000 }).catch(() => {})
await p.getByRole('button', { name: 'hide' }).click().catch(() => {})
const res = []
for (const [name, rx, dist, side] of SPOTS) {
  const ok = await p.evaluate(([rx, dist, name, side]) => {
    const sc = window.__town.scene, V = sc.position.constructor, re = new RegExp(rx)
    let hit = null
    sc.traverse((o) => {
      if (hit || !o.isMesh || ![].concat(o.material).some((m) => re.test(m.name))) return
      if (name.startsWith('MT') && !o.parent?.name && !/mountain/.test(JSON.stringify(o.userData))) { /* any */ }
      let q = o, venue = ''; while (q) { if (/^venue-/.test(q.name)) venue = q.name; q = q.parent }
      const want = { MT: 'venue-mountain_table', Chitthi: 'venue-chitthi_ghar', Kashmiri: 'venue-kashmiri_hall', Temple: 'venue-temple', HoF: 'venue-fortune_cabin', IC: 'venue-international_cafe' }[name.split(' ')[0]]
      if (want ? venue !== want : venue) return
      o.updateMatrixWorld(true)
      const M = o.matrixWorld.clone(); if (o.isInstancedMesh) { const I = M.clone(); o.getMatrixAt(0, I); M.multiply(I) }
      o.geometry.computeBoundingBox()
      // merged meshes: the first vertex's neighbourhood, not the whole bounds
      const pos = o.geometry.attributes.position, c = o.isInstancedMesh || pos.count < 400 ? o.geometry.boundingBox.getCenter(new V()) : new V(pos.getX(0), pos.getY(0), pos.getZ(0))
      hit = c.applyMatrix4(M)
      let g = o; while (g && !/^venue-/.test(g.name)) g = g.parent
      hit.from = g ? g.getWorldPosition(new V()) : null
    })
    if (!hit) return false
    const cam = sc.getObjectByProperty('isCamera', true)
    const to = side === 'in' && hit.from ? hit.from.clone() : new V(0, 40, 60)
    const dir = new V(to.x - hit.x, 0, to.z - hit.z).normalize(); dir.y = 0.3; dir.normalize()
    // look from the side the default camera is on (outside), slightly above
    const C = hit.clone().add(dir.multiplyScalar(dist))
    window.__town.setCam([C.x, C.y, C.z, hit.x, hit.y, hit.z])
    void cam
    return true
  }, [rx, dist, name, side])
  if (!ok) { res.push({ name, found: false }); continue }
  await p.getByRole('button', { name: 'hide' }).click({ timeout: 2000 }).catch(() => {})
  await p.waitForTimeout(3500)
  const tag = name.replace(/\W+/g, '-').toLowerCase(), frames = []
  const grab = async (f, l, t) => (await sharp(f).extract({ left: l, top: t, width: 80, height: 80 }).greyscale().raw().toBuffer())
  for (let i = 0; i < 6; i++) {
    const f = `${out}/${tag}-${i}.png`
    await p.locator('canvas').first().screenshot({ path: f })
    frames.push({ lamp: await grab(f, 280, 160), ctrl: await grab(f, 20, 240) })
    await p.waitForTimeout(300)
  }
  // per pixel: brightest minus darkest of the 6 frames; the 95th percentile over the box (how much the lamp's own pixels change)
  const p95 = (k) => { const n = frames[0][k].length, d = []; for (let i = 0; i < n; i++) { let lo = 255, hi = 0; for (const fr of frames) { lo = Math.min(lo, fr[k][i]); hi = Math.max(hi, fr[k][i]) } d.push(hi - lo) } d.sort((a, b) => a - b); return d[Math.floor(n * 0.95)] }
  res.push({ name, lampChangeP95: p95('lamp'), controlChangeP95: p95('ctrl') })
  for (let i = 1; i < 6; i++) fs.rmSync(`${out}/${tag}-${i}.png`)
}
res.push({ lights: await p.evaluate(() => { let n = 0; window.__town.scene.traverse((o) => { if (o.isLight) n++ }); return n }) })
await b.close()
fs.writeFileSync(`${out}/flicker.json`, JSON.stringify(res, null, 1))
console.log(JSON.stringify(res, null, 1))
