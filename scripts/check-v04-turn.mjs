// V04 placement tool: turning every kind of building, as a user would (dev server, laptop GPU through ANGLE).
// For each kind: click it in the 3D view to select it, then turn it three ways -
//   1. keys U / O, 2. the "Turn" gizmo ring dragged with the mouse, 3. a value typed into turn° and Tab -
// and check that the drawn model changes on screen, that its colliders turn with it, that U still works after typing,
// and that Save carries the new angle. Save is intercepted, so the config file is not changed.
//   node scripts/check-v04-turn.mjs [baseUrl] [--shots]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5190/'
const SHOTS = process.argv.includes('--shots')
if (SHOTS) mkdirSync('docs/renders/v04/turn', { recursive: true })
const KINDS = ['gallery_house_1', 'welcome_host_cottage', 'granary_farm_1', 'koti_banal_tower', 'farmhouse', 'chitthi_ghar', 'kashmiri_hall',
  'temple', 'mountain_table', 'international_cafe', 'fortune_cabin', 'art_studio']
const QUARTER = new Set(['mountain_table', 'international_cafe'])

const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e).slice(0, 300)))
let saved = null
await p.route('**/__town/save', async (r) => { saved = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"file":"(intercepted)"}' }) })
// a fixed camera (?cam) so each building can be framed; the orbit controls are then off, which the gizmo test also covers
await p.goto(`${base}?town=new&edit=1&light=dusk&cam=0,40,40,0,0,0`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 })
await p.evaluate(() => window.__town.ready())

const state = (id) => p.evaluate((id) => window.__town.store.getState().buildings.find((x) => x.id === id), id)
const selected = () => p.evaluate(() => window.__town.store.getState().selected)
const boxesNear = (x, z, r) => p.evaluate(([x, z, r]) => JSON.stringify(window.__town.collision.boxes.filter((o) => Math.hypot(o.x - x, o.z - z) < r).map((o) => [o.x.toFixed(2), o.z.toFixed(2), o.rot.toFixed(3)])), [x, z, r])
const screen = (x, y, z) => p.evaluate(([x, y, z]) => { const t = window.__town; const v = new t.camera.position.constructor(x, y, z).project(t.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight } }, [x, y, z])
/** Share of pixels (in a box round the building) that changed between two screenshots. */
async function changed(a, c, box) {
  return p.evaluate(async ([a, c, box]) => {
    const load = async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const cv = document.createElement('canvas'); cv.width = i.width; cv.height = i.height; const g = cv.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(box.x, box.y, box.w, box.h).data }
    const A = await load(a), C = await load(c)
    let n = 0
    for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - C[i]) + Math.abs(A[i + 1] - C[i + 1]) + Math.abs(A[i + 2] - C[i + 2]) > 60) n++
    return n / (A.length / 4)
  }, [a, c, box])
}
const shot = async () => (await p.screenshot({ clip: { x: 0, y: 0, width: 940, height: 720 } })).toString('base64')
const settle = () => p.waitForTimeout(700)
const results = {}

