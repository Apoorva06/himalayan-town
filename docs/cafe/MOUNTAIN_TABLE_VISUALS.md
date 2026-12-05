# The Mountain Table · visual refinement (2 December 2026)

Status: **READY_FOR_REVIEW.** Nothing is committed. Footprint, position, seating layout, collision and the 22 seats are unchanged (all checks still pass).
Brief: make the café feel like a real Himalayan winter café, not a game room. Exterior guided by the user's two reference photos (a stone-and-timber chalet under heavy snow; a log café with garlands, fairy lights and small decorated firs).

Screenshots: [screenshots/](screenshots/) — `mt-entrance`, `mt-evening`, `mt-porch` (outside); `mt-communal`, `mt-traveller`, `mt-fireplace`, `mt-interior`, `mt-interior-2` (inside, eye level); `walk-mt-inside` (the walking camera indoors).

## Assessment before the work

| What looked game-like | Decision |
|---|---|
| ~600 boxes; furniture with square edges; a flat black communal table | Replace furniture and table objects with **3D models** |
| Armchairs, chairs, stools, lamps, teapots, compass, postcards, jug, baskets | **Models** (Poly Haven, CC0) |
| Snow as flat slabs; thin orange glass; flat striped rugs; plain door and window bars | **Procedural**, reworked |
| Everything saturated orange; no shadow or reflection | **Procedural**: calmer warm-white light, contact shadows, reflections |
| Globe, firewood, Himalayan rugs, kettles, world map: no suitable free model | **Procedural / own work** |

## Models (18 files, 1.8 MB in total)

