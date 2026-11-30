# House LOD benchmark — Dell Inspiron 15 3511

Date: 30 Nov 2026 • Status: **recommendation for the user's approval** (nothing changed in the town app)

Raw data: `house-lod-results.json`, 28 runs. Comparison images: `images/` (kept locally, not in git; recreate with `node tools/bench/run.mjs visual`). Tools: `tools/bench/` and `tools/blender/kathkuni/lod.py`.

## What was built

| Level | Used at | Triangles | Draw calls | How detail is kept |
|---|---|---|---|---|
| LOD0, detailed (unchanged, hash `f10adf6f…`) | under 25 m | 24,597 | 7 | real geometry |
| LOD1, medium | 25–55 m | 3,933 (4,423 after the window fix) | 1 | outline geometry kept (corner beams, brackets, pillars, railing lattice, stair, roof edges); stone joints, slates, carving and arches baked into a texture |
| LOD2, distant | over 55 m | 396 (572 after the window fix) | 1 | main masses; each gallery side is one see-through baked picture |

- **Texture:** one 1024×1024 atlas, baked in Blender from LOD0 itself under even light. Its 48 texels per metre is our own work, with no download or licence.
- **Switching:** happens at 25 m and 55 m, with 8% hysteresis so a house doesn't flicker between levels. Unit tests show it matches Three.js's own `THREE.LOD` frame by frame.
- **Visual change at a switch:** 2.8% of pixels change visibly at 25 m and 2.3% at 55 m (town lighting).

## Test conditions

- **Hardware:** Intel Iris Xe with driver 32.0.101.7088, confirmed from inside the browser each run. Chrome 158 in a visible window.
- **Power:** mains (battery charging 62→74%), Windows Balanced plan.
- **Other activity:** 33 of the user's own Chrome processes were also open.
- **Window size:** 1366×768 at pixel ratio 1, unless marked 1080p.
- **Frame rate:** uncapped runs show headroom. 60 Hz runs show what a visitor sees on this 60 Hz screen.
- **Each run:** 3 s warm-up, 12 s walking the lanes at eye height, then 8 s circling above, like the tour view.
- **Lighting:** the same sky, fog and lights as the town. No shadows or bloom yet.

## Results

### Houses alone (uncapped; walk / overhead)

| Houses | Automatic LOD | Instanced LOD | All detailed, no LOD |
|---|---|---|---|
| 10 | 411 / 428 fps, 16 / 12 calls | 291 / 351 fps | 429 / 331 fps, 72 calls overhead |
| 20 | 429 / 270 fps, 19 / 22 calls | 293 / 280 fps | 311 / 225 fps, 142 calls |
| 40 | **325 / 302 fps, 37 / 42 calls**, 119k / 23k triangles | 264 / 268 fps | 277 / 152 fps, 282 calls, **984k triangles** |

At 40 houses, 6 are detailed, 15 medium and 19 distant on average while walking. Overhead, nearly all are distant.

### The town as it is today, and with houses added

| Scene | Walk | Overhead (tour view) | Draw calls (walk / overhead) |
|---|---|---|---|
| Town today, uncapped | 145 fps | 79 fps | 199 / **938** |
| Town + 40 houses (LOD), uncapped | 108 fps (repeat run: 105) | 47 fps (repeat run: 63) | 317 / 1,100 |
| Town today, 60 Hz | 60 fps | **53 fps, 29.5% of frames late** | |
| Town + 10 / 20 / 40 houses, 60 Hz | 59 / 59 / 60 fps | 59 / 56 / 51 fps | |
| 40 houses alone, 60 Hz | 60 fps, 0.3% late | 60 fps, 0.6% late | 11 / 4 |
| Town today, full-screen 1080p | 95 fps | 50 fps | |
| Town + 40 houses (LOD), 1080p | 72 fps | 43 fps | |

"Late" means a frame took over 20 ms, so the screen showed the previous picture again.

### Memory and download (one house design)

- **Graphics memory:** 1.6 MB of geometry plus 11.2 MB of textures, about 13 MB in total. **Forty copies use the same memory as one**, because they share it. Each extra house design adds its own memory.
- **Download sizes:**

| File | Raw | With normal web compression (gzip) |
|---|---|---|
| Detailed house (LOD0) | 1,276 KB | 293 KB |
| Medium + distant houses (PNG texture) | 1,166 KB | 877 KB |
| Medium + distant, WebP texture *(size test)* | 426 KB | 162 KB |
| Medium + distant, WebP + Draco *(size test)* | 147 KB | 140 KB |
| Detailed house, Draco *(size test)* | 156 KB | 140 KB |

The size test files pass the official validator but **haven't been checked visually**. Draco needs a decoder library, which requires approval first.

## What the numbers say

1. **The houses aren't the bottleneck.** Forty detailed houses with automatic LOD take about 1.5 ms per frame on their own and hold a steady 60 fps.
2. **The existing town already drops frames in the tour view.** Its roughly 940 draw calls there come from about 170 trees drawn in 4 parts each, ornaments, string-light bulbs and labels. In this test, draw calls were the clearest sign of a slow view, and triangle count mattered much less.
3. **Triangles are cheap on this laptop.** 984,000 triangles still ran at 152 fps.
4. **LOD matters.** With 40 houses in the tour view, it cut triangles from 984,000 to 23,000, draw calls from 282 to 42, and frame time by half.
5. **Instancing houses didn't help.** It was slower than `THREE.LOD` in nearly every run: each house already uses only 1–7 draw calls, and instancing culls hidden parts less precisely. Instancing pays off for many small repeated objects, such as trees, rocks and lights.
6. **Full screen costs about 30%.** At 1080p, walking speed dropped from 108 to 72 fps, so adaptive resolution is a worthwhile quality setting.

