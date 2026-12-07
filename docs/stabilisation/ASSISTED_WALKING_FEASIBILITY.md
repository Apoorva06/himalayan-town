# Assisted walking and click-to-walk: feasibility study

6 December 2026 · shared movement and camera owner (stabilisation sprint) · status: **study; prototype next, then review**

## The request

- Gentle road-following while you hold forward.
- Smooth turning along curves, with no forced camera rotation.
- Look around freely while walking.
- Click-to-walk (and tap-to-walk on phones) on any walkable ground, with route finding round obstacles.
- Works in interiors, entrances, on bridges, stairs and slopes.
- Any manual input cancels it at once. At a junction, the visitor chooses the way.
- Walking stays free everywhere: nobody is held to a road's centre line.
- One shared system, with no versions per venue.

## Verdict: feasible in pure TypeScript, with no new dependencies

Everything builds on what the stabilisation sprint already put in shared modules:
- the collision world with its spatial grid (`src/physics/collision.ts`, `grid.ts`);
- the movement step (`src/player/movement.ts`, configured in `config/movement.ts`);
- the camera rig with its room registry (`cameraRig.ts`, `cameraSpaces.ts`);
- the town's road polylines (`townGround.json` `paths`, with widths).

### 1. The walkable map: a navigation grid, baked at load

- **What it is:** a raster of the town at 0.2 m cells, recording for each cell whether a visitor's body (radius 0.3 m) fits there. It is built by asking the same `blocked(x, z)` test the walker uses. The route planner and the walker therefore always agree: no separate navmesh that could drift from the colliders.
  - Venues, shops, trees, the stream trench and gates all count automatically, because they are already in the collision world.
- **Heights:** each cell also stores its ground height, from a shared `groundHeight(x, z)` provider (fix 9 of the sprint). Bridges, the temple steps and terrain B's slopes then just work. A step between cells taller than 0.35 m, or a slope steeper than about 35°, counts as not walkable between those cells.
- **Size:**
  - The town is 124 × 155 m: 620 × 775 = 480k cells, about 0.5 MB as one byte per cell plus 1 MB for heights (Float16 or quantised).
  - Doorways of 1.2 m keep 3 free cells across their middle at this resolution.
- **Bake cost:**
  - About 480k grid-accelerated `blocked` calls. Estimated 0.4–0.8 s on the laptop and 1–3 s on a phone.
  - It runs **time-sliced**: about 3 ms per frame, starting after the town is revealed. Click-to-walk is offered once its area is baked.
  - It re-bakes only the tiles a placement-tool move touches (32 × 32-cell tiles).
  - An offline bake is possible later, but the layout is still editable in the town, so the runtime bake is the safer default.

### 2. Route finding: A* on the grid, then smoothing

- **A\*** (8 neighbours, octile distance, binary heap) runs from the visitor to the target cell.
  - A target on a blocked cell (a table) snaps to the nearest walkable cell, within 2 m.
  - Cost: a typical town route (20–80 m) is about 2–15 ms. The worst case, across the whole town round the stream, is about 30–60 ms. It runs once per click, so the frame does not suffer. If needed, it can be time-sliced over two or three frames, with the walk starting on the first segment.
- **Smoothing:** string pulling (line-of-sight checks on the grid) turns the staircase of cells into a few straight legs. The movement step then turns into each leg at the normal eased turn rate, so the visitor never snaps round.
- **Through doorways:** the grid already knows the opening. A preference for the middle of narrow gaps (a small cost near walls) keeps routes off door jambs and furniture edges.
- **Moving obstacles** (other visitors in S01, animals): a later, local avoidance layer. Not needed for single-player.

### 3. Following a route, and cancelling

- The route drives the same `input.forward` / `input.turn` axes that the keyboard and joystick drive. Collisions, `slideMove`, speeds, easing, stuck recovery and the camera behave exactly as when walking by hand.
- **Cancel:** any key, joystick or wheel input, or a new click, stops it at once.
- **Arrival:** easing out within 0.6 m, facing along the last leg (or towards the clicked object, if it was a station).
- **Marker:** a small ring at the target, fading out on arrival. It is shared, data-driven and drawn in the town's palette.
- **Click versus drag:** a press that moves under 6 px and lasts under 300 ms is a click (walk there). Anything else is a drag (look around, see 5).
- **Ground under the pointer:** a raycast against the ground and floor meshes, or the ground plane at `groundHeight`.
- **Touch:** a tap walks there. The joystick still works and cancels.

