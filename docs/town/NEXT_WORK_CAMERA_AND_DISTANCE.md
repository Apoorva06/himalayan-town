# Next work: smooth town camera (T1) and far-away low detail (T2)

Written 4 December 2026. **The user approved option B (T1, then T2 straight after) the same day. Both are now built and READY_FOR_REVIEW (not committed); results below.**
Owner: the Mountain Table session (it owns the shared camera, `src/player/cameraRig.ts`).

The two tasks are done one at a time, in this order. Each one ends with a review link, and nothing is committed without approval.

---

## T1. Smooth camera at doors and when turning indoors

### The problem (measured by the International Café session, `docs/cafe/v6/walkthrough-final/walkthrough.json`)

- **C1, at doors (critical).**
  - Outdoors the camera sits 3.4 m behind the visitor. Indoors it sits 2.5 m behind. On crossing a door it snaps from one to the other in a single frame.
  - Standing in the doorframe, there is no free spot behind the visitor, so the camera falls into the head for about 1.6 s and then jumps back out.
  - Result: one or two hard jumps of 1–3.4 m on every entry and exit, at the front, rear and balcony doors.
- **C2, turning indoors (high).**
  - Near walls the camera picks one of a few fixed angles round the visitor. It flips between them with no "stickiness".
  - Turning on the spot moves the camera 1.5–2 m at each step.
  - Walking up to a fireplace, the distance goes 1.9 → 1.3 → 2.6 m.

### What is needed

1. **Door approach blend.** Over the last 2.5 m before a door, ease the camera's distance and height from the outdoor values to the indoor ones, so the room change has nothing left to jump.
2. **No falling into the head.** In a doorframe, first try placing the camera behind the visitor through the open doorway. Fall back to the head only if that is blocked too.
3. **Sticky angle.** Keep the current angle round walls while it stays clear and nearly as good as the best one. Change angle smoothly over about a quarter of a second, and snap only if the smooth path would pass through a wall.
4. **Eased distance.** Pull in at once when something blocks the view, but move back out gently (about 3 m/s). This stops the camera fluttering in and out.
5. **Unchanged.**
   - Every camera position is still checked against walls on every frame, so the dark-screen bug stays fixed.
   - Close, first-person and overhead views all stay.
   - The camera stays the same in every building (one shared camera, no separate camera per café).

### How it is checked

- The Mountain Table and International Café walkthrough scripts are rerun, and the camera-to-visitor distance is compared between samples. Targets:
  - no change over 1 m per sample when crossing doors;
  - no falling into the head;
  - the screen never goes dark.
- Unit tests in `camera-rig.test.ts` for the blend, the sticky angle and the easing. The existing tests (avatar screen share, lamps and signs not blocking the camera) must still pass.
- The International Café session reruns its walkthrough and reports back.
- **Review:** a localhost link at both cafés' doors, plus the walkthrough videos.

---

## T2. Far-away low detail for building interiors (town-wide)

### The problem (measured by the International Café session with the F8 performance overlay)

- From inside the International Café, any view that includes The Mountain Table (about 30 m away) goes from 130–320 to 900–1,300 draw calls, and from 86–100k to 830–850k triangles.
- The frame rate drops from 60 to 36–52 fps.
- Cause: the café's whole furnished interior is drawn even when only the windows can be seen.

### What is needed

1. **One rule for every building, set in data.** Each venue lists its detailed interior pieces and a distance. Beyond that distance (about 18 m to start), those pieces aren't drawn. The International Café, Chitthi Ghar and future houses then use the same code.
2. **What stays visible from far away:**
   - the building's shape, roof and porch;
   - the warm window glow, so the café still looks lit and lived-in from the street;
   - anything outside, such as the signs and lanterns.
3. **No popping or flicker.**
   - The switch happens where the interior is too small or too dark through the windows to notice.
   - A small gap between the switch-off and switch-on distances stops it flickering when the visitor stands right at the edge.
   - The lighting doesn't change: room lights stay as they are, or get a matching glow.
4. **The Mountain Table first,** then the other venues in the same way.

### How it is checked

- Before/after screenshots from the same positions:
  - International Café window and balcony;
  - the street between the two cafés;
  - The Mountain Table porch;
  - walking up to The Mountain Table across the switch distance.
- F8 overlay numbers (draw calls, triangles, frame rate) before and after, compared with `docs/cafe/v6/perf-final/perf.json`.
- A walking video across the switch distance, to show there is no popping.
- **Review:** a localhost link with the same positions.

---

## Decision (4 December 2026)

The user chose **B**: T1 now, then T2 straight after, because the measured performance gain justifies it before the town is assembled.

## Decision options as asked

T1 (camera) has been confirmed to me only through the International Café session, and T2 (low detail) was approved there too. Earlier in my own session the user agreed to leave T2 until the town is assembled. Please confirm one of:

- **A.** T1 now, T2 when the town is assembled (my recommendation).
- **B.** T1 now, then T2 straight after.
- **C.** Wait until The Mountain Table (W05b) is approved.

---

## Results (4 December 2026)

