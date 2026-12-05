# The Mountain Table · Khel Khilona: floor plan, 3D structure and build order

Status: **floor plan APPROVED (2 December 2026). 3D structure READY_FOR_REVIEW.** Materials and details wait for the reference images.
Milestone: W05b in [../DEVELOPMENT_MAP.md](../DEVELOPMENT_MAP.md). Nothing is committed yet.

- Floor plan drawing: [mountain-table-plan.png](mountain-table-plan.png), [SVG](mountain-table-plan.svg)
- Data (one source for the 3D building, the collision and the checks): `src/world/config/mountainTable.json`
- Checks: `python tools/cafe/mountain_table_plan.py` · unit tests: `tests/unit/mountainTable*.test.ts` · browser tests: `tests/e2e/mountain-table.spec.ts`
- Screenshots: [screenshots/](screenshots/), made with `node scripts/shoot-mountain-table.mjs` (run `npx vite preview --port 4173` first)
- **Visual refinement, 2 Dec 2026:** [MOUNTAIN_TABLE_VISUALS.md](MOUNTAIN_TABLE_VISUALS.md) (models, procedural work, cost and performance findings)

## Decisions (agreed 1–2 December 2026)

1. C-final is approved. The building is 9 × 7 m, centred at (14, 10), entrance facing west toward the square.
2. Built over part of today's square; the old Chess & carrom placeholder is removed, so there is one games building.
3. **Porch and two benches, no terrace.**
4. Floor plan approved with two rules: the fireside armchairs (now, after the second review, a **conversation circle round a small tea table**, two face to face) and **the open floor inside the entrance stays free** for standing and watching. Second review: every seat must be reachable with 22 seated adults, with 1.1 m aisles from the door to every area; see [MOUNTAIN_TABLE_VISUALS.md](MOUNTAIN_TABLE_VISUALS.md).
5. Visuals first. Multiplayer comes next, as a town-wide foundation reused by the café tables, the courtyard and the bonfire. Colyseus and LiveKit are approved, with a host "remove visitor" control.
6. People watching a game don't join its voice room. Chitthi Ghar stays on the artisan street.

## Floor plan (inside 8.2 × 6.2 m)

| Area | Where | Seats |
|---|---|---|
| A. Communal round table | North-centre | 6 |
| B. Traveller's table (low, cushions) | South-west, by the front window | 4 |
| C. Chess window | North-west, by the front window | 2 |
| D. Card and Ludo booth | South wall, banquette | 4 |
| E. Little game table | South-east | 2 |
| F. Fireside armchairs, half circle round the hearth | East, in front of the stone fireplace | 4 |
| Chai counter and dresser | North-east corner, with a strip behind for the chai maker | — |
| Game shelves | East wall, south of the fireplace | — |
| **Open floor** | Just inside the entrance, 2.6 × 2.4 m | standing and watching |

### Checks (all pass)

- 22 seats, no overlaps, everything inside the walls.
- **Every seat can be reached from the doorstep with all seats taken.** The unit test walks with the app's own `blocked()`, so this is the real collision, not a drawing. "Reached" means standing within 1.0 m of the seat's centre.
- The open floor has 4.4 m² of walkable floor and no furniture or seat in it.
- The armchairs sit 1.35 m from the hearth, spread over 116°, and face it to within 0.1°.
- All eight anchor points are in the data; the attendant's is on open floor.
- Other lanes clear the walls by at least 0.33 m once the scenic lane bends at (8.3, 5.2) and the doorstep moves to (8.2, 10). The porch (1 m) stays 1.27 m off the square.

### What it took

My first plan blocked seats once the new rules were added, so a computer search moved furniture within the room. Two seats were only just reachable on a different grid, so I added a 4 cm safety margin and the traveller's table now seats two on each side. Small moves can block a seat, so rerun the checks after editing the data.

## 3D structure (first pass)

**Exterior:** stone and timber courses with the timber ends crossing at the corners (Kath-Kuni), a snowy slate roof, a carved door frame with the leaves folded open, a porch with two carved posts and two benches under the windows, two glowing lanterns and a hand-painted sign. The five windows have frames in forest green, burgundy, ochre and indigo, and glow amber. The chimney rises from the fireplace.

**Interior:** exposed beams, a stone fireplace with a mantel garland and flames, five rugs, pendant lamps over the three big tables and the counter, a dresser with cups and kettles, shelves of board games, cards and wooden toys, and a game board on the chess, Ludo and tic-tac-toe tables. Each area has its own character: heavy round table, low travelling table with cushions, a small chess table with a lamp, a booth, stools and armchairs.

**Collision and camera:** walls, a 1.6 m doorway, tables, seats, armchairs and porch benches all block. Indoors the camera comes in closer and higher, and the roof, ceiling, porch roof, sign and lanterns hide. Walls between the camera and the room drop to a low stub.

**Lighting:** two real lights (the fire, which flickers, and a soft room light). Everything else glows without lighting. The town now uses 6 of its 8.

**Cost (measured by the unit test):** 605 pieces merge into 51 meshes, plus 3 boards, 5 rugs and the sprites, at about 14,000 triangles. Textures are the licensed CC0 stone, timber, carved wood, slate and snow sets already in the project, plus small images drawn in code. The draw-call and phone budgets are still open until measured on a phone.

