# International Café: round 3 with your changes

Status: **for review.** Design drawings only. No app code, product spec or town layout has changed. Date: 2 December 2026.

1. [Floor plan and site](1-plan-and-site.png)
2. [Outside, east and south](2-outside.png): flat sketches, not realistic renders
3. [The water from the window seat and the balcony](3-stream-view.png)
4. [Host closing control and reserved spots](4-host-and-spots.png)

Data and checks: `python tools/cafe/cafe_round3c.py` (writes the SVG sheets; the PNGs are screenshots of them). Document updates for your review: [DOC_UPDATES_DRAFT.md](DOC_UPDATES_DRAFT.md). Replaces the [previous update](../v3b/DESIGN_V3B.md).

## Your changes

| Request | In the drawings |
|---|---|
| Don't move the building | Same 12 × 9 m, same centre |
| Two 2-seat tables instead of the 4-seat table, every balcony seat at the rail | **5 tables of 2, 10 seats, all at the rail** |
| Safe open railing, visible timber stilts | Top rail at 1.05 m with thin rods, a 10 cm toe board and posts. Timber stilts with cross bracing are visible below the balcony. |
| No south terrace | None |
| Keep 19 inside + 10 balcony | 19 + 10 |
| Host control to close the balcony, with a small sign | A gate across the balcony door and a small sign, switched by the host. **The sign words are decided later.** |
| Spots for steaming cups, an open book, a shawl on a chair | 9 inside (5 cups, 2 books, 2 shawls) and 4 on the balcony (3 cups, 1 shawl). All sit on furniture, so they never block walking. |
| Spots for a chai-wala and an attendant, later | The chai-wala stands behind the counter. The attendant stands beside the balcony door. |

**Closed state:** the gate shuts, the sign appears, balcony chairs become unavailable, lanterns dim and balcony props hide. All 19 indoor seats stay reachable, so people gather inside.

**Chai counter:** I moved it 0.2 m, so the working space behind it is 1.05 m instead of 0.85 m. This does not move the building.

## Check results

| Check | Result |
|---|---|
| Five 2-seat tables, every seat at the rail | Pass |
| All 19 indoor and 10 balcony seats reachable | Pass |
| Balcony seats see the stream (1.8 of 2.2 m wide), also with 10 cm of snow | Pass. With a 1.4 m wide stream they would see 0.9 m. |
| Bay seats see the stream (2.2 m), also with 5 cm of snow | Pass. With a 75 cm sill they would see none (comparison). |
| Gate closed: balcony door unreachable, indoor seats still reachable | Pass |
| Balcony enterable only through its door | Pass with the south-west edge rail. **Without it all 10 seats could be reached from outside**, so the rail is needed. |
| Prop spots on furniture; an attendant at the balcony door blocks nothing | Pass |
| Working gap behind the chai counter, 1.0 m or more | Pass: 1.05 m |
| Water flows downhill; path slopes within 1:12 | Pass (assumed heights). The first path section, at 7.4%, has little margin. |
| Spring pool hidden from 19 spots | Pass, if the planting blocks the view completely |

## Limits

- The balcony floor is 1.25 m above the water. It needs strong stilts and a safe edge.
- The railing views ignore the posts and rods. The rods are thin, but they will hide a little.
- Reserved spots are positions only. No people or props are modelled, and no sign words are written.
- The forest trees near the stream and bridge path still need adjusting, and the mountain view still needs checking in 3D. Both are in the draft updates as later tasks.
- Camera, performance and sound are untested. The stream sound sits at the bay table.

## Decisions for you

1. Is the closing control right: a gate at the balcony door with a sign, switched by the host?
2. Should other areas, such as the piano corner, be closable later?
3. Review [DOC_UPDATES_DRAFT.md](DOC_UPDATES_DRAFT.md). Nothing in it has been applied.
