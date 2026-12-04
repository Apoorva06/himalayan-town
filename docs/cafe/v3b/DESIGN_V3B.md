# International Café: round 3 update

Status: **for review.** Design drawings only. No app code, product spec or town layout has changed. Date: 2 December 2026.

1. [Floor plan and site](1-plan-and-site.png)
2. [Outside, east and south](2-outside.png): flat sketches, not realistic renders
3. [The water from the window seat and the balcony](3-stream-view.png)

Data and checks: `python tools/cafe/cafe_round3b.py` (writes the SVG sheets; the PNGs are screenshots of them). It reuses the drawing helper in `cafe_sketches.py`. This replaces the [earlier round 3](../v3/DESIGN_V3.md), which stays for comparison.

## Your changes

| Request | In the drawings |
|---|---|
| Replace the group lounge with a balcony over the stream | The lounge is gone. A balcony runs along the east wall at the same height as the floor, 2.6 × 8.5 m, with its edge at the water's edge. |
| 3–4 small tables, blankets, lanterns, open railing | 4 tables (2, 2, 2 and 4 seats, so 10), blankets on the chairs, 3 lanterns in the railing and 4 on the tables, open railing |
| Keep the stream-bay window seat (4 seats) | 4 seats in a row beside a low table, facing the water through a window with a 45 cm sill |
| Keep the tall glass section | A tall glass gable fills the east end, over the balcony. Two small tables sit behind it for the mountain view. |
| Himalayan and European mix | Stone and timber courses, slate roof, carved door and gallery; glass gable, winter window boxes, pendant lamps, armchairs, bookshelves |
| Bukhari, no quiet corner, no 10-seat table, 12 × 9 m at most | Freestanding bukhari with a flue; none of the other two; 12 × 9 m |

Inside there are **19 places**, including the piano stool, and **10 on the balcony**.

**Assumption:** I removed the south terrace, so there is only one terrace. If you want the south one back as well, say so.

## What the checks found

| Check | Result |
|---|---|
| All seats reachable, including the balcony door | Pass. The first balcony had one boxed-in chair, so I lengthened the balcony by 0.5 m. |
| Bay seats, 45 cm sill | Pass: all four see all 2.2 m of water, also with 5 cm of snow |
| Bay seats with a 75 cm sill (comparison) | **Fail**: they see none |
| Balcony seats, wide stream | Pass: 1.8 m of water for 8 seats, 2.0 m for one, and **0.9 m** for the south chair of the four-seat table, also with 10 cm of snow |
| Balcony seats if the stream were only 1.4 m wide (comparison) | **Fail** for one chair: 0.1 m |
| Water flows downhill (assumed heights) | Pass |
| Path slopes within 1:12 | Pass: 7.4% and 2.1%. The first has little margin. |
| Spring pool hidden from 19 spots, including every bay and balcony seat | Pass, if the planting blocks the view completely |

**Rules that came out of the checks:**
- **Tables along the rail.** A seat set 1.3 m back from the edge sees almost none of a 1.4 m stream, because the balcony floor hides the nearest water.
- **A wider stream here.** I widened it to 2.2 m beside the balcony and bay. It is calm and shallow, and it stays narrow elsewhere.
- **The balcony stops short of the bay.** The balcony begins 0.45 m south of the bay window, so it never blocks that view.
- **Low shore under the balcony.** The ground slopes gently to the water, as in the earlier round.
- **Open railing.** The checks ignore the posts and bars. A solid rail would hide the water from a seated person.

## Limits

- **Height above the water:** the balcony is **1.25 m** above the water, not "slightly" above it. That comes from my assumed heights: the spring is at +1.5 m, so the stream cannot be much higher, and the floor is at +2.5 m. A lower floor would change the whole building's height. It also needs safe railing and supports.
- **Safety and space:** the 2.6 m depth is tight for tables and walking; the 4-seat table leaves little room behind it.
- **Mountains are not tested.** The east view crosses the town's forest. The stream and bridge path sit inside the area where forest trees are currently placed, at x = 38 and beyond.
- The spring check is flat (top view) and needs tall, gap-free planting.
- Uneven snow, people and furniture arms are not in the view tests.
- The balcony hides the lower part of the tall glass from outside. The tables behind the glass only see the mountains over the railing.
- The bay window has no window box because its glass is low.
- Camera, performance and sound are untested. The stream sound is placed at the bay table.

## Differences from approved documents

These are **not** updated. Each needs your go-ahead.

| Document says | This design does |
|---|---|
| C-final (approved 1 Dec): café 11 × 8 m with a valley terrace on the east | 12 × 9 m, a balcony over the stream instead of a terrace, a footbridge and a widened stream |
| Product spec, `cafe_main`: communal chai table | No communal table |
| Technical spec §7.2: small deep windows | Tall glass on the east end |
| Product spec: mainly Kath-Kuni with some Kashmiri details | A Himalayan and European mix for this café |
| Town layout: stream at the spring with one footbridge | A wider calm reach beside the café and a second footbridge |

## Decisions for you

1. Is the balcony deep enough, or should the building move back to give it more room?
2. Is the south terrace gone for good?
3. Is 19 seats inside plus 10 on the balcony right for this café?
4. If you approve, should I draft the document updates above?