### T1 — what was built
- `DOORS` in `src/world/cameraSpaces.ts`: every doorway in town, built from each venue's data (The Mountain Table's front door; the International café's main, rear and balcony doors). New venues add their doors there.
- **Door approach blend** (`doorApproach`): over the last 2.5 m outside a door, the camera's distance and height ease from 3.4 m / 2.15 m to 2.5 m / 1.95 m. The over-the-shoulder offset fades out in the doorway, so the camera looks straight through the opening.
- **Through the doorway:** just inside, the camera may stay outside behind you, and just outside, inside. It can only get there through the opening, because the arm is checked from the head every frame.
- **Swing stickiness:** the camera keeps its swing angle while it has room, swings further on the same side before crossing over, and returns only when the way round is clear.
- **Turn look-ahead:** while you turn, the camera checks up to 0.6 rad ahead and starts coming in before a wall swings in behind.
- **Eased out, quick in:** moving out is capped at 3 m/s, and the arm's margin is tested beyond its end, so there is no flicker.
- **Small hanging lamps** (and boards, a stove flue) no longer pull the arm in; the camera only keeps out of them itself.
- **Door posts:** wedged against a door post, the camera also tries the doorway's centre line, and jumps its angle instead of sweeping through the post.

### T1 — measured
| Check | Before | After |
|---|---|---|
| Unit: every door, straight and ±20°, in and out (30 fps) | 1–3.4 m jumps, 1.6 s fall into the head | ≤ 0.78 m per ¼ s, 0 head falls, 0 flicker |
| Unit: turning by a doorway | 1.5–2 m reframes per 45° | ≤ 1.07 m per ¼ s, eased out |
| International café walkthrough (fd session, v7, on this build) | 3.41 → 0 m at the front door on every entry | 0 head falls; distance changes > 0.6 m per sample 26 → 22; stuck 0 |
| Avatar screen share (Mountain Table) | 8.6 % median, 14.5 % p90 | 8.1 % median, 13.9 % p90 |

**Remaining, reported and not hidden:**
- Wedged 6 cm against a door post and turning, the camera sits at the eyes for up to 6 frames (the avatar is hidden).
- In the narrow niche beside the chimney breast, it comes in to the head over about 0.2 s.
- In the fd walkthrough, short dips with 1–2 s recovery: the biggest is 2.52 → 0.55 → 2.76 m on a diagonal exit grazing the west jamb.
- Entering is about 0.7 m in one 0.5–1 s sample (a quick ramp).

### T2 — what was built
- `src/world/config/venueDetail.ts` holds the data, one entry per venue: footprint, room, `showWithin` 18 m, `hideBeyond` 21 m, `fade` 0.6 s, and the card colours.
- `src/world/detail/detailLevel.ts`: pure logic with a dead band (18–21 m). Going far, the cards fade in and the interior hides only when they are opaque. Coming near, the interior shows at once behind the cards, then they fade out. Always full inside.
- `src/world/detail/VenueDetail.tsx`: wraps a venue's interior and draws all its lit-window cards in one draw call. It warns if a light is ever put inside: lights are never hidden, so the number of lights stays fixed and no shaders are rebuilt.
- **The Mountain Table:** the interior groups, indoor props, boards, rugs, globe and indoor decals are wrapped. Walls, porch, roof, signs, porch lanterns, outdoor light pools and both point lights stay outside the wrapper.
- **Kerosene lantern:** glass transmission removed, as Chitthi Ghar already does. It made three.js draw the whole view twice and compile a second shader for every material.
- **Card colour** measured against the real interior (`scripts/calibrate-window-cards.mjs`): interior #7e6147 top / #73503d bottom; cards #7b5e47 / #765642.

### T2 — measured (Iris Xe, Chrome D3D11, 1600×900, same spots; `scripts/perf-venue-detail.mjs`, `docs/perf/venue-detail/results.json`)
| Spot (distance) | Before (full + glass) | Glass fix only | After (both) |
|---|---|---|---|
| Inside the International café (25 m) | 1,102 calls · 814k tris · 10.9 fps · p95 190 ms | 585 · 452k · 39.7 fps | **491 · 223k · 60 fps · p95 16.8 ms** |
| International café doorstep (21 m) | 1,003 · 784k · 15.3 fps | 531 · 437k · 59.8 | **437 · 209k · 60** |
| South lane (22 m) | 886 · 748k · 10.5 fps | 471 · 419k · 60 | **377 · 190k · 60** |
| Across the square (22 m) | 955 · 831k · 16.3 fps | 527 · 460k · 59.8 | **433 · 232k · 60** |
| 13 m, porch side (stays full) | 856 · 825k · 16.3 fps | 476 · 458k · 60 | 476 · 458k · 60 (unchanged, as intended) |
| Walk between the cafés and back | worst frame 548 ms, p95 29.6 ms, 49.8 fps | — | worst 48.8 ms, p95 18.8 ms, 59.6 fps |

- **Shader programs:** 76 → 52.
- **Memory:** live textures and geometries unchanged (+1 geometry, the cards), because the hidden interior stays loaded so there is no reload stall. The overlay's texture-memory estimate for what is drawn is 251 → 184 MB. The JS heap varied 47–80 MB between runs with no clear difference.
- **Caveat:** the machine was heavily loaded by other sessions, so the "before" frame rates are probably lower than on a quiet machine. Draw calls and triangles do not depend on load.

### T2 — visible change, for the user to judge
At 21–25 m, the small red and warm details seen through the windows become a flat warm card of the same average colour. The building, roof, sign and porch lanterns are unchanged. Shots are in `docs/perf/venue-detail/{before,glass,after}/`, and walk videos in `walk-before/` and `walk-after/`.
