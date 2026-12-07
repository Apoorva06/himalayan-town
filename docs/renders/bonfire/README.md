# Bonfires: review pack (READY_FOR_REVIEW, 7 Dec 2026; not approved)

Two fires on one shared fire system (`src/world/bonfire/`, data `src/world/config/bonfires.json`), branch `worktree-bonfire`.
Mood references and direction: `docs/visual-references/bonfire/` (DIRECTION.md, SOURCES.md).

**Links (dev server on port 5224):**
- Main bonfire preview: http://localhost:5224/?bonfire=main
- Spring fire preview: http://localhost:5224/?bonfire=spring
- In the town: http://localhost:5224/?town=new&layout=suggested&bonfire=1 (main fire on the West path, about 12 m past the
  Kashmiri hall; spring fire on the Upper path's end behind the International café)
- Preview options: `&view=wide|approach|eye|close|wood|seats|walk`, `&light=dusk|twilight|night`, `&fx=0` (effects off),
  `&q=low|medium|high`, `&clean=1` (no buttons). In the walk view: WASD or click to walk, **E** sits / stands, **H** hands
  to the fire, **U** rub hands, **C** chai; any movement stands up.

## What is in each folder
| Folder | Contents |
|---|---|
| `main/`, `spring/` | `wide`, `approach`, `eye` (avatar height), `close` (wood and flames), `wood` (charred ends, coal bed), `seats`, each at `_dusk` and `_night`; `shots.json` = cost of each view |
| `*/interactions/` | the visitor's own camera: standing, sitting, hands to the fire, rub hands, chai, idle again, stood up; `interactions.json` = walk to every seat (arrival, time, path length) and the seat state machine per step |
| `*/walk/` | `walk_<fire>_night.webm` (continuous walk in, sit, gestures, stand up, walk away) and its frames |
| `*/sound_demo.webm` | 45 s recorded from the town's audio engine while walking in from 20 m (main) / 9 m (spring); `.json` = how many crackles, pops, settles and hisses played |
| `perf/` | the same views with effects on/off at high and low quality |
| `town/` | in the integrated town, bonfire layer on vs off at the same cameras |
| `PERF.md` | all the measurements in one table (`python tools/bonfire/perf_table.py`) |

Tools: `tools/bonfire/shoot.mjs`, `interact.mjs`, `walk.mjs`, `sound.mjs`, `town.mjs`, `perf_table.py`.

## Performance in short (details in PERF.md)
- No new point lights (the pool stays at 5 / 4 on low), no shadow maps, no transmission. Effects (flames, sparks, embers,
  smoke) cost about 5 draw calls and under 1,000 triangles per fire; they thin out with distance and stop off-screen.
- In the integrated town (laptop, Iris Xe) the bonfire layer is still too heavy at the main fire: frames go from 16.7 ms
  (60 fps) to about 33 ms (30 fps pacing). Part-by-part (`town/bottleneck*.json`): the ground disc was the largest single
  part (now shaded in full only where the trodden ring and trails are); the rest is spread over the 14 library deodars
  (about 190k triangles at eye level after the LOD change), the wood and stone shaders and the effects.
- Next optimisation steps (proposed, not done): cheaper stone/wood shading at medium/low, fewer close deodars (one or two
  billboards in the back ring), and fitting the per-area budget once docs/stabilisation/PERF_BUDGET.md exists (it did not
  on worktree-stabilise at the time of writing).
