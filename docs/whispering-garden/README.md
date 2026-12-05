# The Whispering Garden · फुसफुसाता बाग़

A small storytelling garden behind the square (drawing_plan.json `whisperingGarden`): an irregular semicircle of four
hand-built deodar benches and five flat boulders around a carved storyteller's chair at the open side, listeners looking
past it towards the valley. Quiet zone (`musicAllowance: 0`). Status: **READY_FOR_REVIEW** (5 Dec 2026), not placed in the town.

Preview (dev only): `http://localhost:5208/?venue=garden` (`&time=dusk|twilight|night|evening`, `&q=low`, `&eye=1`,
`&shot=overview|entrance|seated|chair|far|top`). Approve / Replace / Reject per element is saved to
`src/world/config/whisperingGardenReview.json` (dev endpoint `/__garden/review`; localStorage as a fallback).

## Files

| File | What |
|---|---|
| `src/world/config/whisperingGarden.json` | data: seats, chair, lanterns, plants, edge, footprints, tea stone, basket, sign, snowfall, LOD |
| `src/world/config/whisperingGarden.ts` | pure: parsing, slot filling, frames, colliders, anchors, quiet zone, light source, irregularity |
| `src/world/places/whisperingGarden/WhisperingGarden.tsx` | the component |
| `src/world/places/whisperingGarden/build.ts` | geometry in code (benches, chair, boulders, edge, lanterns, cloth) |
| `src/world/places/whisperingGarden/textures.ts` | glow, pools, boot print, ground tone, sign lettering (drawn in code) |
| `src/dev/GardenPreview.tsx` | the dev page (lazy, absent from the production build) |
| `tools/garden/` | `fetch_refs.py` (references), `bake_sign.mjs` (sign → KTX2), `shots.mjs` (renders, perf) |

## API for V04

Local frame: origin at the layout centre (−1.65, −34.5), +z towards the valley/square. `rotationY` as three.js `rotation.y`.

```tsx
import { WhisperingGarden } from './world/places/whisperingGarden/WhisperingGarden';
import { layoutSlotsToLocal, blockedWorld, gardenAnchors, gardenLightSource, gardenPlants, inQuietZone } from './world/config/whisperingGarden';

const at = { x: -1.65, z: -34.5, rotY: 0 };
<WhisperingGarden position={[at.x, 0, at.z]} rotationY={at.rotY}
  slots={layoutSlotsToLocal(plan.whisperingGarden.slots, plan.whisperingGarden.centre)}   // optional
  glow={1}                // lantern glow: ~0.45 golden dusk, 0.85 twilight, 1 lantern-evening, 1.25 night
  vegetation="own"        // or "none" and feed gardenPlants() (local) into the town's own VegetationField
  snowfall quality="high" hidden={[]} signVariant="phusphusata" />
```

- **Props:** `position`, `rotationY`, `slots?` (local; n-th bench slot keeps the n-th bench's style), `glow`, `vegetation`,
  `snowfall`, `quality` (`low`: half the snowflakes, blob shadows for plants), `hidden` (element ids), `signVariant`, `onReady`.
- **Colliders:** `colliders()` (local boxes with rotation and circles: chair, benches, stones, lantern posts/cairn, tea stone,
  sign posts, 14 edge segments, trunks, shrubs) and `blockedWorld(wx, wz, at, r)`; exact for any `rotY` (tested against
  three.js `rotation.y`).
- **Anchors** (`gardenAnchors(at)`): `storyteller_seat`, `listener_seats[]` (15: benches 2–3 sit spots each, stones 1;
  `{ id, x, y = seat height, z, facing }`), `seats` (all), `sound_quiet_zone` (ellipse `x, z, rx 9.4, rz 6.0, rotY`,
  `zoneTags ['quiet']`, `musicAllowance 0`, `soundAllowance 0`). `inQuietZone(wx, wz, at)` tests a point.
- **Light:** no real lights. `gardenLightSource(at)` = one data source for the 5-light pool (the storyteller's lantern,
  `#ffb066`, intensity 1.1, distance 6, decay 2, y 0.35).
- **Lantern tint on plants (optional):** the vegetation shader's `setLanterns()` takes up to 4 fake lanterns; the preview
  feeds the garden's (see `GardenPreview.tsx`, `lanternPose`). It is a global uniform, so the town should own that call.

## Decisions and notes for the user

- **Hindi name.** "फुसफुसाता बाग़" is correct (masculine बाग़, nukta shaped correctly with Tiro Devanagari Hindi), but it reads
  like a translation. Proposed alternative: **"किस्सों का बाग़"** (garden of tales), more natural and closer to the purpose.
  Both are baked; switch in the review panel (Sign) or `sign.variant`.
- **Seats vs the drawn slots.** The drawn slots repeat neighbouring angle steps (−14.9/−15.1°), turns (−15/−15°) and
  spacings (1.53/1.55/1.53 m), and stone 2 stood in front of the slate bench. Six seats are nudged ≤ 0.3 m / 4°
  (`seatsNote`); suggested for the layout.
- **Quiet ellipse.** The layout's ellipse (centre at the layout centre, 9.4 × 6.0 m) leaves the back benches (z −6.4) and
  the stone edge just outside. Suggested: centre (0, −2.6) local, radii 10 × 7.5 (`zone.suggested*`).
- **Upper path.** The drawn upper path crosses the garden's open side (local z 0.8–4.3); the sign, entrance lantern and
  trodden entrance stop at its edge.
- **Vegetation** comes from the shared library (`worktree-trees`, merged): deodar, Himalayan blue pine, sweet box, bare
  shrub, ferns, dry grass, moss, fallen pine cones (also heaped in the wicker basket). Those items are still
  `READY_FOR_REVIEW` in the library.
