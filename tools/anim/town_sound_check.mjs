// Checks that venue sound actually plays (dev server :5202, ?anim=town): unlocks with a click, then visits each venue
// and logs the active voices; rings the temple bell and asks Mithu for a card and logs what plays.
//   node tools/anim/town_sound_check.mjs
import { chromium } from '@playwright/test'
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const p = await b.newPage({ viewport: { width: 1200, height: 750 } })
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
await p.goto('http://localhost:5202/?town=new&layout=suggested&anim=town&cam=0,30,50,0,0,0')
await p.waitForFunction(() => window.__town?.scene && window.__townSound, null, { timeout: 120000 })
await p.evaluate(() => window.__town.ready?.(180000)).catch(() => {})
await p.waitForTimeout(8000)
await p.mouse.click(600, 400) // the first click unlocks sound
await p.waitForTimeout(6000)
const log = async (label) => console.log(label.padEnd(26), JSON.stringify(await p.evaluate(() => ({ ...window.__townSound.stats(), playing: [...new Set(window.__townSound.voices())] }))))
const goTo = (v, off = [4, 1.7, 4]) => p.evaluate(([v, off]) => { const g = window.__town.scene.getObjectByName(`venue-${v}`); const b = window.__town.store.getState().buildings.find((x) => x.venue === v); window.__town.setCam([b.x + off[0], off[1], b.z + off[2], b.x, 1.2, b.z]) }, [v, off])
await log('overview (square)')
for (const v of ['mountain_table', 'international_cafe', 'kashmiri_hall', 'chitthi_ghar', 'fortune_cabin', 'temple']) { await goTo(v, [1, 1.7, 1]); await p.waitForTimeout(3500); await log(`inside ${v}`) }
await goTo('temple', [3, 1.7, 6]); await p.waitForTimeout(2000)
await p.getByRole('button', { name: 'ring the temple bell' }).click(); await p.waitForTimeout(400); await log('bell struck')
await goTo('fortune_cabin', [2, 1.7, 3]); await p.waitForTimeout(2000)
await p.getByRole('button', { name: 'ask Mithu for a card' }).click()
for (const t of [0.6, 1.4, 3.6]) { await p.waitForTimeout(t * 1000); await log(`mithu +${t}s`) }
const pocket = await p.evaluate(() => { window.__town.setCam([-1.65, 1.7, -34.5, -1.65, 1.2, -38]); return true }); void pocket
await p.waitForTimeout(3500); await log('whispering garden (quiet)')
console.log(errs.slice(0, 5).join('\n'))
await b.close()
