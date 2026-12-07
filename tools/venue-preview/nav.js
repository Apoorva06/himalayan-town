// Pure walking logic shared by the preview page and the walk check. Ground plane is (x, y); z is height.
export const MAX_STEP = 0.03 // metres of height change allowed per small move, so platforms need their ramp

export function floorHeight(nav, x, y) {
  let z = 0
  for (const s of nav.surfaces) {
    if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue
    const t = (x - s.x0) / (s.x1 - s.x0)
    z = Math.max(z, s.z0 + (s.z1 - s.z0) * t)
  }
  return z
}

export function blocked(nav, x, y, radius, includeSoft = false) {
  const b = nav.bounds
  if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return true
  for (const r of nav.boxes) {
    const dx = x - Math.max(r.x0, Math.min(x, r.x1))
    const dy = y - Math.max(r.y0, Math.min(y, r.y1))
    if (dx * dx + dy * dy < radius * radius) return true
  }
  const rounds = includeSoft ? nav.circles.concat(nav.soft) : nav.circles
  return rounds.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < (c.r + radius) ** 2)
}

export function canMove(nav, from, to, radius, includeSoft = false) {
  if (blocked(nav, to.x, to.y, radius, includeSoft)) return false
  return Math.abs(floorHeight(nav, to.x, to.y) - floorHeight(nav, from.x, from.y)) <= MAX_STEP
}

// Move with wall sliding: try the full step, then each axis on its own.
export function step(nav, pos, dx, dy, radius) {
  for (const [mx, my] of [[dx, dy], [dx, 0], [0, dy]]) {
    const next = { x: pos.x + mx, y: pos.y + my }
    if ((mx || my) && canMove(nav, pos, next, radius)) return next
  }
  return pos
}

// Breadth-first search over a grid. Returns the set of target names reachable from the spawn point.
export function reachable(nav, radius, includeSoft, cell = 0.05) {
  const { x0, y0, x1, y1 } = nav.bounds
  const w = Math.round((x1 - x0) / cell) + 1
  const h = Math.round((y1 - y0) / cell) + 1
  const at = (i, j) => ({ x: x0 + i * cell, y: y0 + j * cell })
  const seen = new Uint8Array(w * h)
  const start = [Math.round((nav.spawn.x - x0) / cell), Math.round((nav.spawn.y - y0) / cell)]
  const queue = [start]
  seen[start[1] * w + start[0]] = 1
  for (let head = 0; head < queue.length; head++) {
    const [i, j] = queue[head]
    const from = at(i, j)
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di
      const nj = j + dj
      if (ni < 0 || nj < 0 || ni >= w || nj >= h || seen[nj * w + ni]) continue
      if (!canMove(nav, from, at(ni, nj), radius, includeSoft)) continue
      seen[nj * w + ni] = 1
      queue.push([ni, nj])
    }
  }
  const result = {}
  for (const [name, [x, y]] of Object.entries(nav.targets)) {
    result[name] = Boolean(seen[Math.round((y - y0) / cell) * w + Math.round((x - x0) / cell)])
  }
  return result
}
