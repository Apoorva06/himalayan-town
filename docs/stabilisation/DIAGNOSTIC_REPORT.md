# Town-wide stabilisation: diagnostic report

6 December 2026 · branch `worktree-stabilise` (V04 town + `merge-stage1` + `worktree-shops`) · brief: `docs/stabilisation/BRIEF.md`
Status: **diagnosis complete, awaiting approval before any fix.**

## How it was measured

All evidence is captured directly from the app (Playwright driving the real page, screenshots read from the canvas). Nothing was filmed off a screen.

- **Hardware:** the laptop GPU (ANGLE: Intel Iris Xe, Direct3D11), Chromium headless at 1280×720. The town is V04 (`?town=new&test=1`) at twilight.
- **Walkthroughs:** `scripts/diag/stabilise-walk.mjs` drives the visitor with the real inputs (turn and forward axes, collisions, turn rate), using an autopilot through waypoints.
  - Venue doors are found from the town's own rooms and collision world.
  - Each frame it records the frame time, the visitor's pose and the camera.
  - At each stop it takes 5 still screenshots 150 ms apart and maps the pixels that change while nothing moves (the flicker heat map).
  - Output: `captures/before-high/` (`console-run1.txt`, `report-high-fortune.json`, `*.jpg`, `*-flicker.png`).
- **Lighting A/B:** `scripts/diag/light-ab.mjs` holds the camera fixed outside each door and takes three shots:
  - A: the light pool as the visitor gets it there;
  - B: the same view, with the pool chosen as if the camera were inside;
  - C: from inside.
  - Output: `captures/light-ab-before/`.
- **Frame-time spikes:** `scripts/diag/spike-period.mjs` measures standing still against walking. `scripts/diag/cpu-still.mjs` takes a CPU profile.
- **Camera shiver, deterministic:** `tests/unit/stabilise-camera-shiver.test.ts` simulates the shared rig frame by frame. It turns on the spot at the poses in `docs/cafe/v8/CAMERA_SHIVER.md`, at 60 and 20 fps (`captures/shiver-sim-before.json`).
- **Test-only hooks added for this** (`?test=1` only, no effect otherwise):
  - `window.__nav` in `Player.tsx`: set the pose, drive the inputs, record frames;
  - `__town.rooms`, `__town.director` and `__freezeLights` in `NewTown.tsx`.

### Baseline numbers (high, twilight)

| Route | FPS | p50 / p95 / p99 ms | Spikes | Camera zigzags / jumps* | Cam. distance | Avatar hidden (frames) | Still-frame flicker |
|---|---|---|---|---|---|---|---|
| Arrival → square (walk) | 10.5 | 58 / 266 / 291 | 37 | 0 / 0 | 3.42 | 0 | – |
| Market street (run) | 10.0 | 58 / 252 / 266 | 21 | 0 / 0 | 3.42 | 0 | – |
| Square, look round | 19.6 | 36 / 88 / 262 | 32 | 0 | 3.42 | 0 | 0 % |
| Chitthi Ghar in/out | 18.3 | 46 / 87 / 259 | 26 | 22 | 0.87–3.42 | 34 | 0.12 % out, 0 % in |
| Mountain Table in/out | 21.2 | 39 / 81 / 251 | 31 | 5 | 1.35–3.42 | 0 | 0.16 % / 0 % |
| Kashmiri hall in/out | 19.0 | 37 / 204 / 265 | 77 | 0 | 1.5–3.42 | 0 | 1.77 % (snow) / 0 % |
| International café in/out | 25.9 | 24 / 67 / 256 | 73 | 5 | 2.23–3.42 | 0 | 0.16 % / 0 % |
| **House of Fortune, tarot room** | 15.1 | 41 / 263 / 391 | 54 | **219 / 43** | 0.66–3.42 | 41 | 0.05 % / **21.9 %** |
| **House of Fortune, astrology room** | 17.7 | 42 / 248 / 287 | 42 | **194 / 55** | **0.04**–3.42 | 93 | 1.38 % / **25.0 %** |

\* Jumps: in the first run's metric, the camera's arc while turning was wrongly counted as a jump. Only the zigzags and the Fortune rows (corrected metric: a change of over 15 cm in head-to-camera distance or height in one frame) are reliable. The validation run will repeat every route with the corrected metric.

