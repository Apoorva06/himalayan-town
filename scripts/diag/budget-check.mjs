// Does a new feature fit the town's performance budget? (7 Dec 2026; the budget: docs/stabilisation/perf-budget.json,
// explained in docs/stabilisation/PERF_BUDGET.md)
//
// 1. Measure the town without and with your feature, same machine, same quality, with the town benchmark:
//      node scripts/diag/bench-town.mjs before.json http://localhost:5220 --quality=high            (your feature off)
//      node scripts/diag/bench-town.mjs after.json  http://localhost:5220 --quality=high            (your feature on)
//    (switch the feature with a URL flag via --extra=&yourflag=1, or measure on two branches)
// 2. Check it against your area's allowance and the unallocated reserve:
//      node scripts/diag/budget-check.mjs --tier=high --area=vegetation --before=before.json --after=after.json
//
// For every pose the cost is after minus before: frame time (p95 ms), draw calls, triangles, GPU memory (MB). The worst pose
// counts. The feature fits if its cost is within what its area has left; anything beyond comes out of the reserve, which
// must stay at or above its floor (25 % of the tier). Exit code 0 = fits, 1 = over budget, 2 = usage error.
import { readFileSync } from 'node:fs'
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3)
const tier = arg('tier') ?? 'high', area = arg('area'), before = arg('before'), after = arg('after')
const budget = JSON.parse(readFileSync(new URL('../../docs/stabilisation/perf-budget.json', import.meta.url), 'utf8'))
const T = budget.tiers[tier]
if (!T || !area || !before || !after) {
  console.log(`usage: --tier=${Object.keys(budget.tiers).join('|')} --area=${T ? Object.keys(T.areas).join('|') : '<area>'} --before=a.json --after=b.json`)
  process.exit(2)
}
if (!T.areas[area]) { console.log(`unknown area "${area}" for tier ${tier}: ${Object.keys(T.areas).join(', ')}`); process.exit(2) }
const A = JSON.parse(readFileSync(before, 'utf8')).poses, B = JSON.parse(readFileSync(after, 'utf8')).poses
const metrics = { frameMs: (p) => p.p95, calls: (p) => p.calls, triangles: (p) => p.triangles, gpuMB: (p) => p.gpuMB.geometry + p.gpuMB.textures }
const cost = {}
for (const [m, f] of Object.entries(metrics)) {
  let worst = -Infinity, where = ''
  for (const pose of Object.keys(B)) if (A[pose]) { const d = f(B[pose]) - f(A[pose]); if (d > worst) { worst = d; where = pose } }
  cost[m] = { value: +worst.toFixed(m === 'frameMs' ? 2 : 1), pose: where }
}
const allowance = T.areas[area], used = T.used?.[area] ?? {}, reserve = T.reserve
let ok = true
console.log(`Budget check, tier ${tier}, area ${area} (frame budget ${T.frameMs} ms):`)
for (const m of Object.keys(metrics)) {
  const left = (allowance[m] ?? 0) - (used[m] ?? 0), c = cost[m].value, fromReserve = Math.max(0, c - left)
  const reserveAfter = reserve[m] - fromReserve, floor = reserve.floor?.[m] ?? 0
  const verdict = c <= left ? 'fits its area' : reserveAfter >= floor ? `uses ${fromReserve} of the reserve (ask before merging)` : 'OVER BUDGET'
  if (reserveAfter < floor) ok = false
  console.log(`  ${m.padEnd(10)} cost ${String(c).padStart(9)} (worst at ${cost[m].pose})  area left ${String(+left.toFixed(2)).padStart(9)}  reserve ${reserve[m]} -> ${+reserveAfter.toFixed(2)} (floor ${floor})  ${verdict}`)
}
process.exit(ok ? 0 : 1)
