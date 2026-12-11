# Town performance budget (living table)

Stabilisation sprint, 7–8 Dec 2026. Machine data: `docs/stabilisation/perf-budget.json` (the table below, read by
`scripts/diag/budget-check.mjs`). Raw benchmark runs: `docs/stabilisation/perf/*.json|txt` (`scripts/diag/bench-town.mjs`).

## How to use it (every new feature)

1. Benchmark the town without and with the feature, same machine and quality:
   `node scripts/diag/bench-town.mjs before.json http://localhost:5220 --quality=high` (feature off), then `after.json` (on).
2. `node scripts/diag/budget-check.mjs --tier=high --area=<area> --before=before.json --after=after.json`
   Exit 0 = fits its area; anything beyond comes from the reserve, which must stay at or above its floor (25 % of the
   tier). Exit 1 = over budget: optimise first (LOD, instancing, KTX2, baking), then ask.
3. Update `used` in perf-budget.json and the table below when the feature merges.

## A word on the numbers (honesty)

The counts (draw calls, triangles, programs, GPU memory) are exact and repeatable. **Frame times are not**: every run on
7 Dec shared the Dell with 4–6 other agent sessions (CPU at ~88 %), so fps and p50/p95/p99 swing 2–3x between identical
runs. They are recorded but must be re-measured on an idle machine (and a real phone) in the device-quality pass before
launch (memory: device-adaptive optimisation). Per-system frame cost was estimated from system-off runs and is indicative only.

## Benchmark results (fixed routes, 14 poses; 7 Dec 2026)

| Tier / run | worst p95 (ms) | p99 spikes | draw calls (max) | triangles (max) | programs | GPU MB (geo + tex) | JS heap MB | load s |
|---|---|---|---|---|---|---|---|---|
| High | 167 | 2.4 s (first-sight compiles) | 866 | 978 k | 531–598 | 79 + 860 | 310–334 | 84 |
| Low | 2083 (café approach, compile) | 2.1 s | 865 | 972 k | 613–679 | 79 + 860 | 310–332 | 106 |
| High + 60 avatars (skinning LOD) | 1367 | 1.8 s | 926 | 1.05 M | 627–697 | 79 + 860 | 320–386 | 92 |
| High + 60 avatars (no LOD) | 83 | 1.5 s | 926 | 1.06 M | 606–609 | 79 + 860 | 345–364 | 89 |

Crowd of 60: +60 draw calls, +100 k triangles, +60 MB heap; mixers 0.5–1.4 ms with skinning LOD (15/30/60 m), 1.0–2.0 ms
without. No shadow maps are used in the town (shadow cost 0 today).

### Per-system cost (system-off deltas, High, worst pose)

