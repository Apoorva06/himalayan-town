# International Café: sketches, round 2

Status: **for review.** Design drawings only. No app code, product spec or town layout has changed. Date: 1 December 2026.

1. [Floor plan and site](1-plan-and-site.png)
2. [Outside, south and east](2-outside.png): flat drawings for shape and mood, not a realistic render
3. [Can you see the water?](3-stream-view.png)

Data and checks: `python tools/cafe/cafe_sketches.py` (writes the SVG sheets; the PNGs are screenshots of them).
Based on your picks in the [reference review](../../visual-references/international_cafe/REVIEW.md). This replaces the [first draft](../CAFE_DESIGN.md).

## What is drawn

- **Size:** 14 × 10 m outside, 121 m² inside, same centre as before. C-final has 11 × 8 m, so adopting this changes the layout.
- **Inside:** 28 places to sit, including the piano stool: communal table 10, fireplace lounge 6, stream bay 4, window bench 3, big window 2, quiet corner 2, piano 1. Also a chai counter, cup wall, world map and postcard wall, and a host spot.
- **Outside:** stone and timber courses, a carved door, a timber gallery with arched windows, and snow on the roof. The upper floor is exterior only.
- **East side:** a tall framed glass section behind a 4 × 6 m terrace (C-final has 4 × 7 m). North of the terrace is the stream-bay window, with no deck outside it.
- **Stream:** comes from behind trees and rocks, passes the stream bay and goes round the terrace's north-east side.
- **One path:** from the rear door, over the footbridge and along the stream to the spring.

## Check results

| Check | Result |
|---|---|
| Walking from the main door to the rear and terrace doors | Pass |
| All 28 seats reachable | Pass |
| Stream from a bay seat **beside the glass** | Pass: 1.0 of the 1.2 m water width in view |
| Stream from a bay seat **one step back** | **Fail** |
| Stream from a big-window seat, over the terrace | **Fail:** the deck hides it |
| Water flows downhill | Pass, using assumed heights |
| Path slopes within 1:12 | Pass: 7.8% and 2.1%. The first has little margin. |
| Spring pool hidden from 7 tested spots | Pass, if the trees and rocks block the view completely |

**What this means:** your minimum is met on paper. The stream can be seen from a window table, but only from the two bay seats beside the glass. The big window will not show it.

**Terrace rail:** from 0.5 m inside the edge, a solid 1.0 m rail hides the stream from a seated person at all four points tested. A standing person sees part of it. The railing needs to be open. The calculation for an open rail ignores its posts and bars.

## Limits

- The view checks are simple geometry at a few spots. The side view ignores window frames, snow on the banks and furniture. The spring check is flat (top view) and treats planting as solid, so it needs gap-free, tall planting.
- The floor and water heights are assumptions. The terrain does not exist yet.
- The bank below the stream bay drops steeply. It needs a stone retaining edge and a safe barrier on any walkable side.
- The footbridge is intended to be level and step-free. The drawing's arched handrail does not mean an arched deck.
- The tall glass section crosses the gallery line. It is a new design choice, not traditional Kath-Kuni, and its upper part needs a double-height space or false front inside.
- Camera behaviour indoors, performance and sound are untested.
- The larger building and the stream may affect paths and trees in C-final. This has not been checked against the whole town.

## Decisions for you

1. **Outside:** does it feel right? Is the tall glass section too much or just right?
2. **Floor plan:** is anything in the wrong place, missing or crowded?
3. **Stream view:** are two seats beside the glass enough? If not, I can try a lower sill or a window seat that reaches into the bay.
4. **Size:** keep 14 × 10 m? If yes, the layout plan needs a matching update, which I would only make with your approval.
