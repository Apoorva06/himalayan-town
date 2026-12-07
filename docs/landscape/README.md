# Outdoor landscape integration: the representative artisan street

The town's outdoor visual language is being set on one sample stretch before the town-wide rollout (user, 6 Dec 2026). The sample covers 26 m of the artisan street, from z 16 to 42, on terrain B, which is now the working version (A is the fallback).

- **Sample:** `/?town=new&layout=suggested&terrain=1&street=1`
- **Before** (old greybox stalls, cone trees, plain ground): `/?town=new&layout=suggested&terrain=1&off=realshops`

Nothing outside the sample section changes, with two exceptions:

- The six real shops now stand in all six slots.
- Trails are now drawn as earth in the ground texture.

The approved buildings, the layout and the interiors are untouched.

## 1. Audit

### Placeholders still in the town

| What | Where | Status |
|---|---|---|
| Greybox market stalls | artisan street | **replaced** by the six real shops, through an adapter (`src/world/town/townShops.tsx` and `config/townShops.json`); `&off=realshops` brings the stalls back for comparison |
| Cone "deodars" (old instanced forest) | town-wide | replaced by library trees **inside the sample only**; elsewhere they remain until the rollout |
| Christmas fir | square | placeholder cones with baubles; the wishing tree is still a slot marker |
| Whispering Garden furniture | garden | slot markers (benches, glows, cone deodars) |
| Bookshop | west | greybox; the stage is a simple timber platform |
| Gate | arrival | simple timber frame with text |
| Bonfires | clearing, spring | cone flames and logs |
| Street lanterns | lanes | plain iron posts; their light comes from the town's pool of 5 lights |

The cone mountains and the flat road ribbons are already gone when the terrain is on.

### Pending integration tasks

| Task | Status |
|---|---|
| Shops | **done** (this milestone), as above |
| Stream | done (V04), and it rides on the terrain |
| Garden (Whispering Garden), square trees (fir, wishing tree) | slots only |
| Venue life, NPCs | not started |
| Vegetation, town-wide | waits on the user approving this sample |

### Approved assets reused

- **Vegetation library:** 53 approved items, with the trunk fix in place (lighter bark, round 16-sided close trunks with a root flare, checked in the close-up frames).
- **Shops kit:** the six shops as delivered by `worktree-shops`, at the 12527e6 refinement.
- **Material library:** wood-weathered-exterior, stone-rustic, rock-surface, snow, ground-forest, macro-variation.
- **Terrain:** the terrain's dry-stone walls, boulders and steps.

## 2. Road language (drawn as stones laid in the ground, not a texture)

| Class | Look |
|---|---|
| **Artisan street** (and main routes) | weathered irregular natural stones in two sizes mixed: muted grey, earthy beige, subtle brown, with worn rounded edges. Snow lies in the joints and over the edge stones, so the edge of the road is ragged stone by stone. The walking line is worn bare. Each shop's apron is paved from its counter to the street. |
| **Square** | larger, flatter slabs (for the town-wide pass) |
| **Lanes** | smaller irregular stones, more snow between them, softer edges |
| **Forest and bonfire trails** | compacted earth, needles, scattered stones, light snow. No paving. |

Not used anywhere: kerbs, asphalt, straight edges or repeating tiles. The stones are generated from cells, so no two repeat.

## Natural snow and footpath material (town-wide system)

One material with parameters for every outdoor ground. It is not hard-coded per venue.

- **Code and settings:**
  - Shader chunk: `src/world/terrain/naturalGround.ts`
  - Presets: `src/world/config/groundPresets.json`, with seven classes (open, street, square, lane, courtyard, garden, trail)
  - Masks: `tools/terrain/ground_masks.py`, generated with the terrain build and rebuilt when the placement changes
- **What the masks hold:**

  | Mask | Channel | Contents |
  |---|---|---|
  | Usage | R | where people walk most, from the path graph: street > main > lane > trail, along the walking line, more at junctions and in front of shop counters and venue doors |
  | Drift | G | snow against buildings (more on the shaded north side), walls, boulders, benches, planters and trunks |
  | Canopy | B | thinner snow under the tree crowns |
  | Exposed | A | grass, moss and soil patches, more on sun-facing and steeper ground |
  | Classes | — | garden, courtyard (venue grounds, forecourts), trail |

