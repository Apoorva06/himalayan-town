// Mountain Table review frames (porch, railing, a lantern sequence, the oil lamp): node tools/anim/mt_review_shots.mjs <baseUrl> <outDir> <tag> [porch,rail,lantern,flame]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const [base, out, tag] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 960, height: 640 } })
await p.goto(`${base}/?town=new&layout=suggested&anim=town&mute=1&light=twilight&cam=0,40,60,0,0,0`)
await p.waitForFunction(() => window.__town?.scene, null, { timeout: 180000 })
await p.evaluate(() => window.__town.ready?.(180000)).catch(() => {})
await p.waitForFunction(() => { const s = window.__townLife?.getState().status ?? {}; return s['mountain_table/porch-lanterns']?.s === 'bound' && s['mountain_table/indoor-flames']?.s === 'bound' }, null, { timeout: 180000 }).catch(() => {})
await p.getByRole('button', { name: 'hide' }).click().catch(() => {})
const aim = (target, cam) => p.evaluate(([t, c]) => {
  const sc = window.__town.scene, V = sc.position.constructor, g = sc.getObjectByName('venue-mountain_table'); g.updateMatrixWorld(true)
  const T = new V(...t).applyMatrix4(g.matrixWorld), C = new V(...c).applyMatrix4(g.matrixWorld)
  window.__town.setCam([C.x, C.y, C.z, T.x, T.y, T.z])
}, [target, cam])
const info = await p.evaluate(() => {
  const g = window.__town.scene.getObjectByName('venue-mountain_table'); g.updateMatrixWorld(true)
  const inv = g.matrixWorld.clone().invert(), V = g.position.constructor, r = []
  g.traverse((o) => { if (!o.isMesh) return; const ms = [].concat(o.material); const m = ms.find((x) => /^(pine|fir_sprigs|vintage_oil_lamp_flame|brass_diya_lantern_flame|fairy_lights|Lantern_01_glass)/.test(x.name)); if (!m) return
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)
    let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) vis = false
    r.push({ mesh: o.name, mat: m.name, type: m.type, vis, tris: (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, color: m.color?.getHexString(), em: m.emissive?.getHexString(), ei: m.emissiveIntensity, tm: m.toneMapped, min: bb.min.toArray().map((x) => +x.toFixed(2)), max: bb.max.toArray().map((x) => +x.toFixed(2)) }) })
  return r
})
fs.writeFileSync(`${out}/${tag}-info.json`, JSON.stringify(info, null, 1))
const shoot = async (name, n, gap) => { for (let i = 0; i < n; i++) { await p.locator('canvas').first().screenshot({ path: `${out}/${tag}-${name}-${i}.png` }).catch(() => {}); await p.waitForTimeout(gap) } }
const only = (process.argv[5] ?? 'porch,rail,lantern,flame').split(',')
if (only.includes('porch')) { await aim([8.6, 1.9, 10.3], [5.9, 1.6, 9.4]); await p.waitForTimeout(4000); await shoot('porch', 2, 700) }
if (only.includes('rail')) { await aim([9.0, 1.0, 7.42], [7.3, 1.45, 6.3]); await p.waitForTimeout(3000); await shoot('rail', 1, 100) }
if (only.includes('lantern')) { await aim([8.62, 2.2, 8.8], [7.6, 2.05, 8.1]); await p.waitForTimeout(3000); await shoot('lantern', 10, 350) }
const c = await p.evaluate(() => {
  const g = window.__town.scene.getObjectByName('venue-mountain_table'); let r = null
  g.traverse((o) => { if (r || !o.isMesh || ![].concat(o.material).some((m) => /^vintage_oil_lamp_flame/.test(m.name))) return
    const M = o.matrixWorld.clone(); if (o.isInstancedMesh) { const I = M.clone(); o.getMatrixAt(0, I); M.multiply(I) }
    o.geometry.computeBoundingBox(); const v = o.geometry.boundingBox.getCenter(new g.position.constructor()).applyMatrix4(M).applyMatrix4(g.matrixWorld.clone().invert()); r = v.toArray() })
  return r
})
console.log('flame at', JSON.stringify(c))
if (c && only.includes('flame')) { await aim(c, [c[0] - 0.9, c[1] + 0.25, c[2] + 0.5]); await p.waitForTimeout(4000); await shoot('flame', 6, 250) }
console.log(JSON.stringify(await p.evaluate(() => Object.fromEntries(Object.entries(window.__townLife.getState().status).filter(([k]) => k.startsWith('mountain_table'))))))
await b.close()