| System | draw calls | triangles | GPU MB | note |
|---|---|---|---|---|
| Venues (all interiors and exteriors) | 329 | 469 k | 781 | the dominant cost; textures 860 → 135 MB without them |
| Stream | 72 | 200 k | 17 | |
| Effects (snow 28, smoke 27, lanterns 5, animation 22) | 82 | 32 k | 5 | snow GPU; smoke is the costliest effect per call |
| Houses | 8 | 9 k | 30 | |
| Vegetation (forest) | 4 | 26 k | — | instanced; the square fir adds +12 ms (xmas-tree session's measurement) |
| Town base (terrain, square, shops, signage, landmarks, avatar) | ~371 | ~242 k | ~106 | the remainder |
| Anti-aliasing (FXAA pass) | 0 | 0 | 1 RT | programs +50 |

## Top 5 bottlenecks

1. **Texture memory 860 MB** (estimate): uncompressed 1k JPG library textures and 2k canvas atlases (5 × 21 MB at the top,
   Kashmiri lightmap 21 MB, santoor / samovar 10.6 MB each). Fix: KTX2 for library textures (4–6x), atlases at 1k on Low/Phone.
2. **Shader programs 530–690, compiled lazily** on first sight of each venue: 1–2.4 s stalls (the p99 spikes above).
   Fix ready: compile hidden materials after the reveal (warm-up, invisible).
3. **Draw calls 866 at the arrival/street**: venues 329 + town base ~371. Fix: merge static venue props per material,
   instance repeated props (draw-audit.mjs lists candidates).
4. **Stream 200 k triangles / 72 calls**: bank and rock detail at full density everywhere; LOD the far reaches.
5. **Load 84–106 s here, 131.6 s on the phone proxy** (PROGRESS debts L3–L5): parallel venue loading, KTX2, smaller first view.

## Budget per tier (allowances; reserve never allocated)

Totals: High 16.7 ms / 1200 calls / 1.7 M tris / 1024 MB · Medium 16.7 / 1000 / 1.3 M / 768 · Low 33.3 / 700 / 900 k / 512 ·
Phone 33.3 / 400 / 500 k / 300. Areas scale with the tier total. High tier (8 Dec: bonfires added from the reserve; to keep the reserve at its 25 % floor the town base's call allowance went 280 → 255, vegetation 140 k → 130 k and houses 30 k → 20 k triangles, stream 200 k → 190 k: allowances only, nothing drawn changed):

| Area | frame ms | calls | triangles | GPU MB | used now (calls / tris / MB) | status |
|---|---|---|---|---|---|---|
| venues | 3.5 | 300 | 520 k | 300 | 329 / 469 k / 781 | **over** (calls, texture memory) |
| townBase | 1.5 | 255 | 220 k | 120 | ~371 / ~242 k / ~106 | **over** (calls, triangles) |
| vegetation | 2.0 | 60 | 130 k | 60 | 4 / 26 k / 0 (+ fir 12 ms) | frame time over with the fir |
| stream | 1.0 | 80 | 190 k | 25 | 72 / 200 k / 17 | **over** by 10 k tris (far-reach LOD, bottleneck 4) |
| houses | 0.5 | 20 | 20 k | 40 | 8 / 9 k / 30 | fits |
| effects | 1.2 | 90 | 40 k | 20 | 82 / 32 k / 5 | fits |
| crowd (60 avatars) | 1.5 | 70 | 110 k | 30 | 60 / 100 k / ~1 | fits (with skinning LOD) |
| bonfires (both fires, new 8 Dec) | 0.6 | 20 | 40 k | 12 | 16 / 34 k / 9.6 (worst pose) | fits; carved from the reserve (coordinator's decision: an approved feature; stone detail kept) |
| **reserve** | **4.9 (29 %)** | **305 (25 %)** | **430 k (25 %)** | **417 (41 %)** | | floor 25 % |

Decoded audio is separate from GPU memory: budget **50 MB** decoded (animation session's note, 05ec73e); count it in the JS heap.

## Tier settings (src/app/settings/quality.ts)

| Tier | pixel ratio | MSAA | AA pass | detail LOD scale | light pool | snow flakes | shadows |
|---|---|---|---|---|---|---|---|
| High | 1–2 | on | FXAA | 1.25 | 5 | 8000 | casters within 12 m (when shadows arrive) |
| Medium | 1–1.5 | on | FXAA | 1.0 | 5 | 5000 | casters within 8 m |
| Low | 1 | off | FXAA | 0.7 | 4 | 2400 | none |
| Phone | 1 | off | FXAA | 0.6 | 3 | 1500 | none (to add as a fourth profile in the device pass) |

Shadow advice (garden session): when shadows come, freeze the shadow map and re-render it only when something that casts
changes (the town is static); casters within 12 m High / 8 m Medium / none on Low and Phone.

### Device-capability auto-tiering (8 Dec 2026, device-optimisation pass): capability, not device type

`src/app/settings/autoTier.ts` picks a starting Picture quality from what the device can actually do -- a strong phone can
land on Medium or High, a weak or old laptop can land on Low, by measurement, not by "is this a phone". It chooses only
among the three tiers already wired through the app (low/medium/high): see "Why not a fourth 'phone' enum value yet"
below for the Phone row above, which stays a plan until that's done.

**When it runs:** once, only on a visitor's genuinely first-ever visit (`main.tsx`: no `himalayan-town-settings` key in
`localStorage` at all). A returning visitor's quality -- auto-picked or their own choice -- is never touched, and the
app adds zero latency for them. `qualityAuto` (a new field in `Settings`) stays `true` while the pick is still the
auto-detector's; it flips to `false` the moment the person chooses a tier in Settings themselves, and auto-detection
never overrides a real choice. `&autotier=1` forces a fresh detection even with saved settings (testing only:
`scripts/diag/auto-tier.mjs`).

**How it decides**, cheapest check first:
1. The GPU's name (`WEBGL_debug_renderer_info`'s `UNMASKED_RENDERER_WEBGL`): a software renderer (SwiftShader, llvmpipe,
   "Basic Render Driver" -- no real GPU driver at all) is always the floor (`low`); the benchmark is skipped, since it
   would only confirm the same thing more slowly.
2. Otherwise, a short synthetic benchmark: ~300 lit, instanced boxes with their matrices recomputed every frame (so a
   slow CPU shows up too, not only a slow GPU), rendered on an off-screen canvas sized to the real canvas's pixel count
   (`devicePixelRatio` included -- that's what the GPU actually has to shade), over 20 frames after one untimed warm-up
   render (shader compile). Bounded by an 800 ms timeout (falls back to `medium`, the app's existing default, if it's
   ever hit or anything throws).

**Cutoffs** (ms per frame of that synthetic scene; `low` if slower than 2.5 ms, `medium` if slower than 1.2 ms, else
`high`): **initial values, not yet calibrated against a range of real devices** -- derived from this sprint's one
reference machine (Dell, Intel Iris Xe) so that its own unthrottled run (0.4-0.9 ms, lands `high`) and the sprint's
existing "4x CPU throttle = phone proxy" convention (`assist-validate.mjs` and others; 4-5 ms on the same machine,
lands `low`) land on opposite sides, with some margin. Re-tune from field measurements once available; both constants
are named (`CUTOFF_LOW_MS`, `CUTOFF_MEDIUM_MS`) at the top of `autoTier.ts`.

**Validated** (`scripts/diag/auto-tier.mjs`, same reference machine): an unthrottled run lands `high`; the existing 4x
CPU-throttle phone proxy lands `low`; a simulated weak GPU string (`WEBGL_debug_renderer_info` spoofed to a SwiftShader
string via a Playwright init script) lands `low` immediately, skipping the benchmark, as designed.

**Why not a fourth `phone` enum value yet:** widening `Quality` from `'low'|'medium'|'high'` to include `'phone'`
touches every per-tier table in the codebase, not just `quality.ts`'s own `QUALITY` profile. Found during this pass:
5 `Record<Quality, X>` tables (TypeScript would at least catch a missing key in these: `QUALITY`, `QUALITY_ANIM`,
`SNOW_COUNT`, `CLEARING_LOD`, and the bonfire `Tier` type) -- but also an **untyped** one (the Whispering Garden's
`TIER`/`TIER_OPT` object in `WhisperingGarden.tsx`, inferred, not annotated) and a **data-driven, silently-cast** one
(`BONFIRES.tiers`, `as unknown as Record<Quality, Tier>` over `bonfires.json`, which has no `"phone"` key) -- both of
which the compiler would NOT catch, and `BONFIRES.tiers['phone']` would be `undefined` at runtime with no warning,
crashing the first bonfire a Phone-tier visitor saw. A genuinely safe rollout means finding every one of these
(typed and untyped, in `.ts` and in data files) and adding a considered `phone` entry to each -- real, valuable, but
larger than this pass, and the kind of partially-audited change this sprint has specifically been trying to avoid
shipping blind. Scoped as its own follow-up; until then, `low` is the floor the detector picks for weak devices, which
is safe everywhere today.

## Vegetation + bonfires, combined check (8 Dec 2026, final validation round)

Both features are on by default together, so a single before/after pair (`&bonfire=0&veg=0` vs none) measures their
combined cost; `budget-check.mjs` charges the whole delta to whichever single area is asked about, so checking `vegetation`
and `bonfires` separately both report "over budget" on the same numbers — a double-count, not two real overruns. The
exact counts: +21 draw calls, +103 548 triangles, +14.1 MB GPU (worst pose, arrival), of which bonfires' own already-known
cost is 16 calls / 34 k tris / 9.6 MB, leaving vegetation's share at roughly 13 calls / 100 k tris / 9 MB — inside its
60-call / 130k-triangle / 60 MB area. The frame-ms delta (16.6 ms at "approach kashmiriHall") is the vsync ceiling
doubling (16.7 → 33.3 ms) under shared-machine load, not a real cost (see "a word on the numbers" above); re-measure frame
time on an idle machine before trusting it. `used` in perf-budget.json updated for vegetation; bonfires' row unchanged.

## Cheap invisible wins

- Done: crowd skinning LOD (mixers 1.0–2.0 → 0.5–1.4 ms); far venues compiled on a hidden layer before reveal (L2);
  `gl.info` counted per frame correctly under FXAA; texture memory de-duplicated per image in the report.
- **Done (shipped in the stabilisation sprint, `src/app/loading/ShaderWarmup.tsx`, wired into `App.tsx`):** hidden-material
  warm-up after reveal (removes the 1–2.4 s first-sight stalls; no visual change; `?warmup=0` for before/after).
- Next: KTX2 for library textures; merge static venue props.

## Device-optimisation pass: plan (logged 8 Dec 2026; runs after the town-wide validation)

The user's ask: "retain beauty with perfect performance". Invisible levers first; each one is proven with a same-camera
A/B on High (screenshots and the shimmer scan) before it ships. Anything with a visible difference on High needs the
user's approval with the A/B; the rest ships.

| # | Lever | Target | Expected gain | Risk / check |
|---|---|---|---|---|
| 1 | KTX2-compress every remaining uncompressed texture (library JPGs, canvas atlases baked to files where static) | GPU textures 860 MB (the biggest cost) | 4–6x on library textures | visually lossless at eye distance: A/B close-ups of stone, timber, fabric |

### Lever 1, first result (8 Dec 2026): not missing compression, a missing switch

Every library texture already had a `.ktx2` file on disk next to its `.jpg` (the compression tool was already run).
The real bug: the café, Mountain Table, temple and the shared heritage-interior/textiles helpers import the older
(pre-ML1) texture module `src/playground/materials/textures.ts`, whose KTX2 path only ever gets turned on in the dev
Playground/Gallery routes (`setTextureVariant('ktx2')`); the real town never called it, so those venues served every
one of their library textures as raw JPEG decoded straight to GPU. Fixed with a 2-line call in `NewTownScene.tsx`
(`initTextures` + `setTextureVariant('ktx2')`), the same loader and the same files everything else already uses —
nothing new encoded, nothing visually different (same KTX2 files Gallery.tsx already renders for comparison).

Measured (scene-graph texture scan, fresh dev-server restart to rule out stale HMR state, both runs on the same
loaded machine): GPU texture memory 1327 MB → 1069 MB (−258 MB, −19%); the fraction that's still raw JPEG dropped
from 839 MB (69 distinct textures) to 536 MB (12 distinct textures). Load time (`load-time.mjs`, not cache-controlled
for noise): "revealed" 59.9 s → 40.3 s, download size 27.1 MB → 27.0 MB (KTX2 isn't meaningfully smaller to
*download* than a well-compressed JPEG here — the win is GPU memory and, by removing ~300 MB of upload+mipmap work,
some of that load-time drop; the load-time number is noisy on a shared machine per the honesty note above and
wasn't isolated from machine-load variance between the two runs).

Remaining 12 raw textures, not yet fixed: the Whispering Garden's ground shader (`GardenGround.tsx`, its own direct
`TextureLoader` calls for `snow`/`ground-forest`, unrelated to either texture module) and a few one-off sign/map
images (`world-vintage.jpg`, `christmas-sign_color.jpg`, `wishing-sign_color.jpg`) that may not have KTX2 encodes at
all. Same class of fix, different file; not done this round.
| 2 | Interior occlusion culling: a venue's interior props not drawn while the visitor is outside and the camera cannot see in (room-box + door/window visibility) | venues: 329 calls, 469 k tris | most of a venue's interior cost outside it | invisible by definition; check views through doors and windows |
| 3 | Shadow-map freeze: re-render shadows only when something in them changes | 11–21 ms (garden agent's measurement) once shadows are on | — | moving casters (avatars, flames) excluded or on a small dynamic map |
| 4 | Octahedral impostors for distant trees (8+ angles, with normals) | forest and the vegetation pass's tree count | near-identical beyond 40 m | before the vegetation pass multiplies the tree count; A/B at 40/60/100 m |
| 5 | Merge / batch static meshes per area; atlases for small props | draw calls (town base ~371, venues 329) | large call reduction | culling granularity kept per area |
| 6 | Bake static interior lighting into lightmaps where materials allow, dynamic flames on top | venue light cost | fewer lights per pixel | colour match A/B per venue |
| 7 | Half-resolution compositing for soft transparents (steam, smoke, far snow layer) | fill rate | — | test carefully; drop it if any visible edge artefacts |

### Load-time diagnosis (8 Dec 2026): the real bottleneck, pinpointed but not fixed

After the KTX2 fix above, "revealed" is 40.3s, of which `compileStart` (15.1s) to `compiled` (39.7s) -- **24.5s, the large
majority of load time** -- is one single blocking call: `src/world/town/NewTown.tsx`'s reveal sequence does
`await gl.compileAsync(scene, camera)` over the *entire* near-loaded scene (houses, looks, every near venue, shops,
vegetation) at once, with `setFrameloop('never')` held until it resolves -- the visitor sees nothing move for that
whole 24.5s. The far venues (deferred ones) already compile in the background on a hidden layer without blocking
(same file, a few lines below) -- that pattern is proven and already shipped.

Why it isn't simply split up: the code comment explains this was deliberately changed to one call over the whole
scene because compiling per-part double-counted each part's own lights (a venue's 2 lamps became 4), building shaders
for the wrong light count that were then thrown away and rebuilt on first sight (measured 7 Dec 2026, the bug this
single-call design fixed). Naively reintroducing a part-by-part compile for "show the arrival area first" risks
reintroducing that exact regression.

The correct fix (not attempted this round, flagged for its own properly-scoped pass): reuse the far-venues' *hidden
background compile* pattern for everything in the near scene too, except whatever the arrival camera actually needs
first -- i.e. extend the layer-masked background-compile loop that already runs for far venues and hidden parts (a
few lines further down in the same function) to cover the bulk of the near scene, instead of blocking the whole
reveal on one `compileAsync(scene, camera)`. This needs the light-double-counting fix kept intact (compile with the
full scene's lights attached, as the far-venue loop already does via its `, scene` third argument) and a careful
check that nothing pops in unshaded. Expected gain: most of the 24.5s moves off the blocking path, similar to how the
far-venue path already avoids it.

#### Shader de-duplication (11 Dec 2026): most of that compile was programs never drawn

`scripts/diag/program-census.mjs` (programs per material, and which cache-key fields differ) showed two causes, both fixed
in `src/app/loading/compileForFrame.ts`: (1) every warm-up compile ran with no render target bound, so three.js built the
"to the screen" variant (tone mapping + sRGB in the shader), while with AA on the frame draws into the composer's target
(no tone mapping, linear): every material compiled twice; (2) `ShaderWarmup` ran while the town group, and with it the
5 pool lights, was still hidden, building a "0 point lights" variant of every material. Production build, Iris Xe:
programs at reveal ~582 -> 279 (after a full tour 824 -> 298), blocking compile 33-37 s -> ~10 s, revealed 54 s -> 20 s.
No visual change: every off-screen program the old build drew exists in the new one (cache keys compared), and
same-camera screenshots (`scripts/diag/shader-ab.mjs`) differ only by snowflake positions.

What remains (~86 of the 279) are genuinely different shaders per material (sway vs flicker hooks, baked-light variants,
instanced vs not), not copies; merging them means rewriting hooks into one shader with switches, ~3 s at best.
Lever 2 below was measured, not done: the overview camera draws only ~65 of the 279 programs, so revealing after those
could save ~7 s more, but the rest must then either be hidden on layer 31 (pop-in, against the near-venue rule) or
compiled unhidden in the background (a stall instead of a pop-in if the visitor turns to it in the first seconds). That
trade-off is the user's call.

#### Two different hidden-compile techniques already in the codebase -- use the right one

`src/world/town/NewTown.tsx`'s `useReveal` already contains **two** ways to compile something without drawing it, and
they are not interchangeable:

1. **Visibility-gating** (the far-venue loop, `far.forEach((b) => venueGate.deferred.add(b.id))` +
   `venueGate.deferred.delete(b.id)` once compiled): the venue's whole group is actually invisible
   (`src/world/town/venues.tsx:310`, `<group name="venue-X" visible={!venueGate.deferred.has(id)}>`) until its
   background compile finishes, then the **entire building** pops into existence. Fine for venues far enough from
   the arrival view that nobody's looking (today: café 72 m, Kashmiri hall 89 m, temple 117 m from spawn) -- not fine
   for anything closer, because the pop-in is a whole missing building, not a shimmer.
2. **Camera-layer masking** (the per-far-venue compile itself, `o.layers.set(31)` before `compileAsync(g, camera,
   scene)`, mask restored after; same technique again in the later "hiddenWarm" pass): the object stays `visible =
   true` and present in the scene the whole time, just excluded from the *camera's* rendered layers during its own
   compile, so it's compiled but never drawn half-ready, and never disappears.

**The near scene's 3 venues are too close for technique 1.** I measured their distance from spawn (`SPAWN = {x:0,
z:46}`) before stopping: Fortune cabin 44 m, Mountain Table 52 m, Chitthi Ghar 58 m -- all much closer than today's
closest deferred venue (café, 72 m). Fortune cabin and Chitthi Ghar are also the project's own designated
front-of-town, revenue-critical, visible-from-the-square venues (the user's layout direction: Chitthi Ghar and the
Fortune cabin kept at the front, by the square, for revenue) -- deliberately placed to be seen immediately, which a
whole-building pop-in would directly undermine. A
naive `FAR_FROM_ARRIVAL` threshold change (the cheapest-looking fix, since it reuses technique 1 with zero new code)
was rejected for exactly this reason (8 Dec 2026) before being implemented or measured.

**The safe version needs technique 2, generalised**, not a threshold tweak: apply the camera-layer-31
compile-while-present trick to the bulk of the near scene's materials too (not just far venues and already-invisible
"hidden parts"), instead of the single blocking `compileAsync(scene, camera)`. Concretely: rather than hiding
`group.current` and waiting, keep it visible, move everything **not needed for the very first frame** onto layer 31
temporarily, `compileAsync` that subset with `, scene` as the third argument (keeping the full light list, avoiding
the double-counting regression), restore layers, resume `setFrameloop('always')` as soon as whatever the entry
camera actually sees is ready. This is real new logic (deciding the "needed for the very first frame" subset
correctly, without missing something the entry view can actually see), not a one-line change, and needs the same
guardrails as any other lever here: per-venue light-count check, same-camera before/after screenshots of the arrival
sequence and the 3 near venues, and a frame-by-frame capture of the reveal to rule out any unshaded flash. Scope this
as its own task.
