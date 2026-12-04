// Camera obstruction and collision check, against the REAL model (not the nav data the camera itself uses).
//   node tools/venue-preview/check_camera.mjs <url> [screenshot folder]
// Puts the walker at awkward spots (backed against the sign board, pillars, furniture, the doorway), lets the camera
// settle, then casts rays from the head to the camera: any solid surface in between means the view is blocked.
// Runs with the previous camera (?camera=old) and the current one, and prints both. It also checks that the walker
// cannot be pushed into obstacles: it holds a key towards each one and reports how far it got.
import { chromium } from '@playwright/test'

const [url = 'http://localhost:5199/', shots] = process.argv.slice(2)
const deg = (d) => (d * Math.PI) / 180
// yaw: 0 faces +y (towards the hall); the camera sits behind, so yaw 0 puts the camera at lower y
const CASES = [
  ['sign board: back to the board', 4.9, -2.75, deg(0)],
  ['sign board: reading it', 4.9, -3.9, deg(0)],
  ['sign board: side on', 3.9, -3.15, deg(90)],
  ['arcade pillar (right)', 6.45, -0.52, deg(90)],
  ['arcade pillar (left), turned', -6.45, 1.73, deg(-110)],
  ['samovar bench', -4.3, -4.2, deg(180)],
  ['kahwa table', 3.6, -1.08, deg(90)],
  ['chinar trunk', -3.15, 2.7, deg(-90)],
  ['doorway: stepping in', 0.0, 5.9, deg(0)],
  ['doorway: by the jamb', 3.0, 5.7, deg(25)],
  ['doorway: leaving the hall', 0.0, 5.2, deg(180)],
  ['hall side column', 5.3, 10.3 - 1.65, deg(90)],
  ['hall corner by the window', -5.1, 6.3, deg(-140)],
  ['takht, santoor side', -2.0, 13.0, deg(-60)],
  ['looking up near a pillar', 6.4, 1.73, deg(80), 0.45],
]

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
const total = {}
for (const mode of ['old', 'new']) {
  await page.goto(`${url}${url.includes('?') ? '&' : '?'}quality=low${mode === 'old' ? '&camera=old' : ''}`)
  await page.waitForFunction(() => window.venueStats, null, { timeout: 120000 })
  total[mode] = 0
  console.log(`\n${mode === 'old' ? 'PREVIOUS camera' : 'NEW camera'}`)
  for (const [name, x, y, yaw, pitch = -0.12] of CASES) {
    await page.evaluate(([x, y, yaw, pitch]) => window.venueDebug.place(x, y, yaw, pitch), [x, y, yaw, pitch])
    await page.waitForTimeout(900)
    const r = await page.evaluate(() => {
      const { THREE, scene, camera } = window.venueDebug
      const { x, y } = window.venueStats.pos
      const z = window.venueStats.floor
      const head = new THREE.Vector3(x, z + 1.4, -y)
      const cam = camera.position.clone()
      const solid = (o) => o.isMesh && o.visible && !o.userData.walker && o.material && !o.material.transparent &&
        !(o.material.alphaTest > 0) && !(o.material.alphaToCoverage)
      let blockedRays = 0
      // five rays: centre and four offsets (a view is blocked if the head is hidden, not just grazed)
      for (const [ox, oy] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {
        const from = head.clone().add(new THREE.Vector3(ox, oy, 0))
        const dir = cam.clone().sub(from)
        const len = dir.length()
        const rc = new THREE.Raycaster(from, dir.normalize(), 0.05, Math.max(0.06, len - 0.02))
        if (rc.intersectObject(scene, true).some((h) => solid(h.object) && !isWalker(h.object))) blockedRays++
      }
      function isWalker(o) { for (let p = o; p; p = p.parent) if (p.userData.walker) return true; return false }
      return { blockedRays, dist: +head.distanceTo(cam).toFixed(2) }
    })
    const bad = r.blockedRays >= 3
    if (bad) total[mode]++
    console.log(`  ${bad ? 'BLOCKED' : 'clear  '}  ${name.padEnd(32)} camera ${String(r.dist).padStart(4)} m  rays blocked ${r.blockedRays}/5`)
    if (shots && mode === 'new') await page.screenshot({ path: `${shots}/camera_${name.replace(/[^a-z]+/gi, '_')}.png` })
  }
}
console.log(`\nviews blocked: previous camera ${total.old}/${CASES.length}, new camera ${total.new}/${CASES.length}`)

// collisions: walk into each obstacle for 2 s and report the closest approach of the walker's centre
console.log('\nWALK INTO OBSTACLES (walker radius 0.30 m)')
const PUSH = [
  ['sign-up board (from the front)', 4.9, -4.2, deg(0), 'face y -3.22', (p) => -3.22 - p.y],
  ['arcade pillar (right)', 6.0, -2.77, deg(-90), 'pillar at x 7.02 r 0.16', (p) => Math.hypot(7.02 - p.x, -2.77 - p.y) - 0.16],
  ['hanging arcade lantern', 6.0, -0.52, deg(-90), 'lantern at x 6.74 r 0.14', (p) => Math.hypot(6.74 - p.x, -0.52 - p.y) - 0.14],
  ['kahwa table', 3.2, -1.08, deg(-90), 'table at x 4.35 r 0.52', (p) => Math.hypot(4.35 - p.x, -1.08 - p.y) - 0.52],
  ['samovar bench', -4.3, -4.4, deg(0), 'bench front y -3.6', (p) => -3.6 - p.y],
  ['door column', 3.97, 4.2, deg(0), 'column at (3.97, 5.15) r 0.19', (p) => Math.hypot(3.973 - p.x, 5.15 - p.y) - 0.19],
  ['hall side column', 5.0, 10.3 - 1.65, deg(-90), 'column at x 5.84 r 0.15', (p) => Math.hypot(5.84 - p.x, 8.65 - p.y) - 0.15],
]
let pushFails = 0
for (const [name, x, y, yaw, what, gap] of PUSH) {
  await page.evaluate(([x, y, yaw]) => window.venueDebug.place(x, y, yaw), [x, y, yaw])
  await page.waitForTimeout(300)
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(2000)
  await page.keyboard.up('KeyW')
  const p = await page.evaluate(() => window.venueStats.pos)
  const g = gap(p)
  const ok = g >= 0.29
  if (!ok) pushFails++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(32)} stopped ${g.toFixed(2)} m from the ${what}`)
}
console.log(`\ncollision: ${PUSH.length - pushFails}/${PUSH.length} PASS`)
await browser.close()
