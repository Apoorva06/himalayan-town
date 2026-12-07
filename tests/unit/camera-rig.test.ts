import { describe, it, expect } from 'vitest'
import { stepCamera, cameraTarget, roofHidden, EYE, type CameraMode, type CameraState, type Pose } from '../../src/player/cameraRig'
import { cameraFree, roomAt, ROOMS } from '../../src/world/cameraSpaces'
import { blocked } from '../../src/physics/collision'
import { MT, MT_OUTER, toWorld } from '../../src/world/config/mountainTable'
import { AVATAR_HEIGHT } from '../../src/player/avatarSize'

const start = (p: Pose, mode: CameraMode): CameraState => ({ pos: { x: p.x, y: EYE, z: p.z }, swing: 0, room: null, mode })
/** Runs a walk frame by frame (30 fps) and returns every camera frame that is inside something. */
function walk(path: Pose[], mode: CameraMode) {
  let s = start(path[0], mode)
  const bad: string[] = []
  for (const p of path) {
    const r = stepCamera(s, p, mode, 1 / 30)
    s = r.state
    const room = roomAt(p.x, p.z)
    // at the eyes is allowed (tight gaps; the avatar is hidden then): the player's own place is never inside a wall
    const atEyes = Math.hypot(r.frame.pos.x - p.x, r.frame.pos.z - p.z) < 0.15 && Math.abs(r.frame.pos.y - EYE) < 0.01
    if (atEyes && !r.frame.hideAvatar) bad.push(`avatar not hidden with the camera at the eyes at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`)
    if (!atEyes && !cameraFree(r.frame.pos.x, r.frame.pos.y, r.frame.pos.z, room, r.frame.hideRoof)) {
      bad.push(`${mode} at player (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) camera (${r.frame.pos.x.toFixed(2)}, ${r.frame.pos.y.toFixed(2)}, ${r.frame.pos.z.toFixed(2)})`)
    }
  }
  return bad
}
/** A straight walk at 4.5 m/s, as the app moves the player, stopping where the collision stops it. */
function line(from: { x: number; z: number }, heading: number, seconds: number): Pose[] {
  const out: Pose[] = []
  let x = from.x, z = from.z
  for (let i = 0; i < seconds * 30; i++) {
    const nx = x + Math.sin(heading) * 4.5 / 30, nz = z + Math.cos(heading) * 4.5 / 30
    if (!blocked(nx, nz)) { x = nx; z = nz }
    out.push({ x, z, heading })
  }
  return out
}

describe('town camera: views', () => {
  it('hides the roof only in the overhead view, and only indoors', () => {
    expect(roofHidden('close', ROOMS[0])).toBe(false)
    expect(roofHidden('first', ROOMS[0])).toBe(false)
    expect(roofHidden('overhead', ROOMS[0])).toBe(true)
    expect(roofHidden('overhead', null)).toBe(false)
  })
  it('puts the first-person eye at an adult eye height', () => {
    const p = toWorld(4, 3)
    const t = cameraTarget({ ...p, heading: 0 }, 'first', ROOMS[0], 0)
    expect(t.pos.y).toBeCloseTo(AVATAR_HEIGHT * 0.93, 2)
    expect(t.pos.y).toBeGreaterThan(1.55)
    expect(t.pos.y).toBeLessThan(1.7)
  })
})

describe('town camera: The Mountain Table', () => {
  it('inside, in the close and first-person views, stays in the room under the real ceiling wherever you stand and look', () => {
    const bad: string[] = []
    for (let X = 0.3; X < MT.interior.w; X += 0.4) for (let Z = 0.3; Z < MT.interior.d; Z += 0.4) {
      const p = toWorld(X, Z)
      if (blocked(p.x, p.z) || !roomAt(p.x, p.z)) continue
      for (let h = 0; h < 8; h++) for (const mode of ['close', 'first'] as const) {
        const pose = { ...p, heading: (h * Math.PI) / 4 }
        const { frame } = stepCamera(start(pose, mode), pose, mode, 1 / 30)
        const atEyes = Math.hypot(frame.pos.x - p.x, frame.pos.z - p.z) < 0.15
        if (!atEyes && !cameraFree(frame.pos.x, frame.pos.y, frame.pos.z, ROOMS[0])) bad.push(`${mode} (${X.toFixed(1)}, ${Z.toFixed(1)}) h${h}`)
        if (frame.hideRoof) bad.push(`roof hidden in ${mode}`)
      }
    }
    expect(bad).toEqual([])
  }, 30000)
  it('walking in and out of the door and round the outside, never shows the inside of a wall, roof or ceiling', () => {
    const door = toWorld(0, (MT.entrance.z[0] + MT.entrance.z[1]) / 2)
    const inside = toWorld(3, 3.1), outside = { x: MT_OUTER.minX - 4, z: door.z }
    for (const mode of ['close', 'overhead', 'first'] as const) {
      const route = [
        ...line(outside, Math.PI / 2, 3),             // walk in, facing east
        ...line(inside, -Math.PI / 2, 3),             // walk out, facing west
        ...line({ x: MT_OUTER.minX - 1.6, z: door.z }, Math.PI, 3), // then north along the front
        ...line({ x: MT_OUTER.minX - 1.2, z: MT_OUTER.minZ - 1.2 }, Math.PI / 2, 3), // east along the north wall
        ...line({ x: MT_OUTER.maxX + 1.2, z: MT_OUTER.minZ - 1.2 }, 0, 2.5), // south along the east wall
        ...line({ x: MT_OUTER.maxX + 1.2, z: MT_OUTER.maxZ + 1.2 }, -Math.PI / 2, 3), // west along the south wall
      ]
      expect(walk(route, mode)).toEqual([])
    }
  }, 30000) // about 3,000 simulated frames: allow for a loaded machine
  it('turning on the spot right against each outside wall, never ends up inside the building', () => {
    const spots = [{ x: MT_OUTER.minX - 1.6, z: MT_OUTER.minZ + 1 }, { x: MT_OUTER.maxX + 0.5, z: MT.centre.z }, { x: MT.centre.x, z: MT_OUTER.minZ - 0.5 }, { x: MT.centre.x, z: MT_OUTER.maxZ + 0.5 }]
    for (const s of spots) for (const mode of ['close', 'overhead'] as const) {
      const route = Array.from({ length: 120 }, (_, i) => ({ ...s, heading: (i / 120) * Math.PI * 2 }))
      expect(walk(route, mode)).toEqual([])
    }
  }, 30000)
})
