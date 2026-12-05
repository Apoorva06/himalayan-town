# International Café: exterior rework (v4), for review before finalising

Date: 2 December 2026. Status: **previews for your approval. Not finalised, not committed.**

Previews (production build, dusk, scale figures 1.75 m and 1.62 m shown):
[front](preview/ic-front.png) · [entrance, eye level](preview/ic-entrance.png) · [three-quarter](preview/ic-three-quarter.png) · [stream balcony](preview/ic-balcony.png) · [upper gallery](preview/ic-gallery.png) · [from across the stream](preview/ic-east.png).
Blender review renders of the shell alone: [blender/](blender/).

## What was wrong (the old model against your references)

| Problem | Cause |
|---|---|
| Pillars through the roof | Gallery posts were drawn 4.5 m tall from 1.5 m, so they rose through the eaves |
| Dark, noisy, repetitive stone | Each stone course was one long box with a joint texture on it, so the pattern doubled and repeated |
| Snow in flat panels | Nine rectangular slabs per roof slope |
| Small windows, closed doors | Windows were panes in 1.6 m openings; the door was drawn shut |
| Plain sign, primitive planters | A canvas label on a plank; green spheres in a box |
| Uniformly glowing windows | Every pane was bright amber glass |
| No craftsmanship | Plain boxes, unlike the approved Kath-Kuni house (V02), which has natural stones, carved pillars, arches, lattice and slates |

## What changed

The shell is now built by the project's **own Blender Kath-Kuni generator** (the approved V02 house code), in a café version: `tools/blender/kathkuni/cafe.py`, built by `tools/blender/build_cafe.py`. The app loads it from `public/assets/models/buildings/cafe_international.glb`. The interior, the stream balcony, the stream, the bridge and the planting are unchanged.

| # | Your point | Now |
|---|---|---|
| 1 | Pillars above the roof | Turned pillars stand on the gallery floor and carry the head beam under the eaves. The gallery is held on carved brackets from the wall |
| 2 | Stone | Each stone is modelled: natural sizes, bevelled faces, mixed lengths, large corner stones and kuni corner beams. Plain rock texture, light grey, 1.6 m texture scale. Colour, brightness and scale are in the Material Playground (café panel, "Stone") |
| 3 | Roof snow | Slates are laid one by one, and the snow shader settles snow on their upward faces (café setting: 62% coverage, plus ledges). Plus a broken snow line on the ridge. No slabs |
| 4 | Panoramic windows | South: 2.4 m, 2.0 m and 1.4 m wide, 1.8 m tall, from 0.6 m. Glass is now nearly clear, so the warm room shows from outside |
| 5 | Inviting entrance | 1.6 × 2.3 m carved double door standing open, triple carved frame, pediment, bead studs, worn threshold stone. Two bracket lanterns, a garland with red bows and tiny lights, two potted firs, a stone bench, a sheltered woodpile |
| 6 | Upper balcony | Gallery with turned pillars, cusped arches, lattice railing panels, carved valance, three benches with blankets, and lanterns in alternate bays. It stays decorative (no stair), because the town's main routes are step-free |
| 7 | Signboard | A framed wooden board hung on two chains from the gallery, with gilded carved lettering and a small "CHAI · COFFEE · STORIES" line |
| 8 | Planters | Timber window boxes with hand-drawn evergreen sprigs (crossed cards, the usual way to show foliage), frosted tips and red berries |
| 9 | Layered light | Warm room light seen through clear glass. Upper windows vary (two bright, two dim, one shuttered). Lanterns at the door, on the gallery and on the balcony. **Baked** warm pools of light on the snow and wall, at no lighting cost. Still 8 of the 8 real lights |
| 10 | Dimensions | See below |
| 11 | Position and layout | Same centre, footprint, stream, balcony, bridge, neighbours and collision. The doors are where they were |
| 12 | Performance | Shell: **23,929 triangles** (landmark limit 40,000), **614 KB** with meshopt compression (landmark limit 1.5 MB). Uses the shared tiling textures (no new texture files) |

