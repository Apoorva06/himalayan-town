# Shared town stream: prototype (W08.1)

Status: **READY_FOR_REVIEW** (4 Dec 2026), worktree `stream`, branch `worktree-stream`.
Playground (dev only): `npm run dev -- --port 5194`, then <http://localhost:5194/?stream=1>.

One continuous, intimate stream (1.4 to 3 m wide), built from data:

| Section (data `character`) | Where in the sample route | What it is |
|---|---|---|
| `waterfall_far` | on the mountain about 187 m north of the square | a thin flowing card in a dark rock cleft, with a little mist at its foot; never the close-up shader |
| `rocky` | (21, −68) to (31.4, −43.6), under deodars | narrow and wild; white water bends around boulders (the flow and foam come from potential flow around each boulder) |
| `spring_pool` | centred near (33.9, −39.3), level 0 | the hidden spring behind the café: still, clear, deep green-blue; the reflection spot and the ritual space |
| `rocky` → `calm` | the pool's spill down to the bridge (z −36 to −28.6) | the café's own stream data, unchanged |
| bridge | x 33.2–38.0 at z −28.6 | **the only crossing**: the café's footbridge in the explorers' style |
| `cafe` | z −26.6 to −14.3 beside the balcony | wide (2.2 m) and calm, water at −1.25, the pebble shore and retaining wall under the deck |
| `calm` | the village stretch to (56.8, 4.8) | gentle water along the village edge, bends following two rock formations, a streamside path, one dry-stone wall, two seating rocks, two lanterns |
| `cascade` | (57.4, 6.6) onwards | a 1.25 m drop, then the stream vanishes into the forest |

The sample route is 101 m of near stream. **The approved town layout is not changed**: the final route, gradients and sightlines are
set at terrain integration. Only the café reach is fixed, because it reproduces the café's numbers.

## Files

- Data: `src/world/config/stream.json` (typed in `stream.ts`): centreline points (x, z, width, level, character, ground), the café
  bank, walls, bridge, sign, paths, steps, hills, lanterns, seats, outcrops, ice edges, `reflection_spot`, `ritual_space` (with
  its kneeling ledge), mirrors, sound sources, mist ranges, the far waterfall, `vegetation_slots`, and the café stand-in numbers.
