# House of Fortune: integration API for V04

One component, data in one JSON file, pure helpers for collision, camera and anchors. Nothing global is changed.

## Component

```tsx
import { HouseOfFortune } from './world/buildings/houseOfFortune/HouseOfFortune';

<HouseOfFortune
  position={[x, pad, z]}      // world position of the footprint centre (default: site.centre + site.pad from the JSON)
  rotationY={rotY}            // three.js rotation.y in radians (default: site.rotationYDeg, front faces the naula, E)
  cutaway="auto"              // 'auto' hides roof/ceilings only when the active camera is above them; 'on' always; 'off' never
  ownSnow={true}              // the venue's roof/sill/eave snow; false when the town-wide snow system takes over
  lights={true}               // the 2 real point lights; false = intensity 0 (they stay mounted: the light count never changes)
  animate={true}              // Mithu's idle head tilt and blink
  cullDistance={30}           // interior hidden beyond this (camera outside)
  farDistance={28}            // far version beyond this, 8% hysteresis (switches back below 25.8 m)
/>
```

The component reads the active camera itself (per frame, in its own local frame): roof/ceiling cutaway, interior culling,
close/far switch and which room the moving light serves. It brings no sky, terrain, fog or weather.

## Data and frames

- `src/world/config/houseOfFortune.json`: footprint 7.0 × 7.5 m, site (centre (-11.77, 24.95), rotationYDeg 87.88, pad
  1.02), heights, zones, doors, windows, items (furniture boxes), anchors, lights, camera, clearance rules.
- Local frame: metres from the footprint centre; +z = front (street), +x = right when facing the front, y up from the pad.
- `toWorld(x, z, at?)` / `toLocal(wx, wz, at?)` with `at = { x, z, rotY }` (default: the JSON site).

## Collision

- `colliders(): LBox[]`: local boxes `[minX, maxX, minZ, maxZ]` for walls (with the door gaps), pillars and all furniture.
- `blockedLocal(x, z, r = 0.45)`: walker of radius r at a local point.
- `blockedWorld(wx, wz, at, r?)`: the same for any placement (exact for any rotation: the point is turned into the local frame).
  Use this from the town's `blocked()` for points near the venue, with `at` = the V04 placement.
- `wallBoxes()`: walls only.

## Camera helpers (for the shared camera; not wired into the town camera)

- `cameraPose(px, pz, heading)`: venue camera for a walker at local (px, pz): indoor distance 2.6 m / height 2.3 m under the
  2.75 m ceiling, doorway band (on the door axis, below the lintel within 1.6 m of the wall), room clamp, smooth blend to
  the outdoor 7 m / 4 m over 1.5 m past the roof edge. Returns `{ pos, look, hideRoof }` (local frame).
- `collideCamera(look, want)`: spring-arm stop before any wall, lintel, infill, attic, pillar or open door leaf.
- `inWall(x, y, z)`, `cutawayFor(x, y, z, prev?)` (with hysteresis), `roomAt(x, z)`, `underRoof(x, z, margin)`.

## Anchors (`HOF.anchors`, local frame; turn with `toWorld`)

| id | contents |
|---|---|
| `mithu_station` | table point, `faceDeg`; `.visitor` (standing spot, faces the table); `.mithu` (the bird on its perch) |
| `free_tarot_station` | table point; `.visitor` |
| `tarot_room` | table; `.reader_seat`, `.visitor_seat` (face each other); `.door` = `tarot_door` |
| `astrology_room` | desk; `.astrologer_seat`, `.visitor_seat`; `.door` = `astrology_door` |
| `booking_point` | lectern (visitor stands here); `.board` ("Now serving") |
| `waiting_seats` | 4 seats on the two benches |
| `queue_start` | door + 0.5 m; the layout's `fortune_queue` starts here |
| `sounds` | `parrot_chirp`, `brass_bell`, `card_shuffle_public`, `card_shuffle_room` (private), `page_turn` (private), `wind` |

Zones: `veranda` (public), `tarot_room`, `astrology_room` (private) as local boxes. Seats: `faceDeg` 0 = facing +z.

## Light sources

- **Real lights (2, constant):** `veranda-light` (point, #ffd7ae, 2.7, 7.5 m) and `room-light` (point, #ffdcb8, 2.3, 5 m,
  moves with a cross-fade into the room the camera is in). Both are direct children of the venue root, never culled.
  Count them in the town's light cap (about 8-10 in total).
- **Fake lights (no cost on the light cap):** emissive lantern glass and flames, additive glow sprites (`built.flames`),
  floor/table light pools (`built.pools`), baked warm vertex light (lanterns + Mithu's station), lattice windows as room
  light (`window-glow` mesh).

## Far version

- Beyond `farDistance` (28 m, back below 25.8 m) the `close` group is hidden and the `far` group shown: shell blocks, roof
  with snow, gables, ridge, signboard frame, main and blade signs, glowing windows, lantern glow sprites. About 1.6k
  triangles and about 28 draw calls (with the preview's ground). The interior is hidden whenever far is shown.
- Budgets (TECHNICAL_SPEC §9.2, provisional): close ≤ 75k triangles (measured 70.7k), far ≤ 15k.

## Assets it loads (shared paths, not copied)

`textures/fortune/tarot-rws-atlas.ktx2`, `textures/fortune/signs-atlas.ktx2`, `textures/books/spines-atlas.ktx2`, and the
library's texture sets through `createTownMaterial`. KTX2 transcoder path is the dev path (`/node_modules/...`); production
needs the shared transcoder location.
