// Shared-walker check round the square's two trees, in the live town (?town=new&layout=suggested): the town's own
// collision world (physics/collision.ts), its nav grid planner (nav/walkHelp.ts) and its stuck recovery (player/movement.ts).
//   node tools/xmasTree/townWalker.mjs [--base http://localhost:5206]
// Checks: (1) a walkable band at least 1.8 m wide all the way round each tree; (2) the planner finds routes from the
// artisan street's mouth round the fir, to the wishing tree's arrival spot and its board, and on to the main stage;
// (3) a visitor dropped onto any tree collider is stepped out within the unstick reach.
import { chromium } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const BASE = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:5206'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
await page.goto(`${BASE}/?town=new&layout=suggested&light=twilight&cam=0,30,40,0,0,0`, { timeout: 240_000 })
await page.waitForFunction(() => window.__town?.store?.getState().revealed && window.__town.collision, null, { timeout: 240_000 })
await page.waitForFunction(() => window.__squareTrees?.state.wishing, null, { timeout: 240_000 })

const result = await page.evaluate(async () => {
  const anchors = window.__squareTrees.state.wishing.anchors() // before any import below re-registers the page hook
  const col = await import('/src/physics/collision.ts')
  col.setCollisionWorld(window.__town.collision) // the live town's world, whichever module copy this is
  const ng = await import('/src/nav/navGrid.ts')
  const astar = await import('/src/nav/astar.ts')
  // the town's planner on the square (the same grid code and walker test click-to-walk uses), baked here for this area
  const grid = ng.createNavGrid({ minX: -16, maxX: 26, minZ: -16, maxZ: 22 }, 0.2)
  while (!ng.bakeSome(grid, col.blocked, 1e9)) { /* bake it all */ }
  const mv = await import('/src/player/movement.ts')
  const trees = await import('/src/world/landmarks/squareTrees.tsx')
  const fir = [0, -1.5], wish = [12.75, 5.5]
  // (1) the widest free band crossing each spoke round the tree, from just outside its colliders outwards
  const band = (c, r0, r1) => Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2
    let best = 0, run = 0
    for (let r = r0; r <= r1; r += 0.1) {
      const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r
      // free for a 1.8 m path means free for the 0.3 m walker 0.6 m to either side across the spoke too
      const free = !col.blocked(x, z) && !col.blocked(x - Math.sin(a) * 0.6, z + Math.cos(a) * 0.6) && !col.blocked(x + Math.sin(a) * 0.6, z - Math.cos(a) * 0.6)
      run = free ? run + 0.1 : 0; best = Math.max(best, run)
    }
    return { deg: i * 10, widest: +best.toFixed(1) }
  })
  // (2) routes with the town's planner (the same grid click-to-walk uses)
  const arrival = anchors.find((a) => a.id === 'wishing_tree.arrival').position, board = anchors.find((a) => a.id === 'wishes_board').position
  const legs = [['street mouth', [-0.3, 13], 'fir south', [0, 7]], ['fir south', [0, 7], 'fir west', [-7.8, -1.5]], ['fir west', [-7.8, -1.5], 'fir north', [0, -9.6]],
    ['fir north', [0, -9.6], 'fir east', [7.8, -1.5]], ['fir east', [7.8, -1.5], 'wishing tree arrival', [arrival[0], arrival[2]]],
    ['wishing tree arrival', [arrival[0], arrival[2]], 'wishes board', [board[0] + 0.9, board[2] + 0.9]], ['wishes board', [board[0] + 0.9, board[2] + 0.9], 'stage front', [6.2, -1.6]]]
  const routes = legs.map(([a, from, b, to]) => { const p = astar.findPath(grid, from, to); return { leg: `${a} -> ${b}`, from, to, fromFree: !col.blocked(...from), toFree: !col.blocked(...to), found: !!p, steps: p ? p.length : 0 } })
  // (3) stuck recovery from every tree collider
  const circles = trees.squareTreeCircles(fir, { x: wish[0], z: wish[1] }, fir)
  const stuck = circles.map((c) => { const p = mv.unstick(c.x + c.r * 0.5, c.z, col.blocked, Math.max(1.5, c.r + 0.8)); return { at: [c.x, c.z], r: c.r, out: !!p && !col.blocked(p.x, p.z), dist: p ? +Math.hypot(p.x - c.x - c.r * 0.5, p.z - c.z).toFixed(2) : null } })
  return { fir: band(fir, 3.2, 11.5), wish: band(wish, 0.5, 8), routes, stuck }
})
const minFir = Math.min(...result.fir.map((s) => s.widest)), minWish = Math.min(...result.wish.map((s) => s.widest))
const summary = { minBandFir: minFir, minBandWish: minWish, bandOk: minFir >= 1.8 && minWish >= 1.8, routesOk: result.routes.every((r) => r.found), stuckOk: result.stuck.every((s) => s.out) }
mkdirSync(resolve(ROOT, 'docs', 'renders', 'xmas-tree', 'town'), { recursive: true })
writeFileSync(resolve(ROOT, 'docs', 'renders', 'xmas-tree', 'town', 'walker.json'), JSON.stringify({ summary, ...result }, null, 1))
console.log(JSON.stringify(summary), '\n', JSON.stringify(result.routes), '\n', JSON.stringify(result.stuck))
await browser.close()