- Pure logic (unit-tested): `src/world/stream/spline.ts` (sampling, cross-section, ground, collision, walking height),
  `views.ts` (`waterInView` = the café's `water_in_view()`, `bridgeInView` = `bridge_in_view()`), `quality.ts` (tier choice),
  `soundMix.ts` (crossfade), `layout.ts` (where rocks, pebbles, steps and footprints go).
- Rendering: `world.ts` (`StreamWorld`: add `root` to a scene, call `update()` each frame), `water.ts` (shader), `surface.ts`
  (wet line, moss and snow on any library material), `geometry.ts`, `props.ts`, `audio.ts`, `looks.ts`.
- Playground: `src/playground/stream/` (lazy, behind `import.meta.env.DEV` in `src/main.tsx`).
- Tools: `tools/stream/fetch_references.py`, `references_doc.py`, `fetch_sounds.py`, `capture.mjs`.

## Materials

Shared library first (`venues.json` → venue `stream`): `stone-rock` (boulders, riverbed, step slabs, path gravel, with venue
overrides), `stone-wall` (retaining walls), `wood-weathered-exterior` (bridge timber, roots), `iron-wrought` (lantern caps),
`lamp-flame` (emissive). Not in the library yet, so stream-local: water (shader), ice, bank earth (the `ground-forest` set),
the wet/moss/snow surface layer, mist cards and the far waterfall card. A library `earth`/`moss`/`ice` kind would let these move in.

Snow uses the same settings as the houses (`snow.json`: coverage, thickness, distribution, softness) through one set of shared
uniforms, so one slider moves banks, boulder tops, steps and railings together. The bridge rails also carry soft snow caps.

## Lights

Town rule (4 Dec 2026): **no real point lights** for the stream. Each lantern is emissive glass, an additive glow sprite and a
warm pool-of-light decal on the ground; the water's lantern glints come from the water shader (4 fixed positions). Nothing is
culled or toggled, so no shader recompiles. A unit test checks that `src/world/stream` creates no point light.

## Reflections and quality tiers

`quality.ts` chooses from the device, not the browser name: GPU class from the WebGL renderer string and texture limit, mobile
vs desktop, device memory, and a 1.5 s FPS probe (median frame time).

- **Low** (phones, weak GPUs, or too few frames): a 64 px cube map baked once per stream section (7 bakes) for every water
  section. If the probe shows headroom (≥ 45 fps), the still pool also gets a tiny real mirror (128 px).
- **High** (capable desktops with headroom): real-time planar mirrors (three's `Reflector`, no MSAA) on the spring pool (512 px)
  and the calm reach under and below the bridge (384 px). Flowing water keeps the cheap cube map. Mirrors skip rendering when
  the camera is more than 45 m away, never nest, and leave out pebbles, grass, footprints, mist and light decals.
- The town's existing setting maps onto it: `quality: 'low' | 'high'` forces the tier, `'medium'` means auto
  (`tierFromSetting`). The playground has its own Auto / Low / High override.

Your own reflection: the person (and later the avatar) is on layer 0, or on layer 1 when you look through its eyes; mirrors
render layer 1 too, so you see yourself in the water even when your body is hidden from your own camera.

## Ritual hook (not built: anchors only)

- `reflection_spot` at (35.3, −39.1) on the still pool, radius 1.6 m.
- `ritual_space` at (37.3, −39.9), radius 1.25 m (room for 2–3 people), with three seating rocks and a flat kneeling ledge that
  reaches 0.37 m over the water (walkable), so a kneeling person's face is over the mirror.
- It does not touch the spring path, the bridge or the steps (unit test). No wish UI and no wishing tree here.

## Sound

Four CC0 loops from Freesound (see the manifest): `spring-trickle` at the pool's spill, `rocky-rush` upstream, `village-murmur`
(twice) on the café reach and the village stretch, `cascade-fall` at the cascade. Each is placed at a point on the stream and
crossfaded by distance with equal-power normalisation, panned by bearing (`soundMix.ts`). Nothing loads until the visitor turns
sound on (a user gesture, as browsers require). The loop seams are cross-faded at run time. 1.85 MB in total, loaded on demand.

## Café migration (replacing the café's own water with this stream)

The café reach reproduces `internationalCafe.json` `stream.points` exactly (data points 10–23 here), with its `cafeBank` (x 31.0,
z −26.6 to −14.3, top −0.9, blend 2.0) and the same Catmull-Rom sampling and linear width/level, so `cafeStream.ts` can be
retired:

1. The café keeps its own deck, bay, rail, toe board, balcony seats and lanterns; the stream does not draw them (the playground
   only draws a stand-in).
2. Replace `cafeStream.ts`'s `SAMPLES`, `STREAM_HOLE`, `inTrench` and `waterLevelAt` with `StreamWorld.blocked()` /
   `heightAt()` (or `spline.ts` `blocked`, `walkHeight`, `nearest`). The trench is still collision; the deck and the bridge are
   walkable at level 0.
3. Read the café numbers from `internationalCafe.json` instead of `stream.json` → `cafe` (a copy for the prototype and tests).
4. What the café needs from the stream, all tested here:
   - balcony drop: deck at 0.0, water −1.20 to −1.25 beside it (≤ −1.0), so about 1.25 m;
   - the near water edge at x 33.7 (±0.11; the café's own data gives 33.8 at z −14.3) and the width ≥ 2.2 m along the deck;
   - `water_in_view()`: every balcony seat and bay seat sees ≥ 0.7 m of water, also with 10 cm (balcony) / 5 cm (bay) of snow;
   - `bridge_in_view()`: from every balcony seat the whole bridge span and the sign face are visible (also with 10 cm of
     snow); the bank between z −23 and −28 stays ≤ +0.3; the sign face stands ≥ 0.8 m above the deck and faces the balcony
     (13–15° off); no planting at the north-west deck corner; the screen shrubs stay behind the bridge.
5. **Open for the café session:** from bay seat 1 the line to the bridge leaves the building north of the bay glass
   (v < 0.15), so the café's own north-east corner hides the bridge (seat 2 sees 85 % of the span, seats 3–4 all of it). The stream side adds no blocker. A
   corner pane or a return glass on the bay's north side would open it.
6. The café's pool point "(35.4, −38.0)" is now the end of the spring path at the pool's east rim: the pool's centre moved
   1.5 m west (33.9, −39.3) so the pool joins the café's outflow point (34.0, −36.2) without a kink.
7. Village points 21–23 (east of the café reach) now have ground below 0 (the village edge slopes away); the café's checks do
   not use them.

## Vegetation slots (for the `trees` worktree)

`stream.json` → `vegetation_slots` (27): `deodar` ×14, `blue_pine` ×4, `silver_fir` ×4, `wild_cherry` ×2, `willow` ×2,
`poplar` ×1 (willow and poplar are future species). Each stand-in carries `userData.vegetation_slot = { id, species, scale }` so
the real trees drop into the same anchors. Key ones: S07/S08/S11 frame and hide the steps; S13 and S17 (cherry) are the
blossom reflected in the pool and seen across the water from the balcony; S14 (willow) leans over the pool; S22–S26 swallow
the cascade. Exposed roots are drawn for slots within 3.2 m of the water. No slot may stand within 1.5 m of (31.5, −23)
(low planting at the deck corner, tested).

## Measured (4 Dec 2026, Dell laptop, Intel Iris Xe, Chrome, 1280 × 760, vsync off)

`node tools/stream/capture.mjs perf` → `docs/renders/stream/perf.json` (local). Median FPS over 4 s; draw calls and triangles
are per frame including shadow and mirror passes.

| Tier | Pool (reflection spot) | Café reach | Bridge | Village | Overview |
|---|---|---|---|---|---|
| High (forced) | 68 fps · 94 calls · 297k tris | 49 fps · 262 · 435k | 62 fps · 175 · 433k | 154 fps · 62 · 169k | 133 fps · 147 · 177k |
| Low (forced; pool mirror on, fps headroom) | 78 fps · 94 · 297k | 61 fps · 188 · 304k | 91 fps · 126 · 303k | 156 fps · 62 · 169k | 125 fps · 147 · 177k |
| Auto (chose high: strong GPU, 120 fps probe) | 80 fps | 48 fps | 53 fps | 130 fps | 132 fps |
| Simulated phone, auto (390 × 844 @2x, CPU 4× slower; chose low, pool mirror off) | 81 fps · 46 calls · 167k | 78 fps · 89 | 156 fps | 133 fps | 130 fps |

- GPU memory (estimate: geometry, textures, render targets): 65 MB high, 61 MB low. Of this the shared library textures are
  most; the stream's own render targets are 7 cube maps of 64 px (~0.4 MB) plus mirrors (512² and 384² half-float, ~3.3 MB).
- Download: the library textures, ground set and font the stream uses are 4.0 MB (shared with the rest of the town); the four
  sound loops 1.77 MB, fetched only after the visitor turns sound on (verified: 0 bytes before, 1,854,134 bytes after).
- Start-up: the first environment bake took 4.4–4.7 s on the laptop (8 s with the CPU slowed 4×). Most of it is the first
  compile of every shader in the scene; later bakes are short. In the town this should run behind the loading screen.
- The first seconds after load on the throttled run measured 10 fps (compiling and baking) before settling.
- **Not tested on a real phone.** The phone row only simulates a small screen and a slow CPU; the GPU was still the laptop's
  Iris Xe. Mobile GPUs (Mali, Adreno) are classified "weak" → low tier by the renderer string, unverified on hardware.
- The high tier's worst view (café reach, both mirrors in view) is 48–58 fps uncapped across runs; that is the cost of two
  extra scene passes. If it matters in the town, the bridge-reach mirror can drop to 256 px or become low-tier-only.
