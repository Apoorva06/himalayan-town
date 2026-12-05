# Progress — Himalayan Virtual Town

Last updated: **2 December 2026** • Current phase: **Phase A: first walkable prototype** • Milestone tracking: **`docs/DEVELOPMENT_MAP.md`** (73 milestones, which supersede the §3 step list) • F01 COMPLETED (approved 30 Nov 2026) • F02 COMPLETED (approved 30 Nov 2026) • V02.1 reference photos approved (pillar coverage thin) • F03 COMPLETED (user approved 30 Nov 2026) • F04 COMPLETED (user approved) • Gate G1 passed • V01 COMPLETED • V02 COMPLETED (detailed house + medium/distant LODs; budgets provisionally approved pending mobile testing) • Tree instancing (W11.1) COMPLETED (commit `a2d9845`; `88b51ff` holds only the worktree exclusions despite its message) • V03 COMPLETED (approved 1 Dec 2026: CC0 materials, Material Playground, house looks, snow, meshopt+KTX2 compression, gallery fix) • Master layout **C-final** COMPLETED (approved 1 Dec 2026): `docs/layout/MASTER_LAYOUT.md`; alternative A kept as `docs/layout/ALTERNATIVE_A.md` • Town Life backlog added at the end of the development map • C-final plan complete with final elevations, trees and water (2 Dec 2026) • Development map v2.1: next milestone **W00 C-final layout in the town (greybox)**, then S01 town-wide multiplayer; W05b Mountain Table and V03b house types in progress; V03c Chitti Ghar proposed • I am the only session on the project from 2 Dec 2026 • Further performance work deferred until new buildings and materials are integrated • Layout: fewer houses, more forest trail • **ML1 Shared material library, phase 1: committed after review (3 Dec 2026); ML1.10 fixes + ML2 textiles READY_FOR_REVIEW** (worktree `material-library`) • **Wishing ritual POC READY_FOR_REVIEW** (worktree `ritual`, 4 Dec 2026; `?ritual=1`)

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
| 2026-12-02 | V03b (worktree `v03b-house-types`, not committed): reference notes for four new house types; generator split into shared parts (`kathkuni/parts.py`) + one module per type; stone cottage, Kullu farmhouse with byre, granary, Koti-banal tower (approved exception), each with medium/distant versions, the three looks, per-house snow and meshopt+KTX2; variation (slate/shingle, gallery sides, seed sizes); playground house-type selector. V03b.11 (placement) left to the main session. **READY_FOR_REVIEW** | **Yes** (Blender tools, playground) | gallery house byte-identical (GLBs + atlases); `npm run check` ✅; validator 0 errors; budgets ✅. See TESTING_BOOK §13 (2026-12-02) |
| 2026-12-02 | V03b user review: hay as a real CC0 straw material (`straw` from Poly Haven `reed_roof_04`; **7th shared material approved by the user**), hay as haystacks and sheaves; stone stair kept; House type picker first in the playground panel and following script changes; dev-server watch fix for worktrees. **READY_FOR_REVIEW** | **Yes** (texture pipeline, library, generator, playground, `vite.config.ts`) | see TESTING_BOOK §13 (2026-12-02, review round) |
| 2026-12-02 | V03b user review 2 ("just a house and some hay"): two working-farm variants, `farmhouse_garden` (terrace beds of winter vegetables, path, apple crates) and `farmhouse_harvest` (maize, chillies, pumpkins); `farmhouse_a` kept as the plain base; reserved animal space `ANIMALS_01` (W11). Produce coloured per vertex on a new `produce` material: **8th shared material, approved by the user 2 Dec 2026**. **READY_FOR_REVIEW** | **Yes** (generator, library, playground, `vite.config.ts`) | see TESTING_BOOK §13 (2026-12-02, farm variants) |
| 2026-12-02 | V03b kitchen garden for best look at best performance: leafy crops as crossed alpha cut-out picture cards, textured cabbages, tilled soil with seedlings, one own-work 1K produce atlas (KTX2) in the approved `produce` material; haystack moved to the other side. Garden 2,876 triangles, one draw call for the vegetables; house 709,500 B compressed. **READY_FOR_REVIEW** | **Yes** (generator, compression, playground rig) | see TESTING_BOOK §13 (2026-12-02, kitchen garden) |
| 2026-12-03 | V03b slope-ready (user request 2 Dec): 1.5 m dry-stone foundation skirt on every type (all three versions), hidden footings under steps, stairs and ground props, `garden_slope` terraces stepping down a hill, `slope_ready` notes in `buildings.json`; gallery house hash changed on purpose (re-pinned). **READY_FOR_REVIEW** | **Yes** (generator, render.py, tests) | see TESTING_BOOK §13 (2026-12-03) |
| 2026-12-02/03 | **ML1 Shared material library, phase 1: READY_FOR_REVIEW (worktree `material-library`, not committed).** One library on top of the V03/V03b material system: catalogue data (`src/world/config/materials/catalogue/`), validation rules (colour spaces, resolution budget, OKLCH chroma band, override limits), lightweight town builders (`src/materials/`, MeshStandard; MeshPhysical only for glass; cheap anti-tiling and wax chunks), one texture cache, 22 materials (12 architecture, 10 decorative) + 6 emissive standards, per-venue mappings and load lists, textile schema for phase 2. New textures: floorboards and leather (Poly Haven CC0), 8 own-work procedural sets. Dev-only Material gallery `/?playground=1&gallery=1` (8 stations, swatch row, day/dusk/twilight + lanterns, side by side, town vs rich). Docs: `docs/materials/CATALOGUE.md` (generated), `MIGRATION.md`. Venues not migrated (their owners do it from MIGRATION.md) | **Yes** (new `src/materials/`, `src/playground/gallery/`, catalogue JSON, `tools/materials/`; small edits to `main.tsx`, `package.json`, `tools/textures/*`) | `npm run check` ✅ (unit 87/87), gallery headless check ✅ (0 errors, 120 screenshots, 42.5 MB GPU), asset audit 0 problems. See TESTING_BOOK §13 |
| 2026-12-03 | **ML1 committed after review (`1c508c7`); ML1.10 review fixes and ML2 textiles: READY_FOR_REVIEW (not committed).** Fixes: warm-amber window glow and orange fire after tone mapping (unit-tested with the ACES curve), neutral café glass, houses keep deodar at 5.4 m, softer lime-plaster patches, stone at near-real scale with a micro-normal layer and the gallery's rock as individual stones, deodar and structural timber on a new own-work weathered-deodar texture, `fft_noise` anisotropy bug fixed (all procedural sets regenerated). ML2: 9 textile materials (linen, cotton, Himalayan wool, Kullu-style border, Kashmiri sozni-style embroidery, dhurrie, Kashmiri pile carpet, cushion upholstery, Gaddi-style blanket) from 3 weave sets + 6 own-design patterns; per-map scale, whole-rug fit, fibre fuzz; venue mappings replace the duplicated canvas weave/rug/embroidery/shawl drawings; 5 new gallery stations + night view | **Yes** (catalogue, `src/materials/`, gallery, `tools/materials/textiles.py`, docs; one-line fix in `tools/textures/compress.py`) | unit 23/23 (library), tool tests 10/10, gallery check ✅ (0 errors, 171 screenshots, 54.8 MB GPU), `npm run check` see TESTING_BOOK §13 |
| 2026-12-04 | **Vegetation library round 1 READY_FOR_REVIEW** (worktree `trees`): shared Himalayan vegetation library (one library for the whole town). Reference photos (Wikimedia Commons, iNaturalist; study only) and flower season check (`docs/visual-references/`); Python generator (`tools/vegetation/`, no Blender) for deodar (young, 2 mature, temple-grove giant), blue pine (3), silver fir (3), wild cherry (4, sparse-to-moderate blossom); own-work foliage atlas, CC0 bark; shared snow/wind/lantern-glow materials, instancing with 3 LODs (billboards baked in the browser); separate dev-only vegetation playground `/?vegetation=1&round=1`. Not placed in the town (approval first) | **Yes** (new `src/world/vegetation/library/`, `src/playground/vegetation/`, one route line in `main.tsx`) | see TESTING_BOOK §13 (2026-12-04 VEG-R1) |
| 2026-12-04 | **Vegetation library round 2 READY_FOR_REVIEW**: chinar (3, bare, seed balls), Lombardy poplar (3), willow (weeping, pollard, young; bare), Himalayan viburnum (bare with buds; a sparse-blossom variant flagged, see SEASONS.md), cotoneaster with red berries (3), wild rose with hips (3), harsingar (2 + fallen flowers; poetic exception). Review scene `/?vegetation=1&round=2&view=stream`. Playground fixes: readiness waits for the requested scene, figure beside line-ups, line-up framing; only close plants cast shadows. Paired grove benchmark: shadows are the main cost | **Yes** (species data, playground, `field.ts`) | TESTING_BOOK §13 (VEG-R2, VEG-PERF) |
| 2026-12-04 | **Vegetation library round 3 READY_FOR_REVIEW**: sweet box (3), frosted fern (3), dry golden grass (3), moss on stone and mats (3), fallen pine cones / leaves / cherry petals (3), small bare shrubs (3). Litter lies on top of the snow (its snow catch is 0). Review scene `/?vegetation=1&round=3&view=floor`. All 53 items listed READY_FOR_REVIEW in `src/world/config/vegetation/review.json` and `docs/assets/VEGETATION.md`; nothing placed in the town | **Yes** (species data, review status file) | TESTING_BOOK §13 (VEG-R3) |
| 2026-12-04 | **Vegetation round 1 realism pass READY_FOR_REVIEW** (coordinator review): deodar repainted and rebuilt (deep blue-green to grey-green feathered sprays in overlapping drooping layers, horizontal pagoda tiers, broad flat-topped giant, nodding leader, soft snow pillows, branch collars and one bark scale against seams, greyer bark); blue pine with long drooping tufts at the branch ends and snow caught at the tuft tops; silver fir near-black, denser, narrower; cherry with finer florets in clusters, sparse-to-moderate, petals on the snow beneath; warm rim and backlight per light preset. Decisions applied: 2048 px atlas as the documented exception, shadows only within 25 m with blob shadows on the low profile, billboards baked on first far use. Grove bug was a stale-scene race (fixed: readiness compares the scene key). Under-canopy GPU timeouts fixed with a near-camera foliage fade. Review renders now read the WebGL canvas (compositor screenshots failed on the shared machine) | **Yes** (atlas, species data, generator, shaders, field, loader, playground, review tools) | TESTING_BOOK §13 (VEG-R1b) |

