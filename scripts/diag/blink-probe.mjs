import { chromium } from '@playwright/test'
import sharp from 'sharp'
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
await page.goto(`http://localhost:5220/?town=new&layout=suggested&test=1&light=twilight&off=snow,smoke${process.env.OFF ?? ""}${process.env.NOANIM ? "" : "&anim=town"}&cam=6,1.7,6,0,3,-1.5`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.store.getState().distantPending === 0, null, { timeout: 600000, polling: 1000 }).catch(() => {})
await page.evaluate(() => { const h = document.querySelector('button'); })
await page.waitForTimeout(3000)
if (process.env.HIDE) await page.evaluate((re) => { const r = new RegExp(re); window.__town.scene.traverse((o) => { if (r.test(o.name)) o.visible = false }) }, process.env.HIDE)
if (process.env.FREEZE) await page.evaluate(() => { window.__freezeLights = true })
await page.waitForTimeout(500)
const f = []
for (let i = 0; i < 24; i++) { f.push(await sharp(await page.screenshot()).raw().toBuffer()); await page.waitForTimeout(40) }
const W = 1280, n = W * 720, score = new Float32Array(n)
for (let p = 0; p < n; p++) { let s = 0; for (let k = 1; k < f.length - 1; k++) { const o = p * 3; s += Math.abs(f[k - 1][o] + f[k + 1][o] - 2 * f[k][o]) } score[p] = s }
let blinkers = 0; for (let p = 0; p < n; p++) if (score[p] > 600) blinkers++
console.log('BLINKING PIXELS', blinkers)
const idx = [...score.keys()].filter((p) => (p % W) > 380).sort((a, b) => score[b] - score[a]).slice(0, 6)
for (const p of idx) console.log((p % W), Math.floor(p / W), f.map((b) => b[p * 3]).join(' '))
await sharp(await page.screenshot()).extract({ left: 1040, top: 380, width: 240, height: 140 }).resize(960, 560).toFile('C:/Users/dell/AppData/Local/Temp/claude/75566331efbd136c/0cbd5cf8-c830-4d46-a563-9c2d66aac095/scratchpad/blink-crop.png')
const hit = await page.evaluate(([px, py]) => { const c = window.__town.camera, R = c.constructor; const out = []; const ndc = [px / 640 - 1, 1 - py / 360]; window.__town.scene.traverse((o) => { if (!o.isMesh || !o.visible) return; o.geometry.computeBoundingSphere?.(); const s = o.geometry.boundingSphere; if (!s) return; const v = s.center.clone().applyMatrix4(o.matrixWorld); const p = v.clone().project(c); if (Math.abs(p.x - ndc[0]) < 0.03 && Math.abs(p.y - ndc[1]) < 0.05 && p.z < 1) { const m = Array.isArray(o.material) ? o.material[0] : o.material; out.push([o.name, o.parent?.name, m.name, m.type, m.userData?.anim ? 1 : 0, !!m.onBeforeCompile && m.onBeforeCompile.toString().length, v.distanceTo(c.position).toFixed(1)]) } }); return out.slice(0, 12) }, [1216, 442]); console.log(JSON.stringify(hit))
const names = await page.evaluate(() => { const out = {}; window.__town.scene.traverse((o) => { if (o.isPoints) out[o.name || o.parent?.name || 'points'] = (out[o.name || o.parent?.name || 'points'] ?? 0) + 1 }); return out })
console.log(JSON.stringify(names))
await browser.close()
