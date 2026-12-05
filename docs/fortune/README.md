# The House of Fortune — Kismat Ka Pitara (venue)

Approval (user review, 4 Dec 2026): architectural concept **approved**; basic layout **approved**; interior detailing
**refine**; lighting and materials **refine**; street attraction **refine**; performance and functionality **pending**.
Round 4 below answers the refinement list.

Status: **READY_FOR_REVIEW** (4 Dec 2026, worktree `fortune`, branch `worktree-fortune`). Scope: physical environment and
visual quality only (brief: `BRIEF.md`). Multiplayer, voice, chat, booking and payments are left to the shared systems:
`SHARED_INFRA_NEEDS.md`.

Review: dev server in the worktree (`npx vite --port 5298`), then
`http://localhost:5298/?venue=fortune` (walk with W/A/S/D; `&time=dusk|evening|night`, `&q=low`, `&shot=3-mithu`, `&cut=on`).
Port 5198 was taken by another session's Chitthi Ghar preview, so 5298 is used.

## 1. Proposed footprint and position (a proposal: the user fine-tunes it with the V04 placement tool)

| | Layout `fortune_cabin` | Proposal |
|---|---|---|
| Footprint (front width × depth) | 6.0 × 5.0 m (30 m²) | **7.0 × 7.5 m (52.5 m²)** |
| Centre (world x, z) | (−10.5, 24.5) | **(−11.77, 24.95)** |
| rotation.y | 87.9° (front faces E, the naula) | **87.88°, unchanged** |
| Front line / door | x ≈ −8.0 | **x ≈ −8.0, unchanged** (door (−8.02, 25.09); queue starts at (−7.50, 24.61)) |
| Pad | +1.02 | +1.02 |

Written only to `src/world/config/houseOfFortune.json` → `site`, `footprint` (not to the town's building list, which is V04's).

**Why this size.** The venue needs a public street-facing area (Mithu + the free card + booking + waiting) and two private
rooms that a third-person camera can move in. The spot is boxed in: the little side lane runs 0.14 m off the north side
(any wider to the north fails the layout's path check), craft shop 2 is 0.39 m off the south-east corner (wider to the
south overlaps it), the front must stay on the naula pocket and the queue, and the back is limited by the reserved plot at
(−19, 24.5) (0.42 m) and the hidden artisans' courtyard. `tools/fortune/footprint_check.py` (run on the layout's own
checks in `tools/layout/final_plan.py`) found 7.0 × 7.5 m the largest rectangle that passes every check, keeping the same
front line and facing; 9 × 7 m does not fit here without moving the spot. A scan of 6.0–9.0 m widths and 5.0–8.0 m depths
with sideways shifts is summarised in §6. All final-layout checks pass with the proposal: no overlap, no path through it,
no open area (naula pocket, courtyard) covered, reserved plots free, queue unchanged (6.1 m, 6 people), and the street
sightlines: at the naula 7.4 m (front turned 2°), above 9.8 m, below 9.7 m, all clear.

Roof overhangs (0.6 m eaves, 0.45 m gables) and the eave-mounted signboard project beyond the footprint above head height;
the north gable overhang reaches about 0.3 m over the side lane's edge at 2.8 m+.

## 2. Floor plan (local frame: +z = front/street, +x = right when facing the front = north)

```
 back (west)                                  z = -3.75
 +----------------------+----------------------+
 | TAROT ROOM 3.1x4.4   |  ASTROLOGER 3.1x4.4  |
 |  side window (snow)  |  back window, desk   |
 |  cabinet   (O) table |  bookshelf  armillary|
 |  lantern   2 chairs  |  2 chairs, kundali   |
 +---[door 1.1]--win----+----win--[door 1.1]---+  z = 1.25 (body front)
 | Mithu    bench  BOOKING  bench   Free card  |  veranda 7.0 x 2.5, covered, open front
 | table     |  lectern+board |     table      |
 o----o==========o 2.18 m clear o==========o----o  pillars, z = 3.55
            ^ queue starts here (naula pocket)    z = 3.75
```

