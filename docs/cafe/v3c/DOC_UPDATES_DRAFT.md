# Draft document updates for the International Café

Status: **applied on 2 December 2026** at the user's go-ahead ("finalise this"), with one addition from the user: **the piano is never closable.** The layout file had already been updated separately, so only the size was added there. Kept as a record of what changed.

The "Agreed" dates below are placeholders. They become real only when you approve. Each change shows the current text and the proposed text, so you can accept, edit or reject it.

## 1. `docs/PRODUCT_SPEC.md`

### 1.1 §3 table, row `cafe_main`

**Current**

> Communal chai table, small tables, window seating, welcoming host, conversations across countries; rear path to spring. **Agreed 1 Dec 2026: an indoor piano that anyone can play.** One player at a time while others wait; heard only nearby (within about 8 m). For the first event it is a prop or plays simple preset tunes; live playing that others hear is **version 2**.

**Proposed**

> Small tables, a stream-bay window seat (4 seats), a stream balcony (10 seats, all at the rail), armchairs beside a bukhari stove, window tables, a chai counter with a welcoming host, conversations across countries. Rear path over a footbridge to the spring. Size **12 × 9 m**. **Agreed [2 Dec 2026]: no communal chai table.** **Agreed 1 Dec 2026: an indoor piano that anyone can play.** One player at a time while others wait; heard only nearby (within about 8 m). For the first event it is a prop or plays simple preset tunes; live playing that others hear is **version 2**. **Host control [2 Dec 2026]:** the host can close the balcony with a gate and a small sign (words decided later), so people gather inside when attendance is low. **Reserved spots:** lived-in props (steaming cups, an open book, a shawl on a chair), and a chai-wala and an attendant for later. **Soft stream water** is heard near the window seats.

### 1.2 §2, after the "Dominant architecture" bullet

**Proposed addition**

> **Exception, International café only [2 Dec 2026]:** a mix of Himalayan and European styles. It keeps Kath-Kuni stone and timber, a slate roof, a carved door and a gallery, and adds a tall glass gable, winter window boxes, pendant lamps, armchairs and pale interior walls. Its large glass faces the stream and the mountains. All other buildings stay Kath-Kuni with small windows.

### 1.3 §10 ("Do not replace the Himalayan architecture with a generic city")

**Proposed addition:** `(the International café is the agreed exception, see §2)`.

## 2. `CLAUDE.md`, rule 6

**Current:** "Don't reverse agreed creative decisions: Kath-Kuni architecture; …"

**Proposed:** "…Kath-Kuni architecture (the International café is an agreed exception: Himalayan + European with a tall glass gable); …"

## 3. `docs/TECHNICAL_SPEC.md`

### 3.1 §7.2, the "Openings" rule

**Proposed addition**

> **Exception: `cafe_international`.** One tall glass gable (floor to ridge) on the east end, facing the stream. Other openings follow the small-window rule. Windows beside the stream bay start 45 cm above the floor; the balcony door and the gable glass reach the floor.

### 3.2 §7.3, `cafe_international`

**Proposed addition:** `12 × 9 m footprint; stone-timber ground floor, timber gallery on the south, an east-west ridge with a glass gable on the east end, a balcony on stilts along the east wall`.

### 3.3 Anchors, §7.2 and §6.2

**Proposed**

> Add anchors for the café: `SEAT_*` (existing), `PROP_cup_*`, `PROP_book_*`, `PROP_shawl_*`, `STAFF_chaiwala`, `STAFF_attendant`, `GATE_balcony`, `SIGN_balcony`, and an audio anchor `AUDIO_stream` at the bay table. Props sit on furniture and never block movement.

### 3.4 New data rule: closable areas

**Proposed**