### 4. Road-following assistance, never a rail

- **Data:** the road polylines with their widths (`townGround.paths`: the street, the main path, the lanes), indexed in the same 2 m spatial grid.
- **When it applies:** only while forward is held and the turn input is zero. Then:
  - the visitor is on a road (within its half-width);
  - their heading is within 35° of the road's direction (either way along it);
  - they are not within 4 m of a junction (where two or more roads meet).
- **What it does:** a gentle turn towards the road's direction, at most 0.6 rad/s, eased. That is about a third of the manual turn rate, so it reads as "the path carries you round the bend".
  - There is **no centring** in the middle 60% of the road. Only when drifting into the outer 20% of either edge is there a slight pull back (strength 0.3).
  - Shops, gardens and the paths into clearings are off-road, so you are free there.
- **Overrides:**
  - Any turn input switches it off for 1.5 s.
  - At junctions it does nothing: the visitor chooses.
  - A setting ("Walking help: on/off", default on) lets anyone who prefers plain walking switch it off.

### 5. Looking around while walking

- Dragging (mouse or one finger on the view, outside the joystick) adds a yaw and pitch offset to the camera rig (`stepCamera` gains `look: { yaw, pitch }`).
- It is clamped to ±150° yaw and −0.5…+0.7 rad pitch. The same spring-arm collision applies, because the offset is only a different angle for the same arm.
- After 2 s without dragging while walking, the offset eases back to behind the visitor. While standing it stays where you left it. It never rotates the visitor.
- This is optional per the brief's camera item. It adds no venue code.

### 6. Interiors, entrances, bridges, stairs, slopes

- **Interiors and entrances:** the grid is fine enough for 1.2 m doors and 0.9 m furniture aisles.
  - The House of Fortune veranda routes are ≥ 1.2 m and its doors 1.2 m (`dc004a0`). That leaves 0.6 m for the walker's centre (radius 0.3 m), so 3 cells.
  - The camera's room registry already handles the indoor camera.
- **Bridges, stairs, slopes:** these need the `groundHeight` provider (sprint fix 9), plus the step and slope limits in the bake. The temple's `heightAt` registers as a height field; the stream bridge registers its deck; terrain B registers its terrain.
  - Without heights, the planner treats the town as flat, which is today's situation.

## Effort (agent working time)

| Part | Effort |
|---|---|
| Nav grid bake (time-sliced, tiles, re-bake on edit) + tests | 0.5 day |
| A* + smoothing + nearest-walkable snapping + tests | 0.5 day |
| Route following through the shared input axes, cancel, arrival, marker | 0.5 day |
| Pointer and tap handling (click vs drag), ground picking | 0.5 day |
| Road assist (path index, junctions, override, setting) + tests | 0.5–1 day |
| Drag-to-look in the camera rig | 0.5 day |
| Heights: provider, bake step and slope limits (with the landscape agent's terrain B) | 0.5 day |
| Validation walkthroughs (desktop and phone emulation), docs | 0.5–1 day |
| **Total** | **about 4–5 days** |

## Performance

| | Cost |
|---|---|
| Per frame, walking by hand | Road assist: one grid lookup + 1–3 segment distances (about 0.02 ms). Drag-look: none extra (same arm query) |
| Per frame, following a route | Steering towards the next leg (about 0.01 ms) |
| Per click | A* 2–15 ms typical, 30–60 ms worst (laptop); about 3× on a phone. Time-sliced if over 8 ms |
| Bake | 0.4–0.8 s laptop, 1–3 s phone, spread over frames at about 3 ms per frame (no hitch) |
| Memory | About 1.5 MB (walkable + height grids) |
| Draw calls | +1 (the target marker) |

## Risks

- **Precision at 0.2 m:** a gap narrower than 0.6 m between colliders shows as blocked, which is correct, because the walker cannot pass it either.
- **Colliders that ask the venue's own rules** (the café's balcony gate, the stream trench) are sampled at bake time. If a gate opens or closes, its tiles re-bake (the venue calls `invalidateNav(box)`).
- **The camera's look offset could pull the camera into a wall more often.** It uses the same spring arm, so it is safe, but it is validated in the House of Fortune.

