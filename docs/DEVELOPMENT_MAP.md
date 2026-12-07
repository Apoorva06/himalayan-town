# Master Development Map — Himalayan Virtual Town

Version 2.1 • 2 December 2026 (C-final layout, place designs and status update) • **10 layers • 73 parent milestones • numbered subtasks • 10 layer gates** • plus a backlog at the end (Town Life and new ideas)
Sources: `PRODUCT_SPEC.md`, `TECHNICAL_SPEC.md`, `TESTING_BOOK.md`, `PROGRESS.md`

## How this map works

- **Milestone** (e.g. `F02`): the unit of review, approval and commit (protocol in `CLAUDE.md`).
- **Subtask** (e.g. `F02.3`): a small, independently testable feature. Its "done when" column is its test checklist. A milestone becomes `READY_FOR_REVIEW` only when **every subtask has a recorded result**.
- **Layer gate** (`G1`…`G10`): after a layer's last milestone, the whole layer is tested and fixed **before the next layer starts**. Each gate checks:
  1. Build, lint, unit and e2e tests all green.
  2. Screenshot regression against the last approved baseline.
  3. FPS on the Dell at the standard poses, with no regression > 10%.
  4. The layer's TESTING_BOOK IDs re-run.
  5. Asset audit clean.
  6. User walkthrough and sign-off.
  7. Any fixes logged as `NEEDS_FIX` and re-tested.
- **+** marks a feature I added beyond the earlier lists.

**Statuses:**
- `PENDING`: not started.
- `IN_PROGRESS`: being built.
- `READY_FOR_REVIEW`: built and tested, waiting for the user.
- `PENDING_APPROVAL`: blocked on a user decision (e.g. a new dependency).
- `NEEDS_FIX`: the user reported issues.
- `APPROVED`: the user approved; docs and commit still to do.
- `COMPLETED`: approved, documented and committed.
- `SUPERSEDED`: replaced by another milestone (kept for the record).

**Applies everywhere:**
- **Phones (iPhone and Android, in the browser):** design for them from the start (size budgets, small screens, landscape first with usable portrait). Real-phone testing starts at V07; full testing is D03. Until a real-phone test is recorded, phone support is "not tested yet".
- Zero spend.
- Assets must be CC0, CC-BY, OFL, own work or Mixamo terms, each with a manifest entry.
- Each new library needs a licence/size/need check and approval before it is installed.
- Agreed creative decisions are never reversed.
- Performance device: Dell Inspiron 15 3511 (i5-1135G7, Iris Xe, 16 GB).

## Performance evidence (Dell laptop) and open uncertainties

Full reports: `docs/benchmarks/house-lod-report.md` and the tree section in it. Budgets in TECHNICAL_SPEC §9.2 are provisionally approved (30 Nov 2026), pending mobile testing.

- **Houses:** 40 detailed houses with automatic LOD alone run at a steady 60 fps (37–42 draw calls); houses are not the bottleneck.
- **Trees (W11.1, pulled forward on 30 Nov 2026):** instancing the 170 deodars cut the town's draw calls from 935 to 529 in the tour view and 230 to 104 while walking, with a visually identical picture (≤ 0.0013% of pixels changed). At 60 Hz the tour view's late frames fell from 12–15% to 2–3%.
- **Still open:**
- **Phones:** nothing has run on a phone yet. Phone budgets are unknown (first test V07.7; full matrix D03).
- **Other browsers:** Safari and Firefox are untested; all results are from Chrome 158.
- **Battery power and heat:** during the tree benchmark the laptop switched to battery, which slowed everything 2–3 times. Long sessions (20–30 min) and battery use are untested.
- **Noise:** the tour view varies by up to a third between identical runs. The user's own Chrome (29–33 processes) was open. Only paired, alternating runs are reliable comparisons.
- **Camera paths:** "town + N houses" runs see more of the town for bigger villages, so they mix house cost with town cost.
- **Benchmark page, not the town app:** the houses and LOD switching have not been put into the real town yet (V04). Switching was checked in still images, not while moving.
- **Missing features:** shadows, bloom, the V03 textures, terrain, more vegetation, avatars, sound and multiplayer will all add cost.
- **Compression and adaptive resolution:** only file sizes were measured; their visual impact is unverified (VIS-08 before adoption).
- **Remaining draw calls:** the tour view still makes 529 calls (budget 300), mostly from the placeholder houses and shops (one call per part), ornaments, string-light bulbs, labels and mountains.

## Development order

Updated 2 December 2026 for the approved C-final layout (`docs/layout/MASTER_LAYOUT.md`).

| # | Step | Status |
|---|---|---|
| 1 | **L1 Foundation** F01→F04 → **G1** | ✅ COMPLETED |
| 2 | **L2 Visual, first part:** V01 Blender, V02 Kath-Kuni house, V03 materials | ✅ COMPLETED |
| 3 | **Town plan:** C-final master layout with elevations, trees, Town Life, voice rules | ✅ COMPLETED (approved 1–2 Dec 2026; no milestone ID) |
| 4 | **W00 · C-final layout in the town (greybox):** every place as simple blocks at the approved positions and heights, behind a switch | **NEXT** (waiting for the go-ahead) |
| 5 | **Place designs in progress,** finished on the greybox one at a time: W05b The Mountain Table (in progress), V03b house types (in progress), V03c The Letter House — Chitthi Ghar (completed 5 Dec 2026, not yet in town), W05 International café (design round 3c), W09 Kashmiri hall (concept) | IN_PROGRESS |
| 6 | **S01 · Multiplayer foundation, town-wide:** guests see each other walk anywhere; reused by café tables, courtyard and bonfire. Sitting, cards, voice and chess build on it | PENDING (after W00) |
| 7 | **L2 Visual, second part:** V04 GLB into the town (READY_FOR_REVIEW 4 Dec 2026), V05 dusk lighting, V06 café street, V07 approval → **G2** | IN PROGRESS |
| 8 | **L3 Town** W01→W12 on the C-final layout, with **L4** P01–P04 alongside → **G3**, **G4 (part 1)** | PENDING |
| 9 | **L5 Audio** A01→A06 (including the ginger-crushing sound) → **G5** | PENDING |
| 10 | P05–P06 → **G4 (part 2)** | PENDING |
| 11 | **L6** S02→S07 → **G6** | PENDING |
| 12 | **L7** N01→N09 → **G7** | PENDING |
| 13 | **L8** E01→E07 → **G8** | PENDING |
| 14 | **L9** M01→M08 (no real checkout before fulfilment is validated) → **G9** | PENDING |
| 15 | **L10** D01→D07 → **G10** | PENDING |
| — | **Backlog:** Town Life additions and new ideas, checked at the end | PENDING |

---

# Layer 1: Foundation

### F01 · Git baseline and existing build verification — COMPLETED
Deps: — · Tools: git, npm · Known issues: build checked in place (the clean-clone check moved to F02.8). Commit `20b6271`.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| F01.1 | Initialise the git repo on `main` | Repo exists; identity set | — | COMPLETED |
| F01.2 | `.gitignore` covers secrets, `node_modules`, `dist`, raw assets, test outputs; `.gitattributes` sets LF | No ignored-class files staged | — | COMPLETED |
| F01.3 | Baseline build, lint and typecheck recorded (bundle 1,299 KB / 366 KB gzip) | All exit 0 | REG-03 (partial) | COMPLETED |
| F01.4 | Baseline commit; clean tree | `git status` empty | — | COMPLETED |

### F02 · Modular code structure — COMPLETED
Deps: F01 · Tools: vitest, @playwright/test (validate) · Known issues: resolved; Playwright renders the scene. Lesson: `src/index.css` is required (full-height, zero-margin layout); removing it shifted the canvas and the regression test caught it. Vitest needs `scripts/vitest.mjs` on Windows (lowercase drive-letter bug). Approved by the user on 30 Nov 2026.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| F02.1 | Validate Vitest + Playwright (licence, size, need); install after approval | Report approved; installed as dev dependencies | — | COMPLETED |
| F02.2 | Sample unit test + e2e smoke test with a **non-blank canvas** check (pixel variance) | `npm test` and `npm run test:e2e` green | REG-01 | COMPLETED |
| F02.3 | Test-only URL flag (`?test=1`): freezes snow, flames and auto-rotate; fixed camera poses | Deterministic frames; no effect without the flag | REG-01 | COMPLETED |
| F02.4 | Baseline screenshots at 7 poses (tour, entrance, square→tree, square→stage, lane, café, spring, bonfire) | PNGs committed and reviewed | REG-01 | COMPLETED |
| F02.5 | Split `App.tsx` into the TECHNICAL_SPEC §4.1 modules with no behaviour change | Build and lint pass | REG-03 | COMPLETED |
| F02.6 | Regression check after the split | Diff ≤ 1% per pose; manual walk, tour and joystick unchanged | REG-02, REG-04, REG-05 | COMPLETED |
| F02.7 | Remove template leftovers; set the page title; write a real README (setup, run, limitations) | DOC-01 checklist met | DOC-01 | COMPLETED |
| F02.8 | **+** Clean-clone check: `git clone` into a temp folder → `npm ci && npm run build` | Exit 0 | REG-03 | COMPLETED |
| F02.9 | **+** npm scripts `test`, `test:e2e`, `check` (build + lint + test) | `npm run check` green | — | COMPLETED |

### F03 · Central world configuration — COMPLETED
Deps: F02 · Tools: zustand (validate) · Known issues: today's `SHOPS`/`HOUSES`/`PLACES` arrays don't follow the spec's schema.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| F03.1 | Types: `Location`, `RouteNode`/`RouteEdge`, `SoundZone`, `Activity`, `AssetEntry` | Typecheck passes | — | COMPLETED |
| F03.2 | `locations.ts` with all 17 spec IDs (reserved included) | All present, no duplicates | LOC-01 | COMPLETED |
| F03.3 | Layout-rule tests: no bonfire in the square; stage beside the tree; community hall separate (≥ 30 m); spring behind the café | Unit tests pass | LOC-03 | COMPLETED |
| F03.4 | Colliders, spawn point and building placement derived from config | Screenshots unchanged | REG-02 | COMPLETED |
| F03.5 | Labels and the "You are at" readout driven by the registry; reserved places say "(coming)" | Visual check | LOC-02 | COMPLETED |
| F03.6 | Settings store + settings panel shell (quality tier, reduced motion, volume placeholders), persisted | Survives reload; keyboard accessible | A11Y-01, A11Y-03 | COMPLETED |
| F03.7 | **+** Dev-only debug overlay (colliders, location bounds, coordinates) | Toggle works; excluded from the production build | — | COMPLETED |

### F04 · Free asset pipeline and licensing — COMPLETED
Deps: F01 · Tools: Python 3.10, standard library only (Pillow and pygltflib not needed) · Known issues: `public/favicon.svg` (appears to be the starter template logo) and the unused `public/icons.svg` have no provenance and sit outside the audited folder

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| F04.1 | Folder convention: `assets-src/` (raw, git-ignored), `public/assets/` (served) | Documented in the README | — | COMPLETED |
| F04.2 | `assets.manifest.json` schema + licence allowlist (CC0, CC-BY-4.0, OFL, own-work, mixamo, pixabay); NC/ND/unknown blocked | Schema validated | ASSET-02 | COMPLETED |
| F04.3 | `check_assets.py`: missing, orphan, licence and budget checks + fixture tests | Fails on each bad fixture; passes when clean | ASSET-01, ASSET-02 | COMPLETED |
| F04.4 | `ATTRIBUTION.md` generator | Output matches the manifest | ASSET-03 | COMPLETED |
| F04.5 | `budgets.json` (sizes, tris, texture dimensions, audio) | Used by the audit | PERF-05 | COMPLETED |
| F04.6 | **+** `tools/requirements.txt` + venv instructions | Fresh venv runs the audit | — | COMPLETED |
| F04.7 | **+** Licence snapshot procedure: URL, date and a saved copy of each licence page in `assets-src/licences/` | Procedure documented | ASSET-02 | COMPLETED |

### G1 · Foundation gate — COMPLETED (30 Nov 2026)
`npm run check` green; screenshots match; clean-clone build; audit passes on an empty manifest; user sign-off.

---

# Layer 2: Visual Quality Experiment

### V01 · Install and configure Blender — COMPLETED
Deps: F04 · Tools: Blender LTS (user installs), glTF Validator (free) · Known issues: Blender 5.2.5 LTS installed. `gltf-validator` approved and installed.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V01.1 | User installs Blender LTS; version pinned in `tools/blender/README.md` | `blender --version` recorded | — | COMPLETED |
| V01.2 | **+** Wrapper script that finds Blender and runs scripts headless | One command works from the project root | — | COMPLETED |
| V01.3 | `hello.py` exports a cube GLB | File passes the glTF validator | ASSET-05 | COMPLETED |
| V01.4 | Determinism: two runs produce the same geometry hash | Hashes equal | ASSET-06 | COMPLETED |

