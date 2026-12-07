// Every lamp, lantern, candle, diya and fire the integrated town draws, and whether venue life animates it:
// node tools/anim/flame_inventory.mjs [baseUrl] [outJson]. Groups by place (venue group, or the nearest named ancestor
// under the scene), counts meshes / instances, and reads each material's animation patch key (anim:<s|f|t|w|W>:phase).
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const base = process.argv[2] ?? 'http://localhost:5202', out = process.argv[3]
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 800, height: 500 } })
await p.goto(`${base}/?town=new&layout=suggested&anim=town&mute=1&detail=full`, { timeout: 240000 })
await p.waitForFunction(() => window.__town?.scene, null, { timeout: 180000 })
await p.evaluate(() => window.__town.ready?.(180000)).catch(() => {})
// wait until no binding is still waiting (binders retry for 60 s)
await p.waitForFunction(() => { const s = Object.values(window.__townLife?.getState().status ?? {}); return s.length > 10 && s.every((v) => v.s !== 'waiting') }, null, { timeout: 240000, polling: 2000 }).catch(() => {})
const r = await p.evaluate(() => {
  const RX = /lamp|lantern|candle|diya|flame|fire|wick|bulb|torch|brazier|ember|glow|fairy|lumin|mashal|chirag|deepak/i
  const rows = {}
  const placeOf = (o) => { let q = o, top = null; while (q && q.parent) { if (/^venue-/.test(q.name)) return q.name; if (q.name && q.parent.type === 'Scene') top = q.name; q = q.parent } return top || '(scene)' }
  window.__town.scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints) return
    for (const m of [].concat(o.material)) {
      if (!RX.test(o.name) && !RX.test(m.name)) continue
      const key = m.customProgramCacheKey?.() ?? ''
      const anim = key.startsWith('anim:') ? key.split(':')[1] : key.startsWith('veg') ? 'veg' : ''
      const place = placeOf(o), id = `${place}|${o.name || '(unnamed)'}|${m.name}`
      const em = m.emissive ? Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * (m.emissiveIntensity ?? 1) : (m.type === 'MeshBasicMaterial' || m.type === 'ShaderMaterial' ? 1 : 0)
      const e = rows[id] ??= { place, mesh: o.name, mat: m.name, type: m.type, meshes: 0, instances: 0, emissive: +em.toFixed(2), anim }
      e.meshes++; e.instances += o.isInstancedMesh ? o.count : 1
    }
  })
  return { rows: Object.values(rows), status: window.__townLife?.getState().status, lights: (() => { let n = 0; window.__town.scene.traverse((o) => { if (o.isLight) n++ }); return n })() }
})
await b.close()
if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1))
for (const x of r.rows.sort((a, b) => a.place.localeCompare(b.place))) console.log([x.place, x.mesh, x.mat, x.type, x.meshes, x.instances, x.emissive, x.anim || '-'].join(' | '))
console.log('lights', r.lights)
