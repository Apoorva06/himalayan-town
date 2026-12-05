# Progress — Himalayan Virtual Town

Last updated: **2 December 2026** • Current phase: **Phase A: first walkable prototype** • Milestone tracking: **`docs/DEVELOPMENT_MAP.md`** (73 milestones, which supersede the §3 step list) • F01 COMPLETED (approved 30 Nov 2026) • F02 COMPLETED (approved 30 Nov 2026) • V02.1 reference photos approved (pillar coverage thin) • F03 COMPLETED (user approved 30 Nov 2026) • F04 COMPLETED (user approved) • Gate G1 passed • V01 COMPLETED • V02 COMPLETED (detailed house + medium/distant LODs; budgets provisionally approved pending mobile testing) • Tree instancing (W11.1) COMPLETED (commit `a2d9845`; `88b51ff` holds only the worktree exclusions despite its message) • V03 COMPLETED (approved 1 Dec 2026: CC0 materials, Material Playground, house looks, snow, meshopt+KTX2 compression, gallery fix) • Master layout **C-final** COMPLETED (approved 1 Dec 2026): `docs/layout/MASTER_LAYOUT.md`; alternative A kept as `docs/layout/ALTERNATIVE_A.md` • Town Life backlog added at the end of the development map • C-final plan complete with final elevations, trees and water (2 Dec 2026) • Development map v2.1: next milestone **W00 C-final layout in the town (greybox)**, then S01 town-wide multiplayer; W05b Mountain Table and V03b house types in progress; V03c Chitti Ghar proposed • I am the only session on the project from 2 Dec 2026 • Further performance work deferred until new buildings and materials are integrated • Layout: fewer houses, more forest trail

Status legend:
- ✅ Done (with evidence)
- 🟡 Partial or placeholder
- ⬜ Not started
- ⏸ Deferred to a later phase

---

## 1. Session log