All from [Poly Haven](https://polyhaven.com/license) (CC0), downloaded at 1K by `tools/models/fetch.py` with MD5 checks, licence pages saved to `assets-src/licences/2026-12-02_*.pdf`, optimised by `tools/models/process.mjs` (already-installed gltf-transform, meshoptimizer and sharp: no new dependency), recorded by `tools/models/manifest.py`. Asset audit: 0 problems.

| File | Source | Used for | Shipped | Triangles |
|---|---|---|---|---|
| armchair-upholstered | Arm Chair 01 | 4 fireside armchairs, dyed burgundy / forest green | 161 KB | 5,626 |
| chair-leather | Dining Chair 02 | 6 communal-table chairs | 114 KB | 5,503 |
| chair-painted | Painted Wooden Chair 01 | 2 chess chairs | 85 KB | 724 |
| stool-turned | Wooden Stool 01 | little game table | 171 KB | 5,088 |
| stool-block | Wooden Stool 02 | booth stools | 159 KB | 3,342 |
| table-round | Round Wooden Table 01 | communal table (natural wood), chess table | 100 KB | 5,184 |
| table-tea | Chinese Tea Table | traveller's table, lowered | 76 KB | 2,508 |
| lantern-kerosene | Lantern 01 | porch, entrance, communal table | 187 KB | 8,575 |
| lantern-brass | Brass Diya Lantern | hanging lamps over the two signature tables | 157 KB | 6,445 |
| oil-lamp | Vintage Oil Lamp | chess table lamp | 78 KB | 4,326 |
| tea-set | Tea Set 01 | communal table, chai counter | 131 KB | 8,058 |
| jug-floral, pot-brass, milk-can, plate-carved | Jug 01, Brass Pot 01, Metal Jug, Carved Wooden Plate | counter, hearth, tables | 30–48 KB each | 2,000–3,800 |
| compass | Seadogs Compass | traveller's table | 94 KB | 4,657 |
| postcards | Postcard Set 01 | pinned postcards beside the traveller's table | 79 KB | 2,720 |
| basket-wicker | Wicker Basket 01 | firewood basket | 80 KB | 2,862 |

Textures are 512 px (256 px for small objects, normal maps dropped there); dense models were reduced with meshoptimizer. Each model's copies draw as one instanced mesh per material.

## Procedural and own-work improvements

- **Walls:** stone courses laid as separate rough blocks of varied length and tone with dark joints; timber log ends crossing proud at the corners; materials use the approved Heritage House textures, tints and roughness.
- **Roof snow:** a soft, irregular blanket on each slope (noise-shaped, thinner at the gables, rolling over the eaves in a lip), a rounded ridge, a thicker load on the north slope, icicles; snow on sills, posts, railings, chimney and porch roof; a snow blanket round the building, banked against the walls.
- **Windows:** carved casings, dentils and a small crown above each, muted painted sashes with six panes, clear glass (the room is visible from outside), stone sills on carved brackets, warm light on the snow below.
- **Door:** stepped carved jambs with capitals and rosettes, a lintel with dentils and a carved arch, panelled leaves with brass rings, a pine garland round the door and a wreath.
- **Porch:** plank deck, turned octagonal posts on stone bases, carved curved brackets, side railings (the front stays open and step-free), cushioned benches, pine swags with brass bells, fairy lights, lanterns hanging and standing.
- **Gable:** board-and-batten, carved bargeboards with fairy lights, a small glowing round attic window; the sign keeps its hierarchy, now in a carved frame. Chimney smoke drifts slowly (frozen in test mode).
- **Outside:** two small decorated firs in tubs (solid, so the avatar walks round them), warm light pooled on the path.
- **Floor and ceiling:** individual planks of uneven width and length with staggered joints; a plank ceiling under the beams.
- **Rugs (own designs, drawn in code):** Tibetan lotus medallion (communal table), Tibetan khaden chequer (hearth), flat-woven dhurrie (traveller's table), diamond lattice (booth), Kullu-band runner inside the door; woven texture and fringes.
- **Fireplace:** dressed stone jambs and lintel, carved walnut mantel on corbels, chimney breast, ash bed, andirons, logs and flames (space kept for animated flames later), mantel garland and candles, stacked firewood with end grain, a wicker log basket, blankets and cushions on the armchairs.
- **Strangers to Stories (communal table):** illustrated deck (botanical border, mountain, title), three question cards turned up, a carved wooden name plaque, a small lantern, tea set and mugs, brass lamp overhead.
- **Postcards from Somewhere (traveller's table):** low carved table with floor cushions, a vintage world map (own work, drawn from public-domain Natural Earth data by `tools/cafe/world_map.py`), a globe on a brass stand using the same map, the compass, travel journals with a strap, a postcard-style deck (sage and blue, stamp motif) with two prompt cards, a name plaque and pinned postcards on the wall.
- **Counter and dresser:** panelled fronts, copper kettles, a stone khal-batta with ginger, spice jars, glazed mugs and plates.
- **Light and shading:** calmer warm-white room light plus a flickering fire light (still 2 real lights); reflections from a built-in room environment (no download) for brass, copper, glaze and glass; soft contact shadows under furniture, a soft shadow along the foot of the walls, warm pools under lamps. Orange saturation reduced.
- **Decorations:** pine garlands, red berries, brass bells, wreaths, a short string of faded prayer flags.

## Cost and performance

| Part | Measured |
|---|---|
| Procedural geometry | 2,550 pieces merged into 93 meshes, about 110,000 triangles |
| Models | 38 placed from 18 files, about 192,000 triangles |
| Files added | 1.8 MB of models, 80 KB map; `public/assets` now holds about 18 MB of the 40 MB budget (all sessions' assets) |
| Real lights | 2 (town total 6 of 8) |

**Frame rate (Dell, Iris Xe, 1600 × 900):** not reliably measured. Other sessions were rendering on the same graphics card at the same time (two Blender processes, another café's screenshot runs, a multiplayer browser test), and repeated runs of the same view swung between 9 and 54 fps; even the town overview, which I did not change, swung between 5 and 24 fps. Two results held up in direct comparisons:

1. **The playground's surface shader is too heavy for close-up interiors.** With it, the interior ran at 14 fps; with plain standard materials, 56 fps in the same run. The café therefore uses standard materials with the approved textures and tints. **This also matters for V04** (putting that shader on every house): it should be measured close up before adoption.
2. With the machine quieter, the full café interior reached **52–54 fps**.

A clean benchmark on a quiet machine (and later on a phone) is still needed.

## Known limits and open items

- Texture memory is high: the café uses six 1K JPEG texture sets (colour, normal, ORM). Switching to the existing KTX2 files needs the self-hosted transcoder (V04.1).
- The software renderer used for automated screenshots is now slow (about a minute per view); the old baseline screenshots that show the café will need re-approval.
- Shadows are faked (contact shadows and a wall-foot gradient); real soft shadows would need shadow-casting lights and their cost measured.
- The reference images promised for `reference_images/game_cafe/` have not arrived; the two photos in chat guided the exterior.
- **Bug found and fixed during review:** the soft roof snow was built along a single line (one coordinate missing), so the slopes looked bare and the porch roof showed a grey sheet under the sign. A unit test now checks the snow spans the roof and faces up.
- Not built, as asked: character and chai-pouring animations, sounds, any multiplayer or seating behaviour.

---

## Second review: targeted refinements (2 December 2026)

Architecture, furniture, rugs, porch decorations, windows, signboard and the Traveller's Table were kept. Screenshots: [screenshots/review-2/](screenshots/review-2/) (`*-crowd.png` show the test crowd).

| # | Request | Done |
|---|---|---|
| 1 | Real-world dimensions; 22 seated adults and walkers | New checks: door 2.38 m and beams 2.65 m clear a tall adult (1.9 m); anything hanging below 2.0 m is over a table or the counter; table heights suit their seats (dining 0.81 m, low traveller's table 0.29 m above the cushions, fireside tea table 0.5 m). A test-only crowd (`?test=1&crowd=1`) seats 22 adults (sitting height 0.88 m, shoulders 0.42 m) and stands six more in the aisles. |
| 2 | Circulation and spacing | With the new fireside circle, 9 of 22 seats could not be reached once people were seated. A layout search fixed it with small moves (communal table north 0.45 m, booth west 0.45 m, traveller's table turned so its cushions sit north and south, counter and shelves nudged, log basket against the wall). Now: every seat reachable with all 22 seated (0.9 m walker), and a 1.1 m aisle (two people passing) from the door to every area. Checked by `tools/cafe/mountain_table_plan.py` and by `tests/unit/mountainTable.test.ts` with the app's own collision. |
| 3 | Less reflective wood and stone | Floor, ceiling, walls and stone use a fixed high roughness and softer normals (no glinting highlights); furniture wood keeps a slight waxed sheen. |
| 4 | Cream fabrics, wool, embroidery | Cream wool with Kashmiri-style chain-stitch flowers and paisleys (own design) on cushions in every armchair, the booth and the floor cushions; a cream embroidered runner on the communal table; a sheepskin by the fire; folded blankets on the hearth; candle jars and pine on the north window sills. |
| 5–6 | Fireplace chairs face to face; tea table | The four armchairs now form a conversation circle round a small round tea table with a tea set: two face each other across it, two angle in from the room side, the fire to one side. |
| 7 | Traveller's Table: large map, distinctive deck | Floor seating kept. A large framed vintage world map (1.44 × 0.72 m) above the booth, with a brass picture light; the postcard deck now sits in a small wooden box with an open lid, with four illustrated postcard fronts (hills, coast, dunes, city) fanned beside it. Pinned postcards moved to the wall beside the window. |
| 8 | Physical wooden plaques | Carved walnut plaques standing on a base at each signature table, facing the door: "Strangers to Stories" and "Postcards from Somewhere". |
| 9 | "Chai, Games & Good Company" | A handwritten chalk A-frame board by the path, south of the doorstep (outside the lane to the square), with a chalk cup and die; solid, so visitors walk round it. |
| 10 | Snow must not hide the sign | The porch roof meets the gable lower (3.14 m instead of 3.32 m) and its snow thins to almost nothing at the wall, so the sign's lower edge is clear. |
| 11 | Floating labels in walkthrough | Hidden while walking (still shown on the tour overview). Settings has "Show place names floating in the town while walking" (off by default). Under "You are at", a new line names the two nearest places with direction and distance, e.g. "Nearby: The Mountain Table (ahead, 10 m)"; screen readers announce it politely. Unit-tested. |
| 12 | Natural pines | Poly Haven's fir and pine models were checked and not used: each file holds three sparse, wild saplings with no snow, at 0.4–17 million polygons and 22–958 MB. Instead the porch firs are rebuilt from drooping needle-sprig cards (own texture with snow on the upper needles), keeping the tubs and lights: a few hundred triangles each. |

**Performance impact of this round:** procedural geometry 112,886 triangles (about +3,000: firs, board, cushions, map), models 205,302 (+13,000: fireside tea table and tea set, milk can), seven more small textures drawn in code. Frame rate on the Dell could not be measured cleanly: other sessions were loading the machine, and the town overview, which barely changed, swung between 19 and 35 fps between runs (interior 13.5 / 20.7, entrance 20.6 / 30.5). A quiet-machine benchmark is still needed.

**Tests:** 157/157 unit, plan checks 9/9, browser tests 4/4 (walk in, walls, settings, smoke), asset audit 0 problems.

Not done, as asked: character animations, sounds, chai preparation, the surrounding mountains and landscape.

## Third review: camera, immersion and real size (3 December 2026)

**The bug (reproduced first).** In the old walkthrough ([walkthrough-before/](walkthrough-before/)) the screen went dark brown at 66–67 s while walking past the café's side wall: 93–97% of the frame was dark. Two causes: (1) outdoors the follow camera sat 7 m behind and only the International café kept it out of walls, so it slid into The Mountain Table's walls and roof; (2) indoors the camera rose to 5.2 m with the roof hidden, and the roof came back while the camera was still up there on leaving.

**The fix: one town-wide camera** (`src/player/cameraRig.ts`, with the town's spaces in `src/world/cameraSpaces.ts`), replacing the café-specific camera code in `Player.tsx`:

| View | What it is | Roof and ceiling |
|---|---|---|
| **Close** (default) | Just behind the shoulder at about head height: 3.2 m back outdoors, 1.9 m back and 1.85 m up indoors | Always shown: the beams, lanterns and plank ceiling are seen as they are |
| **First person** | Through the visitor's eyes at 1.63 m (0.93 × the 1.75 m avatar); R/F look up and down; the avatar is hidden | Always shown |
| **Overhead** | The high navigation view (optional) | Hidden only in this view and only indoors |

V (or the new "View" button) cycles the views; the choice is saved in Settings. How it stays out of geometry: indoors the camera stays inside the room's walls and under its lowest beam; outdoors it keeps clear of every building's walls and roof (all collision boxes, plus the café's roof, eaves and porch roof); a "spring arm" pulls it in along the line from the head when something is in the way; it swings to the side when a wall is right behind; and it jumps rather than glides when the visitor changes room or view, or when gliding would cross a wall. Doorways are open space. Any building added later is covered through its collision boxes, and a room needs one line in `cameraSpaces.ts`. Cost: under 0.1 ms per frame (measured).

Found and fixed during the walkthrough: switching to the overhead view showed one frame from inside the roof, because the roof was hidden one frame late. The player and camera now update before the buildings in each frame.

**Real size.** The avatar is 1.75 m (`src/player/avatarSize.ts`, shared with the other places); the test crowd is scaled to it. Door 2.38 m, beams 2.65 m, and nothing hangs below 2.0 m except over tables or the counter (unit-tested). With `?test=1&crowd=1` the 22 seated adults and 6 standing people are now **solid**, so walking round occupied tables, the fireside circle and the chai counter can be tried in the app itself. The unit and plan checks still pass with every seat taken: all 22 seats can be reached, and there is a 1.1 m aisle to every area. **The interior was not enlarged:** nothing failed. If more room is ever wanted, the north side has about 5 m spare before the stage.

**New walkthrough:** [walkthrough-after/](walkthrough-after/) (`walkthrough.webm` and stills 01–08). Route: outside → in through the door → down the room → the fireside → first person → look up at the ceiling → overhead → close → out of the door → along the front → past the north side wall (where the bug was) → round the back corner. The script steers by position, so the same route is walked however fast the machine draws.

| | Before | After |
|---|---|---|
| Frames at the bug's darkness (over 85% dark) | 2 | **0** of 67 |
| Frames over 60% dark | 2 | 7, each saved (`flagged-*.jpg`) and checked by eye: dim doorway views of the dark wood room at night, not inside anything |
| Page errors | 0 | 0 |

The six looking-up frames in first person are excluded from the count on purpose (looking at the dark plank ceiling).

Not done, as asked: character animations and sounds.

## Completion check (3 December 2026)

Architecture, furniture, decorations and the close camera were kept. Shots: [screenshots/review-3/](screenshots/review-3/) (`light-before/`, `light-after/`, `final/`); walkthrough: [walkthrough-after/](walkthrough-after/) (rerecorded on the final build).

| # | Check | Result |
|---|---|---|
| 1 | Camera blocked by lamps, furniture, walls | The camera now avoids the five hanging lamps, the two hanging name boards, the dresser, the game shelves and the chimney breast (`ROOM_SOLIDS` in `cameraSpaces.ts`; a unit test checks every lamp actually built). Inside, it no longer backs into the doorway, where the door jamb filled a third of the screen. Tables and chairs sit below the camera line. |
| 2 | Avatar's share of the screen | Close view indoors: 2.5 m back, 1.95 m up, 0.35 m over the right shoulder. The avatar covers 8.6% of the screen (median over 992 standing spots and 8 headings), down from 11.5%, and sits left of centre. When a wall squeezes the camera within 1.2 m, the avatar is hidden (3% of views). Unit-tested. |
| 3 | First person | Yes: V or the View button; R/F look up and down. |
| 4–5 | Size and full seating | Avatar 1.75 m, door 2.38 m, beams 2.65 m. With all 22 seated (and 6 standing), every seat can be reached and there is a 1.1 m aisle to every area (plan checks 9/9). The test crowd is solid in the app (`?test=1&crowd=1`). |
| 6 | Softer, less orange light | The brown glow on every indoor surface is now nearly neutral; the fire light is weaker and paler and the room light more even. Measured on the same views: saturation −9 to −13%, red-over-blue cast −8 to −15%, brightness the same. |
| 7 | Signs for both games | Each signature table has a carved two-sided name board hung from the ceiling beside it (lower edge 2.15 m), seen from the door and across the room. The tabletop plaques are now two-sided; the communal table's is larger (0.48 m). |
| 8 | Approach, sit, join, leave | Approach: yes, every seat. Sit, join and leave: **not implemented** (W05b.9, needs P05 sitting; joining needs multiplayer). |
| 9 | Card games and multiplayer | Card games: **not started** (W05b.10; the two decks exist only as props). Multiplayer: S01 (guests see each other walk, behind `?mp=1`) is built on another session's branch (`s01-multiplayer`), not merged into this copy; no game or seat sync yet. |
| 10 | Cost | See below. |

**Cost (measured 3 December 2026).** Models: 18 CC0 files, 1.89 MB (512 px textures inside). Café triangles: procedural 113,710 plus placed models about 205,000. Café draw calls: about 170 (95 merged meshes, 26 picture planes, 22 instanced model meshes, 5 rugs, 8 glows, decals, globe and sign). Whole-scene counts per frame, Chrome with GPU, 1600×900:

| View | Draw calls | Triangles | fps (machine at 97–100% CPU from other sessions) |
|---|---|---|---|
| Fireplace (fixed) | 142 | 261,242 | 34–45 |
| Walking inside | 391 | 693,130 | 16–23 |
| Outside the porch | 519 | 733,852 | 19–20 |
| Interior (wide) | 706 | 799,173 | 14 (one run stalled) |
| Town overview | 1,564 | 862,555 | 13–14 |

Frame rates are not reliable on a loaded machine; draw calls and triangles are. Finding: inside, the rest of the town is still drawn behind the walls (about 400,000 of the 700,000 triangles). Hiding the outside while indoors is a town-wide job, the cheapest large gain, and not done here.

**Implemented:** building, interior, furniture, decorations, signs, collision, 22 reachable seats, the town camera (three views), the softer light. **Placeholders:** the visitor avatar (simple figure) and the test crowd figures; the two decks are props; the chai counter has no service. **Pending:** sitting (W05b.9), card games (W05b.10), voice (W05b.11), chess (W05b.12), multiplayer merge (S01), animations, chai preparation and sounds (shared town-wide work), a quiet-machine frame-rate run, hiding the town while indoors.
