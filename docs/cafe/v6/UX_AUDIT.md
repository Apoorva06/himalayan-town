# International Café — visitor experience audit (camera, movement, collision, flicker, performance)

Date: 2–4 December 2026. Status: **movement, doorway, flicker and monitoring fixes approved for integration (4 Dec); layout circulation pass done (4 Dec, `docs/cafe/v7/`); camera transitions (C1, C2) being fixed by the camera's owner, the Mountain Table session (its T1); café NOT complete** (see the acceptance checklist, `docs/cafe/v7/ACCEPTANCE.md`). Nothing committed yet: the café's commit waits for the Mountain Table files it depends on (see the end).

Evidence (all reproducible):

| What | Where | How to re-run |
|---|---|---|
| Visitor walkthroughs (video, 1280×720, real Iris Xe GPU, performance monitor on) | `walkthrough-before/`, `walkthrough-after/`, `walkthrough-final/` (`walkthrough.webm` + `walkthrough.json`) | `node scripts/walkthrough-international-cafe.mjs <outDir>` |
| Clean performance runs (same route, no screenshots or video) | `perf-after/`, `perf-final/` (`perf.json`) | `PERF_ONLY=1 node scripts/walkthrough-international-cafe.mjs <outDir>` |
| Doorway, collision and circulation measurements | `access-audit.txt`, `clearance.svg` | `AUDIT=1 npm test -- tests/unit/cafe-access-audit.test.ts` |
| Same-plane overlap (z-fighting) scan | `zfight.json` (before), `zfight-after.json` | `python tools/audit/zfight_scan.py --glb … --app …` |

The route covers standing outside, approaching, crossing the entrance (straight and diagonal, in and out, repeated), walking inside, turning round, the fireplace, the piano, the balcony, the camera views, the rear door, the stream path and the bridge.

## Prioritised issues

Severity: **Critical** = breaks the visit; **High** = clearly hurts it; **Medium** = noticeable.

### Movement and doorways

