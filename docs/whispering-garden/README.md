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
  `{ id, x, y = seat height, z, facing }`), `seats` (all), `sound_quiet_zone` (ellipse `x, z, rx 10, rz 7.5, rotY`, centre (0, −2.6) local,
  `zoneTags ['quiet']`, `musicAllowance 0`, `soundAllowance 0`). `inQuietZone(wx, wz, at)` tests a point.
- **Light:** no real lights. `gardenLightSource(at)` = one data source for the 5-light pool (the storyteller's lantern,
  `#ffb066`, intensity 1.1, distance 6, decay 2, y 0.35).
- **Lantern tint on plants (optional):** the vegetation shader's `setLanterns()` takes up to 4 fake lanterns; the preview
  feeds the garden's (see `GardenPreview.tsx`, `lanternPose`). It is a global uniform, so the town should own that call.

## Decisions and notes for the user

- **Hindi name.** Default **"किस्सों का बाग़"** (garden of tales, user decision 5 Dec); "फुसफुसाता बाग़" stays switchable
  (review panel, `sign.variant`).
- **Seats vs the drawn slots.** The drawn slots repeat neighbouring angle steps (−14.9/−15.1°), turns (−15/−15°) and
  spacings (1.53/1.55/1.53 m), and stone 2 stood in front of the slate bench. Six seats are nudged ≤ 0.3 m / 4°
  (`seatsNote`); suggested for the layout.
- **Quiet ellipse (adopted 5 Dec).** Centre (0, −2.6) local, radii 10 × 7.5, so every seat and the edge are inside.
  **V04:** update drawing_plan.json `whisperingGarden` (it still has the layout centre and 9.4 × 6.0).
- **Upper path.** The drawn upper path crosses the garden's open side (local z 0.8–4.3); the sign, entrance lantern and
  trodden entrance stop at its edge.
- **Vegetation** comes from the shared library (`worktree-trees`, merged): deodar, Himalayan blue pine, sweet box, bare
  shrub, ferns, dry grass, moss, fallen pine cones (also heaped in the wicker basket). Those items are still
  `READY_FOR_REVIEW` in the library.

## Visual refinement (5 Dec 2026, user review)

- **Furniture:** chamfered, hand-planed timber (grain along each piece), splayed legs and stretchers; wool cushions
  (Gaddi check, Himalayan twill), a Kullu-border throw folded over the carved bench's arm, the draped blanket.
- **Pergola:** four posts with knee braces, two top plates, five rafters, boarded slate roof with a snow cushion, a carved
  fascia with drops, and two small lanterns hanging on fine chains.
- **Storytelling corner:** a 10 cm platform of irregular flags with a dhurrie rug, the chair (now with a cushion; seat
  anchor y 0.62), its lantern, the basket heaped with cones, two terracotta pots of sweet box, two young blue pines framing it.
- **Light:** each lantern's warm light is baked into the furniture, stones, snow and cones (vertex/instance `bake`,
  scaled by `glow`), plus warm pools under every lantern and one broad faint pool over the circle. Still no real lights.
- **Ground:** snow drifts against both sides of the edge, behind benches and legs and behind the stone seats; thinner snow
  with needle litter and earth under the trees; scanned exposed stones; footprints.
- **Pine cones (own work):** blue-pine shape (20 cm, curved, 66 open scales, ~740 triangles, warm brown with lighter scale
  tips, snow-dusted when lying outside), instanced: clusters under the 5 blue pines, by the bench legs, on the edge, two
  on the log bench, a heap in the basket. Not yet hanging in the pines (needs branch positions from the library).
- **Assets (CC0, Poly Haven, through `prepareLibraryProp`, in the manifest):** `rock-scan-07`, `rock-scan-09` (seat
  stones, tea stone, cairn, exposed stones), `pot-terracotta`. Fetch: `python tools/garden/fetch_models.py`, then
  `node tools/models/process.mjs rock-scan-07 rock-scan-09 pot-terracotta`.
- **For the vegetation library (not fixable in the garden):** blue-pine and deodar needle cards still read flat and
  feathery up close; alpha-to-coverage is switched on in the high tier here (softer edges). Snow on the tiers is raised to
  0.7 in the preview only (library default 0.55).

