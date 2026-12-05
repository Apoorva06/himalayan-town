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

**Decisions of 4 Dec 2026 (coordinator, on the user's behalf)**
- **Atlas exception:** the foliage atlas is 2048 px, above the material library's 1024 px rule. It is accepted as the one shared vegetation atlas: 16 pictures of 512 px each, 0.97 MB KTX2 download, about 5.3 MB on the GPU.
- **Shadows:** only close plants within 25 m cast real shadows (`settings.json` `shadows.distance`); farther close plants are drawn by a twin mesh that does not cast. The low/mobile profile has no shadow map and uses soft blob shadows instead (one draw call).
- **Billboards** are baked the first time a plant is far away, not when the library loads; after a snow or quality change only billboards already in use are re-baked.

<!-- BEGIN generated: status_doc.py -->
### Round 1  ·  [http://localhost:5192/?vegetation=1&round=1](http://localhost:5192/?vegetation=1&round=1)

| Item | Species | Age / form | Height m | Triangles close / medium / far | Draw calls (close) | Status |
|---|---|---|---|---|---|---|
| [`deodar_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_young) | Deodar | young | 6.35 | 7,958 / 2,336 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`deodar_mature_a`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_mature_a) | Deodar | mature | 18.63 | 20,294 / 5,612 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`deodar_mature_b`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_mature_b) | Deodar | mature | 15.8 | 16,178 / 3,848 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`deodar_giant`](http://localhost:5192/?vegetation=1&round=1&view=single&item=deodar_giant) | Deodar | old temple-grove giant | 28.9 | 22,804 / 7,528 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`bluepine_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=bluepine_young) | Himalayan blue pine (kail) | young | 6.04 | 6,261 / 1,098 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`bluepine_mature`](http://localhost:5192/?vegetation=1&round=1&view=single&item=bluepine_mature) | Himalayan blue pine (kail) | mature | 17.06 | 16,795 / 3,010 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`bluepine_old`](http://localhost:5192/?vegetation=1&round=1&view=single&item=bluepine_old) | Himalayan blue pine (kail) | old, leaning | 22.07 | 15,493 / 3,722 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`silverfir_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=silverfir_young) | Himalayan silver fir (tosh) | young | 5.5 | 7,437 / 1,784 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`silverfir_mature`](http://localhost:5192/?vegetation=1&round=1&view=single&item=silverfir_mature) | Himalayan silver fir (tosh) | mature | 22.0 | 23,781 / 6,740 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`silverfir_tall`](http://localhost:5192/?vegetation=1&round=1&view=single&item=silverfir_tall) | Himalayan silver fir (tosh) | old, tall | 30.0 | 29,619 / 7,106 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_young`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_young) | Himalayan wild cherry (padam) | young | 4.86 | 1,439 / 325 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_mature`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_mature) | Himalayan wild cherry (padam) | mature, spreading | 7.74 | 3,821 / 777 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_old`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_old) | Himalayan wild cherry (padam) | old, gnarled | 5.4 | 4,591 / 907 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`cherry_leaning`](http://localhost:5192/?vegetation=1&round=1&view=single&item=cherry_leaning) | Himalayan wild cherry (padam) | mature, leaning (Chitthi Ghar entrance proposal) | 7.52 | 3,655 / 779 / 2 (billboard) | 2 | READY_FOR_REVIEW |

Files: `models/vegetation/deodar.glb` 1511 KB, `models/vegetation/bluepine.glb` 806 KB, `models/vegetation/silverfir.glb` 1094 KB, `models/vegetation/cherry.glb` 303 KB.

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

### Round 2  ·  [http://localhost:5192/?vegetation=1&round=2](http://localhost:5192/?vegetation=1&round=2)

| Item | Species | Age / form | Height m | Triangles close / medium / far | Draw calls (close) | Status |
|---|---|---|---|---|---|---|
| [`chinar_young`](http://localhost:5192/?vegetation=1&round=2&view=single&item=chinar_young) | Chinar (bare in winter) | young | 11.45 | 3,309 / 324 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`chinar_mature`](http://localhost:5192/?vegetation=1&round=2&view=single&item=chinar_mature) | Chinar (bare in winter) | mature | 17.82 | 9,287 / 1,150 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`chinar_old`](http://localhost:5192/?vegetation=1&round=2&view=single&item=chinar_old) | Chinar (bare in winter) | old giant (Kashmiri courtyard) | 18.29 | 7,253 / 982 / 2 (billboard) | 3 | READY_FOR_REVIEW |
| [`poplar_young`](http://localhost:5192/?vegetation=1&round=2&view=single&item=poplar_young) | Lombardy poplar (bare in winter) | young | 7.54 | 4,560 / 1,033 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`poplar_mature`](http://localhost:5192/?vegetation=1&round=2&view=single&item=poplar_mature) | Lombardy poplar (bare in winter) | mature | 11.62 | 5,344 / 957 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`poplar_old`](http://localhost:5192/?vegetation=1&round=2&view=single&item=poplar_old) | Lombardy poplar (bare in winter) | old, ragged | 15.05 | 2,874 / 869 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`willow_weeping`](http://localhost:5192/?vegetation=1&round=2&view=single&item=willow_weeping) | Willow (bare in winter) | mature, weeping | 7.33 | 2,371 / 473 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`willow_pollard`](http://localhost:5192/?vegetation=1&round=2&view=single&item=willow_pollard) | Willow (bare in winter) | old, pollarded (stream) | 5.41 | 897 / 389 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`willow_young`](http://localhost:5192/?vegetation=1&round=2&view=single&item=willow_young) | Willow (bare in winter) | young, weeping | 4.81 | 1,093 / 373 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`viburnum_buds`](http://localhost:5192/?vegetation=1&round=2&view=single&item=viburnum_buds) | Himalayan viburnum | December: bare, fat pink buds | 3.02 | 352 / 66 / not drawn | 2 | READY_FOR_REVIEW |
| [`viburnum_blossom`](http://localhost:5192/?vegetation=1&round=2&view=single&item=viburnum_blossom) | Himalayan viburnum | late-winter blossom (only if verified) | 2.95 | 438 / 98 / not drawn | 2 | READY_FOR_REVIEW |
| [`viburnum_small`](http://localhost:5192/?vegetation=1&round=2&view=single&item=viburnum_small) | Himalayan viburnum | young, bare | 1.88 | 290 / 66 / not drawn | 2 | READY_FOR_REVIEW |
| [`cotoneaster_mound`](http://localhost:5192/?vegetation=1&round=2&view=single&item=cotoneaster_mound) | Cotoneaster with red berries | mature mound | 0.77 | 588 / 136 / not drawn | 2 | READY_FOR_REVIEW |
| [`cotoneaster_spreading`](http://localhost:5192/?vegetation=1&round=2&view=single&item=cotoneaster_spreading) | Cotoneaster with red berries | spreading over stone | 0.73 | 762 / 168 / not drawn | 2 | READY_FOR_REVIEW |
| [`cotoneaster_upright`](http://localhost:5192/?vegetation=1&round=2&view=single&item=cotoneaster_upright) | Cotoneaster with red berries | upright (C. bacillaris form) | 1.76 | 402 / 78 / not drawn | 2 | READY_FOR_REVIEW |
| [`rose_arching`](http://localhost:5192/?vegetation=1&round=2&view=single&item=rose_arching) | Wild rose with hips | arching | 1.75 | 348 / 64 / not drawn | 2 | READY_FOR_REVIEW |
| [`rose_thicket`](http://localhost:5192/?vegetation=1&round=2&view=single&item=rose_thicket) | Wild rose with hips | thicket | 1.47 | 606 / 140 / not drawn | 2 | READY_FOR_REVIEW |
| [`rose_small`](http://localhost:5192/?vegetation=1&round=2&view=single&item=rose_small) | Wild rose with hips | small | 1.07 | 248 / 46 / not drawn | 2 | READY_FOR_REVIEW |
| [`harsingar_small`](http://localhost:5192/?vegetation=1&round=2&view=single&item=harsingar_small) | Harsingar / parijat (storytelling garden, poetic exception) | young | 2.37 | 657 / 292 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`harsingar_mature`](http://localhost:5192/?vegetation=1&round=2&view=single&item=harsingar_mature) | Harsingar / parijat (storytelling garden, poetic exception) | mature | 3.51 | 1,167 / 212 / 2 (billboard) | 2 | READY_FOR_REVIEW |
| [`harsingar_fallen`](http://localhost:5192/?vegetation=1&round=2&view=single&item=harsingar_fallen) | Harsingar / parijat (storytelling garden, poetic exception) | fallen flowers beneath (ground) | 0.03 | 12 / 12 / not drawn | 1 | READY_FOR_REVIEW |

Files: `models/vegetation/chinar.glb` 330 KB, `models/vegetation/poplar.glb` 261 KB, `models/vegetation/willow.glb` 110 KB, `models/vegetation/viburnum.glb` 43 KB, `models/vegetation/cotoneaster.glb` 59 KB, `models/vegetation/rose.glb` 45 KB, `models/vegetation/harsingar.glb` 55 KB.

Measured 2026-12-03 on ANGLE (1600x900, headless Chrome, frame cap off):

| Scene | FPS (min) | Draw calls | Triangles drawn | Vegetation tris | Close/medium/far | Overdraw (layers per covered px, max) | GPU MB geo / atlas / billboards / bark |
|---|---|---|---|---|---|---|---|
| chinar lineup (all variants, dusk, snow) | 268 (195) | 14 | 3,674 | 2,456 | 0/3/0 | 2 (10) | 0.67 / 5.33 / 4 / 3.33 |
| poplar lineup (all variants, dusk, snow) | 20 (12) | 20 | 26,774 | 12,778 | 3/0/0 | 7.5 (55) | 0.49 / 5.33 / 1.75 / 4 |
| willow lineup (all variants, dusk, snow) | 87 (82) | 20 | 9,940 | 4,361 | 3/0/0 | 6.32 (34) | 0.18 / 5.33 / 3.74 / 4 |
| viburnum lineup (all variants, dusk, snow) | 207 (130) | 20 | 3,378 | 1,080 | 3/0/0 | 3.16 (19) | 0.04 / 5.33 / 0 / 6.67 |
| cotoneaster lineup (all variants, dusk, snow) | 107 (20) | 20 | 4,722 | 1,752 | 3/0/0 | 4.15 (21) | 0.07 / 5.33 / 0 / 6.67 |
| rose lineup (all variants, dusk, snow) | 198 (94) | 20 | 3,622 | 1,202 | 3/0/0 | 2.84 (15) | 0.05 / 5.33 / 0 / 6.67 |
| harsingar lineup (all variants, dusk, snow) | 62 (41) | 18 | 4,890 | 1,836 | 3/0/0 | 2.99 (14) | 0.08 / 5.33 / 2.67 / 7.33 |
| stream high profile (shadows, alpha test) | 32 (23) | 68 | 60,043 | 36,879 | 10/19/0 | 4.63 (35) | 1.58 / 5.33 / 12.15 / 7.33 |
| stream high + wind | 47 (39) | 68 | 60,043 | 36,879 | 10/19/0 | 4.63 (35) | 1.58 / 5.33 / 12.15 / 7.33 |
| stream high, shadows off | 172 (38) | 48 | 33,100 | 36,879 | 10/19/0 | 4.63 (35) | 1.58 / 5.33 / 12.15 / 7.33 |
| stream high + alpha-to-coverage | 69 (51) | 68 | 60,043 | 36,879 | 10/19/0 | 4.63 (35) | 1.58 / 5.33 / 12.15 / 7.33 |
| stream low profile (mobile stand-in) | 144 (5) | 31 | 11,435 | 13,912 | 0/24/0 | 3.54 (37) | 1.58 / 5.33 / 3.04 / 7.33 |
| stream low profile + CPU 4x slower | 19 (2) | 31 | 11,435 | 13,912 | 0/24/0 | 3.54 (37) | 1.58 / 5.33 / 3.04 / 7.33 |

### Round 3  ·  [http://localhost:5192/?vegetation=1&round=3](http://localhost:5192/?vegetation=1&round=3)

| Item | Species | Age / form | Height m | Triangles close / medium / far | Draw calls (close) | Status |
|---|---|---|---|---|---|---|
| [`sarcococca_clump`](http://localhost:5192/?vegetation=1&round=3&view=single&item=sarcococca_clump) | Sweet box | clump | 1.09 | 426 / 94 / not drawn | 2 | READY_FOR_REVIEW |
| [`sarcococca_tall`](http://localhost:5192/?vegetation=1&round=3&view=single&item=sarcococca_tall) | Sweet box | tall | 1.73 | 478 / 96 / not drawn | 2 | READY_FOR_REVIEW |
| [`sarcococca_low`](http://localhost:5192/?vegetation=1&round=3&view=single&item=sarcococca_low) | Sweet box | low | 0.95 | 362 / 70 / not drawn | 2 | READY_FOR_REVIEW |
| [`fern_clump`](http://localhost:5192/?vegetation=1&round=3&view=single&item=fern_clump) | Frosted fern | clump | 0.46 | 44 / 20 / not drawn | 1 | READY_FOR_REVIEW |
| [`fern_large`](http://localhost:5192/?vegetation=1&round=3&view=single&item=fern_large) | Frosted fern | large | 0.65 | 36 / 16 / not drawn | 1 | READY_FOR_REVIEW |
| [`fern_small`](http://localhost:5192/?vegetation=1&round=3&view=single&item=fern_small) | Frosted fern | small | 0.23 | 20 / 8 / not drawn | 1 | READY_FOR_REVIEW |
| [`grass_tussock`](http://localhost:5192/?vegetation=1&round=3&view=single&item=grass_tussock) | Dry golden mountain grass | tussock | 0.42 | 32 / 16 / not drawn | 1 | READY_FOR_REVIEW |
| [`grass_tall`](http://localhost:5192/?vegetation=1&round=3&view=single&item=grass_tall) | Dry golden mountain grass | tall | 0.65 | 28 / 12 / not drawn | 1 | READY_FOR_REVIEW |
| [`grass_short`](http://localhost:5192/?vegetation=1&round=3&view=single&item=grass_short) | Dry golden mountain grass | short | 0.2 | 20 / 8 / not drawn | 1 | READY_FOR_REVIEW |
| [`moss_stone`](http://localhost:5192/?vegetation=1&round=3&view=single&item=moss_stone) | Moss on stone and ground | stone | 0.47 | 102 / 34 / not drawn | 2 | READY_FOR_REVIEW |
| [`moss_boulder`](http://localhost:5192/?vegetation=1&round=3&view=single&item=moss_boulder) | Moss on stone and ground | boulder | 0.86 | 106 / 38 / not drawn | 2 | READY_FOR_REVIEW |
| [`moss_mat`](http://localhost:5192/?vegetation=1&round=3&view=single&item=moss_mat) | Moss on stone and ground | mat | 0.02 | 8 / 8 / not drawn | 1 | READY_FOR_REVIEW |
| [`litter_pinecones`](http://localhost:5192/?vegetation=1&round=3&view=single&item=litter_pinecones) | Fallen cones, leaves and petals | pinecones | 0.08 | 180 / 120 / not drawn | 1 | READY_FOR_REVIEW |
| [`litter_leaves`](http://localhost:5192/?vegetation=1&round=3&view=single&item=litter_leaves) | Fallen cones, leaves and petals | leaves | 0.02 | 8 / 8 / not drawn | 1 | READY_FOR_REVIEW |
| [`litter_petals`](http://localhost:5192/?vegetation=1&round=3&view=single&item=litter_petals) | Fallen cones, leaves and petals | petals | 0.03 | 12 / 12 / not drawn | 1 | READY_FOR_REVIEW |
| [`shrub_round`](http://localhost:5192/?vegetation=1&round=3&view=single&item=shrub_round) | Small mountain shrub (bare) | round | 1.14 | 428 / 88 / not drawn | 2 | READY_FOR_REVIEW |
| [`shrub_low`](http://localhost:5192/?vegetation=1&round=3&view=single&item=shrub_low) | Small mountain shrub (bare) | low | 0.94 | 470 / 110 / not drawn | 2 | READY_FOR_REVIEW |
| [`shrub_wide`](http://localhost:5192/?vegetation=1&round=3&view=single&item=shrub_wide) | Small mountain shrub (bare) | wide | 1.33 | 566 / 128 / not drawn | 2 | READY_FOR_REVIEW |

Files: `models/vegetation/sarcococca.glb` 47 KB, `models/vegetation/fern.glb` 15 KB, `models/vegetation/grass.glb` 15 KB, `models/vegetation/moss.glb` 19 KB, `models/vegetation/litter.glb` 13 KB, `models/vegetation/shrub.glb` 50 KB.

Measured 2026-12-04 on ANGLE (1600x900, headless Chrome, frame cap off):

| Scene | FPS (min) | Draw calls | Triangles drawn | Vegetation tris | Close/medium/far | Overdraw (layers per covered px, max) | GPU MB geo / atlas / billboards / bark |
|---|---|---|---|---|---|---|---|
| sarcococca lineup (all variants, dusk, snow) | 183 (70) | 20 | 3,750 | 1,266 | 3/0/0 | 3.29 (16) | 0.05 / 5.33 / 0 / 3.33 |
| fern lineup (all variants, dusk, snow) | 131 (18) | 14 | 1,418 | 100 | 3/0/0 | 1.74 (10) | 0.01 / 5.33 / 0 / 3.33 |
| grass lineup (all variants, dusk, snow) | 132 (18) | 14 | 1,378 | 80 | 3/0/0 | 2.5 (8) | 0 / 5.33 / 0 / 3.33 |
| moss lineup (all variants, dusk, snow) | 48 (22) | 18 | 1,650 | 216 | 3/0/0 | 2.42 (7) | 0.01 / 5.33 / 0 / 6 |
| litter lineup (all variants, dusk, snow) | 143 (51) | 14 | 1,618 | 200 | 3/0/0 | 1.31 (3) | 0.01 / 5.33 / 0 / 6 |
| shrub lineup (all variants, dusk, snow) | 125 (10) | 20 | 4,146 | 1,464 | 3/0/0 | 2.52 (15) | 0.05 / 5.33 / 0 / 6 |
| floor high profile (shadows, alpha test) | 112 (20) | 72 | 54,580 | 27,633 | 26/35/0 | 4.86 (23) | 2.64 / 5.33 / 9.07 / 8.67 |
| floor high + wind | 69 (33) | 72 | 54,580 | 27,633 | 26/35/0 | 4.86 (23) | 2.64 / 5.33 / 9.07 / 8.67 |
| floor high, shadows off | 83 (9) | 42 | 28,089 | 27,633 | 26/35/0 | 4.86 (23) | 2.64 / 5.33 / 9.07 / 8.67 |
| floor high + alpha-to-coverage | 72 (27) | 72 | 54,580 | 27,633 | 26/35/0 | 4.86 (23) | 2.64 / 5.33 / 9.07 / 8.67 |
| floor low profile (mobile stand-in) | 180 (64) | 38 | 16,839 | 16,383 | 9/29/0 | 4.07 (23) | 2.64 / 5.33 / 2.27 / 8.67 |
| floor low profile + CPU 4x slower | 38 (14) | 38 | 16,839 | 16,383 | 9/29/0 | 4.07 (23) | 2.64 / 5.33 / 2.27 / 8.67 |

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
