# Master layout E v2: C-final made organic

Status: **APPROVED 3 December 2026** — this is the master layout (C-final made organic, same spots). It supersedes C-final (`MASTER_LAYOUT.md`) and Layout D (`ORGANIC_PLAN.md`) for geometry. Caveat agreed with the user: final building positions are set by the user in the player with the placement tool (V04) **before** terrain heights (W01) and trees (W11) are built.

Your rule: *"Keep the spots as in C-final; just make C-final more organic."* So E v2 starts from C-final, not from layout D. Every C-final place stays on its C-final spot. Only the roads, the square's edge and the buildings' orientations become organic, and the new house types are added where they don't clash.

> **Placement note (your caveat when approving the concept):** these positions are a starting point. You will adjust the final positions in the player with a placement tool, **before terrain heights and trees are built**.

- **Plan:** [review/E2-final-plan.png](review/E2-final-plan.png) · [SVG](review/E2-final-plan.svg)
- **C-final and E v2 side by side** (same scale): [review/E2-compare.png](review/E2-compare.png)
- **Data for V04:** [final_layout.json](final_layout.json) lists every building with its C-final spot and nudge, plus the paths, areas, arrival, queue, carts, reserved plots and checks.
- **Source and checks:** `python tools/layout/final_plan.py`. It reads C-final's data from `review.py` and exits non-zero if any check fails.
  - Plan PNG: `node tools/layout/svg_to_png.mjs <abs svg> <abs png> 1350 1290`
  - Comparison: a screenshot of `review/E2-compare.html` at 1480 × 1030.

## What is organic now

| | C-final | E v2 |
|---|---|---|
| Roads | Straight segments between route points, up to 31 m long, with a corner at every point | Smooth curves through the same route points. The longest nearly straight stretch is 10 m, and the tightest bend has a 3.2 m radius. |
| Artisan street | Straight, gate to square | A gentle S (about ±1 m) inside the corridor between the shop fronts; the shops lean in and out with it |
| Square | 10-sided outline, 18.5 × 19.5 m, 317 m² | The same outline with softened corners: 18.6 × 20.1 m, 336 m² |
| Buildings | All axis-aligned | Each turned to face its street, path or view (rotation in the table) |
| Gardens, naula pocket, courtyard | Rectangles | Soft ovals on the same centres |

Path widths are C-final's: main 3.2 m, lanes 1.8 m, trails 1.6 m. The artisan street is 4 m.

## Kept on the C-final spot

- Chitthi Ghar on the artisan street, at C-final's footprint centre (8.65, 37.2).
- The Fortune cabin at the naula pocket (−10.5, 24.5), with its queue in the pocket.
- The 6 craft shops.
- The art studio.
- The bookshop. It is C-final's choice, so the literary café is not in E v2.
- The main stage, the tree (−5, −5), and The Mountain Table at (14, 10), as built.
- The Kashmiri hall with its kahwa forecourt, entered from the south through the arch, as in main's latest C-final.
- The International café 12 × 9 m, with the stream, footbridge and spring screen.
- The Harsingar garden, the forest bonfire, the spring, small fire and stargazing terrace.
- The trail route, the 4 reserved plots and the 3 Town Life cart spots.
- C-final's heights, unchanged.

## Nudges (all ≤ 2 m)

| What | C-final | E v2 | Moved | Why |
|---|---|---|---|---|
| Welcome host's cottage | (−9, 45) | (−10.8, 45.4) | 1.8 m | The stone cottage (7 × 4.6 m) is larger than C-final's 4 × 4 m house and must clear the welcome garden. |
| Gallery house 1 (north edge, east) | (2, −13.5) | (2, −14.5) | 1.0 m | An 8 × 5 m house plus gallery replaces a 6 × 4 m building between the garden path and the café path. |
| Gallery house 2 (north edge, west) | (−10, −14) | (−11.2, −15.2) | 1.8 m | It needs room between the poets' walk and the garden path. It is the only fit within 2 m (found by a search of positions and angles). |
| Trail cottage (C-final trail hut) | (11, −73) | (10.4, −71.1) | 2.0 m | C-final's hut sat on the hidden trail's route point. |
| Hidden-trail route point v4 | (11, −73) | (11, −75) | 2.0 m | Lets the trail pass behind the cottage. |
| Hidden-trail route point v1 | (−34, −66) | (−33.4, −65.8) | 0.6 m | Softens the trail's sharpest bend. |