## Round 3 (6 Dec 2026): botanical identity, ground, details, the proposed angithi

- **Vegetation (user decision 6 Dec):** padam (`cherry_mature`) is the heart beside the storyteller's chair, with fallen
  petals; one bare young chinar shelters the back benches; buransh (foliage only, glossy dark green, drooping winter
  leaves) for winter green; cotoneaster berries and wild rose hips by the benches and the wall; dry golden grass,
  frosted ferns, moss and fallen leaves; four blue pines frame the edges and the valley view (none inside the circle).
  **No harsingar, no sweet box, no deodar** (that is the Misty Grove). Library items are instanced and LODed by the
  library field. **Buransh is not in the vegetation library yet:** a garden-built stand-in (`buranshGeometry`, one
  instanced draw call for leaves, one for stems, ~3k triangles) until the library adds `buransh_*`.
- **Ground:** the garden no longer makes its own snow ground. `ground.drifts / trodden / footprints` are off; the town's
  snow and footpath material system (worktree-terrain) will provide them. The garden only places data: fallen leaves,
  petals, moss, exposed stones (`stonesExposed`), contact shadows.
- **Pine cones (hero):** three levels: hero (~2.6k triangles, 91 curled open scales, dark base to warm brown to light
  tips, a slight resin sheen) for the basket heap, the log bench and the poetry stool; mid (~1.3k) on the ground; low
  (~0.4k) beyond 9 m. Dusted with snow on the upper scale tips when lying outside; some half-sunk under the pines.
- **Details:** carved Himachali apron boards (scallops, drops, pierced rosettes) under the plank and carved benches; a
  small stack of split firewood; wind chimes (brass tubes, carved disc, sail) hanging in the padam with a slow sway; a
  small leather book of poems and two cones on a turned stool (`stool-turned`, library) beside the chair.
- **Animation:** the library's shared wind sway (`vegUniforms.uWind`, `uTime`; the preview drives it, the town should own
  it), now and then a little snow sliding off the bare branches (60 points, one draw call), the chimes' sway, the
  angithi's ember flicker and smoke.
- **The angithi (PROPOSED, `garden.angithi`):** a low hand-forged iron brazier with a glowing ember bed, glowing and
  ash-grey charcoal, a soft glow, a warm pool on the snow, thin smoke; a deodar stump with a folded Gaddi blanket and a
  low stool with a twill blanket around it (plus stone seat 0). Its warmth is baked into nearby wood, blankets, stones and
  snow. Prop `angithi` (default **off**; the preview has it **on**, `&angithi=0` or the panel button to compare). When
  on: `colliders(g, cfg, { angithi: true })` / `COLLIDERS_ANGITHI`, `gardenAnchors(at, g, cfg, { angithi: true })` adds
  `angithi_seats[]` and `fire_point`, and `gardenLightSource(..., { angithi: true })` makes the fire the garden's one
  light source (data, `#ff8a3d`, 1.3, 5 m). No real light. Faces are lit by the town's light pool from that source.

## Pass 2 (7 Dec 2026): woodland, forest floor, harsingar, navigation, lighting

**Merged / ported:** `worktree-stabilise` (6d3d2e2: shared movement, collision grid, ground hook, stuck recovery) is merged.
The landscape session's natural snow and footpath material is ported as its shared files from `3fd93af`, unchanged:
`src/world/terrain/naturalGround.ts`, `src/world/config/groundPresets.json`, `tools/terrain/ground_masks.py`,
`build_terrain.py` and `png.py`. The full terrain merge conflicted in shared town files (Player, NewTown, the
vegetation loader), so it was not forced here.

- **Woodland:** irregular deodar clusters (young, mature, giant; varied scale and turn, no repeated pair) round the west,
  back, east and the two front corners; the bare chinar sheltering the seats and a bare poplar; a few varied blue
  pines at the edges; buransh, cotoneaster, wild rose and a bare shrub between the trunks; the padam beside the chair.
  All trees stand outside the perimeter walk. The layout's four tree and four shrub slots stood on that walk, so the
  garden's own clusters replace them.
- **Harsingar (intentional, flowering in December):** one tree sheltered behind the pergola, with about 170 fallen
  flowers in four instanced variants (open, overturned, wilted, folded) under it, some half-buried. Each flower is
  2 cm across, with white petals, an orange tube and a warm throat.
