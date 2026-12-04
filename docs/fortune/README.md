# The House of Fortune — Kismat Ka Pitara (venue)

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

## 4. Screenshots (brief §15)

`docs/renders/fortune/` (git-ignored, regenerate with `node tools/fortune/shots.mjs`): 1-street-approach, 2-front-elevation,
3-mithu, 4-free-tarot, 5-tarot-room, 6-astrology-room, 7-golden-dusk, 8-lantern-evening.

## 5. Performance

Measured 4 Dec 2026 with `node tools/fortune/shots.mjs perf`: Chrome, headed, Intel Iris Xe (Dell laptop), 1600 × 900,
vsync off, lantern-lit evening, venue + preview surroundings only (no town). **FPS caveat:** five other agents were building
and testing on the same laptop at the time, so FPS is noisy (low quality measured slower than high, which is load noise);
draw calls and triangles are exact.

| Quality | View | Draw calls | Triangles | FPS (noisy) |
|---|---|---|---|---|
| high | outdoor, street approach | 88 | 38.7k | 107 |
| high | indoor, tarot room | 50 | 32.8k | 79 |
| high | indoor, astrology room | 51 | 33.9k | 30 |
| low (dpr 1, no AA, lights at 0, no animation) | outdoor | 88 | 38.7k | 31 |
| low | indoor, tarot room | 50 | 32.8k | 19 |
| low | indoor, astrology room | 51 | 33.9k | 22 |

- Geometry is merged per material and group (about 40 meshes for the building, 1 for all signs, 1 for all cards, 4 for the
  glow sprites, 13 small ones for Mithu): about 35k triangles for the whole venue with every interior prop.
- Real lights: 2 (constant count). Shadows: none (baked vertex light and glow decals).
- GPU memory (estimate): 20 shared library materials = 52 KTX2 maps, 43 MB at 1 byte/pixel with mipmaps, **mostly shared with
  the rest of the town**; tarot atlas 5.6 MB (KTX2); sign canvas 22 MB (RGBA, the largest venue-only item: to be baked to
  KTX2, about 5 MB); lattice and glow canvases 0.4 MB; geometry about 3 MB. Venue-only ≈ 31 MB today, ≈ 14 MB after the
  sign bake.
- Download: tarot atlas 934 KB; everything else is shared textures or code.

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
- The sign canvas atlas is a 2048 px RGBA canvas (~22 MB GPU with mipmaps); bake it to KTX2 offline later (~5 MB).
- Fonts and shared props come with the Chitthi Ghar / main-checkout merge; until then signs use system Devanagari fonts.
- Town-wide snow will replace `ownSnow`; no ground drifts (deferred by the user).
- The KTX2 transcoder path is the dev path (`/node_modules/...`), like the material library's; production needs the shared one.
- Interior collision uses local boxes; V04 must call `blockedWorld()` with the final placement (or the adapter turns
  `colliders()` into world boxes).
- Texts and the tarot deck choice are drafts for professional review; Himalayan deck later.
