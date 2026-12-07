# Town signage standard

7 December 2026 · stabilisation fix 10 · data: `src/world/config/signage.json` · code: `src/world/signage/`, `src/ui/TownMap.tsx`, `src/ui/WalkHud.tsx`

**Aim:** a first-time visitor always knows where they are, what a building is for, how to get in and out, and how to reach anything else.

**Language:** English first, Hindi second, as in the approved venue signs. A Hindi line comes from the venue's own approved data. Where no approved Hindi exists yet, the sign is English only; the Hindi is listed below as "to approve".

## The five kinds of sign

| Kind | What it says | Readable from | Where | Who draws it |
|---|---|---|---|---|
| **1. Name board** (exterior) | The venue's name (+ Hindi or transliteration) | 15 m | Over or beside the entrance, facing the approach | The venue (art direction stays the venue owner's) |
| **2. Purpose line** | What happens here, in a few words ("Tarot · Astrology · Parrot fortunes") | 6 m | Under the name board, or on an easel at the door | The venue |
| **3. Room / station sign** | The name of each room or station inside | 3 m | Above a door or on the station itself | The venue (data in its config) |
| **4. Junction fingerpost** | Up to 5 arms: place name, Hindi below, distance at the tip | 8 m | At every main junction, beside the road (never on it) | **Shared**: `Fingerposts`, data in `signage.json` `junctions` |
| **5. Interaction prompt** | What you can do here, English + Hindi, at the bottom of the screen when you stand at the spot | On screen | Prompt points from the venue's data (point, radius, labels) | **Shared**: `WalkHud` prompt; venue data only |

Two further shared aids:
- **"You are at / Nearby"** (top left): the place you are in, and the two nearest places with direction and distance ("The House of Fortune (left, 15 m)"). It comes from the same named places as the fingerposts and the map, at their live positions.
- **Town map**: the **Map (M)** button (top right, always there in the town) or the **M** key. It shows the roads, the square, the buildings, the named places, and a gold arrow for you and the way you face. Esc, M, a click outside it or **Close** shuts it.

**Rules:**
- Signs never stand on a walkway or in a doorway. Fingerposts get a small collider, so the walker goes round them.
- At night, signs read by their own faint glow (emissive), never by an extra light: the town's light pool stays fixed.
- Text sizes: name boards have at least 0.25 m cap height; fingerpost arms are 1.4 × 0.28 m, with text auto-fitted.
- Distances are rounded to 5 m.
- No venue draws its own prompt or its own map. Venues add data: prompts, names, Hindi.

## Junctions (suggested layout)

| Junction | Arms |
|---|---|
| Arrival (top of the artisan street) | Artisan street, Town square, The House of Fortune, Chitthi Ghar, The Mountain Table |
| Street mouth (at the square) | Town square, The House of Fortune, Chitthi Ghar, The Mountain Table, Artisan street |
| South of the square | International Café, Kashmiri Courtyard, The Whispering Garden, Temple, Town square |
| Upper path, west fork | Kashmiri Courtyard, Forest bonfire, The Whispering Garden, Town square |
| Café fork | International Café, Temple, Stargazing terrace, Town square |

The current layout has its own five (in `signage.json`). The arms point at the places' live positions, so moving a building in the placement tool turns the arms with it.

## Venue audit (captures in `captures/signage/`, `captures/fortune-visit/`, `captures/before-high/`)

| Venue | Name board | Purpose | Room / station signs | Entrance / exit | Prompts | Status |
|---|---|---|---|---|---|---|
| **The House of Fortune** | "The House of Fortune — Kismat Ka Pitara" (EN/HI) | "Tarot · Astrology · Parrot Fortunes" | Mithu — The Little Oracle; Complimentary Tarot Card; Private Tarot Reading; Astrology Consultation; Booking and Waiting Area (all EN/HI, dc004a0) | Door lanterns and runners to both doors | All 5 stations show the shared prompt (checked: `captures/signage/prompt-*.jpg`) | ✅ All six required signs present |
| Chitthi Ghar | "The Letter House — Chitthi Ghar" | "Letters, Poetry & Personalised Keepsakes" | Venue's own | Porch and door | None yet (venue to add data) | ✅ name/purpose; prompts to add |
| The Mountain Table | "The Mountain Table — Khel Khilona" | Easel "Chai, Games & Good Company" | Hanging name boards for the signature tables | Porch | None yet | ✅ name/purpose; prompts to add |
| International Café | "International Café" (green signboard) | Small line under the name | Venue's own | Main, rear and balcony doors | None yet | ✅ name; purpose line small at 6 m; prompts to add |
| Kashmiri Courtyard | Shared name board at the courtyard entrance: "Kashmiri Courtyard" (`captures/signage/board-0.jpg`) | "The community hall and courtyard" | None | Open arcade | None yet | ✅ board added (English only until Hindi approved) |
| Six shops | Bilingual name boards + blade signs | Tagline and "Opening soon" easel | – | Browsed from the street | None yet | ✅ |
| Temple | Shared name board beside the steps: "Temple" (`board-1.jpg`) | "Ring the bell, light a diya" | – | Steps and ramp, walkable since fix 9 | None yet | ✅ board added (English only until a name is approved) |

**Hindi:** only approved lines are used. The Mountain Table's second line is its approved transliteration "Khel Khilona". Proposals awaiting approval, not shown yet: चौक (Town square), कारीगर गली (Artisan street), मंदिर (Temple). The International Café, the Kashmiri Courtyard and the temple are English only until their Hindi is approved.

**Name boards** (`signage.json` `boards`, the shared `NameBoards`): a carved board on two posts with the name and the purpose line. They are placed in the venue's own coordinates beside the entrance (posts with colliders, off the walkway), for venues whose entrance had none.