---

F03 known issue: at 390 px width the title runs under the Back to tour button (older layout; fix in P03).
| 2026-12-04 | **Wishing ritual proof of concept: READY_FOR_REVIEW** (worktree `ritual`). Approved creative direction recorded (`PRODUCT_SPEC.md` §4.1, pointers in DEVELOPMENT_MAP N07 / TL.7, tests RIT-01…13 in TESTING_BOOK §12.1). 33 Commons references (`docs/visual-references/wishing-ritual/`). Dev-only page `?ritual=1` (`src/ritual/`): spring reflection (planar on high tier, stylised mirror on low), procedural fir stand-in behind a swappable component, handwritten private wish ribbon (Kalam, OFL), carry → tie → light flower bud-to-bloom (2.6 s), instanced wishes (3 draw calls for any count, no light per wish), closing-ceremony wave, three lightings, FPS/draw-call/GPU-memory probe and capture script | **Yes** (new `src/ritual/`, dev-only route in `src/main.tsx`, font asset + manifest, tools, docs) | unit 102/102 (14 new), build ✅, lint exit 0, asset audit 0; laptop 216–571 fps for 0–500 wishes, 34 draw calls flat, lights 8 flat; phone not tested. See TESTING_BOOK §13 (2026-12-04) |
| 2026-12-04 | **Wishing ritual POC, review round: READY_FOR_REVIEW.** One walkable scene (fir and spring ~31 m apart along a path; WASD/arrows, click-to-walk, touch joystick, drag to look, wheel to zoom), hints and in-world prompts (E / tap), reflection camera at the spring, ribbon carried in hand, glowing tie-here spot on a reachable bough, light flower drifts up to a free spot anywhere on the fir. Privacy made visible: private ribbons folded to others with an "Only you can read this" tag; opt-in anonymous sharing with "Waiting for moderation", a dev "Approve as moderator" button and a "Wishes from the town" board (13 seeded EN/HI samples); "View as another visitor" toggle. Collapsible dev panel. Low-tier stylised reflection approved by the user | **Yes** (`src/ritual/`, tests, capture script, docs) | unit all pass, journey 8/8; laptop 62–232 fps; low tier with 4× CPU throttle 4–24 fps (regression, see TESTING_BOOK §13) |
| 2026-12-04 | **Wishing ritual POC, final round: READY_FOR_REVIEW** (user: "looks good", one last round before approval and integration). Bloom made visible: the camera eases in close to the glowing bud, follows it up, holds while it opens (now 4.5 s, petals one by one, swelling light, rising sparkles, grows 1.25×) and eases out to the whole fir; dev button "Replay bloom (close-up)". "Wishes from the town" board rebuilt as a carved deodar notice board with slate roof and snow cap, carved bilingual header, pinned paper and cloth slips that flutter and fade in turn, glow-only lantern | **Yes** (`src/ritual/`, new `Board.tsx`, tests, capture) | see TESTING_BOOK §13 (final round) |
| 2026-12-05 | **The square's two trees: READY_FOR_REVIEW** (worktree `xmas-tree`, branch `worktree-xmas-tree`; merged `worktree-ritual` into the vegetation branch first). User decision 5 Dec 2026: the Christmas tree and the wishing tree are two different trees. **Christmas tree** (`src/world/landmarks/xmasTree/`): the vegetation library's silver-fir generator as a hero specimen `xmasfir_hero` (16 m, ~9 m across, `inherits: silverfir`), Kashmiri papier-mâché baubles, crochet flowers and snowflakes, brass bells, felted pom-poms, carved wooden stars, kraft/cloth bundles, gifts, ground lanterns and a pierced brass topper, all in ONE BatchedMesh from a hand-painted canvas atlas; 460 warm fairy lights + topper + lantern halos in ONE Points draw with a slow shader twinkle; dry-stone and deodar surround with snow; carved "Christmas Tree" board; impostor baked with the ornaments for the far LOD; joins `closing.glow` with a gentle rise of its lights; no real light (one optional pool light as data). **Wishing tree** (`src/world/landmarks/wishingTree/`): hero wild cherry `wishcherry_hero` (~6.2 m, `inherits: cherry`) with the whole ritual: ribbons on the reachable low limbs, light-flowers anywhere on the tree, closing wave, carved "Wishing Tree · मन्नत का पेड़" board, stone kerb, anchors `wishing_tree.arrival` / `wishing_tree.tie_ring` / `wishes_board`, `tieHere()` + bus event `ritual.tieHere`. Ritual placement now takes real sample points (`TreeShape.samples`). Preview `?tree=1` (Christmas / Wishing / both, lights, snow, density, twinkle, 0–500 wishes, Make a wish, ceremony, Approve/Replace/Reject per element of each tree). PRODUCT_SPEC §4.1 and TESTING_BOOK RIT-05/RIT-16/XT-01/XT-02 updated (dated, additive) | **Yes** | unit 150/150, build ✅, lint exit 0, vegetation 12/12, asset audit 0; 27 renders; measurements in TESTING_BOOK §13 |
| 2026-12-05 | **Square trees, refinement round: READY_FOR_REVIEW.** Hero fir fuller and softer (61.7k close, 1.14 MB, own lifted needle material), 900 fairy lights (30 % inside the crown) with a stronger warm bounce, larger ornaments with a warm catch-light (dressed tree ≈ 112k, draw calls unchanged; **asset audit: the town's total 40 MB budget is 214 KB over because of the fuller fir; coordinator decided to keep the fir and raise the provisional total budget**; black `both-eye-level` re-shot with a black-frame retry in the capture tool; underside bulbs + low bounce added); wishing cherry 7 m and more upright; wish glow scales with the count (no blob at 500 or in the ceremony); wider tie ring. Square fit for V04 rev 2 (radius 11 m): sizes recorded in `src/world/config/xmasTree.json` and `wishingTree.json` (`squareFit`) | **Yes** | unit square-trees 19/19, build, renders (TESTING_BOOK §13) |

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