## Prototype plan (before any town-wide rollout)

1. **The artisan street** (curved, with shops): road assist on its centreline and width, click-to-walk along it and into a shop front.
2. **One furnished interior: the House of Fortune.**
   - Click from the street to Mithu, the free tarot card, booking, the tarot room door and the astrology room door.
   - Routes go round the veranda furniture and through the 1.2 m doors.
   - Manual input cancels at once.
3. Captured as a recorded walkthrough, with the frame times and the bake and A* timings. Then reviewed before rolling it out.

## Prototype results (7 Dec 2026; opt in with `?assist=1`; off by default)

Code: `src/nav/` (`navGrid.ts`, `astar.ts`, `assist.ts` are pure and unit-tested in `tests/unit/stabilise-nav.test.ts`; `walkHelp.ts` is the runtime; `ClickToWalk.tsx` handles clicks and taps). It is wired into the shared `Player.tsx` through the input axes only. Checked with `scripts/diag/assist-proto.mjs`, in the suggested layout at twilight, on the laptop GPU. Captures are in `captures/assist-proto/`.

| Check | Without help | With help |
|---|---|---|
| Artisan street, holding W only for 9 s from its top (no steering) | 72 % of frames on the road, drifted 6.3 m off it | **100 % on the road**, at most 1.63 m from the centre line (the road is 4 m wide), so never held to the centre |
| Click-to-walk from the street to Mithu, the free tarot card, booking, the tarot room, the astrology room and back | – | **6/6 arrived** (within 0.3–0.55 m of the click); routes 2–5 ms, the first 17 ms; through both 1.2 m doors and round the veranda furniture |
| Manual override (a key pressed during a route) | – | Route cancelled at once |
| Nav grid bake (480k cells, 0.2 m) | – | 2.95 s of CPU, in ≤ 4 ms slices, nearest tiles first. The street and the House of Fortune were ready within seconds; the whole town after 24 s |

Changes from the study, found while building the prototype:
- Road help looks 3 m ahead along the road, so it starts round a bend before you drift off.
- The window is 50°, not 35°.
- Junctions: help stops only at a real fork (two roads both fit your heading). A side turning at right angles does not stop it.

## Town-wide rollout (approved by the user 7 Dec 2026)

- **On for everyone.** Settings has two switches, stored with the other settings in localStorage:
  - **Assisted walking** (click or tap the ground to walk there);
  - **Road help**.
  `&assist=0` switches both off (development).
- **Click or tap to walk, everywhere the walker can go:** the square, lanes and trails, every venue doorway and interior, the shop fronts, and the temple platform, steps and ramp (the ground-height hook). The map is baked from the same collision test as the walker, so anything walkable by keyboard is reachable by click.
- **Road help** on every road and lane of the ground's path data:
  - only while holding forward with no turn input;
  - it switches off for 1.5 s whenever the visitor turns;
  - nothing at forks;
  - at most 0.6 rad/s of extra turn;
  - no centring in the middle 60 % of a road.
  - The window is **50°** with a 3 m look-ahead, not the 35° of the first study: with 35° and no look-ahead, the trial on the artisan street drifted off the road at its bend (on the road 69 % of the time, worse than no help at all).
- **Drag to look round while walking** (mouse or one finger on the view): the camera orbits within its own arm (same collision). Pitch up and down is included. Two seconds after the last drag, while walking, it eases back behind the visitor; standing still, it stays where it was left.
- **Phone:** the joystick and buttons are HTML above the canvas, so their touches never reach the tap or drag handlers. A second finger (pinch) cancels a tap or drag. A tap is a press shorter than 300 ms that moves less than 6 px.
- **Fixes found during the rollout validation:**
  - **Re-bake after late venues:** the far venues (L2) arrive after the reveal and the map is baked again. The previous answers now stay usable during the re-bake, so clicks no longer fail meanwhile.
  - **A* heuristic:** weighted ×1.3, so a long route to a narrow door no longer floods 400k cells and gives up.
  - **The stream's walking test:** it now answers at once far from the water (a 5 m reach grid). The map bake went from 9.4 s to 2.5 s of CPU on the laptop.
