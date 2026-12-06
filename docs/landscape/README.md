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