| # | Issue | Reproduction | Root cause | Files | Correction | Sev. | Verification | Status |
|---|---|---|---|---|---|---|---|---|
| M1 | Visitors stall at the door and against furniture, and must keep re-aiming | before-walkthrough: stuck 7 times (piano corner, diagonal entry, bridge) | Blocked steps could only slide along x or z; at any rounded or angled obstacle both slides were blocked too, so the visitor stopped dead | `src/player/Player.tsx`, new `src/physics/move.ts` | `slideMove`: also tries the step turned by up to 75°, nearest first, each candidate checked with the same collision (cannot pass through anything) | Critical | access audit: front door walks; walkthrough stuck count | **Fixed** (applied with the camera owner's agreement) |
| M2 | Doorways and aisles feel too narrow | Front door 1.6 m left a 0.70 m lane; balcony 0.50 m; rear 0.40 m | Avatar collision radius 0.45 m: 50% wider than the 1.75 m body (coat radius 0.30 m) | `src/physics/collision.ts` | Radius 0.30 m (agreed with the Mountain Table session; its tests re-run, one camera test fixed on their side) | Critical | lanes now 1.00 / 0.80 / 0.70 m; walkable café floor 42% → 56% | **Fixed** |
| M3 | Catching on the door jambs when entering at an angle | diagonal walks | Café walls were square-cornered collision boxes | `src/physics/collision.ts` | Café walls tested by exact distance (rounded jambs) | High | access audit | **Fixed** |
| M4 | The open door leaves blocked diagonal approaches, and the avatar walked through them | access audit: 52° approaches stuck on the leaves; leaves had no collision | Leaves opened outwards (at 72° they also leaned back over the opening) | `tools/blender/kathkuni/cafe.py`, `src/world/config/internationalCafe.ts` | Leaves now open **inwards**, folded flat to the inside wall (170°), with collision; the outside of every door is clear | Critical | access audit test "open inwards…"; doorway screenshots | **Fixed** |
| M5 | The west potted fir stood on the natural diagonal line from the square to the door | walkthrough: stuck by the west fir | Placement | `tools/cafe/export_config.py` | Moved 0.55 m west, next to the window | High | access audit | **Fixed** |
| M6 | Narrow bridge entrance | before-walkthrough: stuck at the bridge's rail end | 0.78 m lane between the handrails at radius 0.45 | collision radius | Lane 1.08 m at radius 0.30 | High | after-walkthrough: bridge crossed | **Fixed** (by M2) |
| M7 | A chair sits 0.4 m inside the front door (east window table) | after-walkthrough: diagonal exit catches on it | Layout | `tools/cafe/export_config.py` (circulation pass) | East window table, its chairs and lamp 0.4 m east (approved 4 Dec) | High | access audit diagonal exits; final walkthrough | **Fixed** |
| M8 | Tight aisles between tables | circulation table below; after-walkthrough stuck by the glass-table chairs | Layout from the original plan (sized for seats, not for 0.9 m aisles) | `tools/cafe/export_config.py` | Four table moves (D, approved 4 Dec), measured with chairs occupied by `tools/cafe/circulation.py` | High | `docs/cafe/v7/` plans and table | **Fixed** (2 bar stools in the bay row: 0.80 m between occupied stools, accepted as a bar row; 2 main routes 1.17–1.18 m, 3 cm under 1.2) |
| M9 | One 52° diagonal exit still grazes the east jamb | access audit (1 of 18 walks) | The line meets the jamb's rounded corner about 85° to its surface; the slide only turned steps up to 75° (on purpose, so nobody drifts along walls) | `src/physics/move.ts` | Steeper turns (to 88°) allowed only when a short look-ahead shows the visitor gets round a corner; head-on into a flat wall still stops | Medium | access audit: **18/18 walks, 0 stalled frames** (was 1 stuck, 370 stalled); `tests/unit/move.test.ts` | **Fixed** |
| M10 | "Earthquake" judder walking back in from the balcony (reported by you, 4 Dec) | `scripts/diag/balcony-return.mjs`: from the balcony pose, face the door, hold W. Frame trace: stopped dead at x 31.15 for 29 frames, popped 6 cm sideways, stopped 12 more frames; the camera followed steadily (it was not the camera) | The heading is never exactly square (0.8° off due west here), so each step has a 1 mm sideways part towards the door post. When the step met the post's corner, `slideMove` took that 1 mm sideways part first (it was free), creeping into the corner instead of turning round it | `src/physics/move.ts` | An axis part shorter than 35% of the step is tried only after the turns; everything else unchanged. (A first attempt, "take the candidate that goes furthest", broke one front-door diagonal: caught by the access audit, which now fails on any stuck walk) | High | Trace: 0 stalls, 7–8 cm every frame through the door (was 29 + 12 frames stopped). Two new `move.test.ts` cases (door post with drift; round post with drift); front door 18/18, 0 stalled frames | **Fixed** |

Front door, 18 scripted walks (straight from 5 angles and 40° and 52° diagonals, in and out):

| Setting | Stuck walks | Stalled frames |
|---|---|---|
| Before (0.45 m, square corners, axis slides) | 4 of 18 | 1,527 |
| After (2 Dec) | 1 of 18 | 370 |
| After the corner slide (4 Dec) | **0 of 18** | **0** |

### Camera (shared town-wide system; owned by the Mountain Table session)

| # | Issue | Reproduction | Root cause | Files | Correction | Sev. | Verification | Status |
|---|---|---|---|---|---|---|---|---|
| C1 | Abrupt jump when entering and leaving (4 Dec: owner fixing in T1; findings and corrections sent) | walkthrough: 3.5 m reframe at the door; 3.4–6.6 m reframes in the first seconds outside | The camera snaps when the room changes (deliberately: gliding used to pass through walls); outdoor and indoor distances differ (3.4/2.15 m vs 2.5/1.95 m) | `src/player/cameraRig.ts` | **Proposed** to the owner: blend from the outdoor to the indoor distance over the last 2.5 m before a door, on the door's axis, so the snap has nothing left to jump (every frame still checked from the head) | Critical | walkthrough "offset jump" at the door | **Not fixed: deferred by the owner** |
| C2 | Camera distance keeps changing indoors and near walls | turning on the spot: 1.4–1.8 m reframes at each 45° step | The swing round walls switches between fixed angles with no hysteresis | `cameraRig.ts` | **Proposed:** keep the current swing until clearly worse; ease swing changes, snapping only if a glide point would be inside geometry | High | walkthrough reframes while rotating | **Not fixed: deferred** |
| C3 | Overhead view feels like a simulation | your recording | Overhead is an optional view; the default is the close view at eye level, roof kept | — | Keep overhead optional (already so); default stays close; first person available (V) | High | screenshots `07-view-*` | Already the design; your recording used overhead |
| C4 | Camera behind the open rear door leaf (half the screen dark brown) | before-walkthrough frame `flagged-07` | Door leaves were not camera obstacles | `src/world/cameraSpaces.ts` | Leaves now open inwards (M4) and are camera obstacles; café pendants, flue, shelves and piano added as indoor camera obstacles | High | dark-frame count 8 → 3 | **Fixed** (data from the café, applied by the owner) |

### Flicker (rendering stability)

| # | Issue | Root cause (measured) | Correction | Status |
|---|---|---|---|---|
| F1 | Window and door reveals shimmer while moving | The dark backing behind the stones ended exactly where the timber reveal lining starts: same plane, same facing (3.2 m² on the south wall alone) | The backing stops 2 cm short, inside the lining | **Fixed** |
| F2 | Window sills and jambs shimmer | The stone sill and the reveal lining reached past the wall face into the carved frame: coincident faces | Lining and sill stay inside the wall; the frame is the outer part | **Fixed** |
| F3 | Balcony deck shimmers underfoot | Stilts ran up into the deck surface | Stilts stop under the boards | **Fixed** |
| F4 | Bridge edges shimmer | Side beams overlapped the plank ends with flush tops | Beams moved just outside the planks | **Fixed** |
| F5 | East glass head shimmers | Two parts built the same head piece | The tall glass drops its duplicate head | **Fixed** |
| F6 | Café corners, roof eave tips | Overlapping corner stones; eave slates on the boarding (0.35 m² per corner, mostly hidden by the course above) | Not fixed in this pass | Open (low) |
| F7 | Walls dropping in and out as you turn indoors (earlier report) | The old café camera; replaced by the town camera: walls never drop in close or first person | — | Fixed earlier (town camera) |
| F8 | Chairs flicker as you walk in from the balcony (reported by you, 4 Dec) | Every side chair's walnut back posts were exactly as deep as the wood back panel and centred on it, so their front and back faces were flush with the panel's; the posts' sides were also flush with the rear legs' sides. The armchairs' back was as wide as their base. The old scan skipped these because all chairs of one material are merged into one mesh (it ignored overlaps inside a mesh): 111 flush overlaps at 0.5 mm, on every chair inside and on the balcony | Posts 5 mm proud of the panel and 5 mm wider than the legs; armchair back 1 cm narrower (no visible change). `zfight_scan.py --self` now includes overlaps inside a mesh; `window.__meshTriangles()` exports the live geometry | **Fixed**: 111 → 0 flush faces on furniture (the 12 the scan still lists are 3–5 mm apart, which the depth buffer separates; plus the piano's back against the wall, hidden) |

