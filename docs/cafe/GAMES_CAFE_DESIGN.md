# Chess & Carrom Café: design proposal

> **Superseded on 2 December 2026** by [MOUNTAIN_TABLE_PLAN.md](MOUNTAIN_TABLE_PLAN.md): one games building, The Mountain Table Khel Khilona, at the C-final plot (14, 10). Kept for reference only.

Status: **under review.** No app code or existing document has changed. Date: 1 December 2026.
It covers the existing "Chess & carrom" building at (31, −4), the games spot among the smaller cafés.
It builds on [MASTER_LAYOUT.md](../layout/MASTER_LAYOUT.md) and [CAFE_DESIGN.md](CAFE_DESIGN.md), which are also under review.

- Drawing (ground floor, site, front view): [games-cafe-design.png](games-cafe-design.png), [SVG](games-cafe-design.svg)
- Data and checks: `python tools/cafe/games_cafe_design.py` (the PNG is a separate screenshot of the SVG)

## Idea: a game is an easy way to meet someone

You can sit down opposite a stranger without having to think of something to say. The room should feel like a neighbourhood's old games room: worn tables, wool rugs, low warm lamps, chai within reach. No neon, arcade machines or trophy walls.

| Feature | What it does | When |
|---|---|---|
| Two carrom tables, 4 seats each | The lively centre; the click of the striker carries to the door | Placeholders in W05; playable in N06 |
| Two chess tables by the front windows, 2 seats each | Quieter games, visible from the lane | Placeholders in W05; playable in N06 |
| Watching bench for 4 | A place to join without playing | W05 |
| Chai shelf with a kettle | Keeps the room a café; no staffed counter | W05 |
| **Shared chess board** (new idea) | One slow game for the whole town: each visitor may add one move | Static board first; saving moves needs a later phase and moderation |
| **Chalk slate** (new idea) | "Played here tonight": first names, no rankings, only with consent | Static first; names need a later phase and moderation |
| **Open-seat lamp** (new idea) | A small table lamp glows when a game needs one more player | Needs sitting (Phase B) and shared state (later) |
| Picture rule card at each table (new idea) | Explains carrom to people who have never played it | W05 |

Card games stay with the proposed Chai & cards house. This room has no card table.

## Building

- **Size:** 8 m of frontage × 7 m deep, instead of 6 × 5 m today. Floor area inside grows from about 22 to 45 m².
- **Position:** the front wall stays at x = 28.5 and the building grows east, north and south. Its centre moves 1 m east, to (32, −4). The layout proposal said existing places keep their coordinates, so this is a change to it.
- **Seats:** 16 indoors (12 players and 4 watching). No terrace: there is only 1.5 m between the front wall and the lane.
- **Exterior:** one storey of dry stone and deodar courses under a deep slate roof. The two-storey bookshop next door keeps the roofline varied.
- **Windows:** wide, with timber shutters folded open, so people passing can see that games are on.
- **Light:** I propose no real point lights. Table lamps and lanterns are emissive (they glow without lighting anything), with the warm pool of light painted into the table and rug textures ("baked"). This saves the town's limit of 8 for other places. It needs a visual check in the app.
- **Sound:** anchors for both carrom tables, chess and the kettle. Striker clicks and piece taps should be occasional, irregular and quieter than voices.

## What the checks found

1. **The floor should be level with the lane.** The 1.5 m apron allows a rise of only 0.125 m at 1:12. A 0.5 m raised floor would need a 33% ramp (the script reports this as FAIL on purpose). I propose a flush door, with the stone plinth showing only at the sides and rear. The terrain still has to be built to match.
2. **All 16 seats can be reached,** both in an empty room and with every seat occupied. "Reached" means standing within 1.0 m with the avatar's 0.45 m radius. This is a flat 2D check; it does not test the sit animation or the camera.
3. **The larger footprint fits:** 3.0 m to the bookshop and 4.5 m to the International Café forecourt. Planting, terrain and the area behind the building were not checked.
4. **The main stage is close.** Its centre is 15.5 m west of the door. The café zone lets through 20% of the stage music's level after distance attenuation. Chess players may still find that distracting. I have not calculated or listened to the level here.

## Work needed

- **Order:** W05.5 asks only for chess, carrom and card-table placeholders and depends on W02 and V06. A walkable furnished room goes beyond that, so W05.5 would need to be widened.
- **Playable games** are N06 (chess, carrom, cards), a much later milestone. Nothing here moves it earlier. Carrom also needs physics shared between players, so I expect it to be much harder than chess.
- **Camera and collision:** the same indoor work as the International Café.

## Decisions for you

| # | Question | My recommendation |
|---|---|---|
| 1 | Grow the building to 8 × 7 m and move its centre 1 m east? | Yes |
| 2 | Floor level with the lane? | Yes |
| 3 | A walkable interior, not only placeholders? | Yes, after the International Café interior works |
| 4 | Keep card games in the Chai & cards house? | Yes |
| 5 | Include the shared board, slate and open-seat lamp? | Yes as ideas; start with the static versions |

Your own reference images can go in `docs/references/cafe_games/`. They should guide the tables, shutters and interior before any modelling.
