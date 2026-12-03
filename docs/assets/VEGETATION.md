# Shared Himalayan vegetation library

One library for the whole town, like the shared material library: no per-venue trees. The setting is a mesmerising,
naturalistic Himalayan town on a December evening (first live event: 19 December 2026), inspired by Kullu, Manali,
Landour and Kashmir.

**Palette for the whole town:** deodar, pine, blossom, berries, snow, lantern. Mostly green, white and warm amber, with
only occasional pink and red. That restraint is what makes the cherry blossom special.

**Nothing is placed in the town until it is approved here.** After approval, integration follows the terrain, paths,
architecture, sightlines and activity spots (separate task). Keep the central square and the main-stage sightlines
unobstructed. No apple orchards and no farm terraces.

## How it is built

| Part | Where | Notes |
|---|---|---|
| Species and variants (data) | `tools/vegetation/species.json` | Each species has an archetype, defaults and variants. Adding a species means adding data. |
| Generator (Python, numpy) | `tools/vegetation/build.py`, `archetypes.py`, `geom.py`, `glb.py` | Four archetypes: `conifer`, `broadleaf`, `shrub`, `ground`. Writes one meshopt GLB per species: every variant, close (`_lod0`) and medium (`_lod1`) versions as named nodes. No Blender needed. |
| Foliage atlas (own work) | `tools/vegetation/atlas.py` → `textures/vegetation-atlas/…_2048.ktx2` | 16 painted cells, KTX2 ETC1S with alpha (0.95 MB to download). |
| Bark | `textures/bark-{deodar,pine,fir,cherry,chinar,willow}/` | Poly Haven CC0 through `tools/textures/` (fetch, process, compress); registered in the material catalogue. |
| Runtime | `src/world/vegetation/library/` | Shared materials (`material.ts`), loader with billboard baking (`loader.ts`), instanced field with LOD (`field.ts`, `lod.ts`). |
| Review playground | `/?vegetation=1&round=1\|2\|3` | Dev only, lazy-loaded. Per-item selection, LOD, snow, wind, mist, dusk, lantern-lit evening, twilight and night, 1.7 m figure, eye-level walk. |
| Headless review | `node tools/vegetation/review.mjs --round N` | Renders into `docs/renders/trees/roundN/`, plus FPS, overdraw and GPU memory. |

**Rules every item follows**
- **Shared materials:** three programs for all plants (wood, foliage, billboard).
- **Instancing:** one InstancedMesh per item × version × material.
- **LOD:**
  - Close and medium versions are geometry.
  - The far version of trees is a billboard baked in the browser from the close version with the current snow.
  - Small plants are not drawn beyond their far distance.
