// Labelled stick-figure contact sheet of the downloaded Mixamo clips (front and side, 8 moments each).
//   node tools/anim/mixamo_sheet.mjs <dumpDir from mixamo_dump.py> <outPrefix> [clipsPerSheet]
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const sharp = require('sharp'), THREE = await import('three')
const dir = process.argv[2], out = process.argv[3]
const LABELS = JSON.parse(readFileSync(new URL('./mixamo_clips.json', import.meta.url)))
const files = Object.keys(LABELS).filter(n => readdirSync(dir).includes(n + '.json'))
const data = files.map(f => JSON.parse(readFileSync(dir + '/' + f + '.json')))
function fk(c, f) {
  const P = {}, B = c.bones
  const pos = (n) => {
    if (P[n]) return P[n]
    const b = B[n]
    if (!b.parent || n === 'Hips') return (P[n] = new THREE.Vector3(...c.hips[f]))
    const p = B[b.parent], off = new THREE.Vector3(...b.head).sub(new THREE.Vector3(...p.head)).applyQuaternion(new THREE.Quaternion(...p.d[f]))
    return (P[n] = pos(b.parent).clone().add(off))
  }
  for (const n in B) pos(n)
  return P
}
const N = 8, W = 150, H = 170, LW = 300
const rows = []
for (const c of data) {
  let svg = ''
  const first = fk(c, 0), restHips = c.bones.Hips.head[1]
  const [from, what, to] = LABELS[c.name]
  const info = `${c.name}|${what}|downloaded as: ${from}|used as: ${to}|${c.frames} f / ${(c.frames/c.fps).toFixed(1)} s`
  info.split('|').forEach((t, i) => { svg += `<text x="8" y="${24 + i * 24}" font-size="${i === 0 ? 14 : i === 1 ? 13 : 11}" font-family="Arial" font-weight="${i < 2 ? 700 : 400}">${t}</text>` })
  for (let view = 0; view < 2; view++) for (let k = 0; k < N; k++) {
    const f = Math.round((c.frames - 1) * k / (N - 1)), P = view ? fk(c, f) : fk(c, f)
    const ox = LW + view * (N * W + 20) + k * W + W / 2, oy = H - 14, s = 80
    const hx = c.hips[f][0], hz = c.hips[f][2]
    const pt = (v) => view ? [ox + (v.z - hz) * s, oy - v.y * s] : [ox + (v.x - hx) * s, oy - v.y * s]
    svg += `<line x1="${ox - 60}" x2="${ox + 60}" y1="${oy}" y2="${oy}" stroke="#bbb"/>`
    for (const n in c.bones) {
      const p = c.bones[n].parent
      if (!p || /Hand\w+/.test(n)) continue
      const [x1, y1] = pt(P[p]), [x2, y2] = pt(P[n])
      const col = n.startsWith('Left') ? '#1565c0' : n.startsWith('Right') ? '#c62828' : '#222'
      svg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2.5"/>`
    }
    const [x, y] = pt(P.Head); svg += `<circle cx="${x}" cy="${y - 8}" r="8" fill="none" stroke="#222" stroke-width="2"/>`
    const [nx, ny] = pt(P.Head.clone().add(new THREE.Vector3(0,0,0.14).applyQuaternion(new THREE.Quaternion(...c.bones.Head.d[f])))); svg += `<line x1="${x}" y1="${y-8}" x2="${nx}" y2="${ny-8}" stroke="#222" stroke-width="2"/>`
    svg += `<text x="${ox - 20}" y="${H - 1}" font-size="10" font-family="Arial" fill="#666">${(f / c.fps).toFixed(1)}s</text>`
  }
  const width = LW + 2 * N * W + 20
  rows.push({ c, buf: await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H}"><rect width="100%" height="100%" fill="#fff"/><line x1="${LW + N*W + 10}" x2="${LW + N*W + 10}" y1="0" y2="${H}" stroke="#000"/>${svg}<line x1="0" x2="${width}" y1="${H-0.5}" y2="${H-0.5}" stroke="#ddd"/></svg>`)).png().toBuffer(), width })
}
const head = (w) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="30"><rect width="100%" height="100%" fill="#222"/><text x="270" y="21" fill="#fff" font-family="Arial" font-size="15">FRONT view (blue = the person's left, red = right)</text><text x="1490" y="21" fill="#fff" font-family="Arial" font-size="15">SIDE view (person faces right) - 8 moments from start to end, left to right</text></svg>`)).png().toBuffer()
const perSheet = Number(process.argv[4] ?? 99)
for (let i = 0, p = 1; i < rows.length; i += perSheet, p++) {
  const r = rows.slice(i, i + perSheet), w = r[0].width
  await sharp({ create: { width: w, height: 30 + r.length * H, channels: 3, background: '#fff' } })
    .composite([{ input: await head(w), left: 0, top: 0 }, ...r.map((x, j) => ({ input: x.buf, left: 0, top: 30 + j * H }))]).png({ palette: true }).toFile(`${out}${rows.length > perSheet ? '-' + p : ''}.png`)
}
