# Master layout: C-final

Status: **APPROVED 1 December 2026.** This is the layout we will follow: your concept drawing, the four fixes from the design review, and the place names and activities from your place plan. Nothing in the app has changed yet.

- **Plan:** [review/C-final-plan.png](review/C-final-plan.png) · **Side views (elevations):** [review/C-final-elevation.png](review/C-final-elevation.png) · **Visitor map:** [review/C-final-visitor-map.png](review/C-final-visitor-map.png). North is up; you arrive at the bottom.
- **Source and measurements:** `python tools/layout/review.py`. It reproduces every number below and compares C-final with today's town and alternatives A, B and C.
- **Background:** [DESIGN_REVIEW.md](DESIGN_REVIEW.md) explains the research and the alternatives. The first proposal (41 places) is kept as [ALTERNATIVE_A.md](ALTERNATIVE_A.md).
- **Growing later:** each place will be developed one at a time. Four reserved plots are marked on the plan for places you add later, and new lanes can branch from the square or the street.

## Places, names and activities

Numbers match the plan.

| # | Place | What happens there | When |
|---|---|---|---|
| 1 | Arrival portal | Skippable entry from the invitation | Always |
| 2 | Welcome garden | The host greets newcomers, hands out the map and lets them pick a shawl colour; an angithi (brazier) and benches to gather round | Always; host at events |
| 3 | **Chitthi Ghar** (letter-writer's desk) | A live letter-writer with a lantern, an inkpot and a red post box; visitors order a poem-letter for someone they love, delivered as a digital scroll | Live stall at events |
| 4 | **Fortune cabin** | Tarot and astrology, labelled "for fun"; a visible queue outside with a "Now serving" board, and a private one-to-one voice bubble inside | Live stall at events |
| 5 | Artisan street | 6 craft shops, lit, with goods in the windows and an "Opening soon" story sign; a 2–3 item preview and a Notify me button | Always (shops open later) |
| 6 | Christmas square | Meeting point; the tree, nightly tree lighting and the clock chime | Always |
| 7 | Main stage | Scheduled performances and host announcements | Events |
| 8 | **The Mountain Table Khel Khilona** | Chai, cards, chess and ludo; carrom later; a porch with two benches facing the square | Always |
| 9 | Art studio | Art & poetry: a shared canvas people draw on together | Always |
| 10 | Bookshop & reading room | Quiet browsing and reading | Always |
| 11 | Kashmiri hall | Open mic: sign-up list, the host calls people up, only the performer's mic is on | Events (not at the same time as the stage) |
| 12 | Harsingar garden | Quiet storytelling in small circles | Always |
| 13 | Forest bonfire | Group singing and conversation in voice circles | Always; singing at events |
| 14 | International café | The main café, with a balcony over the stream | Always |
| 15 | Secret spring + small fire | Hidden; quiet one-to-one talks; fireflies at dusk | Hidden until found |
| 16 | Stargazing terrace | Stars with Indian nakshatra names | Always (night) |
| 17 | Hidden scenic trail | A walk with five small discoveries | Hidden until found |
| 18 | Side lane + artisans' courtyard | A narrow lane past workshop plots, back to the square | Always |
| 19 | Scenic lane | A narrow lane along the valley edge with a viewpoint | Always |

### Town Life spots (reserved; built at the end)

| # | Cart | Spot |
|---|---|---|
| 20 | Chai stall | Welcome garden, by the angithi |
| 21 | Chestnut seller | Naula pocket on the artisan street |
| 22 | Balloon cart | Where the street meets the square |

The full Town Life list is in `PRODUCT_SPEC.md` §3; new items wait in the backlog at the end of `DEVELOPMENT_MAP.md`.

## The four fixes

| Fix | What changed | Measured |
|---|---|---|
| 1. Smaller square, edged by buildings | The round 27 m square became an irregular 18.5 × 19.5 m one. The stage forms its east edge, The Mountain Table the south-east corner, the art studio the west edge, and two buildings the north edge. | 317 m²: feels alive with about **11 people** (C: 14; today: 29) |
| 2. A social arrival | The welcome host, an angithi with benches, Chitthi Ghar just ahead and the Fortune cabin queue further up the street | Chitthi Ghar **8 m** from the welcome garden; Fortune cabin 20 m |
| 3. The artisan street is the main route | The side lane and the scenic lane are narrower, dimmer and longer, and are left off the visitor map | Street 45 m to the square; scenic lane **+40 m**; side lane +19 m |
| 4. A lined street | 6 craft shops and the 2 live stalls stand shoulder to shoulder, about 8 m between fronts | 8 buildings along 25 m of street |

Also from the review:
- **Secrets stay secret.** The spring, small fire and hidden trail are off the visitor map until found.
- **The bonfire is visible.** It sits 5 m above the gate, so its glow shows above the roofs from the square.

## Decisions made with this layout (approved)

1. **Chitthi Ghar is on the artisan street,** as your plan says ("put it on the main path so everyone passes it"). The literary café's old plot on the west side becomes the **Bookshop & reading room**. That plot is 35 m from the stage, so the bookshop can be truly quiet (in A it was only 20 m away).
2. **The Fortune cabin is at the naula pocket,** halfway up the street, where the side lane begins. Its queue is visible from the street.
3. **The Mountain Table is on the square's south-east corner,** not the east side, because the stage takes the east edge. The scenic lane arrives between the two buildings and bends round the café's porch.
4. **Existing positions are kept** for the tree, stage, International café, spring, small fire, stars and bonfire. The International café is 12 × 9 m on the same centre, with its balcony on stilts over the stream on the east side and a footbridge on the path to the spring (approved 2 Dec 2026).
5. **The visitor map shows 13 places,** more than the review's suggested 7–9, because the two live stalls need to be easy to find. Arrival and the welcome garden could be merged into one spot.

## Elevations, trees and water (added 2 December 2026)

The plan now shows contours every 1 m, a spot height at each place, every existing tree in the app, the planned trees, and the stream.

**Heights** are in metres above the gate, the datum the café designs already use:

| Place | Height | | Place | Height |
|---|---|---|---|---|
| Gate | 0 | | International café floor | +2.5 |
| Welcome garden | +0.3 | | Secret spring (in a hollow) | +1.5 |
| Naula pocket | +1.0 | | Bookshop | +2.6 |
| Christmas square, stage, Mountain Table | +1.8 | | Harsingar garden | +3.0 |
| Side lane courtyard | +1.3 | | Kashmiri hall (forecourt entrance +3.5) | +3.8 |
| Scenic viewpoint | +1.0 | | Forest bonfire | +5.0 |
| | | | Stargazing terrace | +8.0 |
| | | | Hidden trail, highest point | +9.0 |

- **Step-free:** every main route stays within 8.3% on average. The steepest are the lane up to the Kashmiri hall (7.4%) and the path up to the bonfire (7.3%). The app's terrain must grade each path evenly between places, as TECHNICAL_SPEC §5.1 already plans; the contours on the plan are only a drawing aid.
- **Final.** These heights are now the final values in TECHNICAL_SPEC §5.1 (it previously had older, square-based numbers). The side views show every route's grade.

**Trees:**
- **Existing:** the app has 170 trees, all outside the town's core. **6 are in the way of C-final:** 4 on the hidden scenic trail (the trail needs a narrow corridor), 1 on the Kashmiri venue's plot and 1 by a path. They are red on the plan; the tree list in `src/world/config/trees.ts` needs those clearings when the layout is built.
- **Planned:** chinars at the Harsingar garden (2), the side lane courtyard, the welcome garden and beside the Kashmiri hall, as TECHNICAL_SPEC §5.5 asks ("near sheltered courtyards"); and the café design's 8-tree screen that hides the spring.

**Water:** the stream beside the café, its wide calm reach and the footbridge come from the café design (round 3c).

## Alignment with the place designs in progress

| Place | Design | Change to this layout |
|---|---|---|
| International café | `docs/cafe/` round 3c: 12 × 9 m, stream balcony, footbridge, spring screen | Footprint, balcony, stream and screen drawn; centre unchanged |
| The Mountain Table Khel Khilona | `docs/cafe/MOUNTAIN_TABLE_PLAN.md`: 9 × 7 m, door and porch facing the square, no terrace | Footprint, doorstep and the scenic lane's bend applied |
| Chitthi Ghar | `docs/chitti_ghar/FLOOR_PLAN.md` (proposed): 8.8 × 6.4 m, street front unchanged | Footprint applied; **the scenic lane now starts further east** so it clears the building |
| Kashmiri hall + kahwa forecourt | `tools/blender/kashmiri_courtyard.py`: one venue, 15 × 23 m | **Placed as in your drawing (approved 2 Dec 2026):** west side, between the bookshop and the bonfire. Entered from the south (arch at (−31, −21.5)), the hall's performer end towards the forest; a short lane branches to it |

## Rule checks

| Check | Result | |
|---|---|---|
| Square 18–20 m across, edged by buildings | 18.5 × 19.5 m, 317 m² | ✅ |
| Square to bonfire 40–60 m, visible | 58 m, bonfire at +5 m | ✅ |
| The artisan street is the shortest way in | Street 45 m; scenic lane 85 m; side lane 19 m longer | ✅ |
| A live stall in view from the welcome garden | Chitthi Ghar 8 m | ✅ |
| Kashmiri hall at least 30 m from the main stage | 48 m | ✅ |
| Spring behind the café, within 25 m | 17 m, on the far side from the square | ✅ |
| Tree in the square; no bonfire there | Nearest fire is the welcome angithi, 47 m away | ✅ |
| Quiet places at least 30 m from the stage | Garden 30 m, bookshop 35 m, spring 39 m, stars 55 m | ✅ |
| Step-free main routes (≤ 8.3%) | Steepest average grade 7.4% (lane up to the Kashmiri hall) | ✅ planned; re-measure in W01 |

Elevations relative to the gate: square +1.8 m, café +2.5 m, spring +1.5 m (in a hollow), hall +4 m, bonfire +5 m, stars +8 m, trail up to +9 m. The stone steps between the spring and the stars are not step-free; the lower trail is.

## Walking loops

| Loop | Length | At 2.2 m/s (proposed walk) |
|---|---|---|
| West market loop: square, street, naula pocket, side lane, back to the square | 70 m | 32 s |
| Café loop: square, International café, valley edge, The Mountain Table | 90 m | 41 s |
| Scenic loop: square, street, welcome garden, scenic lane, The Mountain Table | 130 m | 59 s |
| Garden loop: square, Harsingar garden, bonfire, hall, bookshop, art studio | 121 m | 55 s |
| Forest loop: bonfire, hidden trail, stars, lower trail | 144 m | 65 s |
| Village loop: art studio, hall, bonfire, lower trail, stars, spring, café | 186 m | 84 s |

## Compared with the alternatives

Free time (no stage event). "Near" = other visitors within 25 m, where faces become readable. "In square" is how many visitors are in the square, against how many it needs to feel alive.

| Measure | Today | A | B | C | **C-final** |
|---|---|---|---|---|---|
| Junctions / unintended dead ends | 2 / 9 | 10 / 0 | 12 / 2 | 7 / 0 | **8 / 0** |
| Square area (people it needs) | 804 m² (29) | 804 m² (29) | 396 m² (14) | 396 m² (14) | **317 m² (11)** |
| Paved paths | 264 m | 539 m | 465 m | 383 m | 497 m |
| Arrival to square | 50 m | 50 m | 44 m | 52 m | 53 m |
| Square to bonfire / café / hall | 80 / 44 / 63 m | 78 / 41 / 63 m | 39 / 36 / 61 m | 55 / 31 / 51 m | **58 / 34 / 42 m** |
| 15 visitors: near / in square / seen on arrival | 3.3 / 3.5 / 7.5 | 3.3 / 3.1 / 7.2 | 5.0 / 2.8 / 9.8 | 3.7 / 2.6 / 7.0 | **4.2 / 2.9 / 8.9** |
| 30 visitors: near / in square / seen on arrival | 6.8 / 7.0 / 15.1 | 6.9 / 6.2 / 14.4 | 10.4 / 5.7 / 19.6 | 7.7 / 5.1 / 13.9 | **8.7 / 5.8 / 17.8** |
| 50 visitors: near / in square / seen on arrival | 11.4 / 11.7 / 25.2 | 11.6 / 10.4 / 24.0 | 17.6 / 9.6 / 32.6 | 12.9 / 8.4 / 23.1 | **14.7 / 9.7 / 29.5** |

What this says:
- **C-final beats C** on every social measure: about 15% more people within 25 m, and about 28% more people seen on arrival.
- **The square fills up.** With 30 visitors in free time, the square holds 53% of what it needs, against 36% in C and 24% today. With 50 visitors it is nearly full (about 10 of 11).
- **B is still the densest,** but it has the most junctions and the weakest quiet places; the review explains why C's family was chosen.
- **Caveats:** part of the gain comes from the two live stalls drawing people onto the street. The simulation also ignores walls and camera view, so the greybox walkthrough has the final say.

## Spec changes this implies

These names and activities come from your place plan. They are now in `PRODUCT_SPEC.md` §3 (approved 1 December 2026):
- **Cafés: four become two, plus Chitthi Ghar.**
  - The Game café absorbs Chai & cards and becomes **The Mountain Table** (full name agreed 2 Dec 2026).
  - The literary café's role passes to **Chitthi Ghar**, which also fits the spec's "poetry and letter shop".
  - The International café stays as the main café.
- **New:** the **Fortune cabin**.
- **Craft shops start as lit "Opening soon" fronts,** each with a story sign, a short preview and Notify me. There's no seller dashboard, payments or stock for the first event, and never fake numbers.
- **Games:** chess, ludo and cards first; carrom (it needs physics) later.
- **Stages:** the Kashmiri hall hosts the open mic; the outdoor stage hosts planned acts. They are scheduled one after the other, not at the same time.
- **Smaller changes:**
  - The art studio gets a shared canvas.
  - The stargazing terrace gets nakshatra names.
  - The welcome host offers shawl colours.

**Effect on the café design proposal** ([../cafe/CAFE_DESIGN.md](../cafe/CAFE_DESIGN.md)): it still fits, since the position, size and rear path to the spring are unchanged. One of its checks used the Chai & cards house from layout A to hide the spring from the street. That house isn't in C-final, so the proposed deodar and bamboo screen has to do that job.

## Not decided by this map

- **Shapes:** building outlines are placeholders until each building is designed. The hall's shape will come from your reference images.
- **Heights:** slopes and step-free gradients need the terrain milestone (W01).
- **Feel:** how distances feel at 2.2 m/s and on a phone needs the greybox walkthrough.

## After approval

1. Update the product spec and development map, and commit the layout documents and tools.
2. Write the layout into `src/world/config/` as data, behind a switch that keeps today's town available, and do a greybox walkthrough. That's an implementation milestone, so it needs your go-ahead first.
3. Develop the places one at a time through the Layer 3 milestones (W01–W12).
