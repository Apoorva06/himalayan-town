// Walk check: from outside the entrance arch, can each activity spot be reached?
//   node tools/venue-preview/check_walk.mjs [assets-src/venues/kashmiri/venue.json]
import { readFileSync } from 'node:fs'
import { floorHeight, reachable } from './nav.js'

const { nav } = JSON.parse(readFileSync(process.argv[2] ?? 'assets-src/venues/kashmiri/venue.json', 'utf8'))
const walker = reachable(nav, 0.3, false)
const wheelchair = reachable(nav, 0.4, true) // 0.8 m wide, cushions count as obstacles
let failed = 0
for (const name of Object.keys(nav.targets)) {
  console.log(`${name.padEnd(30)} walker ${walker[name] ? 'PASS' : 'FAIL'}   0.8 m wide ${wheelchair[name] ? 'PASS' : 'FAIL'}`)
  failed += !walker[name] + !wheelchair[name]
}
for (const s of nav.surfaces.filter((s) => s.z1 !== s.z0)) {
  const slope = (s.x1 - s.x0) / Math.abs(s.z1 - s.z0)
  console.log(`${s.name}: slope 1:${slope.toFixed(1)}, width ${(s.y1 - s.y0).toFixed(2)} m, rise ${floorHeight(nav, s.x1, (s.y0 + s.y1) / 2).toFixed(2)} m`)
  failed += slope < 11.9
}
// Negative control: without the ramp, the takht must not be reachable.
const noRamp = reachable({ ...nav, surfaces: nav.surfaces.filter((s) => s.name !== 'ramp') }, 0.3, false)
const control = !noRamp['performer takht (via ramp)']
console.log(`control (no ramp -> takht unreachable): ${control ? 'PASS' : 'FAIL'}`)
process.exit(failed || !control ? 1 : 0)
