// node tools/venue-preview/camera.test.mjs — checks the camera collision maths on small hand-made cases.
import assert from 'node:assert/strict'
import { cameraFree } from './camera.js'

const nav = (boxes = [], circles = [], camera = []) => ({ boxes, circles, camera })
const head = { x: 0, y: 0, z: 1.4 }
const back = { x: 0, y: -3, z: 1.8 }
const near = (a, b) => Math.abs(a - b) < 1e-6

assert.equal(cameraFree(nav(), head, back), 1, 'open space: camera goes the full distance')
// tall board 1 m behind (y -1.07..-0.93): blocked at its face minus the camera radius
const board = { x0: -1, x1: 1, y0: -1.07, y1: -0.93, z0: 0, z1: 1.95 }
assert.ok(near(cameraFree(nav([board]), head, back, 0.18), (0.93 - 0.18) / 3), 'board blocks')
// low table between: the camera passes over it
const table = { x: 0, y: -1.5, r: 0.5, z0: 0, z1: 0.7 }
assert.equal(cameraFree(nav([], [table]), head, back), 1, 'camera passes over a low table')
// pillar in the way
const pillar = { x: 0, y: -2, r: 0.15, z0: 0, z1: 3.6 }
assert.ok(near(cameraFree(nav([], [pillar]), head, back, 0.18), (2 - 0.33) / 3), 'pillar blocks at its side')
// lintel above a doorway (camera-only blocker) is cleared by a camera below it, and blocks one above it
const lintel = { x0: -3.7, x1: 3.7, y0: -1.2, y1: -0.8, z0: 3.04, z1: 5.1 }
assert.equal(cameraFree(nav([], [], [lintel]), head, back), 1, 'camera under the lintel')
assert.ok(cameraFree(nav([], [], [lintel]), head, { x: 0, y: -3, z: 8 }) < 1, 'lintel blocks a steep high camera')
// hanging lantern (z 1.1..1.6): reached through its bottom cap from below
const lantern = { x: 0, y: -1.5, r: 0.14, z0: 1.1, z1: 1.6 }
assert.ok(cameraFree(nav([], [lantern]), { x: 0, y: -1.5, z: 0.5 }, { x: 0, y: -1.5, z: 2.5 }) < 0.5, 'cap hit')
// a segment starting inside an obstacle is ignored (the head is never inside one)
assert.equal(cameraFree(nav([board]), { x: 0, y: -1, z: 1 }, back), 1, 'start inside ignored')
console.log('camera.test: all 8 checks pass')