- **Snow:** a separate amount (0–1), never baked in. It settles on upward faces whose sky is open (snow-catch data from the generator).
- **Wind:** one cheap, shared vertex-shader sway, off by default.
- **Lights:** no dynamic light per tree. Lanterns light the plants through a shared fake glow (four positions, warm amber from the library's lamp-flame standard).

<!-- BEGIN generated: status_doc.py -->
### Round 1  ·  [http://localhost:5192/?vegetation=1&round=1](http://localhost:5192/?vegetation=1&round=1)

| Item | Species | Age / form | Height m | Triangles close / medium / far | Draw calls (close) | Status |
|---|---|---|---|---|---|---|
| [`deodar_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_young) | Deodar | young | 6.32 | 6,398 / 1,652 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`deodar_mature_a`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_mature_a) | Deodar | mature | 18.65 | 13,390 / 4,324 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`deodar_mature_b`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_mature_b) | Deodar | mature | 15.65 | 10,550 / 2,794 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`deodar_giant`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_giant) | Deodar | old temple-grove giant | 28.9 | 15,716 / 4,850 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`bluepine_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=bluepine_young) | Himalayan blue pine (kail) | young | 6.19 | 4,803 / 1,268 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`bluepine_mature`](http://localhost:5192/?vegetation=1&round=1&view=single&item=bluepine_mature) | Himalayan blue pine (kail) | mature | 17.09 | 11,901 / 2,300 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`bluepine_old`](http://localhost:5192/?vegetation=1&round=1&view=single&item=bluepine_old) | Himalayan blue pine (kail) | old, leaning | 22.08 | 14,907 / 2,714 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`silverfir_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=silverfir_young) | Himalayan silver fir (tosh) | young | 5.5 | 5,017 / 1,424 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`silverfir_mature`](http://localhost:5192/?vegetation=1&round=1&view=single&item=silverfir_mature) | Himalayan silver fir (tosh) | mature | 22.0 | 16,865 / 4,946 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`silverfir_tall`](http://localhost:5192/?vegetation=1&round=1&view=single&item=silverfir_tall) | Himalayan silver fir (tosh) | old, tall | 30.0 | 21,743 / 6,028 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_young) | Himalayan wild cherry (padam) | young | 4.65 | 1,535 / 331 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_mature`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_mature) | Himalayan wild cherry (padam) | mature, spreading | 6.99 | 3,375 / 833 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_old`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_old) | Himalayan wild cherry (padam) | old, gnarled | 6.32 | 4,761 / 1,009 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_leaning`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_leaning) | Himalayan wild cherry (padam) | mature, leaning (Chitthi Ghar entrance proposal) | 8.64 | 4,171 / 731 / 2 (billboard) | 2 | READY_FOR_REVIEW |

Files: `models/vegetation/deodar.glb` 962 KB, `models/vegetation/bluepine.glb` 653 KB, `models/vegetation/silverfir.glb` 802 KB, `models/vegetation/cherry.glb` 306 KB.

Measured 2026-12-03 on ANGLE (1600x900, headless Chrome, frame cap off):

| Scene | FPS (min) | Draw calls | Triangles drawn | Vegetation tris | Close/medium/far | Overdraw (layers per covered px, max) | GPU MB geo / atlas / billboards / bark |
|---|---|---|---|---|---|---|---|
| deodar lineup (all variants, dusk, snow) | 49 (41) | 16 | 14,838 | 13,620 | 0/4/0 | 3.31 (19) | 1.95 / 5.33 / 3.73 / 3.33 |
| bluepine lineup (all variants, dusk, snow) | 104 (73) | 22 | 56,102 | 28,076 | 2/1/0 | 7.37 (50) | 1.36 / 5.33 / 2.45 / 3.33 |
| silverfir lineup (all variants, dusk, snow) | 156 (17) | 14 | 13,616 | 12,398 | 0/3/0 | 2.78 (19) | 1.74 / 5.33 / 1.7 / 4 |
| cherry lineup (all variants, dusk, snow) | 61 (8) | 18 | 12,635 | 6,656 | 1/3/0 | 3.1 (28) | 0.56 / 5.33 / 5.33 / 6.67 |
| grove high profile (shadows, alpha test) | 48 (25) | 51 | 273,064 | 161,849 | 12/13/210 | 6.13 (41) | 5.61 / 5.33 / 13.22 / 6.67 |
| grove high + wind | 39 (3) | 51 | 273,064 | 161,849 | 12/13/210 | 6.13 (41) | 5.61 / 5.33 / 13.22 / 6.67 |
| grove high, shadows off | 43 (11) | 33 | 161,851 | 161,849 | 12/13/210 | 6.13 (41) | 5.61 / 5.33 / 13.22 / 6.67 |
| grove high + alpha-to-coverage | 62 (21) | 51 | 273,064 | 161,849 | 12/13/210 | 6.13 (41) | 5.61 / 5.33 / 13.22 / 6.67 |
| grove low profile (mobile stand-in) | 153 (82) | 29 | 63,310 | 63,308 | 3/12/220 | 4.88 (33) | 5.61 / 5.33 / 3.31 / 6.67 |
| grove low profile + CPU 4x slower | 24 (3) | 29 | 63,310 | 63,308 | 3/12/220 | 4.88 (33) | 5.61 / 5.33 / 3.31 / 6.67 |

<!-- END generated -->

## Creative proposals for integration (proposals, not decisions)

- **Chitthi Ghar:** a wild cherry (`cherry_leaning`) leaning over the wooden entrance, a bench beneath it, fallen pink petals (`litter_petals`) and one warm lantern. A signature photo spot.
- **Bonfire clearing:** tall deodars (`deodar_giant`, `deodar_mature_*`) forming a natural enclosure, exposed roots, snowy rocks (`moss_boulder`) and a little dry golden grass (`grass_*`).
- **Hidden spring (behind the café):** willow (`willow_pollard`), moss-covered rocks, ferns and bare poplars. White-flowering shrubs only if seasonally honest (daphne or sweet box; see SEASONS.md).
- **Harsingar storytelling garden:** a sheltered space under a harsingar tree (`harsingar_mature`), with white-and-orange flowers scattered beneath (`harsingar_fallen`). A deliberate poetic exception: not native at this height.
- **Kashmiri courtyard:** one mature bare chinar (`chinar_old`), stone planters and red-berry shrubs (`cotoneaster_*`).
- **International café and Mountain Table:** evergreen window boxes (sweet box), winter berries, small potted conifers (`silverfir_young`, `deodar_young` scaled down).
- **Small details:** petals on snow, dry golden grass, moss on stone, fallen pinecones, frosted ferns, and lanterns hung on branches (the lantern glow already lights nearby needles).

Season and honesty notes: `docs/visual-references/flowers/SEASONS.md`. Reference photos: `docs/visual-references/trees/`.
