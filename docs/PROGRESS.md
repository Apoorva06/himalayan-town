# Progress — Himalayan Virtual Town

Last updated: **2 December 2026** • Current phase: **Phase A: first walkable prototype** • Milestone tracking: **`docs/DEVELOPMENT_MAP.md`** (73 milestones, which supersede the §3 step list) • F01 COMPLETED (approved 30 Nov 2026) • F02 COMPLETED (approved 30 Nov 2026) • V02.1 reference photos approved (pillar coverage thin) • F03 COMPLETED (user approved 30 Nov 2026) • F04 COMPLETED (user approved) • Gate G1 passed • V01 COMPLETED • V02 COMPLETED (detailed house + medium/distant LODs; budgets provisionally approved pending mobile testing) • Tree instancing (W11.1) COMPLETED (commit `a2d9845`; `88b51ff` holds only the worktree exclusions despite its message) • V03 COMPLETED (approved 1 Dec 2026: CC0 materials, Material Playground, house looks, snow, meshopt+KTX2 compression, gallery fix) • Master layout **C-final** COMPLETED (approved 1 Dec 2026): `docs/layout/MASTER_LAYOUT.md`; alternative A kept as `docs/layout/ALTERNATIVE_A.md` • Town Life backlog added at the end of the development map • C-final plan complete with final elevations, trees and water (2 Dec 2026) • Development map v2.1: next milestone **W00 C-final layout in the town (greybox)**, then S01 town-wide multiplayer; W05b Mountain Table and V03b house types in progress; V03c Chitti Ghar proposed • I am the only session on the project from 2 Dec 2026 • Further performance work deferred until new buildings and materials are integrated • Layout: fewer houses, more forest trail • **Town animation system + ambient life: READY_FOR_REVIEW (4 Dec 2026, branch `worktree-animation`)**: playground `/?anim=1` • **Shared animation library P1–P4: READY_FOR_REVIEW (5 Dec 2026)**: gallery `/?anim=gallery`; P5 deferred by the user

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
| 2026-12-02 | **W05b The Mountain Table Khel Khilona (games café): floor plan APPROVED, 3D structure READY_FOR_REVIEW (not committed).** Floor plan approved with two rules (fireside armchairs in a half circle; open floor inside the entrance). Built from one data file (`src/world/config/mountainTable.json`): Kath-Kuni walls with real openings, snowy slate roof, carved door, porch with two benches, lanterns, five framed windows, hand-painted sign, stone fireplace, beams, rugs, lamps, shelves, chai counter, 22 seats in six areas, 8 anchors. Wall and furniture collision; indoor camera hides the roof. Old Chess & carrom placeholder removed. Two real lights only. Voice rules and hosting limits recorded. Awaiting the reference images for materials and details. 3 old baseline views differ because the café is in view: not updated | **Yes** (new files under `src/world/buildings/mountainTable/`, `src/world/config/`, `tests/`; edits to collision, Player camera, App, testMode, town, locations) | unit 76/76 ✅, plan checks 7/7 ✅, e2e mountain-table/smoke/settings 4/4 ✅, baseline 10/13 (3 expected differences). Details: `docs/cafe/MOUNTAIN_TABLE_PLAN.md`, `docs/TESTING_BOOK.md` §13 |
| 2026-12-04 | **Pagoda temple (inspired by Hadimba Devi): COMPLETED (user approved 4 Dec 2026), ready for town integration (not placed).** Flicker inside the shrine fixed: the dark interior box shared planes with the walls; now an inward-facing room set 12 cm in, reveals reach it. Other overlaps fixed: coping corners, window backings, wall-plate corners, gallery panels, crossing beam tops. Wood aged to grey-brown (not orange); pendants hand-varied, muted and raised above head height; paving slab variation; brass door studs and ring pulls; carved post collars; stone diya stand. Bell moved under the tie beam (rim 2.12 m, was in the walking path at 1.6 m). Interaction anchors `ANCHORS` (ring-bell, light-diya) in `src/world/config/temple.ts`, nothing wired. No new lights or dependencies. **Outstanding (shared systems):** site (`SITE` = null; V04 places it via an adapter), shared deodar trees, roof snow (town-wide pass), golden dusk lighting, ambient sound, bell/diya animation and sound (shared interaction phase), camera collision in the town rig (temple `COLLIDERS` ready), adoption of `prepareLibraryProp()` for the lantern | **Yes** (temple files only: `src/world/buildings/temple/`, `src/world/config/temple.ts`, `tools/temple-preview/`, `tests/unit/temple.test.ts`, new `tests/unit/zfight.ts`) | temple unit 20/20 ✅ (incl. z-fighting, headroom and anchor checks), preview typecheck ✅, lint warnings only; temple 31.9k triangles in 11 merged parts (landmark budget 60k); 44–63k for the whole preview scene with trees and figures; frame rate not measured (machine shared). Details: `docs/temple/README.md` |
| 2026-12-04 | **Town animation system, ambient life and avatar-animation plan: READY_FOR_REVIEW (not wired into the town).** `src/anim/`: one-hub scheduler (frame / 30 Hz / 10 Hz / distance tiers, quality caps, tab-hidden pause), town clock and shared `uTime`, one seeded town wind (vegetation hook `vegUniforms`), AmbientAnimator presets (`src/world/config/anim/ambient.json`), shader sway / flicker / cloth patches, GPU drift particles and flames. `src/events/`: the bus shared with sound (same names and `{pos, eventId, origin}` shape as the sound branch's `AUDIO_EVENTS`, 30 s id de-duplication, local-only blocking, `ceremony.glow` → `closing.glow` alias). Ambient life: lanterns (sway + emissive flicker), prayer flags / banner / curtain / shawl / pennant, pooled snow puffs (branches, roof edge), bonfire + angithi (flames, embers, smoke, coals, `fire.stoke` flare), incense, samovar and chai steam, a dusk bird flock, Mithu's data-driven idle (blink, look, tilt, preen, hop, tail flick, ruffle) with stand-in and bone adapters, and a pick-a-card stub firing `fortune.parakeet` / `fortune.pick` / `mithu.pick.end`. Avatar plan + a CC0 test (Quaternius, poly.pizza, no login): idle / walk / run / sit blended, foot speed 1.16 / 3.20 m/s, 498 KB GLB. Dev-only playground `?anim=1` with wind, gust, tier, time of day, toggles, event panel, stats and Approve / Replace / Reject (localStorage + `src/anim/review.json` via `/__anim-review`). No new dependencies, no lights added | **Yes** (new `src/anim/`, `src/events/`, `src/world/config/anim/`, `tools/anim/`, `tests/unit/anim-system.test.ts`; `src/main.tsx` dev route; `vite.config.ts` dev endpoint and worktree-safe watch) | build ✅ (playground absent from `dist`, main bundle 1,308.9 kB as before), lint ✅ (warnings only), unit 112/112 ✅ (27 new), asset audit 0 problems ✅; playground on the Dell laptop: anim CPU 0.10 ms high / 0.022 ms low, +50 draw calls, lights 5 constant, tab-hidden pause ✅, de-dup ✅, review endpoint ✅. FPS indicative only (shared GPU; later runs lost the WebGL context). Details: `docs/animation/ANIMATION_SPEC.md`, `AVATAR_ANIMATION_PLAN.md`, TESTING_BOOK §6.1, §13 |
| 2026-12-05 | **Shared animation library P1–P4: READY_FOR_REVIEW (not wired into the town).** Shared skeleton (Mixamo names) with anatomical channels that transfer across rigs; CC0 clip files (Quaternius via poly.pizza, no login) in `public/assets/animations/`; 60+ hand-keyed additive clips compiled per body (P1 human: breathing, greetings, namaste, clap, laugh, talk, listen, drink, point, sofa and cross-legged sitting, Nati placeholder; P3 café: ginger crushing, stirring, kettle and samovar pours, serving, coffee; P4 venues: santoor, guitar, bansuri, dhol, singing, poetry, storytelling, audience clap and Wah, bow, token, group Nati, Chitthi Ghar writing to posting, tarot, astrologer, games café, wish writing and ribbon tying, prayer, flowers, bell); objects (snowfall, snow cover, tree sway, chimney smoke, wind chimes, harsingar, bubbling chai, kettle, samovar, door, Mithu's full set, wish-to-light and wish-to-flower previews, tree light-up, lanterns lighting, bridge, temple bell and diya); state graph, prop sockets, event markers on townBus; dev-only gallery `?anim=gallery` with review, benchmark `&bench=N`. P5 (fairy, host) deferred by the user | **Yes** (`src/anim/library/`, `src/anim/gallery/`, `src/anim/life/`, `src/events/names.ts`, `public/assets/animations/`, manifest, `tools/anim/`, tests) | unit 128/128 ✅, lint ✅ (warnings), build ✅ (gallery absent), audit 0 ✅; bench 60 avatars 126 fps high, 2.0 ms anim CPU; low 0.28 ms. Details: `docs/animation/LIBRARY.md`, `PROGRESS.md`, `MIXAMO_DOWNLOADS.md`, TESTING_BOOK §13 |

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
| International café | 🟡 | A large two-storey house with a sign. No interior, seating or counter. |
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
