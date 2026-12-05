// How much of the screen the visitor's own avatar covers in the close view, over every free spot in The Mountain Table.
import { it, expect } from 'vitest'
import { stepCamera, EYE } from '../../src/player/cameraRig'
import { blocked } from '../../src/physics/collision'
import { roomAt } from '../../src/world/cameraSpaces'
import { MT, toWorld } from '../../src/world/config/mountainTable'
import { AVATAR_HEIGHT } from '../../src/player/avatarSize'
// screen share of the avatar's box (0.5 m wide, 0.3 deep, AVATAR_HEIGHT tall) from the camera, fov 50 vertical, 16:9
function share(cam: any, look: any, p: { x: number; z: number }) {
  const f = norm(sub(look, cam)), r = norm(cross(f, { x: 0, y: 1, z: 0 })), u = cross(r, f)
  const t = Math.tan((25 * Math.PI) / 180), a = 16 / 9
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1
  for (const dx of [-0.25, 0.25]) for (const dz of [-0.15, 0.15]) for (const y of [0, AVATAR_HEIGHT]) {
    const v = sub({ x: p.x + dx, y, z: p.z + dz }, cam), d = Math.max(0.05, dot(v, f))
    const sx = dot(v, r) / d / (t * a), sy = dot(v, u) / d / t
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
  }
  const w = (Math.min(1, x1) - Math.max(-1, x0)) / 2, h = (Math.min(1, y1) - Math.max(-1, y0)) / 2
  return { area: Math.max(0, w) * Math.max(0, h), h: Math.max(0, h), cx: (x0 + x1) / 2 }
}
const sub = (a: any, b: any) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a: any, b: any) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: any, b: any) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
const norm = (a: any) => { const l = Math.hypot(a.x, a.y, a.z); return { x: a.x / l, y: a.y / l, z: a.z / l } }
it('keeps the avatar to a modest, off-centre part of the screen in the close view indoors (16:9, 50° fov)', () => {
  const out: any[] = []
  for (let X = 0.3; X < MT.interior.w; X += 0.4) for (let Z = 0.3; Z < MT.interior.d; Z += 0.4) {
    const p = toWorld(X, Z); if (blocked(p.x, p.z) || !roomAt(p.x, p.z)) continue
    for (let h = 0; h < 8; h++) { const pose = { ...p, heading: h * Math.PI / 4 }
      const { frame } = stepCamera({ pos: { x: p.x, y: EYE, z: p.z }, swing: 0, room: null, mode: 'close' }, pose, 'close', 1 / 30)
      if (frame.hideAvatar) { out.push({ area: 0, h: 0, cx: 0, hidden: 1 }); continue }
      out.push(share(frame.pos, frame.look, p)) }
  }
  const s = (k: string) => out.map((o) => o[k]).sort((a, b) => a - b), q = (k: string, f: number) => s(k)[Math.floor(f * (out.length - 1))]
  process.stdout.write(`SHARE n=${out.length} hidden=${out.filter((o) => o.hidden).length} area median=${q('area', 0.5).toFixed(3)} p90=${q('area', 0.9).toFixed(3)} height median=${q('h', 0.5).toFixed(2)} p90=${q('h', 0.9).toFixed(2)} centre median=${q('cx', 0.5).toFixed(2)}\n`)
  // measured 3 Dec 2026 (PLAYER_R 0.3, 992 spots): area 8.6% median, 14.5% at p90 (was 11.5% median before the shoulder
  // offset); the avatar is hidden in 3% of views (camera squeezed within 1.2 m by a wall); centre 0.17 left of the middle
  expect(q('area', 0.5)).toBeLessThan(0.1)
  expect(q('area', 0.9)).toBeLessThan(0.15)
  expect(q('cx', 0.5)).toBeLessThan(-0.1)
}, 30000)