## Recommended budget (provisional; laptop only, phone test still to come)

| Item | Current | Recommended | Why |
|---|---|---|---|
| Frame time on the Dell, full screen | — | median ≤ 12 ms, 95% of frames ≤ 16.7 ms | keeps 60 fps with room for avatars, sound and multiplayer |
| Draw calls in any view | ≤ 250 | **≤ 300** | walking views at 200–320 hold 60 fps; the tour view at 940 doesn't |
| Visible triangles (laptop) | ≤ 600k | **≤ 1,000,000** (phone limit set after its test) | 984k still ran at 152 fps |
| Detailed house, nearby | 25k | keep **25k**; up to **40k** for a few landmark buildings (café, community hall), always with LOD | 40 houses cost about 1.5 ms |
| Medium / distant house | — | ≤ 5,000 / ≤ 600 triangles, 1 draw call each | measured 3,933 / 396 |
| Switching distances | — | 25 m / 55 m, 8% hysteresis | 2–3% of pixels change at a switch |
| Number of detailed houses | — | up to 40 is fine for performance (you chose fewer) | measured |
| Graphics memory per house design | — | ≤ 15 MB now; ≤ 5 MB once textures use the KTX2 format | measured 12.8 MB |
| Download per house design | ≤ 1 MB untextured | **≤ 400 KB compressed** | WebP + Draco gave about 300 KB |

## Order of work before any reduction in beauty

1. **Cut the town's draw calls.** Instance the trees, ornaments and string lights, and batch the labels (planned in W11/W12). This is the biggest gain, and it fixes the tour view.
2. Use built-in `THREE.LOD` for houses, not instancing.
3. **Compress downloads.** Use WebP textures (no new library) and Draco or Meshopt geometry (needs a decoder; approval required). Use KTX2 textures to cut graphics memory (needs the `toktx` tool; approval required).
4. Add adaptive resolution and quality tiers for full screen and weaker devices.
5. **Visual reductions:** none are needed on this evidence.

## Problems found in the LOD versions

- ~~In LOD1, the windows glowed brighter than in LOD0.~~ Fixed: the bars and frames had blurred away in the texture, so they are shapes again (LOD1, LOD2), along with flat gallery pillars in LOD2. At 55 m the distant windows still look slightly brighter. The benchmark above used the versions before this fix (about 500 and 180 fewer triangles).
- LOD1's eaves look slightly heavier, and its stone base looks flatter in a close side-by-side comparison.
- LOD1 is softer at 14 m than at its intended 25 m and beyond, as expected.
- The switches were only checked in still screenshots, not while moving.

## Not tested

- phones, Safari and Firefox, battery power
- long sessions, where the laptop may slow down as it heats up
- shadows, bloom, the V03 textures, terrain, avatars
- LOD inside the real town (this used a separate benchmark page)

## Measurement limits

- **Noise:** the same tour-view run gave 47 and 63 fps, so overhead numbers vary by up to a third. Walking numbers repeated within 3%.
- **Camera paths:** the circling view is wider for a bigger village, so it sees more of the town. "Town + N houses" therefore mixes the cost of the houses with the cost of the extra town in view. The houses-alone runs are the clean comparison.
- **Uncapped runs:** frames can queue up ahead of the graphics chip, so their worst-1% numbers aren't meaningful. Use the 60 Hz runs for smoothness.
- **Graphics-process memory counter:** it includes Chrome's own baseline and varied run to run. The scene-data estimate above covers our assets.

---

## Tree instancing (1 Dec 2026)

The 170 deodars were drawn as about 680 separate parts. They now use instancing: one draw call per part type, so 4 in total, with the same shapes, colours, positions and sizes. A unit test confirms every part's position matches the old nested version exactly. The old version is kept on the benchmark page only (`?trees=classic`) for comparisons.

**Looks:** in real Chrome, 0.0000–0.0013% of pixels changed visibly across four views (a few edge pixels). The 8 saved town screenshots pass without updating.

**Speed:** old and instanced trees alternated, in two rounds. Raw data is in `trees-results.json`.

| On mains power (round 1) | Old trees | Instanced trees |
|---|---|---|
| Draw calls, walking / tour view | 230 / 935 | 104 / 529 |
| 60 Hz, town today: tour view late frames | 14.7% | **1.9%** |
| 60 Hz, town + 40 houses: tour view | 36 fps, 99% late | **56 fps, 6% late** |
| Uncapped, town + 40 houses: walk / tour | 66 / 38 fps | 94 / 57 fps |
| Full-screen 1080p, town + 40 houses: walk / tour | 63 / 35 fps | 78 / 49 fps |
| Scene geometry memory / JavaScript memory | 2.9 MB / about 60 MB | 1.1 MB / about 35 MB |

- **Round 2:** the first three pairs confirm the gains: the tour view's frame time fell 18–21%. The laptop then switched to battery, and the last six runs slowed 2–3 times for both versions. Those still compare old against new fairly, with instanced 13–19% faster in 1080p, but their absolute numbers aren't valid.
- **Outlier:** one pair went the other way, with instanced trees slower in the round 1 "town today" tour view. Its round 2 repeat was 18% faster.

**What is left:** 529 draw calls in the tour view, against the 300 budget. They come mostly from the placeholder houses and shops (one call per part), the Christmas-tree ornaments, string-light bulbs, labels and mountains. They weren't changed: this task covered trees only.

