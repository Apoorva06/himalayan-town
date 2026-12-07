// The wishing ritual end to end in the integrated town (8 Dec 2026), with continuous walking and click-to-walk active:
// Go to → "Make a wish" → spring (reflection) → write (shared) → ribbon in hand → tree → tie-here ring → tie → bloom
// close-up (frames) → eased back → the wish kept (pending) → moderation (dev approve) → on the board → closing ceremony.
//     node scripts/diag/ritual-e2e.mjs <outDir> [baseUrl=http://localhost:5220]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out = 'ritual-e2e', base = 'http://localhost:5220'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${base}/?town=new&layout=suggested&anim=town&test=1&pose=entrance&light=twilight`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await page.waitForFunction(() => window.__town?.ready && window.__nav && window.__ritualTown, null, { timeout: 600000 })
await page.evaluate(() => window.__town.ready())
await page.waitForFunction(() => window.__town.walkHelp().baked >= 1 && window.__squareTrees?.state.wishing, null, { timeout: 900000, polling: 500 })
const r = { steps: [] }
let n = 0
const shot = async (name) => { await page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 72 }); }
const step = () => page.evaluate(() => document.querySelector('[data-testid="ritual-guide"]')?.getAttribute('data-step') ?? 'idle')
const waitStep = async (s, timeout = 60000) => { await page.waitForFunction((s) => document.querySelector('[data-testid="ritual-guide"]')?.getAttribute('data-step') === s, s, { timeout, polling: 100 }); r.steps.push(s) }
const before = await page.evaluate(() => window.__ritualTown.wishes().length)
// walking already: a click-to-walk, then the visitor keeps walking (continuous walking)
await page.evaluate(() => window.__walkTo(window.__nav.player.x, window.__nav.player.z - 8))
await page.waitForTimeout(2500)
r.walkingBefore = await page.evaluate(() => window.__cruising())
// 1 Go to → Make a wish
await page.click('[data-testid="travel-open"]'); await page.waitForTimeout(400); await shot('goto-panel')
await page.click('[data-testid="travel-make-wish"]'); await waitStep('toSpring'); await shot('guide-begin')
await page.click('[data-testid="ritual-go-spring"]'); await waitStep('reflecting', 30000); await page.waitForTimeout(1500); await shot('spring-reflection')
await waitStep('writing', 15000)
await page.fill('[data-testid="ritual-wish-text"]', 'May the hills stay white and kind this winter'); await page.check('.tv-check input'); await shot('wish-card')
await page.click('[data-testid="ritual-write"]'); await waitStep('carrying'); await page.waitForTimeout(1200)
r.ribbonInHand = await page.evaluate(() => !!window.__ritualTown.view.carrying); await shot('ribbon-in-hand')
await page.click('[data-testid="ritual-go-tree"]'); await waitStep('atTree', 30000); await page.waitForTimeout(1200)
r.tieHereShown = await page.evaluate(() => !!window.__ritualTown.view.tieHere); await shot('tie-here')
r.flowersBefore = await page.evaluate(() => window.__squareTrees.state.wishing.flowers?.length ?? null)
await page.click('[data-testid="ritual-tie"]'); await waitStep('tying')
for (const t of [1.0, 3.2, 5.0, 6.5, 7.7]) { await page.waitForTimeout(t === 1.0 ? 1000 : (t - [1.0, 3.2, 5.0, 6.5, 7.7][[1.0, 3.2, 5.0, 6.5, 7.7].indexOf(t) - 1]) * 1000); await shot(`bloom-${t}s`) }
await waitStep('bloomed', 20000); await page.waitForTimeout(1300); await shot('eased-back')
r.walkingAfterTie = await page.evaluate(() => window.__cruising())
const kept = await page.evaluate(() => window.__ritualTown.wishes())
r.kept = { added: kept.length - before, last: kept.at(-1) }
r.boardBeforeApproval = await page.evaluate(() => window.__ritualTown.board()[0])
r.approved = await page.evaluate(() => window.__ritualTown.approvePending())
r.boardAfterApproval = await page.evaluate(() => window.__ritualTown.board()[0])
await page.click('[data-testid="ritual-done"]').catch(() => {})
// the board, from in front of it
const bp = await page.evaluate(() => { const b = window.__squareTrees.state.wishing.anchors().find((a) => a.id === 'wishes_board'); return [b.position[0], b.position[2], b.facing] })
await page.evaluate(([x, z, f]) => { const P = window.__nav.player; P.x = x + Math.sin(f) * 2.6; P.z = z + Math.cos(f) * 2.6; P.heading = f + Math.PI }, bp)
await page.keyboard.press('s'); await page.waitForTimeout(2500); await shot('board')
r.boardSlips = await page.evaluate(() => window.__ritualTown.board().slice(0, 4))
// the closing ceremony: every light-flower and the fir together
await page.evaluate(([x, z]) => { const P = window.__nav.player; P.x = x - 2; P.z = z + 6; P.heading = Math.PI }, bp)
await page.keyboard.press('s'); await page.waitForTimeout(1500); await shot('before-ceremony')
await page.evaluate(() => window.__ritualTown.ceremony(true)); await page.waitForTimeout(2500); await shot('ceremony-2s'); await page.waitForTimeout(3000); await shot('ceremony-5s')
r.ceremonyUniform = await page.evaluate(() => window.__ritualTown.ceremonyStart?.() ?? null)
r.errors = errors.length ? errors.slice(0, 5) : 0
r.pass = r.ribbonInHand && r.tieHereShown && r.kept.added === 1 && r.kept.last?.moderation === 'pending' && r.boardBeforeApproval !== r.kept.last?.text && r.approved >= 1 && r.boardAfterApproval === r.kept.last?.text && !r.walkingAfterTie && !errors.length
console.log(JSON.stringify(r, null, 1))
writeFileSync(join(out, 'ritual-e2e.json'), JSON.stringify(r, null, 1))
await browser.close()