The balloon, chai and chestnut cart spots are exactly as in C-final.

## New house types (from layout E)

- **Host's house:** a stone cottage on C-final's host's-house spot, facing the welcome garden.
- **Gallery houses 1 and 2:** on C-final's two north-edge buildings, with the gallery on the front only (a V03b `gallery_sides` variation) so they fit between the paths.
  - Gallery house 1 faces the square (SSE).
  - Gallery house 2 faces the poets' walk and the art studio (SSW).
- **Trail cottage:** on C-final's trail-hut spot, its door facing down to the lower trail by a short path.
- **Kullu farmhouse,** kitchen-garden variant, on the scenic lane 13 m north of the viewpoint, front to the lane.
  - The terraces (north, +1.83 m) lie uphill and step down to the house.
  - The byre end and the animal space (south, +1.14 m) lie downhill.
  - 3 granaries stand beside it.
- **Granaries:** 2 on the west edge of the bonfire clearing, facing the fire.
- **Koti-banal tower** on the hidden trail's high ground (+9 m), reached only by a hidden 3 m spur.

**Arrival (just marked):** a gate (torana) across the street at the portal, and a reserved spot 4 m inside it, beside the street, for a welcome host greeting arrivals with a garland. The details are still being decided.

## Buildings

- **Coordinates** are in metres: x east, z south.
- **Rotation** is three.js `rotation.y` in degrees. 0 means the front faces south (towards the gate).
- **Elevation** is the pad level above the gate:
  - Stalls, shops and venues are level with the ground at the door, so the sill is step-free.
  - Houses, granaries and the tower take the ground under their centre: they are cut into the hill uphill and stand on a taller plinth downhill.
- **Cut / plinth** is the uphill dig and the extra downhill plinth, in metres.
- **Look** is TBD for all buildings: you'll choose looks by walking the town after V04.

