// The visitor's Mixamo animations in the real town (11 Dec 2026): standing, walking, running, turning, waving, and on a
// bench, a log and a stone at the fires (sit down, idle, hands, rub, chai, stand up), each with a side-on close-up.
//     node scripts/diag/mixamo-town.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'mixamo-town', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
const errors = []; page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGE ERROR', String(e).slice(0, 300)) })
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)) })
await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&pose=entrance&light=dusk`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__bonfire, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__rig && window.__bonfire?.layouts?.().length, null, { timeout: 600000, polling: 500 })
await page.waitForFunction(() => window.__town.walkHelp?.().baked >= 1, null, { timeout: 900000, polling: 1000 })
await page.waitForTimeout(2000)
const start = await page.evaluate(() => ({ ...window.__nav.player }))
// Two helpers for the pictures only. (1) A side camera on the whole body (the town's camera frames head and shoulders).
// (2) Hide meshes whose compressed texture has no data: on this branch they make the renderer throw part-way through a
// frame in this test browser (a fault outside the animation work), which leaves pictures half drawn.
await page.evaluate(() => {
  const { gl, camera, scene } = window.__town
  const render = gl.render.bind(gl)
  window.__cam = { angle: Math.PI / 2, dist: 2.9, height: 1.15 }
  gl.render = (s, cam) => {
    const c = window.__cam, r = window.__rig
    if (c && cam === camera && r) {
      const p = r.model.getWorldPosition(new camera.position.constructor())
      const g = window.__nav.player, a = g.heading + c.angle
      cam.position.set(p.x + Math.sin(a) * c.dist, p.y + c.height, p.z + Math.cos(a) * c.dist)
      cam.lookAt(p.x, p.y + 0.75, p.z)
      cam.updateMatrixWorld()
    }
    render(s, cam)
  }
  window.__hidden = 0
  setInterval(() => scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return
    for (const m of [o.material].flat()) for (const v of Object.values(m)) if (v?.isCompressedTexture && !v.mipmaps?.[0]) { o.visible = false; window.__hidden++ }
  }), 300)
})
const wait = (ms) => page.waitForTimeout(ms)
const info = () => page.evaluate(() => {
  const c = window.__rig, V = c.model.position.constructor
  const y = (n) => c.model.getObjectByName(n).getWorldPosition(new V()).y
  const g = window.__nav.player
  return { clip: window.__bonfire.rig?.clip, hips: +y('Hips').toFixed(3), footL: +y('LeftFoot').toFixed(3), footR: +y('RightFoot').toFixed(3), toeL: +y('LeftToeBase').toFixed(3), x: +g.x.toFixed(2), z: +g.z.toFixed(2), footSpeeds: c.footSpeeds, hipsError: window.__bonfire.rig?.hipsError }
})
const log = []
const snap = async (name) => { log.push({ name, ...(await info()) }); await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 80 }) }
const place = (x, z, h) => page.evaluate(([x, z, h]) => { window.__nav.input.stop = true; const P = window.__nav.player; P.x = x; P.z = z; P.heading = h }, [x, z, h])
// camera angle round the visitor (0 = from in front, PI/2 = from the visitor's left side)
const view = (angle) => page.evaluate((a) => { window.__cam.angle = a }, angle)

const L = await page.evaluate(() => window.__bonfire.layouts().find((l) => l.id === 'main'))
const home = () => place(start.x, start.z, start.heading)
await home(); await view(0.5); await wait(2000)
await snap('01-standing')
for (const [key, name] of [['walk', '02-walk'], ['run', '03-run']]) {
  await home(); await view(Math.PI / 2); await wait(900)
  if (key === 'run') await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  for (let i = 0; i < 4; i++) { await wait(i ? 120 : 900); await snap(`${name}-${i + 1}`) }
  await page.keyboard.up('w'); await page.keyboard.up('Shift'); await wait(800)
}
await home(); await view(0.4); await wait(1200)
await page.keyboard.down('a'); await wait(600); await snap('04-turn-left'); await page.keyboard.up('a'); await wait(900)
for (const [clip, name, at] of [['wave.hello', '05-wave', 1200], ['drink.cup', '06-drink-standing', 4300], ['clap', '07-clap', 900], ['celebrate', '08-cheer', 700], ['bow', '09-bow', 1100], ['talk.gesture', '10-talk', 1300], ['laugh', '11-laugh', 4200], ['point', '12-point', 1300], ['sit.cross', '13-floor-sit', 1500]]) {
  await page.evaluate((c) => window.__rig.play(c, { fade: 0.2 }), clip); await wait(at); await snap(name)
}
// seats: one bench, one log and one stone
const seats = await page.evaluate(() => window.__bonfire.layouts().flatMap((l) => l.seats))
for (const kind of ['bench', 'log', 'stone']) {
  const s = seats.find((x) => x.kind === kind) ?? seats.find((x) => x.kind === 'halfLog')
  await place(s.approach.x, s.approach.z, s.heading + Math.PI); await view(Math.PI / 2); await wait(1500)
  await page.keyboard.press('e'); await wait(650); await snap(`${kind}-1-sitting-down`); await wait(1800); await snap(`${kind}-2-seated`)
  await view(0.45); await wait(900); await snap(`${kind}-3-seated-front`)
  // from above and close: shows the seat, the feet and the ground even where a snow rise hides them from the side
  await page.evaluate(() => Object.assign(window.__cam, { height: 2.1, dist: 1.7, angle: 1.0 })); await wait(900); await snap(`${kind}-3b-seated-high`)
  await page.evaluate(() => Object.assign(window.__cam, { height: 1.15, dist: 2.9 })); await view(Math.PI / 2)
  await page.keyboard.press('h'); await wait(1500); await snap(`${kind}-4-hands`)
  await page.keyboard.press('u'); await wait(1200); await snap(`${kind}-5-rub`)
  await view(0.45); await page.keyboard.press('c'); await wait(1200); await snap(`${kind}-6-chai-hold`); await wait(3100); await snap(`${kind}-7-chai-sip`)
  await page.evaluate(() => Object.assign(window.__cam, { height: 1.3, dist: 1.5 })); await wait(600); await snap(`${kind}-7b-chai-close`); await page.evaluate(() => Object.assign(window.__cam, { height: 1.15, dist: 2.9 }))
  await page.keyboard.press('c'); await view(Math.PI / 2); await wait(900)
  await page.keyboard.down('w'); await wait(300); await page.keyboard.up('w'); await wait(250); await snap(`${kind}-8-standing-up`); await wait(2000); await snap(`${kind}-9-stood`)
  log.push({ seat: s.id, kind: s.kind, height: s.height })
}
log.push({ hiddenMeshes: await page.evaluate(() => window.__hidden) })
writeFileSync(join(out, 'mixamo-town.json'), JSON.stringify({ log, errors }, null, 1))
console.log(JSON.stringify(log.filter((l) => !l.clip)), log.filter((l) => /walk|run|turn/.test(l.name ?? '')).map((l) => `${l.name} ${l.clip} ${l.x},${l.z}`))
console.log(JSON.stringify(log[0].footSpeeds), errors.length)
await browser.close()
