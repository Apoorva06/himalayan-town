# Asset-loading stalls: what causes them, and the shared loading strategy

Date: 4 December 2026. Dell laptop, Intel Iris Xe, Chrome with Direct3D 11, 1280×720, production build served locally.

**Measurement conditions.** All runs were made while another session's Blender jobs were using the CPU at 100%. Absolute times are therefore pessimistic, and run-to-run noise is large; compare runs taken in the same sequence. Each A/B pair was interleaved (off, on, off, on) so that both variants shared the same load.

## How it was measured

`scripts/profile-stalls.mjs` (cold and warm runs in one browser profile) measures every frame and splits the main-thread time inside it into:

| Part | What it covers |
|---|---|
| shader | `compileShader`, `linkProgram` and the status checks (where the driver's compile blocks) |
| texture | GPU uploads, plus decoding of any image not decoded beforehand |
| buffer | geometry uploads |
| draw | draw submission |
| parse | `JSON.parse` |
| other | the rest: React mounting, building scenes in JavaScript, model decoding, app logic and garbage collection |

It also records:

- network files and bytes, from resource timing;
- the shader programs and lights in use every 250 ms;
- the longest frame;
- the frame-time distribution.

The route is the café visit:

1. load at the lane in front of the café;
2. turn round;
3. walk in;
4. turn round inside (The Mountain Table comes into view across the square);
5. walk out and face the square.

There are two runs. **Cold** is a first visit: empty HTTP cache, empty GPU shader cache. **Warm** is the page reloaded: both caches filled.

Raw data is in `docs/perf/stalls/stalls-*.json`.

## Findings: actual contribution of each suspected cause

Baseline is the town as it was this morning: runs `cafe-off-1` and `cafe-off-2`, cold.

| Cause | Measured contribution | Notes |
|---|---|---|
| **Shader compilation** | **27–44 s of 36–69 s total stall time (about 65–75%)**. It produces all seven frames over 1 s: 10.9–15.5 s on the first frame, then 5–11 s single frames the first time The Mountain Table comes into view. | 77 programs. 25 of them exist only because of one transmissive material, below. |
| **One transmissive glass material** (`lantern-kerosene.glb`, "Lantern_01_brass", used by The Mountain Table) | **Doubles every frame while visible**: 1,063 calls and 823k triangles become 565 calls and 426k triangles when switched off at runtime (`scripts/diag/transmission-ab.mjs`). It also adds a second shader per material (linear colour, no tone mapping) that can only compile when the glass first appears. | Chitthi Ghar already strips transmission. The Mountain Table session and the shared library are fixing it (reported 4 Dec). |
| Texture decoding and GPU uploads | 0.7–1.3 s in total across all stall frames, cold; about 0.04–1 s warm | Textures are KTX2 (compressed) or small JPEGs, already efficient. |
| Model parsing (glTF JSON) | about 3 ms | Mesh decoding (meshopt) and KTX2 transcoding run in workers or inside "other". |
| Synchronous JavaScript and asset mounting ("other") | 7–23 s cold, mostly in 50–100 ms frames during the visit, and 1.6–2 s frames in the first seconds before the town appears | Under the background load, ordinary frames took 33 ms instead of 17 (p50). The early 1–2 s frames are module start-up, React mounting and building the venues in JavaScript. See "CPU profile" below. |
| Network requests | 60 files, 13.9 MB cold, all arrived by 14–27 s (local server); 0.02 MB warm | Off the main thread. It sets *when* things appear, but causes no stalls by itself. |
| Venue visibility transitions | Shader programs only. The light count stayed at 8 point lights throughout (`scripts/diag/light-count.mjs`), so roof hiding and wall stubs cause no recompiles. | Rule sent to every venue session: never hide or unmount lights (dim with intensity 0), or every lit shader in town recompiles. |

Warm cache, a returning visitor: shader stall time falls from 27–44 s to 1–2 s (Chrome keeps compiled shaders on disk). The longest frame falls from 11–15 s to 1.6–2 s. First-time visitors are the problem.

## The shared loading strategy

1. **Never use transmission** (refracting glass) anywhere in the town; glass uses plain transparency.
   - The library session is adding a rule to `docs/assets/LIBRARY.md`, a shared `prepareLibraryProp()` loader helper, and an asset-audit check that fails on `KHR_materials_transmission`.
   - The Mountain Table session is stripping transmission in its prop loader.
2. **Shader warm-up**: `src/app/loading/ShaderWarmup.tsx`, mounted once in `App.tsx`, town-wide.
   - After the first frame, it asks the renderer to prepare every material already loaded (`renderer.compileAsync`).
   - The browser's parallel shader compile (`KHR_parallel_shader_compile`, available on the Dell) does the work on driver threads while the town keeps animating.
   - It re-checks every 1.5 s, so venues that load later are prepared before they are first seen.
   - It does not move work to the town entry: nothing waits for it, nothing is hidden, and the entry view appears as before.
   - The two pitfalls found while building it, both measured:
     - (a) compiling part of the scene double-counts that part's lights, so the shaders came out wrong and were thrown away. It now compiles the whole scene; already-prepared materials cost only a look-up.
     - (b) transmission shaders cannot be prepared ahead, hence rule 1.
   - Verified: the programs in use before and after turning round are identical (52 → 52, none new; `scripts/diag/program-keys.mjs`).
3. **Constant light count**: venues dim distant lights with intensity 0, never hiding them. Sent to the Mountain Table session (its distant low-detail version) and to the house-types session (Chitthi Ghar's 24 m culling, and the town total).
4. **Asset reuse**: shared textures and props are loaded by path from the shared library, never copied (CLAUDE.md rule 9). The browser downloads, decodes and uploads them once.
5. **Progressive loading**: venues already load their models asynchronously and appear when ready. Together with 2, the first sight of a venue no longer compiles shaders inside the frame.

## Results with the strategy

Runs `fix-off-1/2` (warm-up off) and `fix-on-1/2` (warm-up on), interleaved. Both have transmission switched off by the test-only `?notransmission=1`, which simulates the fix the venues are making.

| After the town has appeared (reload, so venues arrive progressively) | Warm-up off | Warm-up on |
|---|---|---|
| Shader compiling inside frames | 2.3 s, 2.4 s | **0 s, 0.4 s** |
| Worst frame | 2.2 s, 1.2 s | **0.15 s, 0.28 s** |
| Frames over 100 ms | 8, 52 | 7, 5 |
| Shader programs at the end | 52 | 52 (the warm-up builds nothing extra) |

**What this shows.**
- With the warm-up on, a venue's first appearance no longer freezes the town.
- Removing transmission takes the town from 77 shader programs to 52, and stops every frame being drawn twice while the lantern is in view.

**What it cannot show yet.**
- **True cold-cache numbers.** Windows' graphics driver keeps its own cache of compiled shaders, outside the browser profile. After this morning's runs, a new browser profile no longer starts truly cold: cold shader time fell from 27–44 s (first runs) to 1–2 s in both variants. A true first-visitor measurement needs a machine, or a driver cache, that has never seen the town.
- **Smoothness.** The other session's Blender jobs kept the median frame at 33–50 ms instead of 17. Repeat on a quiet machine.

## CPU profile of a cold load (main thread, first 30 s)

`scripts/diag/cpu-profile-load.mjs` was run on an unminified build so function names are readable, with transmission off and the warm-up on. Raw data: `docs/perf/stalls/cpu-load.json`.

| Main-thread work | Time | Share of the 30 s |
|---|---|---|
| Waiting for shader programs (three.js `onFirstUse`: the first draw with a program waits for the driver to finish it) | 24.3 s | 81% |
| Idle | 12 s of wall time, overlapping with the GPU | |
| Geometry building in JavaScript (BufferAttribute, toNonIndexed, rotations: the venues built from code at start-up) | about 1.7 s | 6% |
| Garbage collection | 1.1 s | 4% |
| Renderer bookkeeping (uniforms, fog, polygon offset, colour conversion) | about 1.5 s | 5% |
| Text (troika) | 0.2 s | <1% |
| React mounting | 13 ms | <0.1% |
| Model decoding (glTF, meshopt, KTX2) | 8 ms on the main thread (the rest runs in workers) | <0.1% |

The script's automatic grouping put `onFirstUse` under "other JavaScript"; the table above re-groups it by what it waits for.

## What is still open

- The first frame of a cold visit still compiles the shaders of everything in view at the entry (about 50 programs) before anything can be drawn. The next step would be a short loading view that warms the entry's shaders before the town appears: this cost is unavoidable but could be shown as loading progress. It needs your decision, because it changes the entry experience.
- The early 1–2 s JavaScript frames, where venues are built in JavaScript at start-up, are listed in the CPU profile below. Moving those builds into baked GLB files (as the café shell already is) is a per-venue task.
- Measure again on a quiet machine, and on a phone when available.