- **Veranda (public, 7.0 × 2.5 m)**: Mithu's station at the front-left corner and the free tarot station at the front-right,
  both at the veranda edge facing the street (visitors stand just outside, in the naula pocket, so they never block the
  street); the booking lectern with the "Now serving · अब बारी" board in the middle; two waiting benches with embroidered
  cushions; the central opening between the middle pillars is 2.18 m clear; step-free (boards flush with the stone kerb).
- **Private rooms (3.1 × 4.4 m each)**, each with its own 1.1 m carved door from the veranda (door leaf folded back inside,
  1.05 m clear), a pinjrakari window onto the veranda (warm glow from the street), and a carved window onto the snow.
- **Clearances (unit-tested)**: doorways ≥ 1.0 m (1.05, 1.05; veranda opening 2.18); walkways ≥ 1.2 m on every visitor route
  (street → Mithu / free card / booking, veranda → each door, door → visitor seat); reader routes ≥ 0.9 m; no furniture
  overlaps; anchors walkable. Lesson taken from the café, Mountain Table and Chitthi Ghar: no furniture in the door
  approach, room doors that open from the public area (no corridor), furniture against walls, a central free floor.
- **Indoor camera** (`cameraPose`): under the roof the camera comes in to 2.6 m behind the walker at 2.3 m height (below the
  2.75 m ceiling) and is clamped inside the room, so walls never come between it and the walker. The roof and ceilings hide
  only when a camera is above them (`cutawayFor`, e.g. the town's 4 m follow camera inside the footprint); `cutaway='on'`
  forces the cutaway.

## 3. What was built

- `src/world/config/houseOfFortune.json` + `houseOfFortune.ts`: all dimensions, zones, doors, windows, furniture boxes,
  rugs, anchors, sounds, lights, camera, clearance rules, signs; pure functions for frames, colliders (`blockedLocal`,
  `blockedWorld` for any placement), clearance checks, the indoor camera, cutaway and atlas UVs.
- `src/world/buildings/houseOfFortune/`: `HouseOfFortune` (one component; props `position`, `rotationY`, `cutaway`,
  `ownSnow`, `lights`, `animate`, `cullDistance`); `build.ts` (own-work geometry, merged per material); `kit.ts` (metre UVs,
  baked vertex light); `materialMap.ts`/`materials.ts` (shared library only); `signs.ts` (painted signs, kundali, lattice);
  `Mithu.tsx`; `prepareLibraryProp.ts` (local stand-in, same name as the library's coming helper).
- **Architecture**: Kath-Kuni walls of grey stone courses between proud dark timber courses with notched corners; lime
  plaster inside; slate roof (30°) with snow on the upper slope, carved ridge finials, barge boards and a jhalar fringe;
  exposed rafters; carved octagonal pillars with bracket capitals and brass studs; carved valance; pinjrakari side screens
  and windows (Kashmiri eight-point-star lattice). The V03b Blender generator was not used: its parts are whole-house
  GLB builders, so the proportions were taken from it instead (stone 0.34 / timber 0.17 m courses, 0.6 m eaves).
- **Signs** (own work, painted on canvas, OFL fonts Tiro Devanagari Hindi and Kalam loaded from the shared
  `public/assets/fonts/` paths, never copied): the main board on the front eave ("The House of Fortune", "Kismat Ka Pitara ·
  किस्मत का पिटारा", "Tarot · Astrology · Parrot Fortunes", crescent, stars and a green parrot), a two-sided blade sign on the
  right pillar for both street directions, "Meet Mithu — The Little Oracle" (handwritten), "Your Card for the Evening",
  room plaques "Tarot · टैरो" and "Astrology · ज्योतिष", the "Now serving" chalk board. No neon, nothing glows except lanterns.
- **Mithu**: own-work stand-in parakeet at 40 cm on a carved table-top perch beside the fortune chest (never caged), cheap
  head tilt + blink. Real model candidates: `MITHU_MODEL.md`.
- **Tarot cards**: 78 public-domain Rider-Waite-Smith (1909) scans from Wikimedia Commons (each file tagged public domain;
  record `tarot_sources.json`) + an own-work card back, in one 2048 px KTX2 atlas (ETC1S, 934 KB, 5.6 MB GPU).
  Tools: `tools/fortune/fetch_tarot.py`, `tarot_atlas.py`. Later: the user wants our own Himalayan deck (deodars, peaks,
  Kullu shawls, lanterns); card ids stay the same so texts carry over.
- **Texts**: `src/world/config/tarotCards.json` (78 cards, EN + HI, 2–3 reflective sentences) and
  `src/world/config/mithuFortunes.json` (30 fortunes, EN + HI). Both marked "draft, to be reviewed by a professional
  reader", framed as entertainment and reflection; unit test bans prediction/health/money/legal/remedy wording.
- **Light**: exactly 2 real point lights, always mounted and never inside a culled group (the town rule: the light count
  never changes; they dim to intensity 0 instead): one on the veranda, one that moves into the room the camera is in.
  Every lantern and candle is emissive + an additive glow sprite; warm pools are baked into vertex colours and floor glow
  decals. Lantern glass is plain transparency + emissive (no transmission).
- **Dev preview**: `src/dev/FortunePreview.tsx` at `?venue=fortune`, lazy-loaded and dropped from production; dusk,
  lantern-lit evening and night; walkable 1.7 m figure with the venue's colliders and indoor camera; review shots.
- **Not used / not available on this branch**: the shared Poly Haven props (`public/assets/models/props/`) and the fonts
  live uncommitted in the main checkout, so the venue models its own props and loads the fonts by path (fallback system
  Devanagari until the Chitthi Ghar fonts are merged; for local review they are copied, untracked).

## 3b. Round 2: craftsmanship and beauty pass (coordinator review, 4 Dec 2026)

Data, tests, footprint and the light rule unchanged (still 2 constant real lights; every new lantern and candle is emissive
plus a glow sprite and baked pool). New config items: `mithu_perch`, `planter_l/r`, `tarot_candle_stand` (all collide).
- **Exterior:** pillars with a lotus base, fluting, a carved collar, four carved rings and scrolled bracket ends with turned
  drops; a lantern on an iron arm at every pillar (7 veranda lanterns in all); room doors with stepped architraves, brass
  rosettes, a carved toran of drops and a beaded overdoor; a cluster of five brass bells by the entrance (above head
  height); deep burgundy curtains tied back at the outer bays; earthen pots with small snow-dusted deodars; snow clumps
  along the eaves; warm light spilling onto the snow in front (decals); Mithu now on a tall carved floor perch at the
  veranda edge, so his silhouette reads from the street; the signboard is a third larger (3.6 × 0.96 m) and reads at 10 m.
- **Round 3 fixes:** the shawl now drapes over the chair back in bent segments (over the crest, out, then down; a
  short fall in front); eave snow clumps vary in size, spacing and depth with bare gaps; the upper roof snow is a soft
  undulating blanket with smooth normals that thins out at the eave and gable edges.
- **Tarot room:** carved walnut round table on four turned legs with a moulded apron and stretcher; a draped burgundy
  cloth with folds and a thread fringe, sozni centre; chairs with turned legs, arched carved crests, finials, sozni seat
  pads and bolsters; a 1.65 × 1.25 m rod-hung sozni hanging with a burgundy border and tassels; a wall shelf of books, a
  brass pot, a lidded box and dried flowers; a brass floor candle stand and two candlesticks; a teacup on its saucer, an
  incense holder with a glowing tip, a Kullu shawl over the visitor's chair; a warm pool on the table.
- **Astrology room:** an open book, a stack of manuscripts, a quill, a brass table lamp with a glowing shade and pool, three
  kundali charts pinned with brass pins (in addition to the desk chart, ink, spectacles, armillary sphere, full shelf).
- **Veranda:** a fan of nine fortune slips in front of Mithu's brass-fitted chest; the free-card fan now lies flat (fixed:
  it spun about the wrong axis); cushions and bolsters on the benches.
- **Materials:** furniture edges are chamfered (RoundedBoxGeometry, 8 mm); book blocks stay sharp to save triangles;
  cloth and curtains use the library wool (double-sided), rugs and the tablecloth get alpha-tested thread fringes.
- **Sign atlas baked to KTX2** (`tools/fortune/bake_signs.mjs`, 266 KB download, 5.6 MB GPU instead of a 22 MB canvas). The
  fonts are now in the pixels, so production no longer depends on the font files; the canvas path remains as fallback.

## 3c. Round 4: user-review refinement pass

**Flicker when entering the rooms: causes found with a frame-by-frame walkthrough and fixed.**
1. *Camera through a hanging lantern (the bright flash).* The veranda lanterns over Mithu and over the free card hung on
   the two door axes; a camera following the walker through a door passed straight through the lantern glass and its
   glow sprite for one or two frames (frame 61 of the first walkthrough: brightness 29 -> 103 -> 29). Fix: both lanterns
   moved off the door axes (x = ±3.0).
2. *Camera sliding through the front wall and lintel.* The indoor camera target jumped from the veranda to inside the
   room as the walker crossed the threshold, and the smoothed camera travelled through the wall above the door (22 frames
   with the camera inside a wall). Fix: a doorway band in `cameraPose` (camera on the door axis, below the lintel, while
   the walker is within 1.6 m of the wall) and a spring-arm collision (`collideCamera`) that stops the smoothed camera
   short of any wall or lintel.
3. *Roof cutaway blinking at the threshold.* Fix: hysteresis in `cutawayFor` (hide at 5 cm below the roof's underside,
   show again only 30 cm below).
4. *Room light jumping between the rooms.* Fix: a 0.15 s cross-fade (dim to 0, move, come back up); the light count never
   changes. 5. *Glow decals under the rugs* now sit above the rug surface (no z-fight).
   Verified with `node tools/fortune/walkthrough.mjs evening|dusk`: both doors, in and out (see §4 for the numbers).

**Exterior identity:** a carved, painted parrot emblem on an arched crest over the signboard between a brass crescent and
star, with a brass eight-point star at its crown; carved parrot medallions with brass studs on both gables (seen along
the street both ways); brass star finials on the ridge ends; Mithu's perch now has a carved arch with a brass star and its
own glow, and a two-sided "Mithu · मिट्ठू" board hangs from the beam above him.

**Lighting:** neutral warm white (about 2700-3000 K) instead of saturated orange: lantern glass, glow sprites (colour and
strength down 30-40%), baked pools (much less red), the two real lights (#ffd7ae / #ffdcb8, intensity down 15%). Dark
corners: a softer baked bounce (less floor/corner darkening) and a faint cool-neutral self-light on the interior materials
(separate instances). Still 2 real lights.

**Windows:** the warm emissive panel is replaced by "room light seen through the lattice": a soft pool, brightest low
in the middle and falling off to a dim warm edge, behind the unchanged Kashmiri pinjrakari.

**Tarot room:** a Celtic-cross spread of ten cards on the cloth facing the visitor (with the crossing card), the deck
squared by the reader; a carved antique card box with brass corners and clasp; loose sozni cushions on both chairs; the
Kullu shawl now drapes in bends.

**Astrology room / books:** the start of the **shared book library** (`src/world/props/books/`, backlog VR.2): 63 original
spine designs with real titles (public-domain classics: Kim, Gitanjali, Meghaduta, Rajatarangini, Brihat Samhita,
Lilavati, Surya Siddhanta, ...; and invented ones: Almanac of the Kullu Valley, On the Habits of Parakeets, ...), English
and Devanagari, leather/cloth/label/paper/pothi bindings, baked to one KTX2 atlas (`public/assets/textures/books/`,
334 KB); `fillShelf()` varies height, width, depth, leans, flat stacks and gaps; every book of the venue is ONE instanced
draw call. Desk: an astrolabe (mater, rete, alidade), open book, manuscripts, quill, spectacles, lamp; two handwritten
manuscript pages and three kundali charts pinned to the walls.

**Mithu stand-in v2:** a sculpted parakeet: lathe-turned slim upright body, rounded head with a blue-grey nape, a curved
red hooked beak, black chin stripe and black-and-rose collar, folded wings and a body with painted plumage (green
gradients, feather scallops, flight feathers), a long graduated tapering tail from green to blue-green, zygodactyl feet.
The CC-BY swap path is unchanged (`MITHU_MODEL.md`).

**Materials:** wood grain follows each piece's length (the walnut/veneer sets have grain along u, the deodar set along v:
the kit now orients UVs per material, turned parts along their axis); chamfers only on pieces large enough to show them;
brass rougher (aged patina, no mirror).

**Camera and navigation (venue-local, done):** doorway band, spring-arm collision, cutaway hysteresis, walker radius 0.45 m
(the town's) in the clearance tests (doors 1.05 m pass). **Needs the shared town camera** (owned by the Mountain Table
session's `cameraRig`/`cameraSpaces` and V04; not changed here):
- an indoor camera mode the venue can request: call `cameraPose()` / `collideCamera()` from this venue (or register the
  venue's rooms as camera spaces with the doorway band and the same 2.3 m height below the 2.75 m ceiling);
- camera collision against venue walls (the town camera collides only with town boxes today);
- a near plane of about 0.05 m indoors;
- the town avatar's collision radius (0.45 m) against the venue's `colliders()` via `blockedWorld()` with the V04 placement;
- the roof cutaway to read the town camera's position (the component does it itself today from the active camera).

**Before/after (round 4)** in `docs/renders/fortune/`: `before-r4/8-lantern-evening.png` vs `8-lantern-evening.png`
(lighting), `before-r4/c3-pillar-door.png` vs `c3-pillar-door.png` (windows and lighting), `before-r4/5-tarot-room.png`,
`6-astrology-room.png`, `c4-tarot-table.png`, `c5-astro-desk.png`, `2-front-elevation.png` vs the same names. Close-ups at
dusk and in the lantern-lit evening: `3-mithu`, `c2-mithu-perch`, `4-free-tarot`, `c6-free-card`, `5-tarot-room`,
`6-astrology-room` (+ `-evening`). Walkthroughs: `walk-dusk/` and `walk-evening/` (256 frames each, both doors in and out,
`report.json` with the flicker checks).

## 4. Screenshots (brief §15)

`docs/renders/fortune/` (git-ignored, regenerate with `node tools/fortune/shots.mjs`): 1-street-approach, 2-front-elevation,
3-mithu, 4-free-tarot, 5-tarot-room, 6-astrology-room, 7-golden-dusk, 8-lantern-evening; close-ups at about 2 m:
c1-sign-10m (the sign from 10 m), c2-mithu-perch, c3-pillar-door, c4-tarot-table, c5-astro-desk, c6-free-card.

## 5. Performance

Measured 4 Dec 2026 with `node tools/fortune/shots.mjs perf`: Chrome, headed, Intel Iris Xe (Dell laptop), 1600 × 900,
vsync off, lantern-lit evening, venue + preview surroundings only (no town). **FPS caveat:** other agents were building and
testing on the same laptop, so FPS is noisy; draw calls and triangles are exact.

| Quality | View | Round 1 calls / tris | Round 2 calls / tris | Round 2 FPS (noisy) |
|---|---|---|---|---|
| high | outdoor, street approach | 88 / 38.7k | 98 / 73.6k | 48 |
| high | indoor, tarot room | 50 / 32.8k | 58 / 66.8k | 40 |
| high | indoor, astrology room | 51 / 33.9k | 62 / 67.1k | 39 |
| low (dpr 1, no AA, lights at 0, no animation) | outdoor | 88 / 38.7k | 98 / 73.6k | 56 |
| low | indoor, tarot room | 50 / 32.8k | 58 / 66.8k | 44 |
| low | indoor, astrology room | 51 / 33.9k | 62 / 67.1k | 43 |

**Round 3 (far version + budget exception):** close high outdoor 98 calls / 74.0k triangles / 43 fps; tarot room
58 / 67.2k / 39 fps; astrology room 62 / 67.5k / 46 fps; low 37–65 fps. **Far version at 35 m: 28 calls / 1.6k triangles
(including the preview's ground and neighbour boxes) / 100 fps high.** The far version (shell blocks, roof and snow,
gables, ridge, sign frame + main and blade signs, glowing windows, lantern glow sprites) replaces the close one beyond 28 m
with 8% hysteresis; the interior is hidden then too. Provisional budget exception recorded in `docs/TECHNICAL_SPEC.md`
§9.2: close ≤ 75k, far ≤ 15k.

- Round 2 doubled the triangles (furniture chamfers at 44 triangles per piece, turned legs, the draped cloth, curtains,
  bells, lanterns, plants). A first chamfer with RoundedBoxGeometry gave 83k; a convex-hull chamfer brought it to 74k.
  This is above the 40k "landmark-detailed" model budget: a far LOD (shell + signs only, interior already culled beyond
  30 m) is the next step if the town measurement asks for it.
- Draw calls: geometry is merged per material and group; repeated props (lanterns, bells, books, fringes) are merged into
  those meshes, which is cheaper than instancing for static props.
- Real lights: 2 (constant count). Shadows: none (baked vertex light and glow decals).
- GPU memory (estimate): 20 shared library materials = 52 KTX2 maps, 43 MB, mostly shared with the town; venue-only:
  tarot atlas 5.6 MB + **sign atlas 5.6 MB (now KTX2, was a 22 MB canvas)** + fringe/lattice/glow canvases 0.4 MB +
  geometry about 5 MB ≈ 17 MB.
- Download: tarot atlas 934 KB, sign atlas 266 KB.

## 6. Footprint scan (tools/layout checks)

| Width × depth | Shift | Result |
|---|---|---|
| 6.0 × 5.0–7.5 | 0 | pass |
| 6.0 × 8.0 | 0 | reserved plot |
| 6.5–8.5 × any | 0 or north | side lane |
| 7.0 × 7.0–7.5 | 0.5–0.75 m south | **pass** |
| 7.5–8.5 × 7.0–7.5 | 0.75–1.5 m south | overlaps craft shop 2 |
| 9.0 × 7.0–7.5 | 1.5–2.0 m south | overlaps craft shop 2, moves C-final spots |
| any × ≥ 7.5 with north shift | | artisans' courtyard |

## 7. Open issues

- Mithu is a stand-in; a CC-BY model needs the user's Sketchfab download (`MITHU_MODEL.md`).
- Shared props come with the main-checkout merge (the venue models its own). Fonts are baked into the sign atlas; re-run the bake after text changes.
- Town-wide snow will replace `ownSnow`; no ground drifts (deferred by the user).
- The KTX2 transcoder path is the dev path (`/node_modules/...`), like the material library's; production needs the shared one.
- Interior collision uses local boxes; V04 must call `blockedWorld()` with the final placement (or the adapter turns
  `colliders()` into world boxes).
- Texts and the tarot deck choice are drafts for professional review; Himalayan deck later.