| id | type | x | z | rot ° | faces | elev. | footprint (w × d) | slope, downhill | cut / plinth | nudge | look |
|---|---|---|---|---|---|---|---|---|---|---|---|
| chitthi_ghar | revenue stall | 8.7 | 37.2 | −71.6 | W (street, towards the garden) | +0.30 | 6.4 × 8.8 | 7.6%, SW | 0.65 / 0 | 0 | TBD |
| fortune_cabin | revenue stall | −10.5 | 24.5 | 87.9 | E (naula) | +1.02 | 6.0 × 5.0 | 6.5%, E | 0.29 / 0 | 0 | TBD |
| craft_shop_1 | craft shop | −6.0 | 36.5 | 100.5 | E | +0.49 | 5.0 × 4.0 | 10.6%, SE | 0.31 / 0.19 | 0 | TBD |
| craft_shop_2 | craft shop | −6.5 | 31.0 | 99.1 | E | +0.97 | 4.5 × 4.0 | 4.5%, S | 0.07 / 0.22 | 0 | TBD |
| craft_shop_3 | craft shop | −6.0 | 16.5 | 98.6 | E | +1.38 | 5.0 × 4.0 | 6.6%, S | 0.13 / 0.20 | 0 | TBD |
| craft_shop_4 | craft shop | 6.5 | 30.5 | −67.9 | W | +0.74 | 5.0 × 4.0 | 7.7%, SW | 0.34 / 0.09 | 0 | TBD |
| craft_shop_5 | craft shop | 7.5 | 24.0 | −112.7 | NW | +1.17 | 5.0 × 4.0 | 6.0%, SW | 0.22 / 0.13 | 0 | TBD |
| craft_shop_6 | craft shop | 6.5 | 16.5 | −78.1 | W | +1.40 | 5.0 × 4.0 | 7.7%, SW | 0.35 / 0.03 | 0 | TBD |
| welcome_host_cottage | stone cottage | −10.8 | 45.4 | 87.0 | E (garden) | +0.43 | 7.0 × 4.6 | 5.9%, E | 0.23 / 0.15 | 1.8 | TBD |
| main_stage | stage | 13.0 | −3.0 | −84.6 | W (square) | +1.80 | 8.0 × 5.0 | flat | 0.03 / 0 | 0 | TBD |
| mountain_table | café (as built) | 14.0 | 10.0 | −90 | W | +1.80 | 7.0 × 9.0 | flat | 0 / 0 | 0 | as built |
| art_studio | art studio | −13.0 | −2.0 | 92.6 | E (square) | +2.00 | 7.0 × 6.0 | flat | 0.01 / 0.13 | 0 | TBD |
| gallery_house_1 | gallery house | 2.0 | −14.5 | 15.0 | SSE (square) | +2.28 | 8.0 × 5.0 + 0.85 front gallery | 10.5%, S | 0.25 / 0.39 | 1.0 | TBD |
| gallery_house_2 | gallery house | −11.2 | −15.2 | −30.0 | SSW (poets' walk) | +2.46 | 8.0 × 5.0 + 0.85 front gallery | 10.0%, S | 0.33 / 0.24 | 1.8 | TBD |
| bookshop | bookshop & reading room | −24.0 | −16.0 | 85.4 | E | +2.60 | 6.0 × 6.0 | flat | 0.11 / 0 | 0 | TBD |
| kashmiri_hall | hall + forecourt | −31.0 | −39.8 | 0 | S (forecourt) | +3.80 | 15.0 × 9.4 + forecourt 15 × 13.6 | flat | 1.18 / 0 | 0 | as designed |
| international_cafe | café (as designed) | 25.0 | −22.0 | −90 | W | +2.50 | 12 × 9 | flat | 0 / 0.01 | 0 | as designed |
| trail_cottage | stone cottage | 10.4 | −71.1 | 0 | S (lower trail) | +9.00 | 7.0 × 4.6 | 4.5%, S | 0 / 0.86 | 2.0 | TBD |
| farmhouse | Kullu farmhouse, kitchen garden | 29.8 | 15.2 | −90 | W (scenic lane) | +1.53 | 9.6 × 5.6 + terraces 7.7 m N, animals 3.6 m S | 4.9%, S (byre end) | 0.22 / 0.30 | new | TBD |
| granary_farm_1 | granary | 26.6 | −0.4 | −8.9 | S | +2.04 | 2.6 × 2.2 | 3.0%, S | 0.04 / 0.04 | new | TBD |
| granary_farm_2 | granary | 30.4 | −1.0 | −14.4 | S | +2.04 | 2.6 × 2.2 | 3.2%, SE | 0.05 / 0.06 | new | TBD |
| granary_farm_3 | granary | 30.6 | 26.6 | −90 | W | +1.05 | 2.6 × 2.2 | 2.6%, W | 0.05 / 0.03 | new | TBD |
| granary_bonfire_1 | granary | −32.2 | −50.2 | 105.4 | E (fire) | +4.98 | 2.6 × 2.2 | 4.1%, S | 0.04 / 0.11 | new | TBD |
| granary_bonfire_2 | granary | −33.0 | −54.8 | 80.7 | E (fire) | +5.18 | 2.6 × 2.2 | 11.2%, SE | 0.24 / 0.13 | new | TBD |
| koti_banal_tower | Koti-banal tower | −7.0 | −83.0 | 4.8 | S (square) | +8.99 | 5.0 × 5.0 + 0.9 gallery | 17.8%, SW | 1.04 / 0.38 | new | TBD |

House count: 2 gallery houses, 2 cottages, 1 farmhouse, 5 granaries and 1 tower. The 5 homes replace or add to C-final's 4 house plots, so the "fewer houses" rule holds.

## Checks (all pass)

| Check | Result (C-final for comparison) |
|---|---|
| C-final spots kept | 18 places on their C-final spot. 6 nudges, the largest 2.0 m (see the nudges table above). |
| No overlaps | No building, gallery, stair, garden or yard overlaps another, the hall forecourt, the square, a path, an open area or a reserved plot. |
| Organic roads | The longest nearly straight stretch is 10 m and the tightest bend has a 3.2 m radius (C-final: straight segments up to 31 m, with a corner at every route point). |
| Square | 336 m², 18.6 × 20.1 m (C-final 317 m²). It is edged within 4 m by the stage, The Mountain Table, the art studio and both gallery houses. |
| The street is the main way in | 53 m from the gate to the square centre. The side lane is +25 m and the scenic lane +33 m (C-final +19 / +40). |
| Square to bonfire, 40–60 m | 51 m to the clearing (58 m to the fire). International café door 29 m, hall arch 41 m (C-final 58 / 34 / 42, measured centre to centre). |
| Revenue stalls in view | **Chitthi Ghar's door:** 8.4 m from the garden centre, 7.0 m from the chowk and 14.1 m from the gate. The sightline is clear each time, and the front is turned 32–53° towards the viewer. **Fortune cabin:** seen clearly from the street at the naula (7.5 m), from above (9.6 m) and from below (10.0 m). |
| Fortune cabin queue | A 6.1 m queue in the naula pocket (room for 6), visible from the street. It is 0.8 m clear of the street edge and 2.8 m clear of the side lane. |
| Hall at least 30 m from the stage | 57 m (C-final 48 m) |
| Quiet places at least 30 m from the stage | Harsingar garden 30 m, bookshop 39 m, spring 39 m, stars 55 m (C-final 30 / 35 / 39 / 55) |
| Spring behind the café, within 25 m | 17 m, on the far side from the square |
| Tree in the square, no bonfire there | The nearest fire is the welcome angithi, 52 m away. |
| Step-free main routes (average ≤ 8.3%) | Street 4.2%, café 3.5%, poets' walk 5.2%, hall lane to the bonfire 8.1%, garden path 7.6%, lower trail 7.4%. The steepest 10 m stretch is 10.9%, which W01 must grade evenly. |
| Tree visible from the portal | Yes, along the street, as in C-final. |
| Arrival | The gate spans the street at the portal. The garland spot is 4 m inside it and 0.7 m off the street edge. |
| Tower seen above the trees, path hidden | The roof is seen from 35% of the square (14 of 40 spots on a 3 m grid), through the gap over the garden path between the two gallery houses, including from beside the tree. The result is the same with trees twice today's height. The only way to the tower is the 3 m hidden spur. |
| Farmhouse on the slope | Terraces uphill (+1.83 m), byre end downhill (+1.14 m) |

### Walking loops (at 2.2 m/s)

| Loop | Length | Time |
|---|---|---|
| West market: square, street to the naula pocket, side lane (artisans' courtyard), square | 59 m | 27 s |
| Café: square, International café, scenic lane, The Mountain Table, square | 68 m | 31 s |
| Scenic: square, street, welcome garden, scenic lane (farmhouse, viewpoint), square | 123 m | 56 s |
| Garden: square, bookshop, hall lane, bonfire, Harsingar garden, square | 97 m | 44 s |
| Forest: bonfire, hidden trail (tower spur), stars, lower trail, bonfire | 141 m | 64 s |
| Village: square, garden, bonfire, lower trail, stars, spring (stone steps), café, square | 166 m | 75 s |

## Decisions and notes for you

1. **Chitthi Ghar's position:** I used C-final's data, a footprint centre of (8.65, 37.2) with the door at about (4.3, 37). Your note said (6.5, 36.5), which is close to its street-side half. Its front turns 18° towards the welcome garden.
   - The V03c floor plan is unchanged, but its site notes on main describe D's square-side plot: pad +2.1 m and entrance facing the tree. Here the pad is +0.30 m and the entrance faces the street.
2. **The tower is seen only through the gap over the garden path,** because the gallery houses on the north edge hide it from the square centre and from where the street enters the square. If you want it in view from the street mouth too, gallery house 1 would need a lower roof or a different spot. Both are choices for the placement tool.
3. **Gallery houses have a front gallery only,** so they fit C-final's north-edge plots within 2 m. With galleries on three sides they would need nudges of about 3 m.
4. **Steep sites for W01:**
   - The farm terraces need about 1 m more local fall than the height model gives.
   - The tower and the hall are cut up to 1.2 m into the hill.
   - The steepest 10 m stretches, up to 10.9%, need even grading.
5. **Trees:** 4 existing app trees must be cleared: 2 for the tower, 1 for a bonfire granary and 1 for the hall, which C-final already listed. None of C-final's planned chinars is in the way.
6. **Not redone:** the crowd simulation. Layout E v1 (built from D) is replaced by this version; its images were removed.

## If you approve

1. Commit E v2 (`final_plan.py`, `final_layout.json`, this document and the E2 images), and update `MASTER_LAYOUT.md`, `PRODUCT_SPEC.md` §3 and the development map.
2. Update the Chitthi Ghar site notes (note 1).
3. V04: turn `final_layout.json` into town config, then place everything in the player with the placement tool before terrain heights and trees are built.
