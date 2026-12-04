# International Café: sketches, round 3

Status: **for review.** Design drawings only. No app code, product spec or town layout has changed. Date: 2 December 2026.

1. [Floor plan and site](1-plan-and-site.png)
2. [Outside, east and south](2-outside.png): flat sketches, not realistic renders
3. [The stream from the back sofa](3-stream-view.png)

Data and checks: `python tools/cafe/cafe_round3.py` (writes the SVG sheets; the PNGs are screenshots of them). It reuses the drawing helper in `cafe_sketches.py`. Replaces [round 2](../v2/DESIGN_V2.md).

## Your changes

| Request | In the drawings |
|---|---|
| Himalayan and European mix | Stone and timber courses, slate roof, carved door and gallery; glass gable, winter window boxes, pale walls, armchairs, pendant lamps and bookshelves |
| Keep the tall glass section | The whole east end is now a gable with tall glass |
| Group lounge behind the glass, facing out | 7 seats: a three-seat sofa and four armchairs around a low table, open towards the glass |
| Terrace on the south, open railing | 10 × 4 m, not reaching east of the glass; two tables for 8 |
| At most 12 × 9 m | 12 × 9 m (about 92 m² inside) |
| Bukhari, no wall fireplace | A freestanding bukhari with a metal flue pipe, which also replaces the stone chimney |
| No quiet corner, no 10-seat table | Both removed |

Inside there are **18 places**, including the piano stool: lounge 7, one four-seat café table, three window tables for two, and the piano. With the terrace, 26. Round 2 had 28 inside. The piano stays because the product spec includes it. The chai counter, cup wall, map and postcard wall and host spot stay.

**Design choices I made:** the roof ridge now runs east to west, so the glass sits in a true gable. The gallery is on the south side and does not cross the glass. The main door opens from the terrace.

## Two rules for the stream view

1. **Low glass:** the lounge glass starts 10 cm above the floor. With a normal 45 cm sill, the back sofa's view passes over the stream.
2. **Low shore:** the near bank must slope gently to the water. My first round 3 test left the ground out and wrongly reported a full view. With a raised bank lip, the lounge seats see only 0.3–0.7 m of the 1.4 m stream.

The stream runs about 5.3 m east of the glass. The window table north of the lounge also needs low glass, so it has no window box.

## Check results

| Check | Result |
|---|---|
| Main door to rear door; all 18 seats reachable | Pass |
| All 7 lounge seats see the stream, low shore, with 0, 5 or 10 cm of snow | Pass: full 1.4 m width |
| Same, with a raised bank lip | Fail: 0.3–0.7 m |
| North window table, low glass | Pass |
| Water flows downhill (assumed heights) | Pass |
| Path slopes within 1:12 | Pass: 6.1% and 1.9% |
| Spring pool hidden from 14 spots, including all lounge seats | Pass, if the planting blocks the view completely |

## Limits

- The stream test looks straight east in a side view. It ignores other people, glazing bars, furniture arms and uneven snow. The side armchairs must turn towards the glass.
- **Mountains are not tested.** The east view crosses the town's forest, which may hide them. Trees may need thinning along this view.
- The spring check is flat (top view) and needs gap-free, tall planting.
- The stream and the far side of the path reach into the area where the app plants forest trees.
- A glass wall this low and tall needs a visible safety rail or marked safety glass in the design. Any rail must not block the view.
- The south elevation omits the terrace tables.
- Camera, performance and sound are untested.

## Differences from approved documents

These are **not** updated. Each needs your go-ahead.

| Document says | Round 3 does |
|---|---|
| C-final (approved 1 Dec): café 11 × 8 m with a valley terrace on the east | 12 × 9 m, terrace on the south, stream and footbridge added |
| Product spec, `cafe_main`: communal chai table | No communal table. The lounge is the shared gathering place. |
| Technical spec §7.2: small deep windows | Tall low glass on the east end |
| Product spec: Kath-Kuni leads, with selected Kashmiri details | A Himalayan and European mix for this café |

The south terrace is also closer to the main stage side than the old east terrace. Check the sound there.

## Decisions for you

1. Does the outside have the right Himalayan and European balance?
2. Is the floor plan comfortable, and are 18 inside seats enough?
3. If you approve the design, should I draft the document updates above?