for (const id of KINDS) {
  const r = {}
  const b0 = await state(id)
  const span = Math.max(b0.footprint.w, b0.footprint.d)
  const dist = Math.max(14, span * 1.6)
  // frame it from in front and above, as a visitor on its lane would see it (nothing between the camera and its front)
  const fr = b0.rotationY * Math.PI / 180
  await p.evaluate(([c]) => window.__town.setCam(c), [[b0.x + Math.sin(fr) * dist * 0.9, dist * 0.8, b0.z + Math.cos(fr) * dist * 0.9, b0.x, 1.5, b0.z]])
  await p.keyboard.press('Escape')
  await settle()
  // 1. click it in the 3D view
  const c = await screen(b0.x, 2, b0.z)
  await p.mouse.click(c.x, c.y)
  await settle()
  r.clickSelects = (await selected()) === id
  if (!r.clickSelects) await p.selectOption('[aria-label="building"]', id) // keep going to test turning
  r.hintShown = await p.isVisible('[data-testid="turn-hint"]')
  const box = { x: Math.max(0, Math.round(c.x - 260)), y: Math.max(0, Math.round(c.y - 220)), w: 520, h: 400 }
  box.w = Math.min(box.w, 940 - box.x); box.h = Math.min(box.h, 720 - box.y)

  // 2. keys
  let before = await shot(); const colBefore = await boxesNear(b0.x, b0.z, span)
  await p.keyboard.press('u'); await p.keyboard.press('u'); await p.keyboard.press('u')
  await settle()
  let after = await shot()
  const k1 = await state(id)
  // three presses: 90° steps for the quarter-turn venues; otherwise three 5° steps on the 5° grid (10 to 15° in all)
  const turned = ((k1.rotationY - b0.rotationY) % 360 + 360) % 360
  r.keysAngle = QUARTER.has(id) ? turned === 270 : turned >= 12.4 && turned <= 17.6 // the first press lands on the 5° grid
  r.keysVisible = await changed(before, after, box)
  r.collidersFollow = (await boxesNear(b0.x, b0.z, span)) !== colBefore
  if (SHOTS) await p.screenshot({ path: `docs/renders/v04/turn/${id}_keys.png` })

  // 3. buttons
  const kb = await state(id)
  await p.click('[data-testid="turn-right"]')
  const bb = await state(id)
  r.buttons = bb.rotationY !== kb.rotationY

  // 4. gizmo ring: Turn mode, then drag along the ring (found by trying radii round the building)
  await p.click('[data-testid="mode-turn"]')
  await settle()
  const g0 = (await state(id)).rotationY
  // the ring's radius on screen-scaled gizmo: three's TransformControls draws it 0.5 x size/4 x a distance factor
  const ring = await p.evaluate(([x, z]) => {
    const c = window.__town.camera
    const d = Math.hypot(c.position.x - x, c.position.y, c.position.z - z)
    return 0.5 * d * Math.min(1.9 * Math.tan(Math.PI * c.fov / 360) / c.zoom, 7) * 2.2 / 4
  }, [b0.x, b0.z])
  for (const R of [ring, ring * 0.97, ring * 1.03]) {
    if ((await state(id)).rotationY !== g0) break
    // drag along the ring: 50° of arc, or 130° for the quarter-turn venues (their ring snaps to 90°)
    const arc = (QUARTER.has(id) ? 130 : 50) * Math.PI / 180
    const pts = []
    for (let k = 0; k <= 8; k++) pts.push(await screen(b0.x + R * Math.cos(-arc * k / 8), 0, b0.z + R * Math.sin(-arc * k / 8)))
    await p.mouse.move(pts[0].x, pts[0].y); await p.mouse.down()
    for (const q of pts.slice(1)) await p.mouse.move(q.x, q.y, { steps: 3 })
    await p.mouse.up()
    if ((await selected()) !== id) { r.dragChangedSelection = true; await p.selectOption('[aria-label="building"]', id) }
  }
  r.gizmo = (await state(id)).rotationY !== g0
  r.gizmoAngle = (await state(id)).rotationY
  await p.click('[data-testid="mode-move"]')

  // 5. typed value + Tab, then the keys must still work
  before = await shot()
  const typed = QUARTER.has(id) ? 180 : 37
  const inp = p.locator('[aria-label="rotationY"]')
  await inp.click(); await inp.fill(String(typed)); await inp.press('Tab')
  await settle()
  after = await shot()
  r.typed = (await state(id)).rotationY === typed
  r.typedVisible = await changed(before, after, box)
  await p.keyboard.press('Escape') // leaves the box focus, deselects
  await p.mouse.click(c.x, c.y); await settle()
  const t1 = (await state(id)).rotationY
  await p.keyboard.press('o')
  r.keysAfterTyping = (await state(id)).rotationY !== t1
  results[id] = r
  console.log(id, JSON.stringify(r))
}

await p.click('[data-testid="save"]')
await p.waitForSelector('[data-testid="edit-message"]:has-text("Saved")')
const now = await p.evaluate(() => window.__town.store.getState().buildings.map((b) => [b.id, b.rotationY]))
const savedOk = !!saved && now.every(([id, r]) => saved.buildings.find((x) => x.id === id).rotationY === Math.round(r * 10) / 10)
const ok = savedOk && !errors.length && Object.values(results).every((r) => r.clickSelects && !r.dragChangedSelection && r.hintShown && r.keysAngle && r.keysVisible > 0.01 && r.collidersFollow
  && r.buttons && r.gizmo && r.typed && r.typedVisible > 0.01 && r.keysAfterTyping)
console.log(JSON.stringify({ ok, savedOk, errors }))
await b.close()
process.exit(ok ? 0 : 1)