Scan totals: 62 same-facing overlaps before (several large and visible), 46 after. The rest are hidden faces: undersides, faces against walls, insides of furniture.
Not the cause, checked: shadows (none in the town), level-of-detail switching (the café has none), transparency (glass and water do not write depth).

### Performance (measured, not assumed)

Overlay: **F8** or `?perf=1`, anywhere in the town. It shows:
- FPS now, average and 1% low; frame time and spikes;
- draw calls and triangles (incl. shadows); geometries, textures and shader programs;
- estimated texture memory, lights, venues loaded and in view, assets loaded;
- connected visitors ("unavailable" until multiplayer).

It reads the real renderer, and labels estimates "est.". Before it existed, the numbers lived only in the playground's own renderer loop, which is why the town walkthrough showed none.

| # | Issue | Root cause | Status |
|---|---|---|---|
| P1 | No live statistics in the town | The playground's monitor was tied to the playground page | **Fixed:** town-wide overlay |
| P2 | Frame rate drops to 35–46 fps whenever The Mountain Table is in view (from inside the café, turning, leaving) | **Main cause found 4 Dec:** one transmissive glass material (shared `lantern-kerosene.glb`, used by The Mountain Table) makes three.js draw every solid object in view twice; switched off at runtime, 1,063 → 565 calls and 823k → 426k triangles. Second cause: the full Mountain Table interior is drawn from 30 m (158 meshes, 320k triangles) | Fixed by the Mountain Table session in its T2 (transmission removed; distant low-detail version), approved by you; library rule and audit check added by the house-types session. To re-measure on T1+T2 |
| P3 | Stalls of 1–15 s the first time a venue comes into view | Measured 4 Dec: shader compilation is about 65–75% of stall time, and 81% of main-thread time in a cold load. Texture uploads come to about 1 s; React, parsing and network are small | **Fixed for venues that appear after the first frame:** town-wide `ShaderWarmup` (shader time in frames 2.3 s → 0–0.4 s). Still open: the entry's own first frame. Full report: `docs/perf/LOADING_STALLS.md` |
| P5 | About 390 'unnamed' meshes in view near The Mountain Table | They are the Phase-A placeholder town (houses, stalls, bulbs, stage, entrance): about 286 draw calls, about 14k triangles, one material each, no shadows | Proposals sent to their owners (instancing the bulbs; merged or instanced houses in V03b/V04): `docs/perf/UNNAMED_MESHES.md` |
| P6 | A change in the number of lights would rebuild every lit shader in town | three.js shader keys include the light count | Measured constant (8 point lights). Rule adopted by the Mountain Table (T2) and V04 sessions: dim lights, never hide them |
| P4 | My own early measurements were distorted | Screenshots every 0.25 s stall rendering; another session's Blender bake was running | Fixed in method: performance-only runs |