**Low graphics setting: identical by construction.** The *Picture quality* setting is never read by the renderer or the V04 town (only by the stream's reflections). See fix #8.

### Camera shiver, pure simulation (no browser, no physics, no frame-rate noise)

| Pose | 60 fps: zigzags / jumps / worst | 20 fps: zigzags / jumps / worst |
|---|---|---|
| ic-back-wall | 11 / 6 / 0.44 m | 11 / 6 / 0.40 m |
| ic-front-wall | 7 / 7 / 0.44 m | 9 / 7 / 0.42 m |
| ic-balcony | 6 / 6 / 0.72 m | 15 / 16 / 0.72 m |
| mt-inside | 9 / 8 / 0.35 m | 19 / 17 / 0.39 m |
| ic-to-door, ic-doorstep, ic-inside, mt-doorstep | 3–5 / 1–2 | 6–9 / 1–5 |

This matches the café session's field report (ic-back-wall: 12 zigzags, 0.63 m). **The shiver is in the rig's logic itself.** It is not caused by physics, animation, update order or frame timing. Low frame rates make it worse, so the rig is also not fully frame-rate independent.

---

## Findings

Scope: **SHARED** means the fix lives in a shared module (mine). **LOCAL** means a venue fix for its owner, listed only.

### A. Rendering stability

**A1. Frame-time spikes of 200–370 ms every ~300 ms while walking.** SHARED, **P0**
- Evidence (`spike-period.mjs`): standing still gives 3 spikes in 360 frames, and the shader-program count stays at 215 throughout. Walking gives 44 spikes, about every 3rd frame. There are no shader compiles (the program count is constant).
- Root cause: `App.tsx` updates `place` and `nearby` with React state every 300 ms. While walking, the "Nearby: … 11 m" text changes each time. The whole `<Canvas>` subtree is then re-rendered: R3F re-renders `NewTownScene` → `NewTown` and every venue element, because the children are new elements on every render.
- Fix: move the walking HUD into its own small component that owns the timer, so the canvas never re-renders from HUD text. Add a regression check (the canvas render count stays at 0 while walking).

**A2. About 25 % of all main-thread time goes to the camera's collision test.** SHARED, **P0**
- Evidence (`cpu-still.mjs`, 4 s standing at the arrival): `townCameraSolid` takes 1,595 ms out of 6,543 ms of samples, the largest single item.
- Root cause:
  - The camera tests hundreds of points per frame (spring arm in 5 cm steps, look-ahead probes, swing search with 8 angles × the arm).
  - Each `cameraFree` call loops over **every** oriented box in the town: houses, venue walls and furniture, and the Kashmiri camera boxes.
- Fix:
  - a uniform spatial grid of the boxes (2 m cells), rebuilt when the collision world changes;
  - per frame, the camera queries only the cells near the visitor;
  - fewer, coarser samples, then a refinement step.
  - Same answers, much less work (verified by a unit test that compares against brute force).

**A3. Still-frame flicker of 22–25 % of pixels inside the House of Fortune's rooms.** SHARED (camera), **P0**
- Evidence: `fortune-tarot-1-inside-flicker.png`. The whole picture changes while the visitor stands still.
- Root cause: the camera oscillates while at rest, not z-fighting (see B1). Every other venue interior is at 0 %.

**A4. Lighting that changes with the camera's position, felt as "flicker" and "shadow shimmer".** SHARED, **P0**
- The town has **no shadow maps at all**: no light has `castShadow`, and there are no shadow-casting meshes in V04. So shimmer in the town cannot be shadow-texel swimming.
- What does change light as you move is the light director (`lightDirector.ts`):
  - it re-ranks the 5 pooled point lights by distance **to the camera** every 6 frames;
  - when a slot changes source, its intensity drops **to 0 at once** and fades back in over 0.4 s.
- Walking past lanterns and venues therefore makes nearby surfaces pulse and swap light. This is position-dependent lighting, and it is also D1's root cause.
- Fix in D1.

**A5. LOD popping in adapter-culled venues.** SHARED, P1
- Root cause: `venues.tsx` `useDetailCulling` (Chitthi Ghar, the Kashmiri hall, the temple) hides and shows small meshes at fixed distances (14 m and 30 m) with **no hysteresis and no fade**. Standing near 14 m or 30 m makes props blink.
- Already sound:
  - houses (`chooseLod`, 10 % hysteresis);
  - vegetation (`pickLod`, 8 %);
  - the T2 venue detail (dead band plus fade behind cards).
- Fix: a dead band (hide beyond d, show within 0.9 d), checked against the same distance as the T2 system.

**A6. Depth precision.** SHARED, P2
- The canvas uses near 0.1 and far 900. The sky dome is 450 m away and drawn at the far plane anyway (`xyww`), and fog ends at 170–230 m. The ratio of 9,000:1 wastes depth precision at mid distance, where house trims and signs sit on walls.
- Fix: near 0.15 and far 600. The camera is never closer than about 0.2 m to a surface (rig margins), so nothing is clipped. That gives about 2.3× finer depth at 30 m.
- In the captures, no z-fighting showed in any still frame, apart from snow and fire. So this is preventive.

**A7. Texture loading: dev-only KTX2 transcoder path and many KTX2 loaders.** SHARED, **P1** (production bug)
- `/node_modules/three/examples/jsm/libs/basis/` does not exist in a production build. It is used in:
  - `src/materials/textureCache.ts` (default);
  - `HouseOfFortune.tsx:122`;
  - `shops/materials.ts:222`;
  - `props/books/Books.tsx:68`;
  - `vegetation/library/loader.ts:31`;
  - `playground/materials/textures.ts`.
- The dev server also warns: "Multiple active KTX2 loaders" (each one starts its own transcoder workers: memory and start-up spikes).
- Fix: one shared `ktx2Loader(renderer)` in a new `src/materials/ktx2.ts`, at `${BASE}decoders/basis/`, used by all of them.
- Texture filtering is already sound: mipmaps on, anisotropy 4–8.

### B. Camera system

**B1. Three venues have no camera room: the House of Fortune, Chitthi Ghar and the Kashmiri hall.** SHARED, **P0**
- The town builds a room for every walk-in venue (`buildTownCollision(...).rooms`, from each adapter), but **nothing reads them**.
- The camera rig's `roomAt`, `ROOMS`, `DOORS` and `ROOM_SOLIDS` (`cameraSpaces.ts`) are hard-coded for the Mountain Table and the International café only. Those two happen to stand at their native spots in V04.
- In the other venues the camera treats the inside as outdoors:
  - walls are 9 m-tall solids with no ceiling;
  - there is no door approach (doorway blend);
  - there is no indoor distance (2.5 m) or height.
- Results:
  - the full 3.4 m outdoor distance is wanted in a 3 m room, so the arm hits the walls on every frame;
  - the camera collapses to 0.04 m from the head, and the avatar is hidden in 41–93 frames;
  - 194–219 zigzags and the 22–25 % still flicker in the House of Fortune;
  - 22 zigzags in Chitthi Ghar;
  - entering is a snap (a sudden pull-in at the door).
- The House of Fortune's own `cameraPose` / `collideCamera` and the shops' `pullCamera` / `cameraClear` exist only in their dev previews. The town never uses them.

**B2. The rig's own shiver near walls (the café report).** SHARED, **P0**
1. *Two different collision tests disagree.*
   - The target distance comes from `cameraPlace`: 2D, sampled every 5 cm along an arm that rises from the eyes.
   - The final place comes from `springArm` + `clearOf` + the turning probes: 3D, with different margins and a 10 cm step.
   - On the next frame the eased distance grows by up to `OUT_SPEED·dt` (15 cm at 20 fps) towards the first test's answer, and the second test pulls it back. That is the in-out-in zigzag.
2. *Discrete swing angles* (0.35, 0.7, 1.05… rad) with partial stickiness: the target yaw jumps between angles as the heading crosses wall edges.
3. *An explicit snap:* when the camera is squeezed under 0.6 m while the target has room, `yaw = targetYaw` instantly. Those are the 0.4–0.7 m one-frame jumps.
4. *The ease-out speed is per frame* (`max(k, 0.05)`), so lower frame rates take bigger steps (20 fps: up to 19 zigzags, against 9 at 60 fps).

**B3. Vertical movement / "head dropping".** SHARED, P1
- Root cause: the arm runs from the eyes (1.63 m) to the camera (1.95–2.15 m) along one straight line. Under a lintel, porch roof or ceiling it is cut along that line, so the camera drops and comes forward together (y 2.15 → 1.65 in one frame in the Fortune runs).
- The look target also changes indoors (1.5 → 1.25 m) only at the two known doors.
- Fix:
  - resolve height first (ceiling clamp with a smooth limit), then distance;
  - ease y independently with a rate limit;
  - the door blend for every room (from B1's registry).

**B4. The avatar and camera update order is sound.** No fix needed.
- `Player`'s `useFrame` (priority −1) moves the visitor, then steps the camera on the same frame, with dt clamped to 50 ms. There is no physics engine and no animation root motion.
- The leg swing is cosmetic. Nothing else writes the camera while walking (`FixedCamera` only with `?cam=`). Venue `useFrame`s only read `camera.position`.
- No conflict was found; the shiver is entirely B1/B2.

**B5. First-person mode already exists** (V cycles Close / First person / Overhead; R/F to look). It is simple and stays as is.
- In small rooms (the Fortune rooms, about 3 m) the rig will use first person automatically when the arm has under 0.9 m (the existing avatar-hiding threshold becomes a smooth handover), rather than a camera inside the head.

**Proposed shared camera API** (one rig; `cameraRig.ts` stays the single source):

- `src/world/cameraSpaces.ts` gains a **registry**: `setCameraSpaces({ rooms, doors, solids })`.
  - The V04 town fills it from the venue adapters (rooms with ceilings, doors from their door data, interior camera solids).
  - The original town keeps today's Mountain Table and café data as its default.
  - `townCamera.solid` stays as the outdoor hook, now grid-accelerated.
- Venue data, not venue code: each adapter supplies `rooms[]` (box, ceiling, `indoorDistance?`, `indoorHeight?`), `doors[]` and `cameraSolids[]`:
  - the House of Fortune: its zones, doors, ceiling and pillars, converted from `HOF.zones`, `HOF.doors` and `inWall`'s data;
  - shops: the storefront zone from `cameraClear`;
  - the Kashmiri hall: `nav.camera`, already in.
- The venue-local camera functions are then deleted (their previews switch to the shared rig): `cameraPose`, `collideCamera`, `pullCamera` and `cameraClear`'s camera part.
- `stepCamera` keeps the T1/T2 behaviour: the three views, the shoulder offset, swinging round a wall behind, the door blend, and hiding the roof only in overhead. The changes:
  - one collision query (grid sphere-cast) gives both the target and the final distance;
  - distance hysteresis: come in at once; go out only when the free length exceeds the current one by over 0.25 m for 0.3 s, at ≤ 1.5 m/s, dt-scaled;
  - a continuous swing angle (the best free angle, rate-limited to 1.5 rad/s), not a discrete jump;
  - no instant snaps except on a change of view;
  - per-room indoor distance (the Fortune rooms 1.6 m, others 2.5 m).
- Regression tests: the shiver simulation becomes a pass/fail test for every room in the town (zigzags ≤ 1 and jumps 0 per turn, at 20, 30 and 60 fps), plus "the camera at rest never moves while the inputs are static".

### C. Movement and navigation

**C1. Speeds and feel.** SHARED, P1. **Proposal only**: the user called walking speed "managed".
- Now:
  - walk 4.5 m/s and run 8 m/s, about 3× natural;
  - instant start and stop (no acceleration);
  - a fixed turn of 2.2 rad/s (126°/s) on the keyboard;
  - the leg cadence is not tied to speed.
- Distances (V04): arrival to square 40 m, the square to the Kashmiri hall about 50 m, the square to the temple about 75 m.

| Option | Walk / run | Arrival → square | Square → temple | Note |
|---|---|---|---|---|
| Now | 4.5 / 8 | 9 s | 17 s | Feels like gliding; the avatar overshoots doorways |
| **Proposed** | **2.4 / 5.0** | 17 s | 31 s walk, 15 s run | Brisk but believable; animations play at 1.8× / 1.5× of the library clips |
| Natural (library) | 1.3 / 3.3 | 31 s | 58 s | Too slow for this town's distances |

- Also proposed:
  - 0.25 s acceleration, 0.15 s deceleration;
  - turning eases to full rate over 0.2 s, and is slower (1.6 rad/s) while walking slowly indoors;
  - 1.5× rate while running;
  - all dt-based.

**C2. No stuck recovery.** SHARED, P1
- If the visitor ends up inside a collider (a placement-tool move, a venue loading late round them, a door leaf), `slideMove` refuses every step. There is no way out.
- Fix: when the current spot is blocked, push out to the nearest free spot (spiral search ≤ 1.5 m). Add a "Return to the square" button in Settings.

**C3. No ground height: the temple's steps are a wall.** SHARED hook, P1. Coordinate with the landscape agent.
- The visitor is always at y = 0 (`Player`: `body.position.set(x, 0, z)`). The temple's `heightAt` (platform, steps and ramp) is unused, so the temple route stopped at z = −44.9 (`stuck: 4`). Slopes from terrain B will need the same thing.
- Fix: a shared `groundHeight(x, z)` provider in `src/physics/ground.ts` (default 0), so venues and terrain can register height fields.
  - The visitor's feet, eye and camera follow it, smoothed by 0.1 s, with a 0.35 m step limit.
  - I will not change terrain content.

**C4. Doorway clearance.** LOCAL (House of Fortune), P1
- Both Fortune doors leave a **0.5 m** wide walkable band after the walker's 0.3 m radius (a door of 1.1 m minus its leaf). The veranda path between the Mithu perch and the counter is 1.5 m.
- The autopilot gets through, but a first-time visitor on a keyboard turning at 126°/s will bump the jambs (`slideMove` helps).
- Proposal for the Fortune owner: open the doors to at least 1.2 m, or fold the leaf flat (it currently stands 0.1 m into the opening).
- The other venues: Chitthi Ghar, the Mountain Table, the café and the Kashmiri hall all passed walking in and out (`in.ok` / `out.ok`).

**C5. Mouse and touch.**
- Walk mode uses no mouse at all: the keyboard only, plus a forward/turn joystick on touch.
- Proposed (P2): drag to look round (orbit the camera yaw and pitch; it springs back behind the visitor after 2 s of walking).
- The joystick gets a dead zone (12 %) and a squared response curve, so small thumbs walk slowly.

**C6. Interaction distances and avatar scale: no change.**
- The avatar is 1.75 m (`avatarSize.ts`), and buildings are sized for 1.9 m.
- Prompts are per venue today; covered by E (one shared prompt).

### D. Indoor and outdoor lighting

**D1. A room looks different from outside because its lamps are not lit until the camera is near.** SHARED, **P0**
- A/B evidence (`captures/light-ab-before/`), mean RGB of the doorway area seen from outside:

| Venue | Pool as the visitor gets it outside (A) | Same view, room's lamps in the pool (B) | Change |
|---|---|---|---|
| Mountain Table | 82.8 / 71.1 / 65.3 | 94.4 / 77.9 / 69.2 | **+14 % red**; the fireplace wall lights up (see `mountain_table-A…` vs `…-B…`) |
| International café | 78.6 / 66.2 / 57.2 | 87.5 / 71.4 / 60.3 | **+11 % red**; interior teal/blue → warm |
| Kashmiri hall | 63.1 / 45.9 / 44.6 | 66.5 / 48.2 / 45.9 | +5 % (lightmap carries most of it) |
| Chitthi Ghar | 79.9 / 62.9 / 56.8 | 79.2 / 63.6 / 57.9 | ~0 (its lights are flagged always-on) |

- Root cause:
  1. The director ranks sources by distance **to the camera** with a reach bonus (`score = dist − 0.5·reach`). The road lanterns and the bonfire (long reach) outrank a room's lamps from the doorway.
  2. With the room's lamps out of the pool, the interior is lit only by the twilight hemisphere (sky `#6f82c8` × 0.7) and the neutral environment. It reads blue and flat. When the visitor walks in, the lamps take the pool and the room warms: "changes when the avatar enters".
- Fix (no orange compensation, no tinting):
  - rank sources by the **visitor's** position;
  - reserve slots for the room the visitor is in or facing within 12 m (its 2–3 key lights, data from the adapters);
  - hysteresis on the ranking (a new source must beat the weakest by 20 %);
  - **cross-fade** (the old source fades out while the new one fades in, 0.5 s), never a drop to 0;
  - the pool stays 5 lights, so the light count and shaders are unchanged.
- Lighting then no longer depends on where the camera is, only on where the visitor is, which changes slowly and smoothly.

**D2. The hemisphere and environment light the insides of buildings as much as outdoors.** SHARED (assessment), P2
- three.js cannot shadow a hemisphere light or environment map, so the blue sky fill reaches every interior surface.
- With D1, the warm lamps dominate near the visitor's room. For rooms seen from far away, the T2 window cards (warm, measured colours) already stand in at 21 m+.
- Proposed (P2, only if D1 is not enough after the walkthrough): reduce `envMapIntensity` and the hemisphere contribution **only for materials flagged as interior** by their venue (`userData.interior`, via a shared `markInterior(root)`). This lowers the sky light on interiors without colouring them.
- Venue owners would flag them (LOCAL, one line each). I would not do it now without your review of the before/after.

**D3. Exposure and tone mapping are consistent.** No fix needed.
- ACES filmic everywhere (R3F default), exposure per sky (1.0 / 1.05 / 1.1). There is no camera-dependent exposure, so tone mapping is not a cause.

**D4. Light leaking through walls: none observed** (no shadows, but the lights' reach is short).
- Point lights do pass through walls by nature. The worst case is a bonfire or lantern in the pool lighting an interior wall from outside.
- D1's room reservation keeps interior lamps first while inside.

**D5. Window glass.** LOCAL, P2
- No transmission is left (`prepareLibraryProp` strips it; `townStats.transmissionStripped`).
- Windows seen from outside show the real interior within 18–21 m, and cards beyond that. Nothing camera-dependent was found in the glass.

### E. Signage and wayfinding

**E1. No shared signage standard, no town map, no junction signposts in V04.** SHARED, P1
- Chitthi Ghar's layout-D signpost is switched off at its new site (`streetMouth={false}`). Nothing else gives directions.
- Proposed:
  - `src/world/signage/` with a data file `config/signage.json`;
  - a standard for the exterior name board, the purpose line, the room sign, the entrance/exit marker and the junction fingerpost;
  - the approved English-first bilingual format (English large; Hindi/Urdu or transliteration second), sizes per reading distance (name readable at 15 m, purpose at 6 m), lit at night;
  - fingerposts at four junctions: arrival/street mouth, the square, the café lane fork, and the Kashmiri/temple fork;
  - a 2D town map (M key and a "Map" button) drawn from `townGround.json` + `townBuildings.json`, with "you are here".
  - One shared interaction prompt component ("Press E / tap to …"), used by the venues as they add interactions.

**E2. The House of Fortune signs against the brief.** LOCAL (Fortune owner), P1

| Required | Found (`houseOfFortune.json` → signs) | Status |
|---|---|---|
| The House of Fortune — Kismat Ka Pitara | `main`: "The House of Fortune" + "Kismat Ka Pitara" + Hindi | ✅ (but in the town, the board is cut off from the veranda: `fortune-tarot-1-inside.jpg`) |
| Mithu — The Little Oracle | `mithu`: "Meet Mithu — The Little Oracle" | ✅ |
| Complimentary Tarot Card | `card`: "Your Card for the Evening" | ❌ wording |
| Private Tarot Reading | `rooms.tarot_room`: "Tarot" | ❌ wording |
| Astrology Consultation | `rooms.astrology_room`: "Astrology" | ❌ wording |
| Booking and Waiting Area | `booking`: "Now serving" | ❌ no area sign |

These are data changes in the venue's own config (the venue owner, or me with your approval). The other venues' name boards were seen and readable in the captures: the Mountain Table, the café, Chitthi Ghar ("The Letter House — Chitthi Ghar") and the Kashmiri hall. A per-venue audit table will be in the signage standard.

### F. Integration gaps found while building the integrated town

- **The six shops are merged but not placed in the town.** V04 still draws the old placeholder `Shop` (`NewTown.tsx`: "until then the old shop stands in"). Their kit is dev-preview only (`?venue=shops`).
  - Placing them is a small adapter (as for the other venues).
  - It is needed before the market-street walkthrough can be meaningful, and to absorb `pullCamera`.
  - **Your call:** should I wire them in as part of this sprint?
- **The asset audit** shows 2 problems inherited from the branches, not new:
  - the total assets are 77.5 MB against a 40 MB provisional budget;
  - `model-lantern-kerosene` uses transmission in its file (stripped at run time). The ATTRIBUTION file was regenerated from the merged manifest.

---

## Proposed order of work (after approval)

| # | Fix | Scope | Files (shared) |
|---|---|---|---|
| 1 | Walking HUD out of the canvas tree (A1) | SHARED | `src/app/App.tsx`, new `src/ui/WalkHud.tsx` |
| 2 | Camera collision grid (A2) | SHARED | `src/world/town/NewTown.tsx` (`townCameraSolid`), new `src/physics/grid.ts` |
| 3 | Camera spaces registry + venue rooms/doors/solids from the adapters (B1) | SHARED + adapter data | `src/world/cameraSpaces.ts`, `src/world/town/venues.tsx`, `colliders.ts`, `NewTown.tsx` |
| 4 | Rig stabilisation: one query, hysteresis, continuous swing, no snaps, height first, small-room first person (B2, B3, B5) | SHARED | `src/player/cameraRig.ts`, `followCamera.ts`, `Player.tsx` |
| 5 | Light director: by the visitor, room reservation, cross-fade, hysteresis (D1, A4) | SHARED | `src/world/town/lightDirector.ts`, `NewTown.tsx` |
| 6 | KTX2: one shared loader at `${BASE}decoders/basis/` (A7) | SHARED | new `src/materials/ktx2.ts`; `textureCache.ts`, `Books.tsx`, `HouseOfFortune.tsx`, `shops/materials.ts`, `vegetation/library/loader.ts`, the playground |
| 7 | Detail-culling hysteresis (A5); near/far 0.15/600 (A6) | SHARED | `venues.tsx`, `App.tsx` |
| 8 | Quality setting drives the renderer: low = dpr 1, no MSAA, LOD scale 0.75, pool 4 lights (constant per session); high = dpr ≤ 2, MSAA | SHARED | `App.tsx`, `NewTown.tsx`, `layout.ts` (scale) |
| 9 | Movement: acceleration and turn easing, stuck recovery, ground-height hook; **speeds only as you decide** (C1–C3) | SHARED | `Player.tsx`, `src/physics/move.ts`, new `src/physics/ground.ts` |
| 10 | Signage standard, junction fingerposts, town map, shared prompt (E1) | SHARED | new `src/world/signage/`, `src/ui/TownMap.tsx`, `config/signage.json` |
| 11 | Validation: before/after walkthroughs, high and low, all environments; TESTING_BOOK + PROGRESS | – | `scripts/diag/stabilise-walk.mjs` |

**Local fixes listed for the venue owners** (I will not change their art direction):
- **House of Fortune:**
  - sign wording (E2);
  - door width or leaf (C4);
  - its `cameraPose` / `collideCamera` retired in favour of the shared rig (data moved to the adapter);
  - its KTX2 path (done centrally in #6).
- **Shops:** `pullCamera` / `cameraClear` retired (storefront zone as camera data); the KTX2 path (#6).
- **Mountain Table / International café:** their `ROOM_SOLIDS` data stays theirs, read through the registry.
- **Kashmiri hall:** none (`nav.camera` is already data).
- **Chitthi Ghar:** none found (its lights are already always-on sources). Its signpost needs a new spot from the signage plan.

**Decisions needed from you:**
1. Approve the plan and its order.
2. Walking speed: keep 4.5 / 8, or adopt the proposed 2.4 / 5.0 (with acceleration either way).
3. Wire the six shops into the town in this sprint? (recommended)
4. D2's interior flag: hold it until after the D1 walkthrough? (recommended)
