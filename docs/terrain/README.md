# W01 Terrain: the hillside town

The V04 town (layout revision 2) on a south-facing Himalayan slope: the mountains rise behind it to the north, and a misty valley falls away to the south and east. Shown behind a flag until it's approved:

- Terrain A (moderate, default): `/?town=new&layout=suggested&terrain=1`
- Terrain B (moderately steeper, trial): `/?town=new&layout=suggested&terrain=1&terrainVariant=B` (a dev toggle top right switches A | B)
- Flat ground (unchanged): `/?town=new&layout=suggested`

Datum: the gate is 0 m. Elevations are moderate (user guidance, 5 Dec 2026). The old +8/+9 m levels are toned down to at most +6.4 m.

## How it works

- **Generator:** `tools/terrain/build_terrain.py`. Python, standard library only, deterministic.
  - **Inputs:**
    - the layout: `townBuildings.proposal.json`, `townGround.proposal.json` and `streamTown.json`
    - `src/world/config/terrainLevels.json`: anchors, pad levels, venue grounds and rules
  - **Outputs:**
    - `public/assets/terrain/suggested/height.png`: 16-bit, 0.5 m grid over 192 × 192 m
    - `public/assets/terrain/suggested/far.png`: 16-bit, 8 m grid out to ±640 m
    - `public/assets/terrain/suggested/splat.png`: ground blend
    - `src/world/config/terrain/A.json`: pads, walls, steps, the stream base, reports and hashes
    - `docs/terrain/section_A.svg`: cross-sections
- **The surface:**
  1. Natural ground: a regional slope plus a smooth surface through the anchors, plus gentle noise.
  2. Lanes: a profile along each lane, pinned to the pads it enters and to the lanes it joins, and gradient-limited.
  3. Flat pads: buildings, places, the square, venue grounds and the farm terraces. Each meets the slope with a soft bank (1:3.3, at least 3 m wide), or with a dry-stone wall where the step is more than 0.85 m (0.35 m for the field terraces).
  4. The stream: its banks are levelled, and its trench is carved under the stream's own geometry.
- **Runtime** (`src/world/terrain/`):
  - **Heights:**
    - `heightAt`, `normalAt` and `slopeAt` (pure, bilinear) are in `heightfield.ts`.
    - `groundY(x, z)` in `terrain.ts` returns 0 when the terrain is off, so every hook does nothing on the flat town.
    - A small 16-bit PNG reader (`png16.ts`) keeps the full precision. A browser canvas would cut the heights to 8 bits.
  - **Meshes:** six draw calls in all.
    - 4 core tiles: 0.5 m grid, or 1 m on the low tier.
    - 1 ring: 2 m grid.
    - 1 far landscape: 8 m grid.
    - The inner meshes have skirts, so changes of detail never show a crack.
  - **Ground material:** the library's snow, rock-surface setts, stone-grey flagstones, ground-forest floor, stone-rustic rock and macro-variation. These are blended by the splat, the slope and the macro map, in world space, so lanes are draped on the slope.
  - **Walls and steps:** 4 draw calls.
    - Instanced uneven stones in courses: dark wet stone, with moss low down.
    - A dark backing behind the stones.
    - A soft snow cap on top.
    - Instanced stone treads on steep secondary paths and trails.
- **Hooks into town code** (each marked `W01`):
  - **Placement:** houses, venues, shops, stage, greyboxes, the fir, fires, spring, lanterns, bulb strings, the gate, garden and wishing-tree slots, and the forest all stand at `groundY`.
  - **Player and camera:**
    - `Player.tsx`: the body stands on the ground, and the camera rig runs relative to the player's ground.
    - `townCamera.solid`: the camera stays out of the hillside, and building boxes count from their own ground.
  - **Collision:** walking is blocked where the slope is over 0.62 (wall faces and steep banks).
  - **Kashmiri hall:** its 60 m flat snow plate is dropped when the terrain is on. It covered the square.
  - **Stream:** `streamGround.ts` passes the stream config through `streamOnTerrain`.

## Levels (pads, metres above the gate)

| Place | Level | Above the square | Place | Level | Above the square |
|---|---|---|---|---|---|
| Arrival / gate | 0.0 | −1.8 | Christmas square, stage, The Mountain Table (+ porch) | 1.8 | 0 |
| Welcome garden | 0.15 | −1.65 | Chitthi Ghar | 2.1 | +0.3 |
| Artisan shops | 0.49–1.17 (on the street) | | Bookshop | 2.4 | +0.6 |
| House of Fortune | 1.8 | 0 | International café (+ site, spring path) | 2.5 | +0.7 |
| Whispering Garden | 2.6 | +0.8 | Secret spring pool | 2.5 | +0.7 |
| Kashmiri hall + forecourt | 2.7 | +0.9 | Forest bonfire clearing | 3.5 | +1.7 |
| Stargazing terrace | 5.0 | +3.2 | Temple | 4.6 | +2.8 |
| Koti-banal tower knoll | 6.4 | +4.6 | Trail cottage / gallery house 2 | 5.75 / 6.03 | |
| Farmhouse / farm terraces | 0.4 / 4 fields stepping down 0.7 m | | Forest edge (north) | rising to about +10 to +13 | |

The valley floor is about −55 m. A first ridge rises about 150–260 m beyond the rim, with higher ones behind it.

