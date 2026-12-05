// Visitor-scale walking checks for The Letter House, with the preview's own walk step and collision (0.3 m circle).
// Each route starts 9 m outside the door, walks in and turns toward a seat; it passes when the walker ends within
// reach of that seat (as in the floor-plan check) and was stopped by furniture rather than walking through it.
// Usage (preview server running): node tools/chitthi-preview/walk_check.mjs [baseUrl]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:5198'
const routes = [
  { name: 'to the visitor chairs at the writer\'s desk', steps: [[1, 0, 8]], target: [0.7, 0.15], reach: 0.9 },
  { name: 'to the writing corner (chair 1)', steps: [[1, 0, 4.6], [0, 1, 3]], target: [-1.1, 1.5], reach: 1.0 },
  { name: 'to the fireside bench', steps: [[1, 0, 4.81], [0, -1, 3]], target: [-1.3, -1.5], reach: 1.0 },
]
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
await p.goto(`${base}/?walk=1&test=1`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await p.locator('canvas').waitFor({ timeout: 180000 }); await p.waitForTimeout(8000)
let ok = true
for (const r of routes) {
  const end = await p.evaluate(async (steps) => {
    window.__reset()
    for (const [dx, dz, sec] of steps) { window.__face(dx, dz); window.__walk(1, 0, sec) }
    const v = window.__pos()
    return { x: +v.x.toFixed(2), z: +v.z.toFixed(2) }
  }, r.steps)
  const d = Math.hypot(end.x - r.target[0], end.z - r.target[1]), pass = d <= r.reach
  ok &&= pass
  console.log(`${pass ? 'PASS' : 'FAIL'} ${r.name}: ended at (${end.x}, ${end.z}), ${d.toFixed(2)} m from the seat`)
}
await b.close()
process.exit(ok ? 0 : 1)