> A venue can define **closable areas**: `{ id: 'cafe_balcony', venueId: 'cafe_main', state: 'open' | 'closed', gate: anchor, sign: anchor, signText: string | null }`. Only authorised hosts can change `state`. When `closed`: the gate blocks movement, the sign shows, the area's `SEAT_*` anchors are unavailable, its props and lanterns dim or hide, and anyone already inside is moved to the nearest open seat. A pure function `areaOpen(area)` drives all of this, so it can be unit tested. The sign text is content, written later.

## 4. `docs/layout/MASTER_LAYOUT.md`

This is the approved C-final layout, so each change needs your explicit go-ahead.

| Where | Current | Proposed |
|---|---|---|
| Place #14 | "The main café, with a valley terrace" | "The main café, with a stream balcony" |
| Decision 4 | "The café keeps the 11 × 8 m size from the café design proposal." | "The café is **12 × 9 m**, same centre." |
| Spring rule | Spring behind the café within 25 m | No change in distance (17 m); re-check once the stream and screen planting exist |

**Also affected:** the valley terrace on the east becomes a balcony on stilts over a widened stream reach, and a second footbridge crosses the stream near the café. The path to the spring crosses it. There is no south terrace.

## 5. `docs/DEVELOPMENT_MAP.md`

### 5.1 Changed rows

| Row | Current | Proposed |
|---|---|---|
| V06.1 | `cafe_international` variant (two storeys, gallery) | `cafe_international` variant: 12 × 9 m, two storeys with gallery, tall glass gable, stilt balcony. Exception to the small-window rule. |
| W05.1 | Walkable café interior with a communal chai table, small tables and window seating | Walkable café interior with **no communal table**: stream-bay window seat (4), tables by the glass, armchairs by a bukhari, window tables, piano |

### 5.2 New rows in W05

| # | Subtask | Done when | Tests |
|---|---|---|---|
| W05.7 | Stream balcony at floor level on visible timber stilts: 5 two-seat tables at the rail, safe open railing with toe board, south-west edge rail | Balcony enterable only by its door | Proposed: CAFE-01 |
| W05.8 | Stream reach and low shore beside the café; second footbridge, level; one path to the spring | Water in view from the bay and balcony seats; spring hidden from the tested spots | Proposed: CAFE-02, NAV-06 |
| W05.9 | **Adjust the forest trees around the stream and the bridge path:** keep the stream, path and bank clear; thin trees on the east view line | Config change, no tree on the path or in the stream | Proposed: CAFE-03 |
| W05.10 | **Check the mountain view in 3D** from the tall glass and the balcony, and adjust trees or terrain if needed | Reviewer confirms peaks are visible | Visual check |
| W05.11 | Reserved anchors for props, chai-wala and attendant | Anchors in config; none blocks a route | Proposed: CAFE-04 |
| W05.12 | Stream water sound near the window seats | Audible at the bay, not at the spring | AUD (new) |

### 5.3 New row in E02 (Host controls)

| # | Subtask | Done when | Tests |
|---|---|---|---|
| E02.3 | Host switch to close an area (first use: the café balcony): gate, sign, seats unavailable, lanterns dim; the sign words are written later | Only hosts can use it; indoor seats stay reachable | Proposed: CAFE-05, T13 |

## 6. `docs/TESTING_BOOK.md` (proposed names)

| ID | Test |
|---|---|
| CAFE-01 | Every balcony seat is at the rail, and the balcony can be entered only through its door |
| CAFE-02 | The stream is in view from each bay and balcony seat, with and without snow; the spring pool is hidden from the listed spots |
| CAFE-03 | No tree stands on the stream, the bridge or its path |
| CAFE-04 | Prop and staff anchors never block doors, seats or routes |
| CAFE-05 | Closed balcony: gate blocks, sign shows, indoor seats remain reachable |

## 7. Not changed, but affected

- The forest tree rules in `src/world/config/trees.ts` need a clear zone for the stream and path. That is a code change for a later approved task.
- The design tooling in `tools/cafe/` writes the sketches; it is not part of the app.