| Date | Work | Code changed? | Tests run |
|---|---|---|---|
| 2026-11-29 | Prototype created (Vite React-TS template + single-file `src/App.tsx` town) | Yes | Not recorded |
| 2026-11-30 | Read the product spec; inspected the prototype; wrote `CLAUDE.md`, `docs/TECHNICAL_SPEC.md`, `docs/TESTING_BOOK.md`, `docs/PROGRESS.md` | **No** (documents only) | `tsc -b` ✅, `oxlint` ✅ (exit 0), `vite build` ✅ (1,299 KB JS / 366 KB gzip, chunk-size warning) |
| 2026-11-30 | Rename spec → `PRODUCT_SPEC.md`; roadmap reordered (Blender experiment first); Dell laptop set as test device; CLAUDE.md shortened; 4 manual skills added; `.gitignore` extended; `git init` + baseline commit (A0) | **No** app code | `npm run build` ✅ (1,299 KB / 366 KB gzip). Headless screenshots ❌ (canvas blank, see `tests/baseline/README.md`) |
| 2026-11-30 | F02: Vitest + Playwright installed (approved); test mode `?test=1`; 8 baseline screenshots; `App.tsx` split into 27 modules; template leftovers removed; README; clean-copy check | **Yes** (refactor, no behaviour change) | unit 6/6 ✅, e2e 9/9 ✅ (screenshots within 1%), clean-copy build ✅, `npm run check` ✅. F02 approved by the user. Docs also updated: song dedication catalogue, Kashmiri community hall, confirmed fireflies |
| 2026-12-01 | V03 (worktree `v03-materials`, not committed): CC0 texture set downloaded and processed, world-scale UVs, shared material library, Leva installed (approved), developer-only Material Playground. V03.5–V03.6 wait on approval of gltf-transform + toktx | **Yes** (generator UVs, `src/main.tsx` dev-only route, new `src/playground/`) | `npm run check` ✅, e2e 11/11 ✅, playground 14/14 scripted checks ✅; LOD0 size budget ❌ until compression. See TESTING_BOOK §13 |
| 2026-12-01 | V03 round 2 (user review): the user's three looks as reusable presets (`src/world/config/materials/`), separate snow settings with per-house overrides, dusk/twilight/night preview, medium/distant versions repainted from a weights atlas so looks and snow match at every distance, gltf-transform + toktx installed (approved; toktx without admin) and meshopt + KTX2 ETC1S chosen; V03.6 passes | **Yes** (playground, generator bake, configs) | `npm run check` ✅, e2e 11/11 ✅, 14/14 playground checks ✅, V03.6 ✅. See TESTING_BOOK §13 |
| 2026-12-01 | NEEDS_FIX from the user's review: side galleries floated past the back wall (V02 geometry). Fixed under V03.14: galleries stop at the back wall, closed ends, diagonal corner joists; all versions, bake and compressed copies regenerated | **Yes** (`house.py`, `lod.py`, `ornament.py`) | build ×2 identical, V03.6 ✅, `npm run check` ✅, e2e 11/11 ✅, 14/14 playground ✅. See TESTING_BOOK §13 |
| 2026-12-01 | **V03 COMPLETED** (user approved, including the V03.14 gallery fix). Merged into `main`. Still open for V04: adopting the compressed assets in the town, and the 25 m LOD switch distance. Snow tuning (brighter roof snow, Winter Cottage default) deferred by the user. Next planned: a house-types milestone (stone cottage, Kullu farmhouse with byre, granary, one Koti-banal tower as an approved exception to the one/two-storey rule), awaiting its write-up and approval | Docs only | — |
| 2026-12-02 | **W05 International café built in the app (READY_FOR_REVIEW, not committed).** Design approved with changes (round 3c). Built from one data file exported from the design tool: Kath-Kuni walls with open doors, slate roof with snow, timber gallery, east glass gable, interior (bukhari, chai counter, cup wall, bookshelves, wooden world map, piano, 19 seats), balcony on stilts (five tables for two at the rail), stream cut as a trench, footbridge, shrubs screening the spring, trees cleared for the stream, path and mountain view. Host demo switch closes the balcony (piano never closable). Material Playground: café subject + café finishes. Spec, technical spec, CLAUDE.md, layout, map and test book updated with the approved exceptions. Old placeholder café house, the spring's placeholder stream and bridge, and the old side path removed | **Yes** (`src/world/buildings/internationalCafe/`, configs, collision, ground, trees, spring, player camera, settings, playground) | unit 130/130 ✅, café e2e 3/3 ✅, 5 related e2e ✅, baselines `cafe` + `spring` re-captured; 4 others differ from W05b work (not re-captured); build ✅, lint warnings only |
| 2026-12-02 | **W05b The Mountain Table Khel Khilona (games café): floor plan APPROVED, 3D structure READY_FOR_REVIEW (not committed).** Floor plan approved with two rules (fireside armchairs in a half circle; open floor inside the entrance). Built from one data file (`src/world/config/mountainTable.json`): Kath-Kuni walls with real openings, snowy slate roof, carved door, porch with two benches, lanterns, five framed windows, hand-painted sign, stone fireplace, beams, rugs, lamps, shelves, chai counter, 22 seats in six areas, 8 anchors. Wall and furniture collision; indoor camera hides the roof. Old Chess & carrom placeholder removed. Two real lights only. Voice rules and hosting limits recorded. Awaiting the reference images for materials and details. 3 old baseline views differ because the café is in view: not updated | **Yes** (new files under `src/world/buildings/mountainTable/`, `src/world/config/`, `tests/`; edits to collision, Player camera, App, testMode, town, locations) | unit 76/76 ✅, plan checks 7/7 ✅, e2e mountain-table/smoke/settings 4/4 ✅, baseline 10/13 (3 expected differences). Details: `docs/cafe/MOUNTAIN_TABLE_PLAN.md`, `docs/TESTING_BOOK.md` §13 |
| 2026-12-02 | **W05b.8 The Mountain Table visual refinement: READY_FOR_REVIEW (not committed).** 18 CC0 Poly Haven models (armchairs, chairs, stools, tables, lanterns, tea sets, compass, postcards, basket...) through a new model pipeline (`tools/models/`, no new dependency); procedural rework of walls, soft roof snow, carved windows and door, porch posts and brackets, garlands, bells, fairy lights, decorated firs, plank floor and ceiling, Himalayan rugs, fireplace corner and both signature tables; own-work world map from Natural Earth. Finding: the playground surface shader is too heavy for close-up interiors (14 vs 56 fps), so the café uses standard materials with the approved textures; matters for V04. Frame rate not cleanly measured (other sessions loading the GPU) | **Yes** | unit 134/134 ✅, plan checks 7/7 ✅, asset audit 0 ✅; details `docs/cafe/MOUNTAIN_TABLE_VISUALS.md` |
| 2026-12-02 | **W05b second review: READY_FOR_REVIEW (not committed).** Real-world checks and a test crowd (22 seated adults, 6 standing); circulation fixed (all seats reachable when full, 1.1 m aisles); matte wood and stone; cream embroidered textiles; fireside conversation circle with tea table; large wall map, boxed postcard deck, wooden plaques; "Chai, Games & Good Company" board; sign clear of snow; floating labels hidden while walking (setting + accessible Nearby line); natural card-built firs (Poly Haven pines checked: too heavy) | **Yes** | unit 157/157 ✅, plan 9/9 ✅, e2e 4/4 ✅, audit 0 ✅; frame rate not cleanly measured |
| 2026-12-03 | **W05 International café visitor-experience audit: fixes READY_FOR_REVIEW, café NOT complete (not committed).** Town-wide performance overlay (F8 / ?perf=1). Shared movement: slideMove (slides round corners), avatar radius 0.45 → 0.30 m (agreed with the Mountain Table session). Café: rounded wall collision, door leaves open inwards with collision, west fir moved, camera obstacles (pendants, flue, shelves, piano, leaves); flicker root causes fixed in the generator (reveal backing, sills, jambs, balcony stilts, bridge beams, glass head). Walkthrough stuck 7 → 1; doorway walks 14/18 → 17/18. Open: camera doorway blend and swing hysteresis (deferred by the camera owner), layout aisles under 0.9 m (proposal), Mountain Table drawn in full from 30 m (36–52 fps when in view), first-sight stalls | **Yes** (new src/dev/PerfOverlay.tsx, src/physics/move.ts; edits to App, Player movement block, collision, café config/shell/build; scripts; tools/audit/zfight_scan.py) | unit 176/176 ✅, build ✅, lint 0 errors ✅, audit 0 ✅; measured on Iris Xe: 60 fps with the café in view. Details: `docs/cafe/v6/UX_AUDIT.md` |
| 2026-12-03 | **W05 International café v5: palette and lighting pass, READY_FOR_REVIEW (not committed).** Approved palette (cream lime plaster, walnut, oatmeal and grey wool, sage, pine, brass); orange interior glow removed; town sky light reduced indoors; lamp and fire light baked in Blender into 3 light maps (150 KB); warm-white room light, lower fire. `?cafeLook=v4` shows the old look for comparison. Shared asset library catalogue (`docs/assets/LIBRARY.md`, CLAUDE.md rule 9), 5 new CC0 texture sets, Sketchfab download list. Found, not caused: café roof snow missing in the town; forest hotspot behind the stream (7–16 fps) | **Yes** (café materials, build, component, look switch, playground controls, textures, bake and catalogue tools) | unit 168/168 ✅, build ✅, lint 0 errors ✅, audit 0 ✅; measured on Iris Xe: 60 fps at 6 of 7 café cameras in both looks, +1.34 MB, ~+20 MB GPU. Details: `docs/cafe/v5/PASS_REPORT.md` |
| 2026-12-03 | **W05b third review (camera and immersion): READY_FOR_REVIEW (not committed).** The dark-screen bug was reproduced: the outdoor camera slid inside the café's side wall. It is replaced by a **town-wide camera** (`src/player/cameraRig.ts`, `src/world/cameraSpaces.ts`) with Close (default), First person (R/F look up and down) and Overhead views, switched with V or a "View" button and saved in Settings. The roof is hidden only in Overhead, indoors; the camera stays inside rooms under the beams and outside every building's walls and roof. The test crowd is scaled to the 1.75 m avatar and is solid for walking tests. The interior was not enlarged: every check passes. New walkthrough recorded | **Yes** (new camera files; edits to Player, App, settings, input, collision, Crowd, testMode; scripts) | unit 168/168 ✅, e2e 4/4 ✅, walkthrough 0 clipped frames ✅. Details: `docs/cafe/MOUNTAIN_TABLE_VISUALS.md` (third review) |
| 2026-12-03 | **W05b completion check: READY_FOR_REVIEW (not committed).** Camera kept clear of hanging lamps, name boards and tall furniture and out of the doorway when inside; close view moved back and over the shoulder (avatar 8.6% of the screen, was 11.5%); softer, less orange interior light; carved two-sided name boards for both signature games. Joint change with the International café session: PLAYER_R 0.45 → 0.3 and slide-along-walls movement (theirs); café camera obstacles plugged in. Status recorded: sitting, card games and voice not started; multiplayer S01 on its own branch | **Yes** | unit (camera, build, café) ✅, plan 9/9 ✅, walkthrough 0 flagged ✅, e2e 4/4 ✅; frame rate not reliable (machine loaded). Details: `docs/cafe/MOUNTAIN_TABLE_VISUALS.md` (completion check) |
| 2026-12-04 | **T1 smooth town camera: READY_FOR_REVIEW (not committed).** Every doorway in town is listed once (`DOORS` in `src/world/cameraSpaces.ts`, from each venue's data). Approaching a door, the camera eases from its outdoor to its indoor distance and height. It can look through the open doorway behind you (no fall into the head), keeps its swing angle instead of flipping sides, looks ahead while you turn, moves back out at 3 m/s at most, and small hanging lamps no longer pull it in unless it would end inside one. Every frame is still checked against walls | **Yes** (`cameraRig.ts`, `followCamera.ts`, `cameraSpaces.ts`, new `tests/unit/camera-transitions.test.ts`) | unit 50/50 camera and detail ✅; door crossings ≤ 0.78 m per ¼ s, 0 head falls ✅; International café walkthrough on the build: 0 head falls (was 3.41 → 0 m on every entry). Left: short dips by door posts and the chimney-breast niche. Details: `docs/town/NEXT_WORK_CAMERA_AND_DISTANCE.md` |
| 2026-12-04 | **T2 far-away interior detail, town-wide: READY_FOR_REVIEW (not committed).** `src/world/detail/` (`VenueDetail`, pure `detailLevel.ts`), per-venue data in `src/world/config/venueDetail.ts`: beyond 21 m the interior is not drawn and warm lit-window cards (colour measured) stand in; within 18 m it comes back; cross-fade 0.6 s behind the cards, no popping; always full inside; lights, walls, roof, porch and signs never hidden. Applied to The Mountain Table. Kerosene lantern glass transmission removed (it drew the whole view twice) | **Yes** (new files; `MountainTable.tsx`, `PropModels.tsx`, `build.ts` export, `testMode.ts` vd-* shots; scripts `perf-venue-detail.mjs`, `calibrate-window-cards.mjs`) | Iris Xe, same spots: 886–1,102 → 377–491 draw calls, 748–831k → 190–232k triangles, 10–16 → 60 fps (cap); walk between cafés worst frame 548 → 49 ms; shader programs 76 → 52. Evidence `docs/perf/venue-detail/` |
| 2026-12-04 | **W05 International café: integration decisions applied (café NOT complete; not committed).** User approved the movement, collision, doorway, flicker and F8 work for integration, and the layout adjustments. Layout: 4 table moves (each with its chairs, lamp and props; light re-baked), measured with chairs occupied by the new `tools/cafe/circulation.py`: main routes 1.17–1.58 m, seats 0.93 m or more except 2 bay-bar stools (0.80). Front door 18/18 walks (corner slide in `move.ts`). Loading stalls: shader compilation is the main cause; town-wide `ShaderWarmup` (fixed for three.js's light double-count); one transmissive library lantern doubled the whole town's drawing (reported; fixed by the Mountain Table session in T2; library rule added by the house-types session). The 390 unnamed meshes are the Phase-A placeholder town (`docs/perf/UNNAMED_MESHES.md`). Shared acceptance checklist `docs/venues/ACCEPTANCE_CHECKLIST.md`. Camera C1/C2: owned by the Mountain Table session (T1 in progress). **Commit blocked** until the Mountain Table files are approved and committed first (agreed order) | **Yes** (café config export, `move.ts`, `ShaderWarmup.tsx` + one line in App, PerfOverlay test helpers, access test; light maps; scripts and tools) | unit 220/220 ✅, build ✅, lint 0 errors ✅, audit 0 ✅; access audit 18/18 ✅; stall A/B and walkthrough under heavy background load. Details: `docs/cafe/v7/`, `docs/perf/LOADING_STALLS.md` |
| 2026-12-04 | **W05 International café: two fixes from your report (café NOT complete).** The shake walking back in from the balcony was the walking step, not the camera: a heading slightly off square made the visitor creep into the door post's corner, stop and pop round (`move.ts`: tiny sideways slides now come after turning round the corner). The chair flicker was z-fighting: every chair's back posts were flush with its back panel (`internationalCafe/build.ts`: posts 5 mm proud; armchair back 1 cm narrower) | **Yes** (`move.ts`, café `build.ts`, `move.test.ts`, access test now asserts, `zfight_scan.py --self`, PerfOverlay `__meshTriangles`, `scripts/diag/balcony-return.mjs`, `flicker-diff.mjs`) | balcony trace 0 stalls (was 29 + 12 frames) ✅; flush chair faces 111 → 0 ✅; front door 18/18 ✅; unit 222/222 ✅, build ✅, lint 0 errors ✅, audit 0 ✅ |
| 2026-12-04 | **W05 International café: sitting-room prototype, round 1 (isolated; the town café unchanged as the fallback).** The approved concept built in `tools/cafe-preview` (http://localhost:5230): library models for the sofa, sage and oatmeal armchairs, round table for six, brass and linen chandelier, glazed dresser, stools, side and tea tables, mantel clock, candles, pictures, ceramics, plant, lanterns, pillows and balcony chairs; chimney breast with slate hearth and mantel, panelled counter, bookshelves and books, window bench, brass and linen lamps and five rugs built in code; cream limewash; slimmer beams; indoor lighting that keeps the dusk sun outside, with virtual lamps and contact shadows. Canonical integrated town with a build identifier at http://localhost:4300 | **Yes** (`src/world/config/cafeSalon.ts`, `internationalCafe/salon/`, `tools/cafe-preview/`, `src/dev/BuildBadge.tsx` + one App line, `Shell` exported) | Six views and costs: `docs/cafe/v8/round1/index.html`; asset table `docs/cafe/v8/ASSET_TABLE.md` |
| 2026-12-05 | **W05 International café: prototype round 1 checkpoint (user: "looks better"; round 2 next; not yet integrated into the town).** Floor: wide matte planks (user's choice). Real models from Sketchfab (CC-BY 4.0, credited): upright piano, iron wood stove, bentwood chairs. **The café serves coffee, not chai (user, 5 Dec):** coffee counter with a lever espresso machine, hand grinder, milk jug, carrot cake and croissants, moka pots and a copper cezve; "chai counter" renamed "coffee counter", chai-wala spot renamed barista, sign "COFFEE · CAKE · STORIES", in data, code, tests and the spec docs (The Mountain Table keeps its chai). Model tool reads Sketchfab sources and converts specular-glossiness materials. Still open: lighting bake, shell refinement, dresser and cup wall, camera shiver (shared camera, owner session), balcony shake and chair flicker until the user's walkthrough | **Yes** (24 library models, 2 floor texture sets, `tools/models/` Sketchfab support) | Café tests 61/61 ✅; asset audit: café items pass ✅ |
| 2026-12-05 | **V03c The Letter House — Chitthi Ghar COMPLETED (user approved 5 Dec 2026).** Self-contained module `src/world/buildings/chitthiGhar/` with preview `tools/chitthi-preview/`, on the final-layout site; letter wall with real correspondence; cloth-simulated curtains and Kullu shawls (shared library, `tools/blender/export_fabrics.py`); jointed walnut chairs; shared materials `src/world/materials/`. Not yet mounted in the town; writer waits for the shared character | Yes (new files; my manifest and attribution entries; map rows) | Chitthi Ghar unit 9/9, plan 16/16, walk routes 3/3, build pass, asset audit 0 problems. See `docs/chitti_ghar/BUILD_REPORT.md` |

---

F03 known issue: at 390 px width the title runs under the Back to tour button (older layout; fix in P03).

## 2. What the existing prototype already does

This is from an inspection of `src/App.tsx` on 30 Nov 2026. Items are marked done because the code is present; **none has been verified by the TESTING_BOOK tests yet**.

| Spec item | State | Notes |
|---|---|---|
| Local app runs with `npm run dev` | ✅ | Build passes. The README is still the Vite template. |
| Tour mode (orbit camera, auto-rotate) | ✅ | |
| Walk mode: keyboard (WASD/arrows, Shift run) + touch joystick | ✅ | Tank-style turning. Touch not yet tested on a real phone. |
| Basic human avatar | 🟡 | Procedural: coat, shawl, Himachali cap, leg swing. No arms or gestures. |
| Third-person camera | 🟡 | Follows the player. **No camera collision**, so it can go inside buildings. |
| Collision | 🟡 | Axis-aligned boxes (90° rotations only) + circles + world bounds, with wall sliding. No terrain height. |
| Kath-Kuni placeholder buildings | 🟡 | Procedural timber/stone bands, slate roof, snow ridge, glowing windows, sign, balcony on two-storey buildings. No corner-timber interlock or Kashmiri carving yet. |
| Open-front artisan shops (6) | 🟡 | Kutch, Channapatna, Jaipur pottery, Madhubani, Dhokra, papier-mâché. Plus signed houses: Pattachitra, Chikankari, Bamboo & cane, Winter bakery. |
| Central square + Christmas tree | ✅ | Tree at (−5, −5) with ornaments, star and warm light. |
| Main stage beside the tree | ✅ | At (13, −3) facing the tree. The sightline hasn't been tested (VIS-02). |
| Market / artisan lane | ✅ | Lane south of the square with string lights. |
| International café | 🟡 | **Built 2 Dec 2026 (W05, READY_FOR_REVIEW):** 12 × 9 m Himalayan + European house with a glass gable, 19 seats inside, balcony on stilts with 10 seats over a stream trench, footbridge, spring screen, host balcony switch, Material Playground controls. Flat ground until the terrain milestone. |
| Hidden spring behind the café | ✅ | At (31, −38), behind the café (25, −22): pool, stream, footbridge, mossy rocks, bench. |
| Small spring bonfire | ✅ | At (37, −42). |
| Main forest bonfire | 🟡 | At (−22, −53) in a deodar clearing with an incomplete log ring. **Not elevated** (flat terrain). Walking time from the square not measured (NAV-05). |
| Community courtyard, Harsingar court, stargazing, forest trail | 🟡 | Reserved positions with "(coming)" labels. The Harsingar court has falling petals. |
| Art studio, poetry, bookshop, chess & carrom | 🟡 | Signed placeholder houses. |
| Entrance gate | ✅ | Welcome arch with string lights. |
| Himalayan terrain (slopes, elevation) | ⬜ | The ground is a flat plane. Paths are flat coloured strips. |
| Distant mountains, forest edge | ✅ | Low-poly cones; ~170 deodars (not instanced). |
| Golden dusk | ✅ | Static dusk sky and fog. No twilight or night arc. |
| Gentle snowfall | ✅ | 3,500 particles, updated on the CPU every frame (performance concern). |
| Location labels / readout | ✅ | Billboard labels + "You are at" readout. No map. |
| Data-driven location registry | 🟡 | `SHOPS`, `HOUSES`, `PLACES` arrays exist but don't follow the spec's schema. |
| Route graph / guidance | ⬜ | |
| Audio | ⬜ | |
| Quality tiers / reduced effects | ⬜ | |
| Asset provenance | ✅ (trivially) | No external assets are used; everything is procedural geometry. |
| Tests | ⬜ | No test framework is set up. |
| Version control | ✅ | Git repository with a baseline commit (30 Nov 2026). |

### Known issues observed in code (not yet fixed; no code changed)

1. ~~Not under version control.~~ Fixed 30 Nov 2026 (A0).
2. The camera can clip into buildings.
3. Collision only supports 90° building rotations.
4. ~700+ draw calls from the non-instanced trees, ornaments and string lights. Not measured on devices yet.
5. Snow is updated on the CPU every frame.
6. drei `<Text>` fetches its default font from the network, so it won't work offline. Fonts should be self-hosted.
7. The JS bundle is over 500 KB (warning).
8. Leftover template files: `src/App.css`, `src/assets/*`, the README, and the page `<title>`.
9. ~~Spec file double extension.~~ Renamed to `PRODUCT_SPEC.md`.

---

## 3. Phase A plan and status

This is the reordered roadmap; detail is in TECHNICAL_SPEC §12.

| Step | Description | Status | Verification |
|---|---|---|---|
| A0 | `git init`, `.gitignore` check, build check, baseline commit, baseline screenshots | ✅ except screenshots 🟡 | REG-03 ✅ (build). REG-01 🟡: headless capture blank; manual capture steps in `tests/baseline/README.md` |
| A1 | **Blender architecture experiment:** generator v1 (`house_2f`, `shop_open_front`, `cafe_international`), Poly Haven/ambientCG textures, dusk renders, GLB budget check; visual go/no-go | ⬜ needs a Blender install by the user | VIS-05, ASSET-05/06 |
| A2 | Vitest + Playwright (after dependency check); behaviour-preserving split of `App.tsx`; README | ⬜ | REG-01 (automated), REG-02…05 |
| A3 | Integrate A1 GLBs behind a flag; in-app review | ⬜ | VIS-05, PERF-02 |
| A4 | Location registry + route graph | ⬜ | LOC-*, NAV-01/02/05/06 |
| A5 | Terrain, plateaus, step-free routes | ⬜ | NAV-03/04/08/09 |
| A6 | Collision upgrade + camera collision | ⬜ | COL-*, CAM-* |
| A7 | Performance: instancing, GPU snow, quality tiers, fonts | ⬜ | PERF-* on the Dell laptop |
| A8 | Time-of-day arc | ⬜ | VIS-01/06 |
| A9 | Audio + café soundscape + adrak kutna (user records samples; listening panel) | ⬜ | AUD-*, ADK-* |
| A10 | Avatar spike (MakeHuman + Mixamo; needs a free Adobe account) | ⬜ | AV-* |
| A11 | Phase A acceptance | ⬜ | TESTING_BOOK §3 |

---

## 4. Later phases (backlog, not started)

- **Phase B ⏸:** avatar selection and outfits, sitting and gestures, activity directory (mock data labelled as demo), guided walking, shop interactions, Harsingar garland collection, wishes wall, photo capture, full sound zones, mobile control refinement, left-handed joystick.
- **Phase C ⏸:** Colyseus multiplayer, reconnect, LiveKit group voice/text, consent and moderation, hosts, live stage audio, queues and notifications, 3–4-friend test, then a 30–50-person pilot.
- **Phase D ⏸:** sellers, catalogue, delivery eligibility, checkout, orders, fulfilment.

---

## 5. Decisions

| ID | Decision | Status |
|---|---|---|
| D0 | Git initialised | ✅ 30 Nov 2026 |
| D1 | Stack approved for Phase A; validate each dependency before install | ✅ 30 Nov 2026 |
| D2 | Performance device: Dell Inspiron 15 3511 (i5-1135G7, Iris Xe, 16 GB) | ✅ 30 Nov 2026 |
| D3 | Spec renamed to `docs/PRODUCT_SPEC.md` | ✅ 30 Nov 2026 |
| D4 | Blender experiment moved to step A1 (visual-quality gate) | ✅ 30 Nov 2026 |
| D5 | Master layout: C-final (your concept drawing + the four design-review fixes, names from your place plan) | ✅ 1 Dec 2026 |
| D6 | Town Life category; new items and new ideas wait in a backlog at the end of the development map | ✅ 1 Dec 2026 |
| D7 | Leva (GUI for the developer-only Material Playground) approved: MIT, v0.10.1, React 18/19 peer (fine with React 19.3), ~677 KB unpacked, brings its own zustand v3 alongside our zustand 5. Loaded only by the lazy playground route; not in the production bundle | ✅ 1 Dec 2026 |
| D8 | gltf-transform 4.5.1 (npm devDependency) and KTX-Software 4.4.2 `toktx` approved; toktx files extracted to `%LOCALAPPDATA%\Programs\KTX-Software\4.4.2\bin` because the installer needs admin rights. Plaster stays out of the kit until a building needs it. The user's three looks (Heritage default) are the reusable presets | ✅ 1 Dec 2026 |