## Main routes (measured on the built terrain, worst 2 m stretch)

| Route | Length | Max | Average | From → to |
|---|---|---|---|---|
| Artisan street | 44.0 m | 7.2% | 4.1% | 0.0 → 1.8 |
| Lane to the Whispering Garden | 15.4 m | 6.7% | 5.2% | 1.8 → 2.6 |
| Poets' walk | 19.1 m | 6.7% | 3.1% | 1.8 → 2.4 |
| West path (bookshop, hall, bonfire) | 22.7 m | 6.7% | 3.7% | 2.7 → 3.5 |
| Upper path (hall, garden, spring) | 45.4 m | 8.0% | 1.4% | 2.7 → 2.5 |
| Café lane (square → International café) | 23.0 m | 7.5% | 3.0% | 1.8 → 2.5 |
| Lane to the International café | 14.5 m | 7.7% | 2.2% | 2.8 → 2.5 |

Every main route is within 1:12 (8.33%). The target of 1:15 (6.7%) is met on four of the seven. Steps appear only on secondary paths and trails: 34 treads.

## Walls

There are 12 dry-stone walls, 205 m in all:

- 8 on the farm terraces, 0.7–1.2 m high
- 3 round the temple's platform. The tallest is 3.5 m on its south side, above the stream's rocky ravine.
- 1 short one at the bonfire clearing, 1.0 m

## Rebuild (after moving buildings)

- **Live:** moved buildings already stand at the terrain's height under their centre. The stone skirt covers small differences.
- **Rebuild:** in the placement tool (`?town=new&layout=suggested&terrain=1&edit=1`, dev server), **Rebuild terrain** sends the live positions to the generator and reloads. A rebuild takes about 1–3 minutes on the laptop. The building gets its own flat pad, banks and walls.
- **From the command line:** `python tools/terrain/build_terrain.py --terrain A|B [--variant suggested] [--buildings file.json]` (levels: `src/world/config/terrainLevels.A.json` / `terrainLevels.B.json`; outputs `public/assets/terrain/<A|B>/`, `src/world/config/terrain/<A|B>.json`, `docs/terrain/section_<A|B>.svg`).

## Tests

- `npx vitest run tests/unit/terrain.test.ts`: heightAt, pads, buildings, gradients, the walk, sightlines, venues, determinism and the stream.
- `python -m unittest discover -s tools/terrain -p "test_*.py"`: helpers, plus a full rebuild compared byte for byte with the committed files.

## Variant B: moderately steeper (trial, 5 Dec 2026)

Same layout, rules and generator; only the levels file differs (`terrainLevels.B.json`: the regional slope ×1.83 in the town, easing back to ×1.25 at the forest edge so the backdrop and the valley stay as in A).

| Place | A | B |
|---|---|---|
| Entrance | 0 | 0 |
| Welcome garden | 0.15 (flat) | follows the slope (the street climbs through it) |
| Square, stage, The Mountain Table, House of Fortune | 1.8 | 3.1 |
| Chitthi Ghar | 2.1 | 3.4 |
| Bookshop | 2.4 | 4.0 |
| Whispering Garden, Kashmiri hall + forecourt | 2.6 / 2.7 | 4.1 |
| International café, spring pool | 2.5 | 4.2 |
| Bonfire clearing | 3.5 | 5.0 |
| Temple | 4.6 | 7.0 |
| Stargazing terrace | 5.0 | 8.0 |
| Tower knoll | 6.4 | 9.5 |
| Houses | from the slope | from the slope: gallery house 2 9.7, trail cottage 9.4, gallery house 1 4.0, bonfire granaries 4.6/5.0, farm 0.7 |

B main routes (worst 2 m / average): street 7.4/7.0%, Whispering Garden lane 7.5/6.5%, Poets' walk 6.7/4.7%, west path 7.2/4.0%, upper path 8.0/1.8%, café lane 7.5/4.8%, lane to the International café 8.1/2.7%. All within 1:12; the street cannot reach 1:15 at square +3.1 (44 m for 3.1 m).
B walls: 19, 226 m; the tallest 3.5 m is the temple's uphill (west) side cut below the stargazing terrace, the rest ≤ 1.6 m. Steps: 61 treads. Sightlines: all clear (smallest margin 1.03 m). Venues: all fronts in view from the square, all level with or above it (0 to +3.9 m).

## Both variants (5 Dec 2026 fixes)

- **Temple set into the slope:** irregular stepped dry-stone base on the downhill side only (steps 0.75–0.8 m, wobbly outlines; 2 steps in A, 4 in B), soft earth-and-snow banks where the ground falls further (no tall fill wall), boulders along the steps and shrub slots (`shrubSlots` in the metadata, for the vegetation library). Tallest temple wall: A 1.6 m (was 3.5 m). No wall stones in the stream's trench or on its banks.
- **Walls** die into the slope at both ends (top falls to the ground over 1.6 m, a boulder at each end), ragged tops, snow in lumps on the top stones instead of a white cap.
- **One set of steps to the stars:** the terrain's irregular treads; the stream's own slabs (which followed the stream's flat ground and were buried) are left out when the terrain is on.
- **Paving:** setts darker and warmer, snow only in the joints and at the edges, so the street and main lanes read against the snow.