### Known limits

- The look is a first structural pass. Materials, carving, colours and details are refined once the reference images arrive.
- The interior's warmth is partly faked: walls cannot shield the town's ambient light yet, so interior materials are darker and faintly self-lit. Real shadows and lighting come later.
- Avatars have no sitting pose yet, so nobody sits. The 22 `SEAT_*` points are in the data.
- No terrain exists, so the floor is level with the ground and the entrance is step-free by construction. W01 will need to match it.
- Door leaves are open and are not solid, so they can never trap anyone.
- The textures load as JPEG. Switching to the compressed KTX2 files needs the self-hosted transcoder planned for V04.
- Three old baseline screenshots (entrance, lane, square-stage) now differ by about 2% of pixels because the café is in view. I confirmed with the café switched off that they pass. They have not been updated and need your approval first.

## Test results (2 December 2026, Dell, headless Chromium)

| Check | Result |
|---|---|
| Unit tests | 76 of 76 pass, including 11 new ones for the café |
| Plan checks | 7 of 7 pass |
| Browser: walk in through the door; walls stop the avatar | 2 of 2 pass |
| Browser: smoke and settings | pass |
| Browser: 8 old baseline views | 5 pass, 3 differ because the café is now in view (not updated) |

## Reference images

The folder `reference_images/game_cafe/` does not exist yet. When the images arrive I'll compare them with these screenshots, then refine the materials and details and send new screenshots.

## Build order from here

1. **Review of this structure** (now). Changes to the layout or look are cheap at this point.
2. Materials and details from the reference images.
3. **Town-wide multiplayer foundation:** guests see each other walk anywhere in town (S01, S02).
4. **Sitting** at all 22 seats, shared between visitors.
5. **Card engine** and both decks (Strangers to Stories, Postcards from Somewhere), synced.
6. **Voice and safety:** per-table voice, text chat, mute, block and host remove.
7. **Chess,** then **Ludo** if time allows.

## Voice, recorded for later (not built)

All in [TECHNICAL_SPEC.md](../TECHNICAL_SPEC.md) §6.4 and the development map:

- Outdoors, you hear people within about 8–10 m, louder when closer.
- Seated at a table, you hear only your table.
- The performer is heard everywhere in the venue, including across the hall's courtyard.
- The microphone is off by default.
- Soft background music plays locally in each place.

## Hosting limits, checked 1 December 2026

### LiveKit Cloud, free "Build" plan (voice)

Sources: [pricing](https://livekit.com/pricing), [quotas and limits](https://docs.livekit.io/home/cloud/quotas-and-limits/)

| Limit | Per month unless stated |
|---|---|
| Price | $0, "No credit card required" |
| WebRTC participant minutes | 5,000 |
| Concurrent connections | 100 |
| Downstream data | 50 GB |
| At the limit | Hard cap: new requests fail; no overage charge |
| Sharing | Allowances are shared across a user's free projects and reset monthly |
| Next plan (Ship) | From $50: 150,000 minutes, 1,000 connections, 250 GB |

A participant minute is one person connected for one minute, so a muted listener counts. Examples (arithmetic, not measurements): 22 people seated for 2 hours use 2,640 minutes; 30 use 3,600; **50 use 6,000, over the cap.** Testing, rehearsals and later bonfire voice share the same allowance. Disconnecting people when they stand up saves minutes.

### Colyseus (multiplayer)

The framework is MIT-licensed and free to self-host. [Colyseus Cloud](https://colyseus.io/pricing/) has **no free tier** and starts at $15 a month, so the zero-spend rule excludes it.

| Free option | Limits found | Concern |
|---|---|---|
| [Render free web service](https://render.com/docs/free) | 0.1 CPU, 512 MB; 750 instance hours a month per workspace; sleeps after 15 minutes with no inbound traffic (WebSocket messages count); about 1 minute to wake | Render says not to use it for production. It can restart at any time. The bandwidth amount and card requirement were not confirmed. |
| [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) | Arm: 2 OCPUs and 12 GB in total; or up to two 1 GB AMD VMs; 10 TB outbound a month | You run the server yourself. Idle VMs can be reclaimed (7-day usage test), which matters between events. New VMs can fail for lack of capacity. The card requirement was not checked (the FAQ page blocked the request). |
| [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) to the Dell | 200 requests in flight; no account needed | For testing only: no uptime guarantee and a new address each run. The page does not say whether WebSockets work. |

### Self-hosting LiveKit

It needs a domain, a trusted TLS certificate and open network ports, including a UDP range, with TURN recommended ([deployment guide](https://docs.livekit.io/home/self-hosting/deployment/)). That is much more setup than LiveKit Cloud.

### Recommendation

- **Development:** run Colyseus on the Dell. For a remote friend, try a Quick Tunnel and confirm WebSockets work.
- **Voice:** start on LiveKit Cloud's free plan, and plan events around 5,000 minutes.
- **Event server:** decide after measuring CPU, memory and bandwidth in the multiplayer foundation. Render is simpler to set up; Oracle gives far more capacity. I haven't tested either, including whether Render's 0.1 CPU can handle 30–50 visitors.
