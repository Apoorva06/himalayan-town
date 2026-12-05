// V04 placement tool check (?town=new&edit=1, dev server): select, move by key, undo, change look, snap, Save and Copy JSON.
// Save is intercepted (the endpoint itself is checked with curl), so the config file is not changed by this script.
//   node scripts/check-v04-edit.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] })
const p = await ctx.newPage()
let saved = null
await p.route('**/__town/save', async (r) => { saved = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"file":"(intercepted)"}' }) })
await p.goto(`${base}?town=new&edit=1&light=dusk`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.waitForFunction(() => window.__town?.ready, null, { timeout: 60000 })
await p.evaluate(() => window.__town.ready())
const get = () => p.evaluate(() => { const s = window.__town.store.getState(); const g = s.buildings.find((x) => x.id === 'gallery_house_1'); return { x: g.x, z: g.z, r: g.rotationY, look: g.look, history: s.history.length, selected: s.selected } })
const checks = {}
await p.selectOption('[aria-label="building"]', 'gallery_house_1')
const start = await get()
checks.select = start.selected === 'gallery_house_1'
await p.keyboard.press('l'); await p.keyboard.press('i'); await p.keyboard.press('u')
const moved = await get()
checks.moveKeys = moved.x === 2.5 && moved.z === -15 && moved.r === 20
await p.keyboard.press('Control+z')
checks.undo = (await get()).r === 15
await p.selectOption('[aria-label="look"]', 'winter-cottage')
checks.look = (await get()).look === 'winter-cottage'
await p.click('text=Snap (0.25 m, 5°)')
await p.evaluate(() => document.activeElement?.blur()) // keys typed in a form control do not move buildings
await p.keyboard.press('Alt+l')
checks.fineMoveNoSnap = Math.abs((await get()).x - 2.6) < 1e-9
await p.click('[data-testid="save"]')
await p.waitForSelector('[data-testid="edit-message"]:has-text("Saved")')
const g = saved?.buildings.find((x) => x.id === 'gallery_house_1')
checks.saveBody = !!g && g.x === 2.6 && g.look === 'winter-cottage' && saved.edited === true && saved.buildings.length === 26
await p.click('[data-testid="copy-json"]')
await p.waitForSelector('[data-testid="edit-message"]:has-text("copied")')
const clip = JSON.parse(await p.evaluate(() => navigator.clipboard.readText()))
checks.copyJson = clip.buildings.find((x) => x.id === 'gallery_house_1').x === 2.6
// The Mountain Table and the café turn in quarter turns only (their camera spaces), with a note in the panel
await p.selectOption('[aria-label="building"]', 'mountain_table')
await p.evaluate(() => document.activeElement?.blur())
const mtRot = () => p.evaluate(() => window.__town.store.getState().buildings.find((x) => x.id === 'mountain_table').rotationY)
const r0 = await mtRot()
await p.keyboard.press('u')
const r1 = await mtRot()
await p.keyboard.press('Alt+o')
const r2 = await mtRot()
checks.quarterTurns = r0 === -90 && r1 === 0 && r2 === -90 && await p.isVisible('[data-testid="rotation-locked"]')
await p.selectOption('[aria-label="building"]', 'gallery_house_1')
checks.noteOnlyForLocked = !(await p.isVisible('[data-testid="rotation-locked"]'))
await p.evaluate(() => document.activeElement?.blur())
// turning (user bug 5 Dec 2026: "can I not rotate the buildings?"): after choosing from the list the keys must turn the
// building (not jump the list), the ↺/↻ buttons turn it, a typed angle applies on Enter, and U works again afterwards.
// Every kind, with the gizmo ring and the drawn model checked on screen: scripts/check-v04-turn.mjs
await p.click('[aria-label="building"]')
await p.selectOption('[aria-label="building"]', 'granary_farm_2')
const gran = () => p.evaluate(() => { const s = window.__town.store.getState(); return { sel: s.selected, r: s.buildings.find((x) => x.id === 'granary_farm_2').rotationY } })
const t0 = await gran()
await p.keyboard.press('u')
const t1 = await gran()
checks.listThenU = t1.sel === 'granary_farm_2' && t1.r !== t0.r
await p.click('[data-testid="turn-right"]')
const t2 = await gran()
checks.turnButtons = t2.r !== t1.r && await p.isVisible('[data-testid="turn-hint"]')
const box = p.locator('[aria-label="rotationY"]')
await box.click(); await box.fill('33'); await box.press('Enter')
const t3 = await gran()
await p.keyboard.press('u')
const t4 = await gran()
checks.typedThenU = t3.r === 33 && t4.r !== 33
// arrangement (5 Dec 2026): Face the valley / Align to lane, the overlays, Current ⇄ Suggested, Use suggested
await p.selectOption('[aria-label="building"]', 'welcome_host_cottage')
await p.click('[data-testid="face-valley"]')
const fv = await p.evaluate(() => window.__town.store.getState().buildings.find((x) => x.id === 'welcome_host_cottage').rotationY)
await p.click('[data-testid="align-lane"]')
const al = await p.evaluate(() => window.__town.store.getState().buildings.find((x) => x.id === 'welcome_host_cottage').rotationY)
checks.faceValleyAlignLane = Math.abs(fv) <= 15 && al !== fv
await p.click('[data-testid="overlay-corridors"]'); await p.click('[data-testid="overlay-visibility"]'); await p.click('[data-testid="overlay-proposal"]')
checks.overlays = (await p.isVisible('[data-testid="corridor-status"]')) && (await p.textContent('[data-testid="visibility-list"]')).includes('%')
const before = await p.evaluate(() => window.__town.store.getState().buildings.find((x) => x.id === 'farmhouse').x)
await p.click('[data-testid="variant-suggested"]')
const sug = await p.evaluate(() => ({ v: window.__town.store.getState().variant, x: window.__town.store.getState().buildings.find((x) => x.id === 'farmhouse').x }))
const saveOff = await p.isDisabled('[data-testid="save"]')
checks.corridorsClearInSuggested = (await p.textContent('[data-testid="corridor-status"]')).includes('clear')
await p.click('[data-testid="variant-current"]')
const back = await p.evaluate(() => window.__town.store.getState().buildings.find((x) => x.id === 'farmhouse').x)
checks.variantSwitch = sug.v === 'suggested' && sug.x !== before && saveOff && back === before
await p.click('[data-testid="variant-suggested"]'); await p.click('[data-testid="use-suggested"]'); await p.click('[data-testid="use-suggested-yes"]')
const used = await p.evaluate(() => ({ v: window.__town.store.getState().variant, x: window.__town.store.getState().buildings.find((x) => x.id === 'farmhouse').x }))
await p.keyboard.press('Control+z')
const undone = await p.evaluate(() => window.__town.store.getState().buildings.find((x) => x.id === 'farmhouse').x)
checks.useSuggestedAndUndo = used.v === 'current' && used.x === sug.x && undone === before && !(await p.isDisabled('[data-testid="save"]'))
await p.keyboard.press('Escape')
checks.deselect = (await get()).selected === null
const ok = Object.values(checks).every(Boolean)
console.log(JSON.stringify({ ok, checks }))
await b.close()
process.exit(ok ? 0 : 1)
