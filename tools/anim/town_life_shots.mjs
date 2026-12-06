// Frame captures of venue life in the new town (dev server on :5202, ?anim=town): the cat breathing, Mithu's fortune
// sequence, samovar steam, porch lanterns, the temple bell. node tools/anim/town_life_shots.mjs <outDir>
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const out = process.argv[2] ?? 'docs/animation/venue-life/frames'
const only = (process.argv[3] ?? '').split(',').filter(Boolean)
const want = (n) => !only.length || only.includes(n)
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 960, height: 640 } })
await p.goto('http://localhost:5202/?town=new&layout=suggested&anim=town&light=twilight&cam=0,40,60,0,0,0')
await p.waitForFunction(() => window.__town?.scene, null, { timeout: 120000 })
await p.evaluate(() => window.__town.ready?.(180000)).catch(() => {})
await p.waitForTimeout(20000)
await p.getByRole('button', { name: 'hide' }).click().catch(() => {})
// camera: target an object (or a point in a venue's own frame) from an offset given in that venue's frame
const aim = (spec) => p.evaluate((s) => {
  const sc = window.__town.scene
  const V = sc.position.constructor
  const g = sc.getObjectByName(s.frame ?? s.venue)
  g.updateMatrixWorld(true)
  // an object's target is the centre of its bounds (the cat's part groups sit at the venue origin: their geometry is baked in place)
  const B = new (sc.position.constructor === V ? window.__THREE_Box3 ?? Object : Object)()
  const target = s.object ? (() => {
    const o = sc.getObjectByName(s.object); o.updateMatrixWorld(true)
    let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]
    o.traverse((m) => { if (!m.geometry) return; m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox; for (const c of [[bb.min.x, bb.min.y, bb.min.z], [bb.max.x, bb.max.y, bb.max.z]]) { const w = new V(...c).applyMatrix4(m.matrixWorld); min = min.map((x, i) => Math.min(x, w.getComponent(i))); max = max.map((x, i) => Math.max(x, w.getComponent(i))) } })
    return new V((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2)
  })() : new V(...s.target).applyMatrix4(g.matrixWorld)
  void B
  if (s.dy) target.y += s.dy
  const cam = s.camLocal ? new V(...s.camLocal).applyMatrix4(g.matrixWorld) : target.clone().add(new V(...s.camOffset))
  window.__town.setCam([cam.x, cam.y, cam.z, target.x, target.y, target.z])
  return [cam.toArray(), target.toArray()]
}, spec)
const shoot = async (name, n, gap) => {
  for (let i = 0; i < n; i++) { await p.locator('canvas').first().screenshot({ path: `${out}/${name}-${i}.png`, timeout: 30000 }).catch(() => {}); await p.waitForTimeout(gap) }
}
if (want('cat')) { await aim({ venue: 'venue-chitthi_ghar', object: 'cat-body', camOffset: [0.55, 0.42, 0.55] }); await p.waitForTimeout(2500); await shoot('cat', 6, 650) }
if (want('samovar')) { await aim({ venue: 'venue-kashmiri_hall', target: [-5.2, 1.2, 3.15], camLocal: [-3.6, 1.7, 5.0] }); await p.waitForTimeout(2500); await shoot('samovar', 3, 900) }
if (want('lanterns')) { await aim({ venue: 'venue-mountain_table', target: [8.65, 2.0, 10.0], camLocal: [5.2, 1.7, 10.0] }); await p.waitForTimeout(2500); await shoot('mt-porch-lanterns', 3, 1200)
await aim({ venue: 'venue-kashmiri_hall', target: [0, 1.8, -2], camLocal: [0, 1.7, 7.5] }); await p.waitForTimeout(2500); await shoot('kashmiri-lanterns', 2, 1500) }
if (want('bell')) { await aim({ venue: 'venue-temple', target: [1.7, 3.3, 4.4], camLocal: [1.0, 2.2, 6.6] }); await p.waitForTimeout(2500)
await p.getByRole('button', { name: 'Venue life' }).click().catch(() => {})
await p.getByRole('button', { name: 'ring the temple bell' }).click(); await p.getByRole('button', { name: 'hide' }).click().catch(() => {})
await shoot('temple-bell', 4, 220) }
// Mithu: from the visitor's side, then ask for a card and follow the sequence
if (want('mithu')) {
await aim({ venue: 'venue-fortune_cabin', frame: 'house-of-fortune', target: [-2.3, 1.05, 3.15], camLocal: [-2.1, 1.7, 5.9] }); await p.waitForTimeout(3000)
await shoot('mithu-idle', 4, 700)
await p.getByRole('button', { name: 'Venue life' }).click().catch(() => {})
await p.getByRole('button', { name: 'ask Mithu for a card' }).click(); await p.getByRole('button', { name: 'hide' }).click().catch(() => {})
const t0 = Date.now()
for (const t of [0.5, 1.6, 2.6, 3.3, 4.6, 5.9, 6.6, 7.9, 9.0, 11]) { const w = t * 1000 - (Date.now() - t0); if (w > 0) await p.waitForTimeout(w); await p.locator('canvas').first().screenshot({ path: `${out}/mithu-seq-${String(t).replace('.', '_')}.png`, timeout: 30000 }).catch(() => {}) }
}
console.log(JSON.stringify(await p.evaluate(() => window.__townLifeStats && { fps: window.__townLifeStats.fps, lights: window.__townLifeStats.lights })))
await b.close()