- **Forest floor (own work, instanced):** deodar barrel cones (few, sunk), many cone rosettes and loose scales, needle
  tufts and twigs, in clumps of different sizes under each deodar (densest near the trunk), never on the walking route.
  The blue-pine hero cones stay under the blue pines.
- **Ground:** `GardenGround` draws the garden with the shared material, using masks made by the shared generator
  (`tools/garden/ground_masks_garden.py`):
  - the route as trail paths that appear and disappear under the snow;
  - drifts against the edge, seats, stones and trunks;
  - thin snow with needles and earth under the crowns.

  The garden pad class is not used, because the 'garden' preset paves a third of its area (a courtyard look).
  Prop `ground="natural"` turns it on in the preview; in the town the terrain draws the ground.
- **Navigation:**
  - The preview walker runs on the shared stack: `stepMotion`, `slideMove`, the shared collision world (garden
    colliders as data), `groundHeight` and `unstick`.
  - `&debug=colliders` shows every collider, walkable and blocked ground (the shared `blocked()` test) and the route
    with its 1.8 m band.
  - Small decor has no colliders: the cone bowl, cones, flowers, debris, stones under 30 cm, grass, the book and the
    ground lanterns. Trunks only, not crowns.
  - Route (`route` in the config):
    - the east entrance;
    - a loop in front of every seat and the chair;
    - out west;
    - the perimeter walk outside the stone edge;
    - the west entrance to the storytelling corner.

    It is at least 1.8 m clear everywhere (unit test).
  - Proof: `node tools/garden/walk.mjs` (autopilot on the real inputs, shortest path over the shared `blocked()`).
- **Lighting:** a less blue hemisphere and fog and a slightly higher exposure after sunset (preview; the town owns its
  own); warmer pools and baked light unchanged; layered mist veils between the clusters (one instanced draw call).

## Pass 2 fixes and rendering optimisation (7 Dec 2026)

- **Black stone shards (cause found):** all ground maps load (snow, forest floor, stone, macro, straw, masks), so it is
  not a texture failure. The route was drawn with the shared 'trail' class, whose scattered stones use a dark linear
  tint (about 0.22), hard Voronoi edges and no relief. On evening snow they read as flat black shards. That look belongs
  to the shared naturalGround / groundPresets (reported to the landscape session; not forked). The garden now draws its
  route as walked paths (usage only): packed snow, earth and footprints, with no stones. The exposed stones are the
  textured rock scan, half-sunk, and cast no shadows.
- **Harsingar:** flowers 2.5 cm with a thicker orange tube lying above the petals. The carpet is denser and
  gathers in 22 drifts. Fourteen flowers lie on the stone edge's snow and six on the slate bench. They take the
  lanterns' baked warmth. New camera at eye level, about 1.4 m away, with the back lantern nearby.
- **Blue pines:** the two by the entrance corners are now young deodars (same count; the library's pine cards read
  flat up close). One blue pine stays, far behind the east wall.
- **Deodar bark:** the bark texture, normal map and tint load (checked in the page). The trunks were dark because of the
  evening light, so the evening hemisphere is slightly lifted.
- **Optimisation:** measured with `node tools/garden/profile.mjs <label> [--town] [--noopt] --q=high,low`. It reports
  per-category draws and triangles, shadow casters, the shadow-pass cost (shadow map frozen vs live) and GPU memory.
  `--noopt` / `&gardenNoOpt` gives the before state. Changes:
  - tree shadows only within 12 m of the camera (High), 8 m (Medium), none (Low);
  - small props (exposed stones, lantern frames, details, book) cast no shadows;
  - debris, cones and flowers are drawn in 8 m cells, culled beyond 18 m (High), with hero/near/far versions and
    hysteresis (far flowers are a 10-triangle star);
  - Medium and Low thin far debris (65% and 40%);
  - the library LOD follows the town's quality profile (`src/app/settings/quality.ts`).

  High keeps full density.
- **The town:** `src/world/gardens/whisperingGarden/index.tsx` is the entry point the town's slot finder mounts. It
  places the garden at the layout centre, on the town's ground height, with the town's quality setting.
