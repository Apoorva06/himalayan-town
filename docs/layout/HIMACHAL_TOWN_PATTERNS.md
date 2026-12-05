# How Himachali towns are arranged: patterns for the town (5 Dec 2026)

This is research for the suggested arrangement (`src/world/config/townBuildings.proposal.json`). It covers Naggar (the main reference), Old Manali, Jibhi, Kamru/Sangla, Chitkul and Malana.

**Sources:**
- OpenStreetMap building footprints, measured by `tools/layout/osm_patterns.py`. Results: `docs/layout/osm_patterns.json`.
- Freely licensed Wikimedia Commons photos, listed in `docs/visual-references/town-layout/REFERENCES.md`.
- The project's earlier reference notes (`docs/references/houses/types.md`).

We apply the principles. We don't copy any real settlement.

**What the footprint data covers:** Old Manali (281 footprints), Chitkul (137) and Sangla (26) are mapped well enough to measure. Naggar (9), Malana (13), Jibhi (0) and Kamru (no data) are not; for those we rely on the photos and the earlier notes.

**What the measurements are:** all are taken from footprints:
- Gaps are edge to edge.
- A *hamlet* is a set of buildings closer than 6 m to one another.
- Orientation is each footprint's long axis against its hamlet's main axis, modulo 90°. A footprint doesn't say which long side is the front.

## 1. Orientation: one direction, small variations

| | Old Manali | Chitkul | Sangla |
|---|---|---|---|
| Turn from the hamlet's main axis, median | **6.2°** | **5.4°** | **4.2°** |
| 75th percentile | 14.8° | 11.5° | 9.0° |
| Share within ±15° | **75%** | **87%** | **83%** |

- Houses turn their back to the hill and face the valley and the winter sun.
- In Jibhi and Malana (photos), whole clusters face one way, down the slope.
- Neighbours differ by a few degrees. They are never randomly turned.

**Rule:** one valley direction for the whole town, and every house within ±15° of it. Here that direction is south (+z): downhill, towards the gate, and towards the winter sun.

## 2. Spacing and hamlets

| | Old Manali | Chitkul | Sangla |
|---|---|---|---|
| Gap to the nearest neighbour, median | **4.9 m** | **1.9 m** | 6.9 m |
| 25th–75th percentile | 2.3–10.1 m | 0.9–4.1 m | 1.7–16.3 m |
| Touching or under 1 m | 9% | 26% | 10% |
| Hamlets of 2 or more (under 6 m) | 50 (largest 19, 11, 7) | 19 (largest 42, 12, 8) | 4 (3, 3, 2) |
| Buildings standing alone | 122 of 281 | 26 of 137 | 16 of 26 |

- Houses gather in mohallas. Neighbours are 1–5 m apart, often sharing a courtyard (aangan) or a lane edge.
- The lone buildings are field huts, granaries and outer farms.

**Rule:** houses in hamlets are 2–4 m apart, lining lanes. No house stands alone in open ground. Granaries and the tower are the exceptions, and stand apart for a reason.

## 3. Density thins towards the edge

Buildings per hectare in rings around the densest point:

| Ring | Old Manali | Chitkul | Sangla |
|---|---|---|---|
| 0–50 m | **28.0** | **38.2** | 7.6 |
| 50–100 m | 6.4 | 8.5 | 0.8 |
| 100–200 m | 3.6 | 7.1 | 0.3 |
| 200–400 m | 1.9 | 0.5 | 0.2 |

From the centre to the next ring, density falls by about **4–5 times**.

**Rule:** the town is densest at the square and the bazaar. Hamlets loosen towards the farm, the forest edge and the trails.

## 4. Contours and layered rooflines

- The photos (Malana, Jibhi, the Kullu valley, Chitkul) show houses stepped up the slope. Each row stands on a dry-stone terrace one storey above the last, so the rooflines layer behind each other.
- Lanes run along the contours. Short steps climb between them.
- Fields are terraced with retaining walls (Chitkul).

**For the town:** a second row of houses one step above the first (the second gallery house behind the square hamlet). Terrace levels, retaining walls and steps are recorded as W01 data in `townProposalExtras.json`.

## 5. The bazaar

- In OpenStreetMap, 26% of Old Manali's buildings stand within 4 m of a road. Of those, **85%** stand within 15° of the road's direction (Chitkul 71%).
- Shops face the street with their long side, and the frontage is nearly continuous.
- Ground floors are open: counters and goods at the door, stalls in front (photos: the Chitkul dhaba; the earlier notes on Naggar's street).

**Rule:** the six shops line the artisan street, facing it. They are turned a little towards the arriving visitor, so their fronts are seen early. Small widened pockets break the frontage.

## 6. Temples, the castle and gathering grounds

- **Malana:** the community hall and temple have a gallery facing a packed-earth gathering ground. People sit along its stone plinth.
- **Naggar castle:** stands on its own high ground above the valley.
- Temples sit in their own courtyard at the edge of the settlement, often among deodars (Chitkul, Hadimba).

**For the town:**
- The square is the gathering ground, with the fir at its heart. The gallery houses' galleries look down over it.
- The tower stands alone on its knoll, like Naggar castle.
- The temple stands among the deodars at the top of the explorers' route.

## 7. Granaries, farms and fields

- Granaries (kothar) stand apart from the houses, in small rows near the fields. They are raised against damp and fire.
- Farmhouses keep their kitchen garden and byre beside the fields, with a shared courtyard (Chitkul fields, Sangla).

**For the town:**
- The farm hamlet on the scenic lane: the farmhouse with its kitchen garden reaching back towards the lane, and its three granaries in a row uphill round a shared courtyard.
- A forest-edge pair of granaries by the bonfire clearing.

## 8. Views reveal themselves as you walk

- Streets curve and step, so views open in stages: a glimpse, then a frame, then the whole.
- The arrival in the town follows this. The plan records a reveal sequence at 0, 15, 30, 42 and 50 m along the street (`reveal` in `townProposalExtras.json`), with frames in the review renders.