- **How it draws:**
  - Paths appear and disappear under the snow stone by stone, with no outlines. Snow covers more stones away from the walking line and in drifts.
  - The stones are irregular, in two sizes, matte grey-earthy, with subtle relief (softly darker edges). The user rejected yellow and embossed stone.
  - Where people walk, the snow is packed and greyer, and footprints are sparse and varied.
  - Earth and needles show under the crowns.
- **Anti-tiling:** the snow, earth and grass maps are each sampled twice (turned and rescaled) and blended by large-scale noise.
- **Low tier:** `NG_LOW` takes one sample per map and drops the footprints.
- **Cost:** no extra draw calls (it is part of the terrain material). Two 512² RGBA masks per terrain variant.
- **Walking is unaffected:** navigation uses the terrain and the path graph, never the look.
- **Adopting it elsewhere** (Whispering Garden, courtyards): add `NATURAL_GROUND_GLSL` and `naturalGroundUniforms(...)` to that ground's material and call `naturalGround(worldXZ, splat, macro, rock)`.

## 3–4. Roadsides and vegetation in the sample

All of this is data in `src/world/config/landscape/streetSample.json`, generated by `tools/terrain/street_sample.py` from rules, so it stays editable.

- **Plants:** 90 plants from the library:
  - Trees: deodar, blue pine and silver fir of mixed ages, in loose clusters behind and between the shops, with background canopy further out. They never line the street (unit-tested).
  - Smaller plants: viburnum in bud, cotoneaster, sarcococca, grasses, ferns, mossy stones and pine-cone litter at tree feet and shop backs, plus a few tufts at the street's edge.
- **Benches:** two wooden benches at the two lane junctions, turned towards the view down the street, each with a low curving dry-stone wall behind it.
- **Signposts:** wooden signposts at the two junctions.
- **Planters:** terracotta planters at the Everlasting Garden and the kahwa shop.
- **No railings:** the street's edges nowhere drop by more than 1 m.
- **Snow:**
  - On the plants: snow caught on the upper branches, with the needles dark beneath.
  - On the walls: lumps on the top stones.
  - On the ground: macro variation across the snow and earth under the trees.

## Explorers' route (the user's question)

The data is in `src/world/config/landscape/proposals.json`.

- **Second crossing needed:** the café's bridge leads to the spring's ritual space. The steps to the stars start on the far side of the spring pool, and the pool and its rocky upstream reach lie between the two. The proposal is stepping stones, or a split-log footbridge, across the narrow rocky reach just upstream of the pool, from (38.2, −42.4) to (39.0, −46.6), about 3 m. It also leads up the temple's stepped base on its south side.
- **Stargazing terrace to temple:** there is no stream between them, but the temple faces west across a 1.0 m terrace step on B. The proposal is irregular stone steps, plus a 12 m ramp at 1:12 along the terrace edge.

## Results

See TESTING_BOOK §13 and `docs/renders/landscape/street/`:

- `before/` and `after/`: the same camera positions, at dusk and night
- `pair/`: before and after side by side
- `walk/`: a continuous walk through the sample
- `perf.json`: paired before/after frame rates and draw calls

## Roads and ground, town-wide (7 Dec 2026, user's order: roads before vegetation)

- **Roll-out scope:**
  - The natural snow and footpath material now covers the whole near map on the terrain. The old look is still available with `&ground=old`, for comparison.
  - Vegetation stays on hold outside the sample.