Numbers: see "Measured performance" at the end (from `perf-final`).

## D. Circulation (approved and done 4 Dec 2026; full before/after: `docs/cafe/v7/index.html`)

The numbers just below are the 2 Dec measurement with the old method (narrowest corridor to a fixed spot next to the furniture, which reported the spot rather than the route). The 4 Dec pass re-measures with `tools/cafe/circulation.py`: every route from the front door, with chairs empty and occupied; see `docs/cafe/v7/`.

Narrowest corridor on the best route from the front door: twice the widest body that still gets through. Comfortable café aisle: 0.9–1.2 m.

| Destination | Now |
|---|---|
| Fireside, between the armchairs | 1.59 m |
| Balcony door | 1.20 m |
| Rear door | 1.13 m |
| Bookshelves | 0.99 m |
| Chai counter | 0.90 m |
| Piano | 0.85 m |
| Glass tables | 0.79 m |
| Middle table | 0.70 m |
| East window table | 0.70 m |
| Stream-bay seats | 0.69 m |
| West window table | 0.59 m |

Proposal (one layout pass, collision and seats from the same data file):
1. East window table and chairs 0.4 m east, clear of the door (M7).
2. Glass tables 0.3 m north, opening a 0.9 m walk between them and the piano.
3. Middle table 0.25 m west, and its four chairs turned 45° (diagonal seating takes less aisle).
4. Stream-bay bench seats 0.15 m closer to the bay.

This keeps 19 seats, the piano, the fireside and the balcony. Target: every corridor at least 0.9 m, the counter and piano at least 1.0 m.

## Venue acceptance tests (3 Dec draft; superseded by your checklist: `docs/cafe/v7/ACCEPTANCE.md`)

| Test | Café now |
|---|---|
| Enter and leave by every door, straight and diagonal, both directions, without getting stuck | ✅ 17/18 scripted walks (M9 open) |
| Visual openings match the walkable space; open doors never block or get walked through | ✅ |
| No walking through walls or furniture | ✅ (collision unchanged in strength; only the body size is realistic) |
| Every seat, the piano, fireside, counter, windows, balcony and terrace reachable | ✅ reachable; ⚠️ aisles under 0.9 m (D) |
| Eye-level default view; roof and ceiling visible inside | ✅ |
| No camera jumps crossing a doorway; no uncontrolled distance changes | ❌ C1, C2 (deferred) |
| No camera inside geometry (dark frames) | ⚠️ 3 flagged frames in the after-walkthrough (8 before), to inspect |
| No flicker standing, walking, turning or crossing doorways | ✅ visible same-plane overlaps removed (F1–F5); F6 open |
| Live performance overlay in the town | ✅ |
| Smooth on the Dell laptop in every scenario | ⚠️ 60 fps at the café; 35–46 fps with the Mountain Table in view; first-sight stalls (P2, P3) |
| Two avatars through one doorway | Not testable yet (multiplayer is on its branch) |
| Golden dusk and night | Dusk measured in the town; night only in the playground (town night is milestone V05) |