### V02 · Generate authentic Kath-Kuni house — COMPLETED
Deps: V01 · Tools: Blender Python (bpy) · Known issues: side galleries floated past the back wall (found in the V03 review; fixed under V03.14, 1 Dec 2026); LOD0 file 1,276 KB and the LOD1+LOD2 file 1,211 KB are over the 400 KB compressed download budget until compression is adopted (V03.5–V03.6); at the 55 m switch the distant windows still look slightly brighter than the medium ones; switching checked in still images only; not yet in the town or on a phone

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V02.1 | **+** Reference board: Kath-Kuni / Kashmiri reference images (Wikimedia Commons, reference only, not shipped) | User agrees on the target look | VIS-05 | COMPLETED |
| V02.2 | `params.py` dataclasses + `buildings.json` variants with seeds | Variants build | ASSET-06 | COMPLETED |
| V02.3 | Stone plinth (0.5–0.9 m) + alternating stone/timber courses | Visual check | VIS-05 | COMPLETED |
| V02.4 | Interlocking corner timbers protruding 5–12 cm (the key signature) | Visible at 10 m | VIS-05 | COMPLETED |
| V02.5 | Upper timber storey + projecting gallery with railing | Visual check | VIS-05 | COMPLETED |
| V02.6 | Slate roof (gable/hipped), 0.6–0.9 m overhang, ridge, snow cap, chimney | Visual check | VIS-05 | COMPLETED |
| V02.7 | Small deep-reveal windows; door | Visual check | VIS-05 | COMPLETED |
| V02.8 | Anchors: `SIGN_ANCHOR`, `WINDOW_GLOW`, `LANTERN_*`, `SMOKE_*`, `SEAT_*`, `DOOR_*` | Present in the GLB | — | COMPLETED |
| V02.9 | LOD1 (~40% of LOD0’s tris or less) + budgets | LOD0 ≤ 25k tris for this detailed house (`house-detailed`, user decision 30 Nov 2026; other buildings stay ≤ 12k); 1 MB file target checked after compression (V03.6) | ASSET-05 | COMPLETED |
| V02.10 | **+** Medium (LOD1) and distant (LOD2) versions; fine detail baked into one 1024 px texture from LOD0 (own work). Window bars, frames and gallery pillars kept as shapes so windows match LOD0 | LOD0 unchanged; LOD1 4,423 tris, LOD2 572, 1 draw call each; 2.7% / 2.3% of pixels change at the 25 m / 55 m switches | ASSET-05, LOD-01, LOD-02 | COMPLETED |
| V02.11 | **+** Benchmark 10 / 20 / 40 houses with automatic LOD on the Dell; recommend a measured budget | Report written; no visual reduction without approval | PERF-02, PERF-03, PERF-05 | COMPLETED |

### V03 · Apply realistic stone, timber and slate textures — COMPLETED (approved 1 Dec 2026)
Deps: V02, F04 · Tools: Poly Haven (CC0), Blender's Python for image processing, Leva (approved 1 Dec 2026, playground only), @gltf-transform/cli 4.5.1 and KTX-Software 4.4.2 `toktx` (approved 1 Dec 2026; toktx extracted to a per-user folder, no admin) · Known issues: the 25 m switch (detailed → medium) changes 4.0–5.3% of pixels with the user's looks (2.6% with heavy snow; V02 plain colours: 2.7%), mostly roof snow on modelled slates vs a flat roof; textures become ready ≈0.2 s later with KTX2 (browser transcoding); the glTF validator build warns about `image/ktx2` (standard KHR_texture_basisu); phone not tested. Plaster (CC0, downloaded) is left out of the kit until a building needs it (user decision 1 Dec 2026). Scope extended by the user on 1 Dec 2026: Material Playground (V03.7–V03.9), house looks, snow, lighting preview, LOD consistency (V03.10–V03.13)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V03.1 | Download the CC0 set: stone wall, deodar timber, slate, carved wood, plaster, snow, forest ground; licence verified; manifest entries | Audit passes. 11 Poly Haven sets (`tools/textures/fetch.py`), licence PDFs in `assets-src/licences/2026-12-01_*.pdf`; 66 manifest entries (JPEG + KTX2); audit 0 problems | ASSET-01, ASSET-02 | COMPLETED |
| V03.2 | Resize to 1K/2K; pack ORM maps | Power-of-two sizes. 2K kept in `assets-src/textures/2k`, 1K served; ORM = AO / roughness / 0 (`tools/textures/process.py`) | ASSET-04 | COMPLETED |
| V03.3 | World-scale box UVs (~512 px/m) | No visible stretching. Per-face planar UVs in metres, grain along the beams (`kathkuni/uv.py`); flat faces ≤ 0.18% stretch. Texel density is now set per look (the user's scales) | VIS-05 | COMPLETED |
| V03.4 | Shared material library across the kit | ≤ 6 shared materials + `WINDOW_GLOW` (`src/world/config/materials/library.json`) | PERF-02 | COMPLETED |
| V03.5 | Validate and install gltf-transform + toktx; optimise with meshopt + KTX2. **Configurable** (off / on, quality level); adopt only after a side-by-side visual check | Chosen from a 6-way comparison: meshopt + KTX2 ETC1S (download −22%, texture GPU memory 80 → 20 MB, 0.11% of pixels change close up). `src/world/config/compression.json`; report `docs/benchmarks/v03-compression-report.md`. Adoption in the town waits on the user's VIS-08 approval | ASSET-04, VIS-08 | COMPLETED |
| V03.6 | Budget check | GLB ≤ 1 MB (shared textures excluded): LOD0 560,504 B (24,385 tris), far 735,624 B: pass (after the V03.14 gallery fix) | ASSET-05, PERF-05 | COMPLETED |
| V03.7 | **+** Material schema and registry (kind → parameter definitions → builder); presets with import sanitising; unit tests | New kinds register without other changes; unit tests pass | — | COMPLETED |
| V03.8 | **+** Procedural wear in the shader (ageing, cracks, knots, scratches, moss, moisture, sun-bleaching, snow) instead of extra texture downloads | Visible in the playground; no extra maps | VIS-05 | COMPLETED |
| V03.9 | **+** Developer-only Material Playground (`/?playground=1`, dev server only), Leva through a schema adapter, A/B split, resets, presets, stats | Main bundle unchanged (1,308,819 B); 14/14 scripted interactions; e2e 11/11 | REG-02 | COMPLETED |
| V03.10 | **+** Reusable house looks from the user's own settings: Heritage House (default), Warm Welcoming House, Winter Cottage (`src/world/config/materials/houses.json`), values copied exactly; the user's other presets kept; subtle per-house seed variation (seed 0 = exactly as approved) | Unit test compares every value with `presets/user-current.json` | VIS-05 | COMPLETED |
| V03.11 | **+** Snow settings separate from looks: coverage with none/light/moderate/heavy, thickness, distribution, edge softness, ledges; town-wide setting with per-house overrides (`snow.json`, `snow.ts`) | Two houses with the same look show different snow; old slate snow carried over | VIS-04 | COMPLETED |
| V03.12 | **+** Lighting preview: golden dusk, blue twilight, starry night (warm amber windows); daylight labelled developer inspection only | Renders of all four | VIS-01 | COMPLETED |
| V03.13 | **+** Medium and distant versions repainted live from a baked material-weights atlas, so looks, variation and snow match all three detail levels (1 draw call each) | Each look rendered at both switch distances; 55 m switch ≤ 0.36% of pixels | LOD-02 | COMPLETED |
| V03.14 | **V02 geometry fix found in the V03 review (NEEDS_FIX, 1 Dec 2026):** the left and right galleries ran 0.85 m past the back wall with no joists under them, so they floated. They now stop at the back wall's plane and are closed by a railing bay, a post against the wall, the deck edge and the head beam; the end pillars' capitals stop at the head beam's end. A diagonal joist and strut sit under each front gallery corner. The roof eaves still cover the galleries. Same rule in all three versions (`House.gallery_span/gallery_ends/gallery_corners`). All other parts of the house are unchanged from V02 (section-by-section comparison; the V02 gallery's random numbers are replayed so the roof slates don't shift) | Nothing past the back wall beyond the 4.5 cm beam profile (was 0.98 m); LOD0 24,597 → 24,385 tris; LOD1 4,423 → 4,407; LOD2 572 → 580 | VIS-05, ASSET-05, ASSET-06 | COMPLETED |

### V03b · Additional house types — READY_FOR_REVIEW (V03b.1–10; V03b.11 placement by the main session)
Deps: V02, V03 · Tools: Blender (existing generator), V03 material library, looks, snow and compression · User review 2 Dec 2026: **hay gets a real straw material, approved as a 7th shared material (exception to the ≤ 6 rule)**: Poly Haven `reed_roof_04` (CC0) as `straw`; hay is now loose haystacks round a pole and tied sheaves, not boxes; the farmhouse's solid stone stair stays as it is; the House type picker moved to the top of the playground panel. Known issues: the reference notes for the cottage and the granary rest on thin sources; not yet in the town (V04) or on a phone · Added 2 Dec 2026 at the user's request (types chosen 1 Dec 2026), done **before V04**. One Koti-banal tower is an approved exception to PRODUCT_SPEC's "one- and two-storey buildings" (1 Dec 2026).

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V03b.1 | Reference notes per type (cottage, farmhouse with byre, granary, Koti-banal tower): links + key proportions and details, nothing copied into the repo | User approves the reference notes. `docs/references/houses/types.md` (2 Dec 2026): Wikipedia, Sahapedia, WHE report 150 (Koti-banal numbers), Chehni Kothi, Down To Earth; thin sources flagged (cottage, granary) | — | READY_FOR_REVIEW |
| V03b.2 | Generator split into shared parts (walls, openings, roof, gallery, stair) + a `type` parameter; each type in its own module | Existing gallery house builds **byte-identical** (same hash): `kathkuni/parts.py` + `house.py`/`cottage.py`/`farmhouse.py`/`granary.py`/`tower.py`; `house_2f_a_lod0.glb` sha256 `cf7f6cf7…`, `_far.glb` `d985a943…`, compressed 560,504 / 735,624 B, all unchanged | ASSET-06, REG-02 | READY_FOR_REVIEW |
| V03b.3 | **Stone cottage**: single storey, low and wide, deep-set small windows, firewood stack, chimney | LOD0/1/2 build; renders reviewed. LOD0 11,585 tris | ASSET-05, VIS-05 | READY_FOR_REVIEW |
| V03b.4 | **Kullu farmhouse**: open stone byre/store below (hay, baskets, wooden gate), living floor above via outside stair and balcony | As above. User review 2 Dec 2026 ("just a house and some hay"): two working-farm variants added, `farmhouse_garden` (terrace beds of winter vegetables, path, apple crates) and `farmhouse_harvest` (maize, chillies, pumpkins), both with a reserved animal space (`ANIMALS_01`, W11); produce coloured per vertex on `produce`, the 8th shared material (approved by the user 2 Dec 2026); `farmhouse_a` kept as the plain base. Slope-ready (2 Dec 2026): every type has a 1.5 m dry-stone foundation skirt below the ground line (all three versions), hidden footings under steps, stairs and ground props, `garden_slope` terraces stepping down a hill, and a `slope_ready` note per variant in `buildings.json`; the gallery house's geometry changed on purpose (new pinned hash). Kitchen garden reworked for look and speed (2 Dec 2026): crossed alpha cut-out picture cards, textured cabbages and soil from one own-work produce atlas; garden 2,876 triangles, one draw call for the vegetables. Solid stone stair to the balcony (kept, user 2 Dec 2026); haystack round a pole and tied sheaves in the new `hay` material; LOD0 21,065 tris, compressed 478,556 B | ASSET-05, VIS-05 | READY_FOR_REVIEW |
| V03b.5 | **Granary**: small raised timber store on a stone/timber base, carved door; cheap enough to repeat in clusters (instancing-ready) | As above. LOD0 6,167 tris, one mesh per shared material, 512 px atlas | ASSET-05, PERF-02 | READY_FOR_REVIEW |
| V03b.6 | **Koti-banal tower**: 3–4 storeys of stone and timber, top gallery, steep slate roof; one landmark | As above. 4 storeys, 14.4 m, gallery all round on joists and corner struts, raised entrance by stone stair; LOD0 31,965 tris | ASSET-05, VIS-05 | READY_FOR_REVIEW |
| V03b.7 | Variation: slate or wooden-shingle roof, gallery on 0–3 sides, seed-based small differences; no two neighbours alike | Renders of 3 seeds per type (`tools/blender/variations.json`, `docs/renders/v03b/variations/`) | VIS-05 | READY_FOR_REVIEW |
| V03b.8 | All types use the V03 material library, the three looks, per-house snow, the weights-atlas LODs and meshopt+KTX2 compression | Looks and snow match at all 3 LODs (playground captures, `docs/renders/v03b/playground/`) | LOD-02, ASSET-04 | READY_FOR_REVIEW |
| V03b.9 | Budgets (provisional, compressed LOD0): granary ≤ 0.3 MB, cottage ≤ 0.8 MB, farmhouse ≤ 1 MB, tower ≤ 1.5 MB; textures shared | Budget check passes (see TESTING_BOOK §13, 2026-12-03, with the slope-ready skirt): granary 160,892 B, cottage 284,616 B, farmhouse 479,460 B (garden variant 712,444 B, harvest variant 879,728 B), tower 732,100 B | ASSET-05, PERF-05 | READY_FOR_REVIEW |
| V03b.10 | Playground: house-type selector so each type can be reviewed with looks, snow and lighting | Playground checks pass. "House type" is the first control (open folder *Choose house*), follows `?type=` and script changes. Also fixed: `vite.config.ts` watch ignore matched every file of a server started inside a worktree, so such a server never saw edits | — | READY_FOR_REVIEW |
| V03b.11 | Placement proposal on the C-final layout (doc only): which type goes where and why | User approves the placement | LOC-03 | PENDING |

### ML1 · Shared material library, phase 1 — REVIEWED and committed (3 Dec 2026, `1c508c7`); review fixes READY_FOR_REVIEW
Deps: V03 (textures, playground material system, compression), V03b's library additions (hay, produce) · Tools: Poly Haven (CC0) via `tools/textures/`, Blender's Python (numpy) for own-work procedural maps, KTX-Software `toktx`, Playwright (existing) · Approved by the user 2 Dec 2026 (visual direction: dreamy, cinematic, intimate, culturally authentic, semi-realistic). Worktree `material-library`. Phase 2 = textiles (schema declared here). Known issues: the gallery's FPS is a headless reading, not a full-screen benchmark; venues are not migrated yet (MIGRATION.md is the plan; each venue's owner migrates)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| ML1.1 | Inventory of the venues' materials and duplicates (café, Mountain Table, Chitthi Ghar, Kashmiri concept, props) | Mapping table per venue | — | READY_FOR_REVIEW |
| ML1.2 | Catalogue schema and data (`src/world/config/materials/catalogue/`: textures, materials, emissive, venues, textiles placeholder) with validation (`src/materials/rules.ts`) | Validation finds no problem; broken entries are rejected | unit | READY_FOR_REVIEW |
| ML1.3 | Architecture set: aged deodar, dark structural timber, polished walnut and honey furniture wood, weathered exterior wood, floorboards (new, CC0), dry-stone and plain rock, laid and cleft slate, mud plaster, lime-washed plaster (own work over the CC0 clay) | In the gallery under three lights | VIS-05 | READY_FOR_REVIEW |
| ML1.4 | Decorative set: antique brass, aged copper, wrought iron (own-work hammered metal), parchment, glazed and earthen ceramic, clear and frosted glass, candle wax (cheap translucency), leather (new, CC0) | As above | VIS-05 | READY_FOR_REVIEW |
| ML1.5 | Shared emissive standards: window glow (+ dim), lamp flame, candle flame, fairy lights, fire, with companion lights and sky multipliers | Kit WINDOW_GLOW unchanged (unit test) | unit | READY_FOR_REVIEW |
| ML1.6 | Standards: real-world scale (scale notes when > 2x from the scan), colour spaces (KTX2 headers checked), resolution budget (1024 / 512 / 256, files checked), chroma band (OKLCH, documented), anti-tiling, one texture cache, KTX2, per-venue load lists, GPU memory measured | Unit tests pass; asset audit 0 problems | unit, ASSET-01..05 | READY_FOR_REVIEW |
| ML1.7 | Lightweight town builders (`src/materials/`): MeshStandard / MeshPhysical (glass only) + optional cheap anti-tiling and wax chunks; rich playground variant for comparison | FPS of town vs rich measured | PERF-02 | READY_FOR_REVIEW |
| ML1.8 | Material gallery (`/?playground=1&gallery=1`, dev only): wall corner, floorboards, table with brass lamp and ceramics, window with clear and frosted glass, candle, leather chair, parchment on a desk, slate roof edge, hearth, fairy lights, swatch row; day / dusk / twilight + lanterns; side by side | Headless check: no errors, screenshots of every material under 3 lights | REG-02 | READY_FOR_REVIEW |
| ML1.9 | Docs: `docs/materials/CATALOGUE.md` (generated), `docs/materials/MIGRATION.md` | Written | — | READY_FOR_REVIEW |
| ML1.10 | **Review fixes (3 Dec 2026):** window glow warm amber after tone mapping at dusk, twilight and night (`#ff7f1e` x 1.1; the kit's `#ffb648` x 2.2 rendered cream); café glass neutral with the glow behind; houses keep deodar at 5.4 m; lime plaster's worn patches softened and broken up (larger macro variation, rotated detail blend); stone at near-real scale (dry-stone 2.0 m, scan 2.5 m) and crisper (micro-normal layer), plain rock as individual stones; deodar and dark structural timber on a new own-work weathered-deodar texture (raised grain, checks, knots, adze marks, silvering) instead of furniture veneers; `fft_noise` anisotropy fixed (it stretched features across the intended axis: candle drips and glaze runs ran sideways) and all procedural sets regenerated | Unit test with the renderer's ACES curve (hue 25–42°, saturation ≥ 0.55); gallery screenshots incl. night | unit, VIS-05 | READY_FOR_REVIEW |

### ML2 · Shared material library, phase 2: textiles — committed (`656be6a`); follow-up ML2.7–ML2.11 READY_FOR_REVIEW
Deps: ML1 · Tools: Blender's Python (numpy) for own-design procedural maps, toktx, Playwright (existing) · Requested 3 Dec 2026. Venue migration is planned for V04. Known issues: fringes are left to the venues; one rug size (2.0 x 1.4 m, larger rugs repeat the design); FPS readings headless and noisy

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| ML2.1 | Weave relief sets (own work, 512): plain (linen, cotton), 2/2 twill (wool), knotted pile (carpets) at real thread scale | Seamless (unit test); in the gallery | unit | READY_FOR_REVIEW |
| ML2.2 | Own-design patterns: Kullu-style border band, Kashmiri sozni/aari-style field (paisleys, chinar leaves, vines, raised stitches), Himalayan dhurrie and Kashmiri pile rug (whole rugs), cushion lattice, Gaddi-style blanket check | Reviewed renders; no motif copied | VIS-05 | READY_FOR_REVIEW |
| ML2.3 | 9 textile materials (linen, cotton, Himalayan wool, Kullu border, sozni, dhurrie, Kashmiri pile, cushion upholstery, woollen blanket) with colourways; per-map scale (`mapMetres`), whole-rug fit, cheap fibre-fuzz rim | Catalogue valid; palettes in the textile band | unit | READY_FOR_REVIEW |
| ML2.4 | Venue mappings replace the duplicated canvas weave/rug/embroidery/shawl drawings and the Kashmiri carpet; load lists updated | MIGRATION.md tables; download and GPU per venue | — | READY_FOR_REVIEW |
| ML2.5 | Gallery stations: cushions on a bench, rugs on floorboards, blanket over a chair, shawl on a rail, embroidered panel (+ linen, cotton) under the three lights | Headless check: no errors, screenshots | REG-02 | READY_FOR_REVIEW |
| ML2.6 | Docs: CATALOGUE (textiles section) and MIGRATION updated | Written | — | READY_FOR_REVIEW |
| ML2.7 | **Follow-up (4 Dec 2026):** Kashmiri embroidery reads as real sozni/aari work: dense motif coverage, satin fills following each motif and aari chain outlines in the normal map, raised height, silk roughness on stitches and a MeshPhysical sheen | Before/after renders at dusk and night, close up and at 2 m | VIS-05 | READY_FOR_REVIEW |
| ML2.8 | Shared rug fringe (`createRugFringe`, `rug-fringe`): every venue's rugs end the same way; one merged mesh per rug | Unit test on the geometry; renders | unit | READY_FOR_REVIEW |
| ML2.9 | Rugs in three sizes per design (runner, medium, large), each its own drawing at real motif spacing | Unit test; renders | unit | READY_FOR_REVIEW |
| ML2.10 | Named band exceptions in the catalogue and validator; Kashmiri crimson-dark documented as the first | Unit tests (only that material and tint, within its own limit, with a reason) | unit | READY_FOR_REVIEW |
| ML2.11 | Dreamy pass: textiles and woods judged under warm lantern and fire light at dusk and night (lanterns at every station); fibre fuzz and sheen tuned; the house presets unchanged | Renders at dusk and night; per-venue download and GPU within about 10% | VIS-05 | READY_FOR_REVIEW |
| ML2.12 | **Realism pass (4 Dec 2026):** sozni as a jaal (ogee trellis) with a different kairi per cell, chinar at the nodes, muted vegetable dyes in three tonal steps per motif, raffal/pashmina twill ground with fuzz; three colourways (oatmeal, charcoal, maroon; one normal and ORM); plain wool heathered, stronger weave and fuzz, cushion piping and tufting in the gallery | Before/after renders at dusk and night, close up, 1.5 m and 2 m; per-venue sizes within 0.3% | VIS-05 | READY_FOR_REVIEW |
| ML2.13 | **No transmission in town assets:** `prepareLibraryProp()` replaces transmissive glass with plain transparency at load; the asset audit fails on `KHR_materials_transmission`. The kerosene lantern's re-export waits until `public/assets/models/props/` is committed on main | Unit tests (helper 5, audit 1) | unit, ASSET-01 | READY_FOR_REVIEW |

### V03c · Chitti Ghar (letter and poetry cottage) — PROPOSED, awaiting approval
Deps: V03 · Tools: Blender, `tools/venue-preview`, V03 materials · Floor plan and subtasks: [chitti_ghar/FLOOR_PLAN.md](chitti_ghar/FLOOR_PLAN.md) · Proposed 2 Dec 2026. Needs the user's approval of the larger footprint (8.8 × 6.4 m instead of C-final's 4.5 × 5 m) and of its place in the build order relative to V03b. Not started.
### V03c · The Letter House — Chitthi Ghar — COMPLETED (approved 5 Dec 2026; writer, town mount and cost follow-ups open)
Deps: V03 · Tools: the procedural kit of The Mountain Table, V03 Heritage materials, Poly Haven CC0 models, Kalam and Tiro Devanagari Hindi (OFL), Blender 5.2 cloth simulation · Site: the final layout's artisan street (8.65, 37.2, −71.6°) · Built as a self-contained module with its own preview (`tools/chitthi-preview/`), not yet mounted in the town. Report: [chitti_ghar/BUILD_REPORT.md](chitti_ghar/BUILD_REPORT.md)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V03c.1 | Floor plan on the final-layout site, 8 visitor seats + writer | Plan checks pass | LOC-01 | COMPLETED (16/16) |
| V03c.2 | Shell: Kath-Kuni walls, carved door and windows, deep front roof over a porch, slate, snow, icicles, chimney | Renders reviewed | VIS-05 | COMPLETED |
| V03c.3 | Interior: writer's desk, letter wall, writing corners, postcard rack, fireplace and seating, window display | Renders reviewed; walk check | VIS-05, COL-04 | COMPLETED (walk 3/3) |
| V03c.4 | Signs with real fonts: carved main sign, signature board, invitation board, signpost + pillar postbox at the street mouth | Texts tested exactly | VIS-05 | COMPLETED |
| V03c.5 | Resident writer: the shared town character at `writerSeat` (placeholder hidden by default) | Shared character system exists | AV-01 | PENDING |
| V03c.6 | Mount in the town (Town.tsx, rotated colliders, signpost; switches ownSnow, ownFire + fireAnchor, interiorLights, cullDistance) | Town integration | REG-02, COL-04 | PENDING |
| V03c.7 | Cost follow-up: a lighter curtain for distance, measure on the Dell and a phone | Measured on devices | PERF-02 | PENDING |
| V03c.8 | Refinement pass (2 Dec): sign hierarchy, fewer signs, flowers, organic stones, softer light | Renders reviewed | VIS-05 | COMPLETED |
| V03c.9 | Third pass (4 Dec): final-layout site, shared-library materials, writing corners, layered light, integration switches, rendering cost cut | Renders reviewed | VIS-05, PERF-02 | COMPLETED |
| V03c.10 | Final visual refinement (4 Dec): letter wall with real envelopes, seals, stamps, notes and photos; muted Himalayan rugs; lime plaster vs dark timber; desk glare; contact shadows; clear glass; shared `heritageInterior` materials | Before/after renders | VIS-05 | COMPLETED |
| V03c.11 | Fabric and chair correction (5 Dec): cloth-simulated tied-back curtains and Kullu shawls (shared library models, `textiles.ts`, `FabricProps.tsx`); chairs rebuilt as jointed walnut furniture with fitted cushions; matching visitor pair | Renders reviewed; unit 9/9 | VIS-05, PERF-02 | COMPLETED |

