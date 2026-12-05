# International Café: design proposal

> **Out of date in part (1 December 2026):** this early draft used layout A. The current plan, C-final, changes the heights, adds an east terrace and drops the neighbouring house, so the slope and sightline results below no longer apply. It also predates the reference brief and the piano. See [the reference review](../visual-references/international_cafe/REVIEW.md).

Status: **under review.** No app code or existing document has changed. Date: 1 December 2026.
It builds on layout A in [../layout/MASTER_LAYOUT.md](../layout/MASTER_LAYOUT.md), which is also still under review.

- Drawing (ground floor, site, front view): [cafe-design.png](cafe-design.png), [SVG](cafe-design.svg)
- Data and checks: `python tools/cafe/cafe_design.py` (the PNG is a separate screenshot of the SVG)

## Idea: a house where strangers share a table

"International" comes from the people in the room. The building stays Kath-Kuni with Kashmiri details, with no flags, world clocks or generic coffee-shop styling. Chai is the shared ritual.

| Feature | What it does | When |
|---|---|---|
| Communal table for 10, under one low lamp, on a rug | The centre of the room; sitting there signals "open to conversation" | Furniture in W05; open-chair indicator later |
| Chai counter with kettles and a khal-batta (mortar) | The ginger-crushing sound announces fresh chai | Anchor in W05; sound in the audio milestones |
| **Cup wall** (new idea) | Each visitor leaves a cup with their name and home town, so the room fills over time | Static cups first; saving visitors' cups needs a later phase and moderation |
| **Welcome lintel** (new idea) | "Welcome" hand-painted in many languages inside the door; native speakers should check each one | W05 |
| Host spot just inside the door | Visible on entry without blocking it | Anchor in W05 |
| Window benches and two small tables | Places to watch, or talk in pairs | W05 |
| Two low seats by the bukhari (wood stove) | A quieter corner on the way to the spring | W05 |

## Building

- **Size:** 11 × 8 m instead of today's 10 × 7 m, same centre. The inside grows from about 57 to 73 m². It seats 20 indoors and 8 on the terrace.
- **Capacity:** 28 seats will not hold a whole 30–50 person pilot. The smaller cafés and the bonfire need to take the rest.
- **Ground floor:** dry stone and deodar courses, a carved walnut-tone door 1.6 m wide, and wide warm windows.
- **Upper floor:** a timber gallery with pinjrakari lattice windows, a slate roof and a chimney. I propose it is **exterior only** for now: stairs are not step-free, and an upper room adds camera and collision work.
- **Light:** 2 real point lights, from the town's limit of 8. Lanterns and windows are emissive (they glow without lighting anything).

## What the checks found

1. **The rear path in layout A is too steep to be step-free.** With a floor at +1.0 m and the spring at −0.5 m, its 10.3 m run is a 14.6% slope. A switchback of 18.7 m brings it to 8.0%, within the 1:12 (8.3%) limit. The margin is small, so recheck once the terrain exists.
2. **The floor height needs a choice.** The technical spec puts the café ground at +0.5 m, and the building rules add a 0.5–0.9 m stone plinth. To avoid a step at the door, I propose a floor and forecourt terrace at +1.0 m. The ramp from the café lane is then 7.4%. The plinth stays visible at the sides and rear.
3. **Buildings already hide the spring's centre** from the four street viewpoints tested, using the café and the proposed Chai & cards house. This does not test the pool's edges or other positions, and the Chai & cards house is only proposed. The deodar and bamboo screen is there to cover those gaps.
4. **Distance alone will not silence the café at the spring.** From the counter, 16.5 m away, the spec's settings reduce the sound by 21.5 dB, or 33.5 dB with the wall cut. This does not show it meets the "below −60 dBFS" rule, which also depends on the recording's level. The quiet zone should mute café sounds explicitly.
5. **Furniture:** with the avatar's 0.45 m radius, the two doors connect and all 20 indoor seats can be reached (within 1.0 m). The first draft trapped two window-bench seats. This is a flat 2D check that ignores other people.

The front ramp is checked along a straight 13.5 m lane. The terrace, switchback and planting have not been tested in the app.

## Work needed before it can be walked into

- **Camera:** it currently passes through buildings. Indoors, it needs to move closer and hide the roof and upper floor.
- **Collision:** today the café is one solid box. It needs separate walls and furniture.
- **Interior budget:** the 40k-triangle landmark budget does not say whether it includes the interior. I suggest a separate interior model, loaded as the visitor approaches, with its own budget set from measurements.
- **Order:** the building belongs to V06 (café street) and the interior to W05, after their dependencies. Both are still pending.

## Decisions for you

| # | Question | My recommendation |
|---|---|---|
| 1 | Grow the café to 11 × 8 m? | Yes |
| 2 | Floor and terrace at +1.0 m, with no step at the door? | Yes |
| 3 | Replace the direct rear path with the switchback? | Yes, it keeps a step-free way from café to spring and makes the spring feel more hidden |
| 4 | Upper floor exterior only for now? | Yes |
| 5 | Include the cup wall and welcome lintel? | Yes; keep the cups static at first |

Your own reference images can go in `docs/references/cafe_main/`. They should guide the door, lattice and interior before any modelling.