## Walkthrough results: before → 3 Dec → 4 Dec (same scripted route, close view)

The 4 Dec run is `docs/cafe/v7/walkthrough/`: the new layout, on the Mountain Table session's camera fix (T1, in progress) and its distant version (T2). The diagonal-exit target was corrected so that it crosses the doorway; the old line met the wall 0.7 m east of the opening.

| Measure | Before | 3 Dec | 4 Dec |
|---|---|---|---|
| Times the visitor got stuck | 7 | 1 (chair inside the front door) | **0** |
| Camera falling to the head at a door | every entry (3.4 m → 0) | every entry | **0** |
| Camera distance changes over 0.6 m between samples | | 26 | 22 (door step now about 0.7 m; dips near walls remain: C2) |
| Frames flagged dark | 8 | 5 (1 real) | 5, all false alarms (door framing, a dark house) |
| Draw calls / triangles with The Mountain Table in view | 964–1,292 / 830–850k | same | **423–612 / 225–242k** |
| Texture memory, town (est.) | 251 MB | 251 MB | 184 MB |

## Measured performance, 3 Dec (`perf-final/perf.json`; for 4 Dec see the walkthrough table above and `docs/perf/LOADING_STALLS.md`)

Setup: Chromium with the Dell's **Intel Iris Xe** (Direct3D 11), 1280×720, production build, town at golden dusk. No screenshots or video, nothing else running.

| Scenario | FPS (avg) | 1% low FPS | Frame time | Draw calls (max) | Triangles (max) |
|---|---|---|---|---|---|
| Standing outside | 60 | 0.7* | 16.7 ms | 199 | 90,898 |
| Approaching | 60 | 1.2* | 16.8 ms | 189 | 89,990 |
| Crossing the entrance | 60 | 1.4* | 16.7 ms | 169 | 89,518 |
| Walking inside | 60 | 1.7* | 16.6 ms | 155 | 89,442 |
| Turning round inside | 36 | 0.7 | 163 ms (avg incl. stalls) | 1,271 | 849,802 |
| Fireplace | 60 | 0.7* | 16.7 ms | 129 | 85,841 |
| Piano | 52 | 0.6* | 20.1 ms | 964 | 829,514 |
| Balcony | 57 | 0.6* | 17.7 ms | 1,292 | 844,246 |
| Switching camera views | 60 | 0.6* | 16.8 ms | 322 | 99,939 |
| Leaving | 43 | 1.9 | 24.2 ms | 1,267 | 836,300 |
| Diagonal entry | 57 | 2.7 | 18.1 ms | 908 | 509,742 |
| Diagonal exit | 54 | 23 | 19.3 ms | 1,100 | 819,720 |
| Repeated entry and exit | 59 | 23 | 17.0 ms | 1,279 | 836,448 |
| Rear door | 60 | 25 | 16.7 ms | 174 | 89,554 |
| Stream path and bridge | 60 | 26 | 16.7 ms | 166 | 93,648 |

- **60 fps is the screen's refresh cap.**
- \* The 1% low is a 30-second window, so it still contains the one-off first-sight stalls (P3) from earlier in the route; it recovers to 23–26 once they leave the window.
- **High rows are not the café.** Every row with about 1,000+ draw calls and 800,000+ triangles is a view that includes The Mountain Table's interior, 30 m away (P2). With only the café in view the town draws 129–322 calls and 86,000–100,000 triangles.
- **Texture memory** (whole town, estimated): about 251 MB.
- **Not measured yet:** night in the town (lighting milestone V05), two or more avatars (multiplayer branch), a phone.