- **Pavement** (from the user's review of the sample):
  - Smaller irregular stones: the street's are 0.36 m cells, about 25–50 cm, with an occasional larger flag. The square's are larger, flatter flags.
  - Joints are thin and soft, filled with grey-brown earth, a little moss and snow, not dark lines.
  - Edges are chipped by noise.
  - Stone by stone, the colour varies and each stone tilts slightly (a subtle normal).
  - Ambient occlusion is soft at the edges, with damp patches and grit.
  - The walking line is polished (lower roughness).
  - No photo texture was needed. The stones stay matte and grey-earthy.
- **Transitions:** gravel and earth fill the road shoulder in an uneven band broken by noise. Snow takes whole stones away from the walking line.
- **Under trunks:** soil and needle rings.
- **Bug fixes from the bonfire and garden agents:**
  - Smooth value noise (`ngVN`) replaces the stepped hash, so no checkerboard.
  - Trail and garden stones are partly buried, mid-grey and soft-edged, dusted with snow.
- **Structures** (`config/landscape/structures.json`, user decisions), all on the shared ground hook and walkable:
  - The explorers' split-log footbridge, (38.2, −42.4) → (39.0, −46.6), with one handrail.
  - Stone steps from its north end up the temple's stepped base.
  - Stone steps from the stargazing terrace down to the temple's west forecourt. The temple approach is steps only.
  - Inside their corridors, the stream's and the terrain's walking rules give way, so the walking map bakes across them.
- **Lantern posts:**
  - One shared component (`Lanterns`): a squared deodar post with a collar, a capped top and a braced bracket.
  - Each carries the library's kerosene lantern, with no transmission, a warm flame and a soft halo. The light is pooled through the light director as data.
  - They are placed selectively (`landscape/lanternSpots.ts`): at doors, junctions, steps and bridge ends, plus one more on a long dark stretch of a main road, at an uneven distance.
- **Signposts:** the town-wide junction fingerposts replace the sample's own.

### The user's prompts, item by item

**Streets prompt, §2 Roads and pathways**

| Item | Status | Note |
|---|---|---|
| Artisan street: weathered irregular stone, muted grey/beige/brown, varied sizes | done | |
| Artisan street: gentle curves on the terrain | done | |
| Artisan street: room to gather | done | |
| Artisan street: seamless shop entrances | done | aprons paved to the counters, shops at street level |
| Square: larger, flatter stone | done | |
| Square: sightlines kept | done | terrain sightline checks |
| Square: tree rings left to the trees agent | done | |
| Secondary lanes: narrower irregular stone, softer edges, to every venue | done | the layout's lanes and door paths |
| Forest and bonfire trails: compacted earth, scattered stones, needles, light snow, no paving | partial | no exposed roots yet |
| Temple, spring, viewpoints: stone steps, natural stone and earth paths | done | |
| Temple, spring, viewpoints: step-free access | done | except the temple, which is steps only by the user's decision |
| Avoid kerbs, asphalt, straight roads, repetitive tiles and painted-on paths | done | |

**Streets prompt, §3 Roadside composition**

| Item | Status | Note |
|---|---|---|
| Low dry-stone walls | done | terrain walls with ragged tops, snow lumps and ends that die into the slope; sample boundary walls |
| Moss and irregular snow | done | |
| Benches at resting points | partial | the sample's two only |
| Lanterns | done | |
| Signposts | done | the town's fingerposts |
| Rock formations | done | boulders at wall ends and stepped bases |
| Railings on drops | done | none needed; the log bridge has its handrail |
| Shrubs, grasses, undergrowth | not done | town-wide on hold for the vegetation round |
| Planters at venues | partial | the sample's only |
| No repetition or symmetry | done | |

**Streets prompt, §5 Area character**

| Area | Status | Note |
|---|---|---|
| Artisan street | done | in the sample |
| Square | partial | ground only; the trees agent places the trees |
| Grove and bonfire | partial | trail ground only; the vegetation round comes later |
| Whispering Garden | partial | the garden preset exists; its agent adopts it |
| Café balcony | not changed | |
| Spring | partial | ground and bridge only |
| Temple | done | set into the slope, with steps |
| Stargazing and tower | not changed | |

**Streets prompt, §7 Terrain and snow**

| Item | Status | Note |
|---|---|---|
| Break up the white, show earth, stone, moss and needles | done | |
| Snow along edges and sheltered spots | done | drift mask |
| Snow on roofs | not done | the roofs are the buildings' own |
| No white ribbon on walls | done | |
| Foundations blended | partial | snow fillets from the drift mask; no soil band yet |
| Drainage and gradients kept | done | |
| No raise in elevation | done | |

**Footpaths prompt, §1 Natural footpaths and snow**

| Item | Status | Note |
|---|---|---|
| Paths appear and disappear beneath the snow | done | |
| Irregular exposed stone and compacted earth | done | |
| Snow partly over the path edges | done | |
| Some stones fully buried | done | |
| Compacted snow where people walk | done | usage mask from the path graph |
| Drifts by walls, trees and furniture | done | |
| Patches of grass, moss and soil | done | |
| Subtle, unrepeated footprints | done | |
| One shared system with presets (streets, gardens, trails, courtyards) | done | |
| Visual paths vanish without affecting walkability | done | walking uses the terrain and the path graph |

## Follow-up (8 Dec 2026): open issues from the roll-out

- **Stairs bedded in the ground:** the generator now shapes the terrain under each landscape stair, stepped just under the treads, and eases the banks on either side over 2.2 m. The treads no longer sink into the stargazing terrace or poke through the snow, and the bank behind the log bridge's north end is no longer a cliff.
- **Walkthrough:** routed over the nav map. Each venue's stop is a walkable spot 3.2 m out from its front, and the frames are densified along the route.
- **Natural ground on the low tier** (`NG_LOW`), paired headless runs on the loaded laptop, `docs/renders/landscape/roads/perf-low.json`. Draw calls are the same (+24 at the square and the overview: the lantern posts).

  | View | Old ground (fps) | Natural ground (fps) |
  |---|---|---|
  | Street | 16 / 20 | 13 / 15 |
  | Square | 30 / 29 | 19 / 24 |
  | Café | 19 / 25 | 15 / 9 |
  | Overview | 13 / 21 | 16 / 20 |

  The cost is roughly 15–25 %. For PERF_BUDGET: the ground shader is the main per-pixel cost of the terrain. If the low tier needs more headroom, the stone pattern could be limited to the paths (it already is) and the stochastic map samples dropped further.

## Town-wide vegetation (8 Dec 2026, user's brief; roads approved)

- **Data:** `src/world/config/landscape/vegetationTown.json`, generated by `tools/terrain/vegetation_town.py` from the layout and terrain B. It is editable: regenerate, or edit an entry.
  - 501 trees and 367 plants.
  - 15 library items, all approved. The palette is kept small so the draw calls stay inside the vegetation allowance.
- **Rendering:** one shared library field (`Vegetation` in `landscape/StreetSample.tsx`), instanced, with the library's LODs and billboards.
  - It replaces the old cone forest entirely. `&veg=0` brings the old forest back for comparisons.
  - Trunks block walkers. Shrubs, ferns and grass can be walked through.
  - The town waits for the plants before it shows.
- **Per area** (the user's table; deodar dominant):

  | Area | Planting |
  |---|---|
  | Entrance | giant and mature deodars, padam, berries |
  | Artisan street | mature deodars behind the shops, padam between them |
  | Between houses | young deodars, young silver firs grown large, padam |
  | Square | mature deodars round the perimeter, outside every sightline |
  | Kashmiri courtyard | chinar |
  | Misty Grove | deodars, old blue pines, silver firs, dense |
  | Whispering Garden | padam and poplar round it and behind it (never inside: the garden agent's) |
  | Stream | willow and poplar on the banks |
  | Spring | mature deodars and a willow |
  | Café | padam and deodars framing the balcony, its valley view kept |
  | Temple | giant and mature deodars behind it |
  | Stargazing terrace | open sky |
  | Outer forest | deodar, blue pine and silver fir in groups, with clearings and the valley views kept |

- **Ground layer:** cones, ferns and moss under the conifers; sweet box under the padam; moss and ferns by the water; dry grass and cotoneaster berries in exposed spots, gated by noise (not everywhere).
- **Bonfire clearings:** the bonfire agent's composed layout (`config/bonfireClearingTrees.json`) is planted as given. 7 of its 16 trees stood in the Kashmiri hall's footprint or on the west path, so they were left out and listed in that file. The fire ring, the seats and the approach line are kept clear.
- **Pending:**
  - Buransh (Rhododendron arboreum) is not in the library yet; add it when it lands.
  - The blue pine's pale, droopy colour is in the shared library's foliage cards and needs the library owner.
