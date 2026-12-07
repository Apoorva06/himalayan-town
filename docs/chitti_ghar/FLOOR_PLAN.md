# The Letter House — Chitthi Ghar (चिट्ठी घर): floor plan

Status: **floor plan used for the V03c build (READY_FOR_REVIEW).** Updated 2 December 2026. The build itself is described in [BUILD_REPORT.md](BUILD_REPORT.md).

- **Drawing:** [floor-plan.png](floor-plan.png), [SVG](floor-plan.svg). It is drawn in the building's own frame: the entrance is on the left.
- **Data and checks:** `python tools/chitti_ghar/chitti_ghar_plan.py`. It also writes `src/world/config/chitthiGhar.json`, which the 3D building reads.
- **Look references:** the four images in this folder.

## Site (approved final master layout, 3 Dec 2026)

- **Where:** on the artisan street at C-final's spot, near the arrival (`docs/layout/final_layout.json`, `chitthi_ghar`).
- **Position:** centre (8.65, 37.2), rotation −71.6°.
- **Orientation:** the door faces the street and turns towards the welcome garden. The writing-corner windows face south, over the garden and the town.
- **Size:** 8.8 × 6.4 m outside, 8.0 × 5.6 m inside.
- **Ground:** a pad at +0.3 m, level with the street at the door, so the way in is step-free.
- **Final position:** set by you with the placement tool before terrain and trees.
- **Superseded:** the earlier layout-D site (west of the square, [site-plan.png](site-plan.png)).

## Floor plan (plan coordinates: X into the building from the entrance wall, Z along it)

| Area | Where | Seats |
|---|---|---|
| Entrance | Entrance wall (faces the square), 1.6 m open door, step-free sill; a stone-flagged porch under the roof | – |
| Writer's desk (centrepiece) | Centre-east; the writer sits on its east side facing the door | writer |
| Visitor chairs | Opposite the writer | 2 |
| Letter wall (pigeonholes) | East wall, behind the writer | – |
| Fireplace and waiting area | Left wall (south in town): stone fireplace, firewood, cat cushion, 2-seat bench, armchair | 3 |
| Second armchair | Left wall, by the small window | 1 |
| Visitor writing corner | Right wall (north in town) under two windows facing the mountains: two small desks and chairs | 2 |
| Postcard and poetry rack | South-west, next to the entrance | – |
| Outside | Red postbox and hanging sign north of the door; bench with blanket south of it; signature board on an easel; lanterns | – |

### Checks (all pass)

- 8 visitor seats plus the writer (target 6–8).
- Every seat can be reached from the door by a 0.45 m radius avatar (it must stand within 1.0 m of the seat). My first layout failed 3 seats because the chairs formed a wall, so the chairs were moved. Rerun the script after any change.
- No furniture overlaps.
- The writer is visible from the door along a clear sight line.
- The footprint clears the neighbours as above.

### Limits

- The check is flat (2D). It ignores standing visitors, sit/stand movement and the camera.
- Furniture sizes are placeholders.
- **The mountain-facing windows face north** in layout D, where your drawing puts the mountains. The exact view waits for real terrain (W01).
- Neighbouring buildings are placeholders in C-final, so the street gap needs a walkthrough check.
- Terrain: heights above are from the layout's drawing model, not an app terrain (W01 is still PENDING).
- The 8.8 m width is mine; none of the reference images shows the real dimensions.

## What the references decide

- **Exterior:** deep carved-timber eaves and entrance frame, stacked stone with timber courses, slate roof with heavy snow, open wooden door, lantern brackets, wooden-framed shop window with strung postcards.
- **Signs:** one big dark-wood sign "चिट्ठी घर" with "The Letter House — Chitthi Ghar" under it (name agreed 2 Dec 2026); five plank signs for the services (the brief wording: Write a Letter, A Poem Just for You, Send a Himalayan Postcard, A Letter to Your Future Self, Chitthi to a Stranger); one cream signature board.
- **Interior:** pigeonhole letter wall, stone fireplace, brass lanterns, rugs and kilim cushions, postcard easel, clock.
- **Text rule:** the Devanagari text must be rendered from a real Devanagari font, never baked into AI-generated images. The reference images contain garbled letters in places (for example "चिठ्ठी" in image 2), so the correct spelling is **चिट्ठी**, and the signature board is *"कुछ बातें कही नहीं जातीं, लिखी जाती हैं।"*

The milestone (V03c) and its status are in `docs/DEVELOPMENT_MAP.md`; what was built is in [BUILD_REPORT.md](BUILD_REPORT.md).