## Dimension check

There are **no male and female avatar models in the project yet** (milestone A10). The player is a placeholder about **2.08 m tall**, 20–30% taller than a typical adult. So I checked against typical adult heights, **1.75 m and 1.62 m**, shown as scale figures in the previews.

| Element | Size | Typical | Result |
|---|---|---|---|
| Main door | 1.6 × 2.3 m | ≥ 0.9 × 2.1 m | Generous; double door |
| Rear and balcony doors | 1.3 × 2.2 m, 1.4 × 2.2 m | ≥ 0.9 × 2.1 m | Good |
| Ceiling, ground floor | 2.9 m | 2.7–3.0 m | Good |
| Tables | 0.74 m | 0.72–0.76 m | Good |
| Chair seats | 0.45 m | 0.43–0.47 m | Good |
| Chai counter | 1.05 m | 1.0–1.1 m | Good |
| Window sills | 0.6 m (south), 0.45 m (bay) | — | Seated people see out |
| Railings | 1.06 m (balcony), 0.92 m (gallery) | ≥ 1.0 m where people can stand | Balcony good; the gallery is not reachable |
| Walkways | ≥ 0.9 m clear everywhere (tested with the avatar's 0.45 m radius) | ≥ 0.9 m | Good |
| Stairs | None | — | Step-free |

The placeholder player will look too big beside these doors and chairs until real avatars exist. I recommend scaling it to about 1.75 m; that is a separate change for you to approve.

## Not done yet (for finalising)

- **Medium and distant versions** of the shell (LOD1/LOD2 with a baked texture, as the houses have) are not made yet. At the moment the full model draws at every distance, as about 40 draw calls.
- **Compressed textures (KTX2)** are chosen for the project but not yet switched on in the town (milestone V04.1). The café uses the shared JPEG textures like everything else.
- The front still sits in shade at dusk. The town's dusk lighting is milestone V05 and was not changed here.
- Browser screenshot tests (`cafe`, `spring`) will need re-capturing once you approve this look.

## Round 2 (2 Dec 2026): your four comments

| Your comment | Cause | Fix |
|---|---|---|
| Flickers when the person turns | Inside, the camera sat outside the walls and orbited with you; each time it crossed a wall line that wall dropped to a stub or popped back | The camera stays inside the room (below), so walls never drop |
| The entry seems small; size it for real people | The player was a 2.08 m placeholder. The sign hung on chains in front of the door down to 1.95 m; the garland sagged to 2.24 m, below the 2.3 m door head | Player scaled to **1.75 m** (`src/player/avatarSize.ts`; buildings clear a tall **1.90 m** adult). Door **2.3 → 2.45 m** (0.55 m clear above 1.90 m), frame and crest refitted under the gallery. Sign moved onto the gallery railing (3.1–3.8 m). Garland along the lintel and down the frame sides, nothing below the door head. Lanterns raised to 2.1 m |
| Inside, hard to see the way out | Top-down view with the roof removed | Camera 3 m behind you at 2.2 m, under the ceiling, roof kept: you see out through the open door and windows |
| Outside, turning shows the café's floor and wall backs | No camera collision: it swung into the building | The camera never enters the building or its clear zone (door leaves, planters, firs, woodpile), never looks at you through it, and with a wall behind you swings round along the wall at eye level (`src/player/followCamera.ts`, unit-tested) |

Frames (production build, software renderer): [inside facing the door](camera/ic-to-door-0.png) · [inside, turned](camera/ic-to-door-1.png) · [doorstep](camera/ic-doorstep-0.png) · [back to the rear wall](camera/ic-back-wall-0.png) · [back to the front wall](camera/ic-front-wall-0.png).
Shell after the door change: 23,889 triangles, 613 KB. The Mountain Table's camera is unchanged (another session's building).

## Decisions for you

1. Approve this direction, or tell me what to change.
2. Scale the placeholder player to about 1.75 m (a separate change)?