### V04 · Everything into the town (`?town=new`) — READY_FOR_REVIEW (4 Dec 2026, worktree `v04-town`)
Deps: V03, V03b, ML1/ML2, approved master layout E v2 (`docs/layout/final_layout.json`) · Tools: three's GLTFLoader + KTX2Loader + meshopt decoder (no new dependency), Playwright (existing) · Pre-approved by the user ("decide by your mind"). The new town is opt-in: `/?town=new` (placement tool: `/?town=new&edit=1`, dev server only); the original town stays the default until approval. Known issues: FPS readings are headless and were taken while other sessions loaded the laptop (paired runs in TESTING_BOOK §13); the four venues are dev-only untracked copies in the worktree (not committed; greybox without them); no terrain heights (W01) or new trees (W11); entrance gate, host and garland later.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V04.1 | Self-host decoders in `public/decoders/basis/` (meshopt is bundled) | No CDN requests for decoders; production build loads KTX2 | ASSET-07 | READY_FOR_REVIEW |
| V04.2 | Data-driven building list `src/world/config/townBuildings.json` (+ `townGround.json`: roads, square, areas) generated by `tools/layout/export_town.py` from the approved layout: id, kind, house type or venue, x/z, rotation, footprint, look, snow override; validated by `layout.ts` | 25 buildings, positions equal the layout (unit test) | LOC-01..03, unit | READY_FOR_REVIEW |
| V04.3 | House loader: compressed V03b GLBs (5 placed types in `public/assets/models/houses/`), per-house LOD (25 m / 60 m x type scale, 10% hysteresis), instancing per (type, look, level, material), weights-atlas repaint of LOD1/LOD2, per-house snow (instanced attribute) and colour variation, greybox while loading or on failure | Draw calls per house type = its material count at LOD0, 1 at LOD1/2, shared by every house of the type and look | LOD-02, PERF-02, unit | READY_FOR_REVIEW |
| V04.4 | Lightweight look materials (stock MeshStandardMaterial + library textures, one shader for all looks and slots; cheap snow dusting) instead of the playground surface shader | One program for every look; looks match by eye | PERF-02, VIS-05 | READY_FOR_REVIEW |
| V04.5 | Colliders for every building (oriented footprint boxes at their own angle) and venue (the venue's own walls, furniture and rules, carried to its spot); camera rooms for walk-in venues | Unit tests; cannot walk into buildings | COL-04, unit | READY_FOR_REVIEW |
| V04.6 | Venue adapters (café, Mountain Table, Chitthi Ghar, Kashmiri hall + courtyard) by `import.meta.glob`: present = venue at its spot, missing or failing = greybox | All four drawn from the dev copies; simulated 404 falls back | REG-04 | READY_FOR_REVIEW |
| V04.7 | Placement tool `?town=new&edit=1` (dev only): click or list select, gizmo or keys, turn, look, snap, undo, Save (dev middleware writes the JSON), Copy JSON | Save endpoint validated; absent from `dist/` | unit | READY_FOR_REVIEW |
| V04.8 | `?town=new` switch, loaded on demand; default town unchanged | Baseline e2e | REG-02 | READY_FOR_REVIEW |
| V04.9 | Dreamy pass: golden dusk / blue twilight / starry night (gradient sky, stars, horizon fog), amber window glow (library standard, sky factors), lanterns along the organic roads with halos, light director (5 real lights follow the camera among 48 sources), chimney smoke on cottages, farmhouse and gallery houses, gentle snow, instanced bulb strings | Renders in `docs/renders/v04/` | VIS-01, VIS-06 | READY_FOR_REVIEW |
| V04.10 | Loading: town shown once models, textures and venues are in and every shader compiled in one pass (no hitch while walking); "Lighting the lanterns…" meanwhile | Program count constant after reveal | PERF-02 | READY_FOR_REVIEW |
| V04.12 | **+** Merge with the committed venues (4 Dec 2026): Kashmiri hall + courtyard and temple from main, Mountain Table + International café + town camera from `cafes-camera-integration`; adapters switched to them (Chitthi Ghar stays a dev copy until committed); temple placed beside the stargazing terrace; 90° rotation lock for the two cafés (their camera spaces) | Light walk constant at 5; placement, fallback, unit and audit tests | REG-04, PERF-02 | READY_FOR_REVIEW |
| V04.13 | **+** Town arrangement (5 Dec 2026, user's spatial brief): research of Himachali settlements, agreed rules (one valley direction ±15°, hamlets 2–4 m, five protected views, commercial visibility), a reversible suggested arrangement with pockets, terraces/walls/steps (W01 data), tree slots (W11 data), stream and trails; placement-tool overlays and buttons; House of Fortune adapter | Rules unit-tested; review images; walkable on the dev server | LOC-03, NAV-01 | PROPOSED (awaiting the user's review) |
| V04.11 | Signs at `SIGN_ANCHOR` | Deferred: no house in the layout carries a sign; venues bring their own | — | DEFERRED |

### V05 · Golden dusk lighting and lantern glow — PENDING
Deps: V04 · Tools: @react-three/postprocessing (validate)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V05.1 | Dusk keyframe: sun, sky, fog, hemisphere, directional | Mood review | VIS-01 | PENDING |
| V05.2 | Window glow emissive level | Warm, not blown out | VIS-06 | PENDING |
| V05.3 | Lanterns and string lights as emissive meshes; ≤ 8 dynamic point lights | Light count verified | PERF-02 | PENDING |
| V05.4 | Bloom on the High tier only | Off on Low and Medium | VIS-06, VIS-07 | PENDING |
| V05.5 | **+** Colour management check (sRGB output, tone mapping consistent with Blender renders) | Side-by-side review | VIS-05 | PENDING |
| V05.6 | Readability of paths and goods at dusk | Reviewer agrees | VIS-01 | PENDING |

### V06 · Create one beautiful café street — PENDING
Deps: V05 · Tools: Blender generator, Pillow, Poly Haven HDRI

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V06.1 | `cafe_international`: now built procedurally in the app (W05, 2 Dec 2026); a Blender/GLB version only if needed later | Budgets met | ASSET-05 | PENDING |
| V06.2 | Kashmiri carved door kit piece | Visual check | VIS-05 | PENDING |
| V06.3 | Procedural pinjrakari lattice alpha mask (our own asset) | Manifest marks it `own-work` | ASSET-02 | PENDING |
| V06.4 | `shop_open_front` with counter and goods | Visual check | VIS-05 | PENDING |
| V06.5 | Street dressing: woodpile, lanterns, benches, handwritten signs (Kalam), chimney smoke anchor | Visual check | VIS-05 | PENDING |
| V06.6 | Blender look-dev renders at dusk / twilight / night | 6 renders reviewed | VIS-05 | PENDING |
| V06.7 | Street assembled in-app on the café lane | Walkable; collisions correct | COL-04, NAV-10 | PENDING |

### V07 · Approve visual quality and performance — PENDING
Deps: V06 · Tools: r3f-perf (validate)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| V07.1 | Dev-only performance overlay | Excluded from the production build | — | PENDING |
| V07.2 | FPS: 60 s scripted walk on the Dell (Chrome + Edge), median and 5th percentile | Median ≥ 30 on Medium (target) | PERF-03 | PENDING |
| V07.3 | Draw calls and tris at 8 poses | ≤ 250 calls, ≤ 600k tris | PERF-02 | PENDING |
| V07.4 | Cold-cache load time at 10 Mbps | Recorded (≤ 8 s target) | PERF-04 | PENDING |
| V07.5 | Kath-Kuni checklist review (ideally including someone who knows Himachal) | Checklist complete | VIS-05 | PENDING |
| V07.6 | Decision recorded: go / iterate / change approach | In PROGRESS | — | PENDING |
| V07.7 | **First real-phone test** (user, over the local network): appearance, FPS, joystick, screen fit, 20-minute heat and battery check. Phone model recorded. Done before the V07.6 decision | Results recorded | INP-02, INP-03, PERF-03, PERF-06 | PENDING |

### G2 · Visual gate — PENDING
Full regression; the dusk look approved; Dell performance within budget; rollback flag works; user sign-off.

---

# Layer 3: Physical Town
*(W00 comes first; S01 follows it. See the development order.)*

### W00 · C-final layout in the town (greybox) — PENDING (next)
Deps: F03, approved C-final layout · Plan: `docs/layout/MASTER_LAYOUT.md`, data in `tools/layout/review.py` · Known issues: the Chitti Ghar floor plan still needs approval; building shapes are placeholders.

A plain-block version of the whole approved town that can be walked, so distances, heights and sightlines are judged before detailed building work. Single-player; activity spots are stored as data for multiplayer later.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W00.1 | C-final data into `src/world/config/`: places, buildings, areas, route graph, square outline, heights (generated from `tools/layout/review.py`, one source) | Config matches the plan: positions, sizes, 0 dead ends | LOC-01…03, NAV-01 | PENDING |
| W00.2 | Switch `?town=cfinal`; today's town stays the default until the user approves the walkthrough | Default screenshots unchanged | REG-01…02 | PENDING |
| W00.3 | Greybox blocks: each building at its footprint and storey height, labelled; the square, street, pockets and lanes as paved shapes | Screenshot checklist | VIS-03 | PENDING |
| W00.4 | First terrain: pure `heightAt` with the final C-final heights (TECHNICAL_SPEC §5.1), paths graded evenly | Main routes ≤ 8.3%; places flat ≤ 2% | NAV-03, NAV-04, NAV-09 | PENDING |
| W00.5 | Collision from the blocks; every place reachable on foot | All public places reachable | NAV-02, COL-04 | PENDING |
| W00.6 | Activity spots as data: queues (Chitthi Ghar, Fortune cabin), seats, open-mic spot, voice venues (TECHNICAL_SPEC §6.4), Town Life cart spots | Names and counts tested | LOC-02 | PENDING |
| W00.7 | An honest info card per place ("Open mic: sign-up opens at events"); no fake queues or numbers | Every place has a card | T09 | PENDING |
| W00.8 | Trees: clear the 6 in the way; placeholder chinars and spring screen | No tree on a path or plot | VEG-01 | PENDING |
| W00.9 | Names: "You are here" readout and labels use the C-final names; visitor map positions | Readout test passes | LOC-03 | PENDING |
| W00.10 | Keep the Mountain Table model (W05b) at its C-final spot; other places stay blocks | Model sits on its plot | COL-04 | PENDING |
| W00.11 | Walkthrough on the Dell: every loop walked, times recorded at 2.2 and 4.5 m/s, FPS at the standard poses | Recorded in TESTING_BOOK §13 | NAV-05, PERF-02 | PENDING |
| W00.12 | User walkthrough; on approval C-final becomes the default town | User sign-off | T08, T11 | PENDING |


### W01 · Terrain, hills and flat gathering spaces — READY_FOR_REVIEW
Deps: F03 · Tools: own Python generator (standard library), own 16-bit PNG reader; no new dependency · Built 5 Dec 2026 on the approved layout revision 2 (worktree `terrain`), behind `?terrain=1` (`/?town=new&layout=suggested&terrain=1`); the flat town is unchanged without the flag. Levels toned down on the user's guidance (moderate slopes; venues level with or above the square): see `docs/terrain/README.md`. **Two variants (user, 5 Dec 2026):** A moderate (default) and B moderately steeper (trial: square +3.1, bonfire +5.0, temple +7.0, stars +8.0, tower knoll +9.5), both generated and committed, `&terrainVariant=A|B` plus a dev toggle; side-by-side comparison in `docs/renders/terrain/compare/`. Temple set into the slope in both (stepped irregular base, boulders, no tall fill wall). Known issues: the café balcony's view east is screened by the stream's forest-side trees; in B the temple has a 3.5 m cut wall on its uphill (west) side below the stargazing terrace; the tour camera is not terrain-aware.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W01.1 | Pure `heightAt(x,z)`: base rise toward the north + noise outside the corridors (generated heightfield, `tools/terrain/build_terrain.py`; runtime `src/world/terrain/heightfield.ts`) | Unit tested | NAV-09 | READY_FOR_REVIEW |
| W01.2 | Plateaus (pads) from the layout with soft banks and dry-stone walls; levels toned down: gate 0, square +1.8, café +2.5, spring +2.5, hall +2.7, bonfire +3.5, stars +5.0, temple +4.6, tower knoll +6.4 | Slope ≤ 2% inside each plateau | NAV-04 | READY_FOR_REVIEW |
| W01.3 | Terrain mesh: 4 core tiles at 0.5 m (1 m low tier), a 2 m ring and an 8 m far landscape (valley, ridges, mountains) with skirts | No seams; good FPS | PERF-02 | READY_FOR_REVIEW |
| W01.4 | Player, camera and props follow `heightAt` (houses, venues, shops, stage, landmarks, lanterns, forest, slots, the shared stream) | Nothing floating or sunken | NAV-09, CAM-02 | READY_FOR_REVIEW |
| W01.5 | **+** Snow ground material from CC0 textures (library snow, setts, flagstones, forest floor, rock, macro variation) | Visual check | VIS-05 | READY_FOR_REVIEW |

### W02 · Roads, pathways and connecting lanes — PENDING
Deps: W01

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W02.1 | Route graph data from C-final: main / secondary / trail edges (W00.1) | Graph valid | NAV-01 | PENDING |
| W02.2 | Reachability and loops (few dead ends) | All public places reachable | NAV-02 | PENDING |
| W02.3 | Corridor flattening; main routes step-free | Gradient ≤ 8.3% | NAV-03, A11Y-06 | PENDING |
| W02.4 | Path splat material: snow / packed earth / stone paving | Paths match the routes | VIS-05 | PENDING |
| W02.5 | Distances: square → bonfire 40–60 m (C-final: 58 m); spring only via the café rear | Unit tests pass | NAV-05, NAV-06 | PENDING |
| W02.6 | **+** Snow-edge blending and footprints along paths (decals, Medium/High tiers) | Visual check | VIS-07 | PENDING |
| W02.7 | **+** Richer forest trail (user decision 30 Nov 2026: fewer houses, more trail). **Route agreed in C-final:** lower trail bonfire → stars, and the hidden scenic trail with five discoveries | Route built as planned; 4 trees cleared | NAV-02 | PENDING |
| W02.8 | **+** Arrival portal and welcome garden: host spot, map, shawl colours, angithi and benches (C-final) | Visual check | VIS-05 | PENDING |

### W03 · Central square and Christmas tree — PENDING
Deps: W02, V07

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W03.1 | Paved, flat square plateau, **C-final outline 18.5 × 19.5 m (317 m²)**, edged by the stage, The Mountain Table, the art studio and two north buildings; **no bonfire** | Rule test passes | LOC-03 | PENDING |
| W03.2 | Himalayan fir tree model with handmade ornaments ~~(Blender)~~ *(5 Dec 2026: built from the vegetation library's silver-fir generator as the hero `xmasfir_hero`, ornaments procedural and instanced; `src/world/landmarks/xmasTree/`, preview `?tree=1`)* | Budgets met | ASSET-05, XT-01, XT-02 | READY_FOR_REVIEW |
| W03.3 | Tree lighting (one point light + emissive ornaments) *(5 Dec 2026: fairy lights, topper and lanterns as one glow layer with no real light; the one optional pool light is data in `xmasTree.json` → `lightSource`)* | Light budget kept | PERF-02, XT-02 | READY_FOR_REVIEW |
| W03.4 | Landmark visibility from every lane mouth and the entrance | Screenshot checklist | VIS-03, NAV-10 | PENDING |
| W03.5 | Reserved spots for the wishing wall and photo point | In config | LOC-02 | PENDING |
| W03.6 | **+** Separate wishing tree beside the main stage (user decision 5 Dec 2026): a mature wild cherry (`wishcherry_hero`) carrying the whole wishing ritual (§4.1); component `WishingTree`, anchors `wishing_tree.arrival`, `wishing_tree.tie_ring`, `wishes_board`; V04 places the slot | Ritual tests on the real cherry pass | RIT-16 | READY_FOR_REVIEW |

### W04 · Professional music stage — PENDING
Deps: W03

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W04.1 | Open wooden stage (Kath-Kuni language) beside the tree | Visual check | VIS-05 | PENDING |
| W04.2 | Flat audience area | Slope ≤ 2% | NAV-04 | PENDING |
| W04.3 | Sightline: tree does not block it from 5 audience points | Ray test passes | VIS-02 | PENDING |
| W04.4 | Stage lights and string lights | Light budget kept | PERF-02 | PENDING |
| W04.5 | **+** Stage sound-source and performer anchors | In config | — | PENDING |

### W05 · International Café — READY_FOR_REVIEW (built in the app, 2 Dec 2026; not committed)
Deps: W02, V06 · **Built ahead of both on the user's go-ahead (2 Dec 2026), like W05b:** the ground is still flat, so the stream is cut as a trench and the balcony stands over it on stilts; heights are re-checked when the terrain exists (W01–W02). Design: `docs/cafe/v3c/` (approved with changes). Build: `src/world/buildings/internationalCafe/`, data `src/world/config/internationalCafe.json` (written by `tools/cafe/export_config.py`).

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W05.1 | Walkable café interior, **no communal table** (2 Dec 2026): stream-bay window seat (4), tables by the glass, armchairs by a bukhari, café table, window tables, piano: 19 seats | Can walk in and out | COL-04, CAFE-01 | READY_FOR_REVIEW |
| W05.2 | Coffee counter with an **audio anchor** (for the grinder, the espresso machine and cups; the café serves coffee, not chai: 5 Dec 2026) | Anchor in config | — | READY_FOR_REVIEW (anchor only; no sound yet) |
| W05.3 | `SEAT_*` anchors on all seats | Count matches the seats | AV-03 | READY_FOR_REVIEW (29 ids in the data; sitting needs P05) |
| W05.4 | Rear door and path to the spring, over the footbridge | Route exists | NAV-06, CAFE-02 | READY_FOR_REVIEW |
| W05.5 | Smaller cafés: **superseded** by W05b The Mountain Table Khel Khilona (C-final merged the games and card cafés) | — | — | SUPERSEDED |
| W05.6 | **+** Warm interior lighting (no extra point lights beyond the budget) | Within budget | PERF-02 | READY_FOR_REVIEW (2 lights; town total 8 of 8) |
| W05.7 | **+** Balcony on visible timber stilts at floor level: five tables for two, every seat at the safe open railing (toe board), south-west edge rail so it is entered only by its door | Collision tests | CAFE-01 | READY_FOR_REVIEW |
| W05.8 | **+** Stream from the spring past the café: a trench in the ground, calm 2.2 m reach beside the balcony, low shore, retaining wall; level footbridge (1.8 m); water seen from every bay and balcony seat; spring hidden by shrubs and rocks | View and route tests | CAFE-02, CAFE-03, NAV-06 | READY_FOR_REVIEW |
| W05.9 | **+** Forest trees cleared from the stream, its banks, the bridge path and a view corridor east | No tree there | CAFE-04 | READY_FOR_REVIEW |
| W05.10 | **+** Mountain view checked in 3D from a balcony seat | Peaks visible | Visual check | READY_FOR_REVIEW (placeholder mountains; recheck with terrain) |
| W05.11 | **+** Reserved spots: steaming cups, open books, shawls; barista and attendant standing spots | On furniture; no route blocked | CAFE-05 | READY_FOR_REVIEW (positions only) |
| W05.12 | **+** Soft stream sound near the window seats | Audible at the bay, not at the spring | AUD (new) | PENDING (audio milestones) |
| W05.13 | **+** Material Playground: the café as a subject (`?playground=1&subject=cafe`), driven by the house slots, plus café finishes (glass, lamps, interior, balcony, water) with reset, export and import | Edits show live; values cleaned | CAFE-06 | READY_FOR_REVIEW |

### W05b · The Mountain Table Khel Khilona (games café) — IN_PROGRESS
Deps: W02 (flat ground is enough for the structure pass) · Plan, checks and screenshots: [cafe/MOUNTAIN_TABLE_PLAN.md](cafe/MOUNTAIN_TABLE_PLAN.md) · Data: `src/world/config/mountainTable.json` · Started 2 Dec 2026 at the user's request. **Order agreed 2 Dec 2026:** visuals first; the town-wide multiplayer foundation (S01/S02, reused by the café tables, the courtyard and the bonfire) comes next; sitting, cards, voice and chess follow. This replaces the separate game café and Chai & cards ideas: one building, not two.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W05b.1 | Floor plan: 22 seats in six areas, fireside conversation circle round a tea table, open floor inside the entrance, porch and benches, no terrace; every seat reachable with 22 seated adults, 1.1 m aisles to every area | All plan checks pass | LOC-01, COL-04 | APPROVED (2 Dec 2026); fireside and spacing revised in the second review, READY_FOR_REVIEW |
| W05b.2 | Exterior structure: Kath-Kuni stone and timber courses, snowy slate roof, carved door with open leaves, porch with two benches, lanterns, amber windows, hand-painted sign | Screenshots reviewed | VIS-05 | READY_FOR_REVIEW |
| W05b.3 | Interior structure and furniture: beams, stone fireplace, rugs, pendant lamps, shelves, chai counter, boards on the tables | Screenshots reviewed | VIS-05 | READY_FOR_REVIEW |
| W05b.4 | Wall and furniture collision; every one of the 22 seats can be reached with all seats taken | Unit test uses the app's own `blocked()` | COL-04 | READY_FOR_REVIEW |
| W05b.5 | Indoor camera: closer and higher, hides the roof, ceiling and porch roof, walls in the way drop to a stub | Screenshots; walking test | CAM-01 | SUPERSEDED by W05b.8c (roof now hidden only in the optional Overhead view) |
| W05b.6 | Eight anchor points kept in the data file for later (chai maker, attendant, fire, kettle, cups, cards, chess, wind) | Names and count tested | — | READY_FOR_REVIEW |
| W05b.7 | Two real lights only (fire, room); lamps and lanterns glow without lighting | Within the 8-light budget | PERF-02 | READY_FOR_REVIEW |
| W05b.8b | **Second review (2 Dec 2026):** real-world dimension checks and a test crowd of 22 seated adults; circulation fixed by a layout search; matte wood and stone; cream embroidered textiles; fireside conversation circle and tea table; large wall map and boxed postcard deck; wooden plaques; "Chai, Games & Good Company" board; sign clear of porch snow; floating labels hidden while walking (setting + Nearby line); natural card-built firs | Screenshots; unit and plan checks | LOC-01, COL-04, VIS-05, A11Y | READY_FOR_REVIEW |
| W05b.8c | **Third review (3 Dec 2026):** town-wide camera (Close default, First person, Overhead; V and a "View" button; saved), roof hidden only in Overhead indoors, camera kept out of walls, roofs and ceilings everywhere; dark-screen bug fixed; test crowd at avatar size and solid; walkthrough before and after | Unit camera tests; walkthrough with no frames inside geometry | CAM-01, COL-04 | READY_FOR_REVIEW |
| W05b.8d | **Completion check (3 Dec 2026):** camera clear of lamps, boards and tall furniture; avatar screen share 8.6%; softer light; name boards for both games; cost measured (draw calls, triangles) | Unit tests; walkthrough; shots | CAM-01, PERF-02, VIS-05 | READY_FOR_REVIEW (frame rate still needs a quiet machine) |
| T1 | **Smooth town camera (4 Dec 2026):** door approach blend, look through doorways, sticky swing, turn look-ahead, eased move-out, small lamps pass the arm | Unit tests (door crossings, turning); both cafés' walkthroughs | CAM-01, CAM-02 | READY_FOR_REVIEW |
| T2 | **Far-away interior detail, town-wide (4 Dec 2026):** per-venue distances, lit-window cards, dead band, cross-fade, full inside; lantern transmission removed | Unit tests; before/after shots and perf from identical spots; walk between cafés | PERF-03, VIS-06 | READY_FOR_REVIEW |
| T1b | **Camera polish after town assembly** (agreed 4 Dec 2026, once every building and door is placed): door-post wedge (camera at the eyes up to 6 frames turning), diagonal exit grazing a jamb (2.5 → 0.55 m dip), chimney-breast niche, ~0.7 m entry step on slow samples | `camera-transitions.test.ts` extended to every door in town; both cafés' walkthroughs | CAM-02 | PENDING |
| W05b.8 | Visual refinement: CC0 models for furniture and objects, carved frames, soft roof snow, garlands, Himalayan rugs, signature tables, fireplace corner (guided by the user's two reference photos; see `cafe/MOUNTAIN_TABLE_VISUALS.md`) | Screenshots reviewed; frame rate on a quiet machine | VIS-05, PERF-02 | READY_FOR_REVIEW (frame rate still to be measured cleanly) |
| W05b.9 | Sit at all 22 seats (`SEAT_*` ids are in the data) | Alignment ≤ 5 cm | AV-03 | PENDING (needs P05) |
| W05b.10 | Card engine and the two decks (Strangers to Stories, Postcards from Somewhere), at least 40 cards each in a separate data file | A game completes | T10 | PENDING (needs the multiplayer foundation) |
| W05b.11 | Per-table voice, mute and block | Rules in TECHNICAL_SPEC §6.4 | VOI-03, T13 | PENDING (S04, S07) |
| W05b.12 | Chess, then Ludo if time allows | A game completes | T10 | PENDING (N06) |
| W05b.13 | **+** Reserved for later: chai maker, attendant, card shuffling and sipping gestures; fire, kettle, cups, cards, chess and wind sounds | Anchors exist (W05b.6) | — | PENDING (Town Life backlog) |

### W06 · Artisan market and shops — PENDING
Deps: W02, V07 · Note (user, 30 Nov 2026): fewer plain filler houses for now; places listed in the spec stay

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W06.1 | Kit types: open-front, carved boutique, covered textile stall, working studio | Budgets met | ASSET-05 | PENDING |
| W06.2 | Shops placed from config: **6 craft shops lit as "Opening soon"** (story sign, preview, Notify me) along the artisan street; gifts, poetry and art have their own places in C-final | Matches the registry | LOC-01 | PENDING |
| W06.3 | Distinct product displays and handwritten signs | Visual check | VIS-05 | PENDING |
| W06.4 | Mingling space outside each shop; paths not blocked | Collision walk passes | NAV-08 | PENDING |
| W06.5 | **+** Signature details: portrait easel and seat, poetry desk with ink, hanging shawls, toy-shop spinning tops (animated) | Visual check | VIS-05 | PENDING |
| W06.6 | **Fortune cabin** (live stall at the naula pocket): tarot and astrology "for fun", visible queue with a "Now serving" board, private one-to-one voice inside | Visual check; queue spot in data | VIS-05, VOI-03 | PENDING |

### W07 · Forest clearing and main bonfire — PENDING
Deps: W02 · Known issues: walk time not measured yet.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W07.1 | Deodar clearing on an elevated plateau (**+5 m above the gate, +3.2 above the square**) with a view toward the town | Visual check | NAV-04 | PENDING |
| W07.2 | Incomplete ring of logs and benches (gap invites people in) | Visual check | — | PENDING |
| W07.3 | Fire shader, flicker light, smoke | ≤ 1 dynamic light | PERF-02 | PENDING |
| W07.4 | Chai counter | Visual check | — | PENDING |
| W07.5 | Walk from the square: 58 m (26 s at 2.2 m/s, 13 s at 4.5 m/s) | Stopwatch matches the plan | NAV-05 | PENDING |

### W08 · Hidden spring and smaller bonfire — PENDING
Deps: W05 · Tools: CC0 water normal map

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W08.1 | Spring pool and the stream with its wide calm reach and footbridge, as in the café design (round 3c); water material (scrolling normal map) | Visual check | VIS-05 | READY_FOR_REVIEW (prototype, 4 Dec 2026: `docs/stream/README.md`) |
| W08.2 | Mossy rocks, footbridge, secluded seats | Visual check | — | PENDING |
| W08.3 | Small bonfire, distinct from the main one | Visual check | — | PENDING |
| W08.4 | Behind the café and hidden from the square's sightline; quiet-zone marker | Rule test passes | LOC-03, NAV-06 | PENDING |

### W09 · Kashmiri community performance hall — PENDING (venue concept exists)
Deps: W02, V06 (Kashmiri carved kit pieces) · Concept: `tools/blender/kashmiri_courtyard.py` (mehfil hall + kahwa forecourt, one 15 × 23 m venue; browser preview in `tools/venue-preview/`) · Position: as in the user's drawing (approved 2 Dec 2026), west side between the bookshop and the bonfire, entered from the south at (−31, −21.5); references in `docs/visual-references/05-kashmiri-hall/`.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W09.1 | Design brief from the user's reference images (form, carving, colours, layout) | Brief approved by the user | VIS-05 | PENDING |
| W09.2 | Hall building via the Blender generator: Kashmiri carved wood, khatamband ceiling, pinjrakari windows, step-free entrance | Budgets met; matches the brief | VIS-05, ASSET-05 | PENDING |
| W09.3 | Interior: small visitor stage, audience seating with `SEAT_*` anchors, community piano and instruments | Walkable; seats work | COL-04, AV-03 | PENDING |
| W09.4 | ≥ 30 m from the main stage; its own sound zone and audio anchors | Rule test passes | LOC-03, AUD-02 | PENDING |

### W10 · Harsingar garden and Bookshop & reading room — PENDING
Deps: W02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W10.1 | Harsingar tree, fallen-flower ground, falling petals | Visual check | — | PENDING |
| W10.2 | **+** Chinar trees: 2 at the garden, plus the side-lane courtyard, welcome garden and hall (C-final plan) | Visual check | — | PENDING |
| W10.3 | Bookshop & reading room in the quiet west plot (C-final, 35 m from the stage); a hidden reading nook stays optional | Visual check; quiet-zone rule | LOC-03 | PENDING |

### W11 · Trees, flowers, animals and decorative props — PENDING
Deps: W01 · Tools: drei Instances/Detailed; Quaternius/Kenney CC0 or Blender · Known issues: deodars are instanced (4 draw calls instead of about 680, measured as 935 → 529 calls in the tour view); the forest is culled as one whole, so off-screen trees are still drawn (about 30k extra triangles, negligible). More forest trail means this milestone matters more.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W11.1 | Instanced deodar (done early, 30 Nov 2026); blue pine and fir when they are added | All trees in < 10 draw calls; picture unchanged | PERF-02, VEG-01 | COMPLETED (deodar; approved 1 Dec 2026) |
| W11.2 | Tree LOD: model near, billboard far | Tier distances respected | PERF-02 | PENDING |
| W11.3 | Rocks, ferns, moss, pinecones, fallen leaves, icicles (instanced) | Within budget | PERF-02 | PENDING |
| W11.4 | Hidden flowers: Bergenia, primula, Buransh, camellia (sparse) | Not everywhere | VIS-05 | PENDING |
| W11.5 | Animals: mountain dog (idle), sleeping cat, occasional birds | Visual check | — | PENDING |
| W11.6 | Props: woodpiles, lanterns, textiles, benches | Within budget | PERF-02 | PENDING |
| W11.7 | **+** Better mountain silhouettes and forest-edge layering | Visual check | VIS-05 | PENDING |

### W12 · Snowfall, mist and evening-to-night transition — PENDING
Deps: V05 · Known issues: CPU snow and a CDN font today.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| W12.1 | GPU snow (Low 800 / Medium 2,000 / High 4,000 particles) | ≤ 1 ms per frame on the Dell | PERF-08, VIS-04 | PENDING |
| W12.2 | GPU Harsingar petals | Visual check | — | PENDING |
| W12.3 | Low mist in hollows (spring, forest) | Visual check | VIS-07 | PENDING |
| W12.4 | Time-of-day arc dusk → twilight → night: keyframes, dev slider, auto-cycle (90 min default) | Three moods distinct | VIS-01, VIS-06 | PENDING |
| W12.5 | Stars and moon at night | Visual check | VIS-01 | PENDING |
| W12.6 | Quality tiers + auto-detect (drop once, no oscillation), including **configurable adaptive resolution**; each step checked side by side before adoption | Behaves correctly; no noticeable loss at the default tier | PERF-07, VIS-07, VIS-08 | PENDING |
| W12.7 | Self-hosted fonts (Kalam, Noto Sans and Noto Sans Devanagari) | No third-party requests | ASSET-07 | PENDING |
| W12.8 | Reduced-effects and reduced-motion settings (respects the OS setting) | Behaves correctly | A11Y-03 | PENDING |
| W12.9 | **+** Chimney smoke sprites | Within budget | PERF-02 | PENDING |
| W12.10 | **Fireflies (confirmed)** around the hidden spring and along the forest trail; they fade in gradually from dusk to night (GPU particles, counts per tier; off under reduced effects) | Absent at golden dusk, gradual fade-in, full at night; only in those areas | FX-01, PERF-08 | PENDING |

### G3 · Town gate — PENDING
Full regression; scripted walk visits every location; all NAV/LOC/VIS tests pass; FPS on the Dell; user walkthrough.

---

# Layer 4: Avatar and Movement

### P01 · Realistic human avatar — PENDING
Deps: V01 · Tools: Blender, MPFB2, Mixamo (free Adobe account) · Known issues: Mixamo terms need re-reading.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| P01.1 | Install MPFB2; create 3 test bodies (different skin tones and body types) | Exported | — | PENDING |
| P01.2 | Rig choice: MakeHuman game-engine rig vs Mixamo auto-rig; one shared skeleton | Decision noted | AV-07 | PENDING |
| P01.3 | Re-read the Mixamo terms; save a snapshot with the date | Licence checklist complete | AV-06 | PENDING |
| P01.4 | Export and optimise to budget | ≤ 15k tris, ≤ 1.5 MB, ≤ 2 materials | AV-01 | PENDING |
| P01.5 | 30-avatar FPS test on the Dell | Median ≥ 30 (target) | AV-02 | PENDING |
| P01.6 | Representation review (≥ 3 Indian reviewers from different regions) | No unresolved objections | AV-05 | PENDING |
| P01.7 | Comparison table + decision (fallback: Quaternius CC0) | In PROGRESS | AV-07, T16 | PENDING |

### P02 · Walking and running — PENDING
Deps: P01, W01

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| P02.1 | Pure `step(state, input, dt, world)` controller | Unit tested | COL-02 | PENDING |
| P02.2 | Terrain-following Y | Within ±5 cm | NAV-09 | PENDING |
| P02.3 | Shared animation GLB: idle, walk, run with blending | Smooth transitions | AV-04 | PENDING |
| P02.4 | dt clamp; no tunnelling at run speed | Unit test passes | COL-03 | PENDING |
| P02.5 | **+** Speed tuning so walks feel natural and spec timings still hold | Bonfire walk 10–15 s | NAV-05 | PENDING |

### P03 · Camera and controls — PENDING
Deps: P02 · Known issues: the camera clips walls today.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| P03.1 | Third-person camera rig | Smooth follow | — | PENDING |
| P03.2 | Camera collision (pulls in at walls; stays above terrain) | Never inside a collider | CAM-01, CAM-02 | PENDING |
| P03.3 | **+** Drag or right-mouse look and touch-drag look | Works on the Dell and a phone | INP-02 | PENDING |
| P03.4 | Keyboard controls; held keys cleared on focus loss | e2e passes | INP-01 | PENDING |
| P03.5 | Touch joystick: multi-touch safe; no page scroll | Phone test passes | INP-02 | PENDING |
| P03.6 | Left-handed option; touch targets ≥ 44 px | Behaves correctly | A11Y-05, INP-03 | PENDING |

### P04 · Physics and collision detection — PENDING
Deps: P02 · Tools: own code; @react-three/rapier only if justified · Known issues: only 90° rotations supported today.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| P04.1 | Oriented-box colliders | Correct at 0/30/45/90° | COL-01 | PENDING |
| P04.2 | Spatial hash broadphase | Matches brute force on 10k queries | COL-05 | PENDING |
| P04.3 | Wall sliding preserved | Unit test passes | COL-02 | PENDING |
| P04.4 | World bounds; fires and pool blocked | Unit test passes | COL-04 | PENDING |
| P04.5 | Rapier needed? Written evaluation | Decision noted | — | PENDING |

### G4 (part 1) · Movement gate — after P01–P04
COL/CAM/INP tests pass; scripted walk runs without getting stuck; phone touch test; user sign-off.

### P05 · Sitting and gestures — PENDING
Deps: P01, W05 · Known issues: namaste must be keyed by hand.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| P05.1 | Sit/stand on `SEAT_*` anchors (enter and exit) | Alignment ≤ 5 cm | AV-03 | PENDING |
| P05.2 | Mixamo gestures: wave, clap, dance, warm hands by the fire | Play correctly | AV-04 | PENDING |
| P05.3 | Hand-keyed namaste and holding-chai poses (Blender) | Reviewed | AV-05 | PENDING |
| P05.4 | Give-flower/gift gesture and pose-for-photo | Play correctly | — | PENDING |
| P05.5 | Gesture menu (keyboard and touch accessible) | Accessible | A11Y-01 | PENDING |
| P05.6 | **+** Smile/laugh expression (if facial rig allows; otherwise noted as later) | Decision noted | T16 | PENDING |

### P06 · Clothing selection — PENDING
Deps: P01 · Tools: Blender, MPFB2

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| P06.1 | 8–12 inclusive bodies (skin tones, faces, body types, ages) | Review passed | AV-05 | PENDING |
| P06.2 | Indian winter wear: pheran, shawl, kurta, woollen saree, Himachali/Kashmiri caps | No clipping | AV-04 | PENDING |
| P06.3 | Contemporary wear: coats, sweaters, boots, scarves; fusion outfits | No clipping | AV-04 | PENDING |
| P06.4 | Avatar selection / quick-entry screen with a ready-made default | ≤ 3 clicks to enter | T10, A11Y-01 | PENDING |
| P06.5 | **+** Remember the chosen avatar locally | Survives reload | — | PENDING |
| P06.6 | **+** "Continue where you left off": returns near the last spot on the same device, with a choice to start at the entrance; remembers the display name | Works after reload; invalid saved spots fall back to the entrance | RLD-01 | PENDING |

### G4 (part 2) · Avatar gate — PENDING
AV tests pass; T16 review; FPS with 30 avatars; user sign-off.

---

# Layer 5: Audio and Soundscape

> **4 Dec 2026, worktree `sound`:** library- and engine-level pass (shared sound library, `src/audio/` engine, pure mixer and chai scheduler, gallery at `/?sound=1`, `docs/audio/SOUND_DESIGN_SPEC.md`, `docs/assets/SOUNDS.md`). Venue integration, final zones and the A03 recording session wait for building placement, terrain and the user's review.

### A01 · Environmental sound engine — PENDING
Deps: F03 · Tools: Web Audio API; numpy, scipy, soundfile, pyloudnorm; ffmpeg (may need install)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| A01.1 | AudioContext + buses (master, music, ambient, voice, ui) | Graph correct | — | READY_FOR_REVIEW (engine) |
| A01.2 | Gesture unlock + visible "Sound on" control | Silent before the gesture; no errors | AUD-05 | READY_FOR_REVIEW (engine + gallery button; town button at integration) |
| A01.3 | Loop and one-shot players; Opus/MP3 format selection | Plays in Chrome, Edge, Firefox | AUD-08 | READY_FOR_REVIEW |
| A01.4 | Pure, seeded scheduler framework | Unit tested | — | READY_FOR_REVIEW |
| A01.5 | **+** Pause scheduling when the tab is hidden; no burst on return | e2e passes | ADK-F5 | IMPLEMENTED (context suspends when hidden; e2e pending) |
| A01.6 | Python tools: `analyse.py` (LUFS, true peak, spectrum, spectrograms), `normalise.py`, ffmpeg transcode | Fixtures pass | ADK-S5 | READY_FOR_REVIEW |
| A01.7 | Audio CPU budget measured | ≤ 32 voices; ≤ 2 ms per frame | AUD-09 | PENDING |

### A02 · Bonfire, wind and spring sounds — PENDING
Deps: A01 · Tools: own recordings, Freesound CC0/CC-BY, Sonniss, Pixabay

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| A02.1 | Fire crackle in two sizes (main and small bonfire) | Seamless loops | AUD-07 | READY_FOR_REVIEW (library) |
| A02.2 | Wind through deodars (gusting, layered) | Seamless loops | AUD-07 | READY_FOR_REVIEW (library) |
| A02.3 | Spring water and trickle | Seamless loops | AUD-07 | READY_FOR_REVIEW (library) |
| A02.4 | **+** Market chatter, distant town chatter, occasional night owl | Seamless loops | AUD-07 | READY_FOR_REVIEW (library) |
| A02.5 | Licences and manifest entries | Audit passes | ASSET-02 | READY_FOR_REVIEW |
| A02.6 | Safari playback | Plays | AUD-08 | PARTIAL (Playwright WebKit only; real Safari untested) |

### A03 · Ginger crushing (adrak kutne ki awaaz), kettle and chai sounds — PENDING
Deps: A01, W05 · Tools: phone, Audacity, pyloudnorm, PannerNode · Known issues: needs the user for recording (~1 hour) and a listening panel of 6–8 people.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| A03.1 | **Recording session:** steel, brass and stone mortars; fresh ginger; 40+ strikes + scrapes each; 48 kHz WAV | Raw files in `assets-src/` | ADK-P1 | PENDING |
| A03.2 | Edit (trim, 5 ms fades, gentle noise reduction) → ≥ 8 strikes + 3 scrapes per mortar | Pool built | — | PARTIAL (Freesound stand-in pool; own recording pending) |
| A03.3 | **Spectral checks:** rumble < 70 Hz, thud 150–400 Hz, crunch 2–6 kHz, ≥ 40% energy above 300 Hz, no harsh 3–4 kHz peak | All files pass | ADK-S1…S5 | PARTIAL (bands measured; see §13) |
| A03.4 | **Level checks:** true peak ≤ −1 dBTP; strikes within ±1.5 LU of each other | All files pass | ADK-V1 | READY_FOR_REVIEW |
| A03.5 | **Chai-cycle scheduler:** bouts of 6–14 strikes, 0.45–0.75 s apart, gap 60–300 s, never the same sample twice in a row, jitter on gain/rate/timing, kettle/pour 10–30 s after | Unit tests pass | ADK-N1, ADK-N2, ADK-N6, ADK-F1…F3 | READY_FOR_REVIEW |
| A03.6 | Kettle boil, bubbling, pour, cups, spoon stir, café room tone, soft café music | Assets licensed | ASSET-02 | READY_FOR_REVIEW (café music slot empty) |
| A03.7 | Counter panner + wall occlusion (−12 dB, low-pass) | Mixer maths pass | ADK-V2 | READY_FOR_REVIEW (mixer maths) |
| A03.8 | **Volume in-browser:** meter at counter, table, door, lane and spring; < 1 LU impact; inaudible at the spring | Recorded | ADK-V3, ADK-V4 | PENDING |
| A03.9 | Playback on laptop speakers, phone speaker and headphones | Recognisable everywhere | ADK-S6 | PENDING |
| A03.10 | **Listening panel (blind):** naturalness, unprompted recognition, frequency, volume | Realism ≥ 3.5; ≥ 60% recognise; ≥ 70% "about right" | ADK-N3, ADK-N4, ADK-F4, ADK-V6 | PENDING |
| A03.11 | 10-minute soak test in the café | No mechanical pattern | ADK-N5 | PENDING |
| A03.12 | Final tuned parameters recorded | TESTING_BOOK §13 entry | — | PENDING |

### A04 · Footsteps and wind chimes — PENDING
Deps: A01, P02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| A04.1 | Footsteps by surface (snow, stone, wood), synced to the walk cycle | Correct surface | AUD-06 | PARTIAL (`onFootstep` hook + pools; walk-cycle sync at integration) |
| A04.2 | Wind chimes at selected houses | Not fatiguing | — | READY_FOR_REVIEW (library) |
| A04.3 | Clock-tower chime marking key moments | Triggers on schedule | — | PENDING |
| A04.4 | **+** Wooden-bridge creak at the spring footbridge | Plays | — | READY_FOR_REVIEW (library) |

### A05 · Spatial audio zones — PENDING
Deps: A02, W09

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| A05.1 | Sound-zone config (beds, music allowance, priority, quiet flag) | Typecheck passes | — | READY_FOR_REVIEW (format + example; real zones after placement) |
| A05.2 | Pure mixer: listener position → gains | Unit tested | AUD-01 | READY_FOR_REVIEW |
| A05.3 | Stage-music bleed limits; quiet zones at 0 | Numbers pass | AUD-01, T01 | READY_FOR_REVIEW (example layout) |
| A05.4 | Community stage and main stage isolated from each other | ≤ −24 dB | AUD-02 | READY_FOR_REVIEW (example layout) |
| A05.5 | Zone crossfades (1.5 s) with no clicks or jumps | Behaves correctly | AUD-06 | PARTIAL (unit-tested; listening review pending) |
| A05.6 | **Community hall soundscape:** room tone, warm wooden-room reverb (ConvolverNode with our own generated impulse response), applause, muffled sound outside the doors; final ambience tuned to the reference images | Isolation ≤ −24 dB from the main stage; listening review | AUD-02, AUD-06, HALL-01 | PENDING |

### A06 · Volume controls and audio transitions — PENDING
Deps: A05

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| A06.1 | Music / Ambient / Voice sliders + Mute all, persisted | Independent | AUD-03, T02 | PARTIAL (engine + gallery; town settings UI at integration) |
| A06.2 | Ginger-crushing follows the Ambient slider only | Behaves correctly | ADK-V5 | READY_FOR_REVIEW (by design: ambient bus) |
| A06.3 | Sound captions (e.g. "[ginger being crushed]") | Zone-aware | AUD-10, ADK-P2, A11Y-04 | READY_FOR_REVIEW (engine; town UI at integration) |
| A06.4 | Ducking hook (−6 dB on voice activity), ready for S04 | Envelope unit test passes | AUD-04 | READY_FOR_REVIEW (envelope) |
| A06.5 | Audio settings fully keyboard accessible | Passes | A11Y-01 | PENDING |

### G5 · Audio gate — PENDING
All AUD and ADK tests have results; full walk with sound on the Dell; user listening sign-off.

---

# Layer 6: Multiplayer and Social

### S01 · Two-player multiplayer proof of concept (EARLY, after G2) — PENDING
Deps: F02 · Tools: colyseus + client SDK (validate), cloudflared quick tunnel (free) · Known issues: tunnel and free-tier limits to note. Throwaway branch, kept off `main`.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S01.1 | Validate Colyseus (licence, size, need) | Approved | — | PENDING |
| S01.2 | Minimal room server in `server/` on the Dell | Starts locally | — | PENDING |
| S01.3 | Client connects; position and heading sent at 10–15 Hz | Two tabs see each other | T17 | PENDING |
| S01.4 | Interpolation of remote players | Smooth movement | — | PENDING |
| S01.5 | Second device on the LAN; then a remote friend via the tunnel | Works | T17 | PENDING |
| S01.6 | Measure RTT, bandwidth per client and server CPU | Recorded | T17 | PENDING |
| S01.7 | Drop for 10 s → rejoin | Rejoins | T17 | PENDING |
| S01.8 | Feasibility decision record | In PROGRESS | — | PENDING |

### S02 · Synchronised avatar movement — PENDING
Deps: S01, P02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S02.1 | Authoritative server movement validation | Impossible moves rejected | T17 | PENDING |
| S02.2 | Interpolation and animation-state sync | Smooth | AV-04 | PENDING |
| S02.3 | **+** Interest management (sync nearby avatars at full rate, far ones less often) | Bandwidth reduced | T17 | PENDING |
| S02.4 | Reconnect tokens; room capacity; overflow rooms | Auto-rejoin ≤ 10 s | T17 | PENDING |
| S02.5 | 50 simulated clients; 30 rendered avatars on the Dell | Stable; FPS ≥ 30 | AV-02, PERF-03 | PENDING |
| S02.6 | **+** After a reload, rejoin friends/group if the room is still available; sound may need one tap; the microphone stays off until turned on | Behaves as described | RLD-02, T17 | PENDING |

### S03 · Guest entry and profiles — PENDING
Deps: S02 · Tools: Supabase free tier (validate) · Known issues: the free tier pauses idle projects.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S03.1 | Guest entry with a display name and no registration | Works | T10 | PENDING |
| S03.2 | Optional profile: broad location, interests | Optional | — | PENDING |
| S03.3 | Status modes: open to conversation / with friends / exploring | Visible to others | T18 | PENDING |
| S03.4 | Optional auth; public profile separate from private account (RLS) | RLS tests pass | T13 | PENDING |
| S03.5 | **+** Terms and privacy notice at entry; minimal data collection | Reviewed | T13 | PENDING |

### S04 · Proximity voice conversations — PENDING
Deps: S02, A05 · Tools: LiveKit (validate) · Known issues: free-tier minute limits.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S04.1 | Voice feasibility spike: 2–4 people; mouth-to-ear latency measured | < 300 ms (target) | T03 | PENDING |
| S04.2 | Game tables (and the Fortune cabin): you hear only your table; people walking past don't hear you (TECHNICAL_SPEC §6.4) | Enforced server-side | VOI-03, T13 | PENDING |
| S04.3 | Walking: hear people within about 8–10 m, louder when closer and fading away; soft background music underneath | Gain curve unit-tested; walkthrough | VOI-01, VOI-02, T01 | PENDING |
| S04.4 | Mic starts off; one tap turns it on or off, with a clear indicator; off again after a reload | Nothing sent while off | VOI-05, RLD-02, T13 | PENDING |
| S04.5 | Music and ambient ducking (ginger-crushing ducked under speech) | −6 dB, speech intelligible | AUD-04, ADK-V7, T02 | PENDING |
| S04.6 | **+** Echo/headphone prompt; mic-permission error handling | Clear messages | — | PENDING |
| S04.7 | Performance mode (Kashmiri hall open mic, main stage area): everyone in the venue hears the performer; the audience is muted | Enforced server-side | VOI-04 | PENDING |

### S05 · Text chat and private conversations — PENDING
Deps: S02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S05.1 | Group text chat (text alternative to voice) | Delivered | T13 | PENDING |
| S05.2 | Chat bubbles above avatars | Visual check | — | PENDING |
| S05.3 | Private conversation spots: socially quiet, **with no confidentiality claim** | Wording reviewed | T13 | PENDING |
| S05.4 | **+** Rate limiting, flood protection, profanity filter | Attack tests pass | T13 | PENDING |
| S05.5 | **+** Attack tests: HTML/script injection in messages and names; oversized and malformed payloads | All rejected or escaped | T13 | PENDING |

### S06 · Friend invitations — PENDING
Deps: S03

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S06.1 | Invite link that brings the group in together | Group spawns together | T18 | PENDING |
| S06.2 | Mutual friend requests | Works | T13 | PENDING |
| S06.3 | No personal contacts exposed without consent | Privacy test passes | T13 | PENDING |

### S07 · Moderation, mute, block and report — PENDING
Deps: S03

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| S07.1 | Mute and block (local and server-side) | Effective | T13 | PENDING |
| S07.2 | Report flow + report queue | Report reaches the hosts | T13 | PENDING |
| S07.3 | Host roles: kick, temporary ban, moderation panel | Works | T13 | PENDING |
| S07.4 | **+** Abuse attack tests: impersonating host names, spam bots, rapid join/leave, unauthorised host commands | All blocked | T13 | PENDING |

### G6 · Social gate — PENDING
Session with 3–4 friends; T13/T17 results; attack tests pass; user sign-off.

---

# Layer 7: Navigation and Activities

### N01 · Interactive town map — PENDING
Deps: F03, W02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N01.1 | Map generated from the registry; reserved areas marked | Every location shown | LOC-02, ACC-A7 | PENDING |
| N01.2 | Minimap with you-are-here | Accurate | — | PENDING |
| N01.3 | **+** Hidden places stay off the map until discovered | Behaves correctly | T10 | PENDING |

### N02 · Activity directory — PENDING
Deps: F03

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N02.1 | Activity model + mock adapter, visibly labelled "Demo data" | No unlabelled fake states | T09 | PENDING |
| N02.2 | Directory UI: location, status, capacity, queue; Watch / Take me there / Participate / Join queue | Usable | T10 | PENDING |
| N02.3 | Optional entry interests (never forced) | Skippable | T10 | PENDING |
| N02.4 | Contextual activity buttons at venues | Appear in range | T10 | PENDING |
| N02.5 | Local mock token queue (draw, notify, accept/decline, timeout) | Fairness unit tests pass | T09 | PENDING |

### N03 · Take me to destination — PENDING
Deps: W02, N01

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N03.1 | A* over the route graph | Shortest path | NAV-07 | PENDING |
| N03.2 | Lantern-dot guidance path; following is optional | Updates on deviation | NAV-07 | PENDING |
| N03.3 | Return-to-square shortcut | Works | — | PENDING |
| N03.4 | Scripted guided walk e2e | No stalls | NAV-08 | PENDING |
| N03.5 | **+** Optional instant travel (off by default) | Flag works | — | PENDING |

### N04 · Sitting and holding chai — PENDING
Deps: P05, W05

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N04.1 | Communal chai ritual at the café and main bonfire (hold a cup, sip) | Works | T18 | PENDING |
| N04.2 | Open-chair indicator | Visible | T18 | PENDING |
| N04.3 | Conversation cards (optional prompts) | Usable | T18 | PENDING |
| N04.4 | Optional host introductions | Works | T18 | PENDING |

### N05 · Flower collection and garland competition — PENDING
Deps: W10, P05

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N05.1 | Collect fallen Harsingar flowers | Works | T10 | PENDING |
| N05.2 | Make a garland | Works | T10 | PENDING |
| N05.3 | Exchange and gift garlands | Works | T18 | PENDING |
| N05.4 | Competition with a prize (demo-labelled until real) | Works | T10 | PENDING |

### N06 · Card games and chess — PENDING
Deps: S02, W05

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N06.1 | Chess (2 players, synced) | A game completes | T10 | PENDING |
| N06.2 | Carrom | A game completes | T10 | PENDING |
| N06.3 | Card games | A game completes | T10 | PENDING |
| N06.4 | **+** Server-side move validation (anti-cheat) | Illegal moves rejected | T13 | PENDING |

### N07 · Wishing wall and photographs — PENDING
Deps: W03

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N07.1 | Wishing wall/tree with moderation | Moderated | T13 | PENDING |
| N07.2 | Photo capture (`canvas.toBlob`), saved locally, no auto-upload | Works | — | PENDING |
| N07.3 | Group photo at the tree | Works | T18 | PENDING |

<!-- BEGIN wishing-ritual pointer (4 Dec 2026) -->
> **Wishing ritual (approved 4 Dec 2026):** N07.1 and TL.7 follow the approved ritual in `PRODUCT_SPEC.md` §4.1 (bridge → spring reflection → cloth ribbon → carried to the square → tied on a reachable bough of the great fir → light flower drifts up to a free spot anywhere on the fir → closing-ceremony glow; private by default, opt-in anonymous sharing after moderation). Tests RIT-01…RIT-14 in `TESTING_BOOK.md`. A dev-only, walkable proof of concept exists (`?ritual=1`, `src/ritual/`, READY_FOR_REVIEW after the 4 Dec review round); the bridge, trail and spring themselves belong to the stream work. Placement is decided at terrain integration.
<!-- END wishing-ritual pointer -->

### N08 · Hidden discoveries — PENDING
Deps: W11

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N08.1 | Forest trail with the friendly mountain-dog guide | Dog leads | T10 | PENDING |
| N08.2 | Hidden poetry, mystery door, hidden artisan | Findable unaided | T10 | PENDING |
| N08.3 | Viewpoints and the stargazing terrace | Reachable | NAV-02 | PENDING |
| N08.4 | Firefly moments along the trail and at the spring (visuals built in W12.10) | Testers notice them at night | FX-01, T10 | PENDING |

### N09 · Community piano and collaborative activities — PENDING
Deps: S02, W09

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| N09.1 | Community piano (playable, synced) | Latency acceptable | T03 | PENDING |
| N09.2 | Collaborative painting at the art studio | Canvas syncs | T10 | PENDING |
| N09.3 | Collective travelling story | Works | T10 | PENDING |

### G7 · Activities gate — PENDING
Testers find ≥ 3 activities unaided in 10 minutes; mock data clearly labelled; user sign-off.

---

# Layer 8: Live Entertainment

### E01 · Professional live music streaming — PENDING
Deps: S04, A05 · Tools: LiveKit · Known issues: rights and artist fees open (T04/T05) under the zero-spend constraint.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E01.1 | Broadcast track into the positional stage source | Plays | — | PENDING |
| E01.2 | Bleed limits hold live; no music at the spring | Measured | T01 | PENDING |
| E01.3 | Now-playing cards (artist, song, region, English context) | Understood by international testers | T07 | PENDING |
| E01.4 | Backup recording failover | Within 10 s | T06 | PENDING |
| E01.5 | Rights clearance and artist agreements (business) | Written permissions stored | T04, T05 | PENDING |

### E02 · Host controls and announcements — PENDING
Deps: S07

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E02.1 | Town-wide announcements for authorised hosts only | Others blocked | T13 | PENDING |
| E02.2 | Event schedule controls + clock-tower cues | Works | — | PENDING |
| E02.3 | **+** Close an area (first use: the café balcony): gate, small sign (words later), seats unavailable, lanterns dimmed; the piano is never closable | Only hosts can use it; indoor seats stay reachable | CAFE-05, T13 | READY_FOR_REVIEW (demo switch in Settings; host-only needs S07) |

### E03 · Community performance tokens — PENDING
Deps: N02, S04

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E03.1 | Request participation → receive a token → keep exploring | Works | T09 | PENDING |
| E03.2 | Host draws or selects → notify → guide to the venue | Works | T09 | PENDING |
| E03.3 | Accept/decline, timeout, no-show handling | Fair | T09 | PENDING |
| E03.4 | Community stage audio isolated from the main stage | Measured | T01 | PENDING |

### E04 · Song dedications and applause — PENDING
Deps: E01, S07

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E04.1 | **Curated, rights-cleared dedication catalogue** in categories: Love & affection, Friendship, Missing someone, Home & nostalgia, Celebration, Peace & healing | Every song has a rights record | DED-01, T04 | PENDING |
| E04.2 | "Dedicate a song" flow: choose a category → choose a song → optional personal message | Works on desktop and touch | DED-02, A11Y-01 | PENDING |
| E04.3 | Message moderation (length limit, filter, host approval) before display or read-out | Unsafe messages never shown | DED-03, T13 | PENDING |
| E04.4 | Applause gesture + crowd applause sound | Works | — | PENDING |

### E05 · Storytelling and Antakshari — PENDING
Deps: S04, W07

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E05.1 | Storyteller spot at the bonfire | Works | — | PENDING |
| E05.2 | Turn-based Antakshari (latency-tolerant) | Works across 2 countries | T03 | PENDING |

### E06 · Group Nati dance — PENDING
Deps: P05, S02 · Known issues: Nati animation must be made by hand.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E06.1 | Hand-keyed Nati animation | Reviewed | T16 | PENDING |
| E06.2 | Invite-to-dance + synced group trigger | In sync | — | PENDING |
| E06.3 | Respects reduced motion (camera) | Behaves correctly | A11Y-03 | PENDING |

### E07 · Closing lantern ritual — PENDING
Deps: E01, N07, W12

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| E07.1 | Evening arc schedule: arrival → main set → closing | Dry-run follows it | T20 | PENDING |
| E07.2 | Host invites everyone to the tree; final gentle song; lanterns | Works | T18 | PENDING |
| E07.3 | Wishes, goodbyes, group photo; visitors can leave earlier | Works | T18 | PENDING |

### G8 · Live gate — PENDING
Rehearsal with one performer; failover tested; bleed measured; user sign-off.

---

# Layer 9: Marketplace
*No real checkout before fulfilment is validated (spec §6).*

### M01 · Virtual shop interiors — PENDING
Deps: W06

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M01.1 | Selected explorable interiors | Walkable | — | PENDING |
| M01.2 | Craft demonstration animations | Visual check | — | PENDING |

### M02 · Product catalogue — PENDING
Deps: M01

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M02.1 | Demand and artisan validation (business: interviews, survey) | Recorded | T15 | PENDING |
| M02.2 | Static catalogue labelled as demo; product panel in shops | Works | T15 | PENDING |
| M02.3 | Catalogue backend with access control (RLS) | Tested | T13 | PENDING |

### M03 · Artisan onboarding — PENDING
Deps: S03, M02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M03.1 | Artisan profile + verification | Works | T15 | PENDING |
| M03.2 | Product listing flow | An artisan lists a product | T15 | PENDING |

### M04 · Personalised poems, portraits and gifts — PENDING
Deps: M02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M04.1 | Commission flow: portrait, poem, handwritten letter, postcard | Request → deliver | T15 | PENDING |
| M04.2 | Gift messages and wrapping | Works | — | PENDING |
| M04.3 | Digital flower gifts and keepsakes (independent of orders) | Works | T18 | PENDING |

### M05 · Shipping eligibility — PENDING
Deps: M02

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M05.1 | Rules by destination, seller and product | Unit tests pass | T14 | PENDING |
| M05.2 | Shipping cost and lead time shown | Shown | T14 | PENDING |
| M05.3 | Customs and food restrictions (bakery: local only) | Enforced | T14 | PENDING |
| M05.4 | Never promises worldwide shipping | Copy reviewed | T14 | PENDING |

### M06 · Shopping cart — PENDING
Deps: M05

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M06.1 | Cart with eligibility enforced | Works | T14 | PENDING |
| M06.2 | **+** Cart survives reload; price, stock and delivery eligibility re-checked before payment | Works after reload | RLD-03, T14 | PENDING |

### M07 · Payments and order management — PENDING
Deps: M06 · Tools: Razorpay/Stripe test mode (per-transaction fees only)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M07.1 | Test-mode checkout, end to end | Works | T14 | PENDING |
| M07.2 | Orders, fulfilment tracking, support | Works | T15 | PENDING |
| M07.3 | Refund and returns policy | Written | — | PENDING |
| M07.4 | **+** Payment security tests (webhook signature verification, no card data stored) | Pass | T13 | PENDING |
| M07.5 | Live mode only after fulfilment is validated + user approval | Decision recorded | T15 | PENDING |
| M07.6 | **+** Orders saved on the server and payment confirmed there; an order is recorded even if the page is closed after paying | Nothing lost | RLD-04, T15 | PENDING |
| M07.7 | **+** Returning from the payment page shows the order status and returns to the shop, not the start screen; private order link or receipt to find the order again (no forced registration) | Works | RLD-04, T13 | PENDING |
| M07.8 | **+** No double charge or duplicate order from reload, back button or repeated clicks | Attack-style tests pass | RLD-05, T13 | PENDING |

### M08 · Musician tips and paid dedications — PENDING
Deps: M07, E04

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| M08.1 | Tip jar | Test mode works | T13 | PENDING |
| M08.2 | Paid dedications, moderated | Works | T13 | PENDING |
| M08.3 | Reconciliation report | Matches the payments | — | PENDING |

### G9 · Marketplace gate — PENDING
Test-mode purchase journey; eligibility checks; payment security tests; user sign-off.

---

# Layer 10: Deployment and Launch

### D01 · Hosting and public access — PENDING
Deps: F02 · Tools: GitHub Pages / Cloudflare Pages / Netlify (free); free tiers or self-host for servers

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D01.1 | Private static preview deployment | Loads | PERF-04 | PENDING |
| D01.2 | **+** CI on GitHub Actions free tier (build, lint, unit tests on push) | Green | REG-03 | PENDING |
| D01.3 | Server hosting for multiplayer and voice | Reachable | T17 | PENDING |
| D01.4 | Secrets management (env vars, nothing in the client) | Scan clean | T13 | PENDING |
| D01.5 | Same-origin assets only | Verified | ASSET-07 | PENDING |

### D02 · Security testing — PENDING
Deps: S07 · Tools: `/security-review`, OWASP ZAP (free), `npm audit`

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D02.1 | Dependency audit | No high/critical issues | T13 | PENDING |
| D02.2 | Secret scanning of the repo history | Clean | T13 | PENDING |
| D02.3 | Auth/RLS penetration checks (access other users' data) | Blocked | T13 | PENDING |
| D02.4 | Attack tests: XSS, websocket flooding, malformed messages, replay, privilege escalation to host | All blocked | T13 | PENDING |
| D02.5 | OWASP ZAP baseline scan | No high findings | T13 | PENDING |
| D02.6 | Privacy notice, consent flows, data retention | Reviewed | T13 | PENDING |

### D03 · Mobile compatibility — PENDING
Deps: D01 · Tools: Playwright, axe-core (validate) · Known issues: 1.3 MB bundle today.

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D03.1 | Loading screen + progressive loading + code-splitting | ≤ 15 MB before entry; main JS ≤ 450 KB gzip | PERF-01, PERF-04 | PENDING |
| D03.2 | **+** WebGL-unsupported and context-lost fallback | Clear message and recovery | — | PENDING |
| D03.3 | Device and browser matrix (Chrome, Edge, Firefox, Safari, Android) | All rows pass | AUD-08, INP-02, PERF-03 | PENDING |
| D03.4 | Accessibility pass (axe + manual) | No critical violations | A11Y-01…06, T19 | PENDING |
| D03.5 | Slow-network test (Fast 4G) | Recorded | PERF-04 | PENDING |

### D04 · Multiplayer load testing — PENDING
Deps: S02, D01 · Tools: Colyseus load-test tool (free)

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D04.1 | Simulated clients up to the target room capacity | Stable | T17 | PENDING |
| D04.2 | Voice capacity against free-tier limits | Recorded | T17 | PENDING |
| D04.3 | Reconnect under load | ≤ 10 s | T17 | PENDING |

### D05 · Complete visitor journey testing — PENDING
Deps: all previous layers

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D05.1 | End to end: invitation → avatar → square → explore → socialise → closing ritual | Passes | ACC-A*, T10 | PENDING |
| D05.2 | **+** Privacy-friendly session metrics (time stayed, groups formed) for the success signals | No personal data | T18 | PENDING |
| D05.3 | **+** Error monitoring (free tier, validate) | Errors captured without personal data | T17 | PENDING |

### D06 · Private event rehearsal — PENDING
Deps: D05

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D06.1 | Rehearsal with 3–4 friends | Issues logged and fixed | T17, T18 | PENDING |
| D06.2 | Rehearsal with 30–50 people | Stability recorded | T11, T17 | PENDING |
| D06.3 | Artist dropout drill + host runbook | Failover ≤ 10 s | T06 | PENDING |
| D06.4 | Feedback survey | Recorded | T18 | PENDING |

### D07 · Public launch — PENDING
Deps: D06

| # | Subtask | Done when | Tests | Status |
|---|---|---|---|---|
| D07.1 | Go/no-go review against actual readiness | User decision recorded | T20 | PENDING |
| D07.2 | Launch checklist + incident plan | Ready | — | PENDING |
| D07.3 | Post-event survey and retrospective | Recorded | T18 | PENDING |

### G10 · Launch gate — PENDING
All gates passed; security tests clean; rehearsal successful; user go decision.

# Backlog: Town Life and new ideas (check and add at the end)

Added 1 December 2026. Items already in the map stay in their milestones and order: chimney smoke (V06.5, W12.9), sleeping cat (W11.5), wind (A02.2), wind chimes (A04.2), kettles (A03.6), holding a cup (N04.1) and the wishing tree (N07.1). The items below are reviewed together at the end, then each one is placed into the right milestone (or pulled earlier if you decide). New ideas are added here first.

### TL · Town Life additions — PENDING
Spots for TL.1–TL.3 are reserved on the C-final plan (`docs/layout/MASTER_LAYOUT.md`).

| # | Item | Done when | Tests | Status |
|---|---|---|---|---|
| TL.1 | Chai stall in the welcome garden, by the angithi: kettle, steam, warm glow | Visual check | — | PENDING |
| TL.2 | Chestnut seller at the naula pocket: roasting pan glow, smoke wisp, crackle sound | Visual check | — | PENDING |
| TL.3 | Balloon cart where the street meets the square; balloons sway gently | Visual check | — | PENDING |
| TL.4 | Chai-pouring animation at the chai stall and café counters, in time with the pour sound of the chai cycle (A03.5) | Visual check | — | PENDING |
| TL.5 | Distant temple bells: occasional and faint. **To decide:** a small shrine on the hidden trail, or a sound from the valley | Not fatiguing | — | PENDING |
| TL.6 | Wah button. **Proposed:** a brief "Wah!" above your avatar with a soft voice, for performances, poetry and the open mic; rate-limited; next to applause (E04.4) | Works | — | PENDING |
| TL.7 | Tying a wish ribbon on the wishing tree (extends N07.1); same moderation. Approved ritual: `PRODUCT_SPEC.md` §4.1 | Moderated | T13 | PENDING |

### New ideas
Add new ideas here, one line each, with the date. They are checked and placed at the end, like the Town Life items.

- 2026-12-04 · **Visual refinement backlog (materials):** VR.1 shared furniture materials with fabric colour variants (separate upholstery/cushion/frame slots, no hard-coded colours); VR.2 shared book asset library (original spine designs, spine atlas + instanced books; The Mountain Table, Literary Café, Chitthi Ghar). Details: `docs/materials/CATALOGUE.md` § Visual refinement backlog. Not started.

| Date | Idea | Notes |
|---|---|---|

