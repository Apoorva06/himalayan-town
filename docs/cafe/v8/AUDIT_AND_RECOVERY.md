# International Café: implementation audit, art direction and recovery plan

Date: 4 December 2026. Status: **for your decision. No code has been written for this; the current café is unchanged and stays as the fallback.**

Evidence base:
- The code in the shared working tree.
- Frames rendered today by the production build from the café's fixed eye-level review cameras: `docs/cafe/v7/shots-after/icv-entrance.png` and `icv-fireplace.png`.
- For comparison, The Mountain Table's approved review frame: `docs/cafe/screenshots/review-3/final/mt-interior.png`.
- The reference board: `docs/visual-references/international_cafe/REVIEW.md`.

---

## 1. Why the previous rounds failed

1. **I worked on what could be measured, not on what makes a room beautiful.**
   - Every round since 2 December was driven by defects with a number attached: collision, doorway walks, camera jumps, z-fighting, draw calls, aisle widths. Those have tests, so I kept fixing them and reported passes.
   - Beauty has no unit test, so it was always "for your review" and never the main work. The reports led with test results, which made the café look closer to done than it was.
2. **The one step that carried most of the visual quality never happened.**
   - The v5 plan had three steps: (1) palette, (2) lighting, (3) real furniture models from a 29-item shortlist. Steps 1 and 2 were done. Step 3 was blocked on the Sketchfab downloads decision.
   - I never pressed that decision again, and never switched to the CC0 models that arrived in the shared library on 4 December (The Mountain Table's armchair, round table, tea set and lanterns).
3. **All furniture is built from boxes and cylinders in code.**
   - A box with legs cannot have turned legs, upholstery, bevels, seams or proportion. No amount of colour or lighting fixes that.
   - "Realism from craft" (CLAUDE.md) was applied to the textures, not to the objects.
4. **Symptoms were patched instead of causes.**
   - The floor was orange, so I tinted it blue-grey. The lamps looked flat, so I added glow sprites. The room looked warm-red, so I cut the sky light by shader.
   - Each patch moved a number and left the underlying choice (a worn orange floor texture, white emissive drums) in place.
5. **The layout came from data, not from composition.**
   - Seats were placed to satisfy counts and aisle widths, then the circulation pass shifted tables.
   - The result reads as rows of identical chairs on an open floor: a canteen, not a lounge. There are no zones, no focal points, no rugs or lamps marking a place.
6. **I compared each round with the previous one, not with the references.**
   - Before/after pages showed improvement against v4.
   - The reference board asks for "many low lamps, one per group", "a thick timber table and benches beside bookshelves", "a stone chimney with low seats", "a dark worn counter with chai-making in view". None of those is in the room today.

---

## 2. Implementation audit (answers to your questions)

### Which of the 29 shortlisted assets are integrated?

**None of the 29 models.**
- The café loads exactly one model file: its own shell, `public/assets/models/buildings/cafe_international.glb` (`InternationalCafe.tsx:21`).
- Every chair, table, armchair, stove, counter, lamp, cup, book and blanket is generated from boxes and cylinders in `src/world/buildings/internationalCafe/build.ts`.
- No Sketchfab file was ever downloaded, and none of the CC0 models was fetched.

Only the shortlist's **surface textures** are in use: lime plaster, the floorboards and the whitewashed ceiling boards, plus the knitted wool weave on the armchairs. The wool herringbone set was added to the library but is not used.

### Which furniture and objects are still procedural placeholders?

**All of them:**
- 16 identical slab chairs (`build.ts:212-216`).
- 2 armchairs that are literal boxes (`build.ts:204-207`; visible in `icv-fireplace.png`).
- Cylinder tables.
- The bukhari: a black cylinder with a white square for a fire window.
- The counter: a dark box with black cylinders for kettles.
- The cup wall: rows of small cylinders.
- Books: coloured boxes.
- The piano: two dark boxes and a cream strip.
- Seven pendant lamps: white truncated cones.

The shell (walls, beams, windows, doors, roof) is a Blender model, but with heavy beams and a coarse finish.

### Are the approved materials applied correctly?

**Partly, and in places the wrong texture was chosen.**

| Approved | What the code does | Problem |
|---|---|---|
| Cream lime plaster | `plaster-lime` (Poly Haven white plaster), roughness 0.95, normal 0.8 | Reads as mottled and stained at room scale (large blotches in both frames), not smooth limewash |
| Refined walnut furniture | `carved-wood`, a carved, smoked veneer made for doors (`materials.ts:71-72`) | Strong diagonal streaks on flat slabs; it reads as cheap veneer |
| Matte walnut floor | `floor-walnut` = Poly Haven *old_wooden_floor_03*, a worn, high-contrast floor, normal 1.0, roughness 0.7, multiplied by a blue-grey tint `#8a95a6` | See below |
| Muted sage, oatmeal wool | Sage and grey colours on box armchairs with a knit normal map | The colours are right; the objects are not |
| Antique brass | Not present | No brass object exists in the café |
| Subtle patterned textiles | Not present | No rugs, runners or patterned cushions |

### Why is the floor noisy and reddish-brown?

1. **The texture.** *old_wooden_floor_03* is deliberately old and worn: dark gaps, dirt and high grain contrast. I chose it for "lived-in". It is wrong for a refined café.
2. **The surface settings.** A full-strength normal map with fairly glossy roughness (0.7) makes streaky highlights that shimmer as you move.
3. **The colour.** The texture's own hue is orange-brown. Several warm sources then stack on it:
   - the baked lamp light (about 3500 K);
   - the warm room light;
   - the orange fire light;
   - 35% of the town's warm dusk sky light.

   The blue-grey tint only darkens it. That is the patch-on-a-patch problem from section 1.

### Why do the lamps look like bright glowing spheres?

1. **Each pendant has a 1.2 m glow sprite** with additive blending at 55% opacity (`InternationalCafe.tsx`, the "soft glows" block). A sprite always faces the camera, so from any distance, and through the windows from outside, it reads as a glowing ball larger than the lamp. Lanterns have the same, at 0.8–1.1 m.
2. **The shade itself is emissive white** (`#fff1dc`, emissive `#ffd6a6`, `materials.ts:78`). It reads as a blown-out white drum rather than a brass or fabric shade lit from inside.
3. **The fixtures are too large and too uniform:** seven identical shades in a grid, against the reference's "many low lamps, one per group".

### Why is the camera still overhead and roofless?

In today's code it should not be:
- The town camera starts in the **close** view, behind the shoulder at head height, with the ceiling drawn (`src/app/settings/sanitise.ts:14`).
- The roof and ceiling are hidden only in the **overhead** view indoors (`src/player/Player.tsx:66`). Today's eye-level frames show the ceiling.

So if you see a roofless overhead view, one of these is happening. I cannot see your browser, so I cannot tell which:
1. **The overhead view was chosen once and is remembered.**
   - The chosen view is saved in the browser (`localStorage`, `src/app/settings/store.ts`) and restored on every visit. If V was ever pressed to overhead, every reload starts there.
   - The button at the top right says which view is active ("View: …"). Press V until it says Close.
2. **You're on a different page or an older build:**
   - The Material Playground (orbit camera, with a "Hide the roof" option).
   - A review shot with a hidden roof (`ic-top`).
   - A server running from an older checkout (below).

**Correction to the code comments:** `src/world/buildings/internationalCafe/view.ts` still says the roof is hidden "while the player is inside the café". That describes the old café camera and is out of date; it will be corrected with the next code change, not before your approval.

### Are the latest shared camera changes integrated?

| Where | T1 town camera |
|---|---|
| `main` branch (a8e8fec) | **No.** `main` has neither the café nor T1 |
| Shared working tree (uncommitted) | Yes, and the preview at `localhost:4173` was rebuilt from it at 18:47 |
| Branch `cafes-camera-integration` | Yes: ecf00ca (T1, T2, The Mountain Table), then 868076a (the café), not merged |

### Stale assets, conflicting branches or outdated components?

- **Two looks in one build.**
  - `?cafeLook=v4` still switches to the old orange look (kept on purpose for comparison).
  - The default is v5. Nothing renders v4 unless asked.
- **Thirteen worktrees** hold older states of the town (for example `v03-materials`, `v04-town`, `layout-e`). A dev server started from any of them shows an older café or none. I did not inspect running servers.
- **The café is not on `main` at all.** It exists only in the shared working tree and on the unmerged integration branch.
- **No stale café assets:**
  - The shell GLB, light maps and textures are the current ones.
  - The town reads the café's finishes from its data file, not from the playground's saved settings.

### Why does it differ so much from the references?

| Reference asks for | The café has |
|---|---|
| A stone chimney with low seats around it (#10, #11, #13) | A free-standing iron cylinder with two box chairs |
| Many low lamps, one per group (#7, #8, #17) | Seven identical white ceiling drums with glow halos |
| A thick timber table and benches beside the bookshelves (#15, #16) | A 1 m table for four in the middle of the floor |
| A dark worn counter with the chai-making in view; handmade pots (#21, #22) | A dark box with black cylinders |
| Quiet corners: leather chair, panelled nook (#19, #20) | Rows of slab chairs |
| Walnut and grey stone, muted textiles, amber lamps against blue windows | Orange floor, cream walls, no textiles; the windows show placeholder cone trees |

---

## 3. What The Mountain Table does better, and what we can reuse

Compare `mt-interior.png` with `icv-entrance.png`. Both use **the same two real lights**, so the gap is not the lighting budget.

| Technique | The Mountain Table | Reuse for the café (keeping its own identity) |
|---|---|---|
| **Real furniture models** | 18 CC0 library models: upholstered armchairs, chairs with turned legs, round tables, tea set, brass pot, lanterns, postcards, compass, basket | Yes: the upholstered armchair (re-covered sage and oatmeal), the 1.4 m round table, the tea table, tea set, brass pot, floral jug, brass lantern, postcards, compass, wicker basket, turned stool. Already licensed, optimised and in the library |
| **Zones defined by rugs** | Each group stands on its own rug: rooms within a room | Yes, with our palette: oatmeal and sage flat-weaves, subtle borders |
| **Eye-level detail in groups** | A full bookshelf, framed map, postcard board, mantel garland, bunting | Yes, as curated groups. Not its bunting and festive red (its theme) |
| **A built fireplace as the focal point** | Stone chimney breast and mantel | Yes, in the café's own form: lime-plastered chimney breast, slate hearth, iron bukhari set into it |
| **Varied seating** | Armchairs, dining chairs, stools, a cushioned bench, rocking chair | Yes: bench, armchairs, two chair styles, stools, a window bench. No repeated rows |
| **Light fittings with character** | Lanterns, a woven shade, a brass hanging lamp | Yes: brass domes and fabric shades, lit from inside, no halo sprites |
| Its look itself | Dark log walls, saturated reds, festive | **No.** The café stays light (cream plaster), calm and international |

What The Mountain Table also gets wrong, so we don't copy it: its floor is orange too.

---

## 4. Definitive art direction: "the travellers' sitting room"

**The idea:** a calm, light, lime-washed Himalayan room where travellers from everywhere sit together.
- Cream walls and refined walnut, with warm pools of light at each gathering place.
- Cool blue dusk at every window as the counterpoint.
- The international character comes from what guests have left behind (books, postcards, small objects), not from flags or themed décor.

**Palette:**

| Role | Colour |
|---|---|
| Walls | Cream lime plaster `#ece3d2`, smooth with a faint hand-trowelled variation |
| Timber | Refined walnut `#6e4f38`, oiled (satin on tops, matte on legs and frames) |
| Floor | Wide matte boards, quieter and a little darker than the furniture: a natural walnut-brown with low grain contrast, roughness about 0.85 |
| Accent | Muted sage `#7d8a6a` |
| Textiles | Oatmeal wool, warm grey |
| Metal | Antique brass `#b08a4a`, charcoal iron |
| Pattern | Subtle only: a fine block-print border, herringbone, a narrow kilim stripe. Never large or saturated |

**Lighting:**
- Warm white, 2700–3000 K. No orange except the fire.
- One low light per gathering place: pendants hung low over tables, table and floor lamps in the lounge and piano corner.
- Fixtures are seen as objects (brass, linen), never as glowing balls. The glow comes from inside the shade and from the pool it casts, which is baked into the light map.
- The fire is the only orange accent.
- Still two real lights; the town stays at 8.

**Architecture, refined rather than bulky:**
- Slimmer ceiling beams set closer to the boards.
- Slimmer window frames.
- Stone only where it belongs: the plinth and the chimney breast.

### The six places

The room is 11.2 × 8.2 m inside. The main door is in the south wall, the glass gable and stream bay are on the east, and the counter and bukhari are on the north.

1. **Arrival (inside the main door, south).**
   - A wool runner leads in. Within 1.5 m of the door there is only a coat stand and a small console with postcards ("take one, leave one").
   - **The view from the door has three depths:**
     - the end of the communal table;
     - beyond it, the counter's brass and lit cup wall;
     - and to the right, the fire glowing low with the blue glass gable beyond.
2. **The communal gathering table (west, beside the bookshelves and world map).**
   - A thick walnut table of about 2.4 × 0.9 m.
   - A cushioned bench on the bookshelf side and four chairs in two styles on the room side. Eight seats.
   - Three small brass dome pendants hang low over it.
   - On it: a linen runner with a block-print border, a few books, a brass compass, cups.
   - *This replaces the 1 m middle table and the west window table.*
3. **The fireplace lounge (north centre).**
   - The bukhari set into a lime-plastered chimney breast on a slate hearth, with a walnut mantel holding three objects.
   - Two upholstered armchairs (sage, oatmeal) angled towards the fire, a herringbone footstool and a small side table with a linen-shaded reading lamp.
   - A round oatmeal rug under them, and a log basket.
4. **The panoramic window seating (east).**
   - **Stream bay:** a built-in walnut window bench with thick oatmeal cushions and sage bolsters, facing the stream, with the plank table in front. Four seats.
   - **Glass gable:** two tables for two with comfortable upholstered chairs set at an angle to the view, not in a row, each with a small brass table lantern.
   - Everything low, so the glass reads from the entrance.
5. **The piano corner (south-east).**
   - A modelled upright piano in walnut with an upholstered bench and sheet music.
   - A brass floor lamp with a fabric shade, one listening chair, a small rug, and a pair of framed prints above.
6. **The café counter (north-west).**
   - A walnut counter with a panelled front, a slate top and a brass foot rail. Three turned stools.
   - Coffee-making in view (corrected 5 Dec 2026: the café makes coffee, not chai): espresso machine, grinder, moka pot, pastries.
   - Behind it, open shelves and the cup wall: mismatched cups that guests brought from their own countries.
   - Two small pendants low over the counter, and a warm strip under the shelf.

**International objects, curated:**
- About ten objects in total, always grouped on the bookshelf, mantel, counter shelf or world-map wall, never scattered.
- Varied books in muted spines, a globe, the brass compass, postcards around the dark-wood world map, a few ceramics.
- **Nothing added just to fill space.**

**Removed:**
- the white drum pendants and every glow halo;
- the box armchairs and the 16 identical slab chairs;
- the cylinder bukhari and the box counter;
- the worn orange floor and the blue tint patch;
- the mottled plaster.

**Seats:** about 22 inside (8 communal, 3 lounge, 4 bay, 4 glass, 1–2 piano, 3 counter stools), against 19 today. Every aisle is measured with chairs occupied before you see it (the same circulation tool as on 4 Dec).

---

## 5. Recovery plan (each step ends with your approval; nothing reaches the town until step 5)

| Step | What | You get | Your gate |
|---|---|---|---|
| 0 | This document | Audit, art direction, plan | Approve or correct the direction and the decisions below |
| 1 | **Material and asset board** | Side-by-side renders under the target lighting: 3 matte floor candidates, 2 plaster finishes, the walnut, the textiles; each candidate model (library first, then CC0, then CC-BY) at its real size next to the 1.75 m avatar | Pick floor, plaster and models |
| 2 | **Isolated interior prototype** | A separate preview page with the café's real room dimensions, the new composition and lighting, the light map re-baked in Blender for the new layout. Fixed cameras at eye height (1.6 m standing, 1.2 m seated), ceiling visible. **Six views:** entrance, fireplace lounge, communal table, panoramic windows, piano corner, counter | Composition |
| 3 | **Material and light refinement** on the same six views | Before/after on identical cameras | Materials and lighting |
| 4 | **Measured cost** at the six cameras on your Dell (Iris Xe, Chrome D3D11, 1280×720), cold and warm cache | Triangles, draw calls, textures (count and MB), frame time p50/p95/p99 and the longest frame. Proposed budgets: café interior ≤ 120k triangles drawn, ≤ 70 draw calls, ≤ 12 textures at 1K (KTX2) plus the light map, 2 real lights, p95 ≤ 20 ms | Performance |
| 5 | **Integration** into the town café | Furniture footprints from the approved layout go into the café's own collision data (café data only, no change to the shared systems); circulation re-measured; visitor walkthrough with F8 | Acceptance checklist |

**Rules for steps 1–4:**
- The town café is untouched and stays the fallback.
- No change to the shared camera, movement, collision or multiplayer code.
- No venue-specific camera workaround.
- Every claim of quality comes with a frame you can see, and every performance number from a measured run, never from unit tests alone.

**Kept open in the acceptance checklist** (`docs/cafe/v7/ACCEPTANCE.md`) until you confirm them in a visitor walkthrough:
- the balcony shaking and the chair flicker (both fixed in code today, unverified);
- the doorway camera transitions (FAIL; owned by the Mountain Table session's shared camera work, which I coordinate with).

---

## 6. Decisions for you

1. **Communal table.** On 2 December you decided "no communal chai table". This brief asks for one.
   - I'm treating the new brief as replacing that decision.
   - Confirm, and choose the form: a **long walnut table with a bench, 8 seats (recommended**, as references #15 and #16) or the library's 1.4 m round table, 6 seats.
2. **Where the models come from.**
   - **(a, recommended)** CC0 only: the shared library first, then Poly Haven. We can start at once.
   - **(b)** Also the 10 Sketchfab CC-BY models from the shortlist, which you would download (list in `docs/assets/SKETCHFAB_DOWNLOADS.md`).

   A good upright piano and a wood stove may only exist on Sketchfab; I'll know after step 1.
3. **Fireplace.** Set the iron bukhari into a lime-plastered chimney breast with a slate hearth (recommended: it matches references #10, #11 and #13 and gives the lounge a focal wall), or keep it free-standing.
4. **Refined architecture.** Slimmer beams and window frames mean re-exporting the Blender shell. Approve that for the prototype, or keep the shell as it is.
5. **Your camera.** Which address do you open the town at, and what does the "View:" button at the top right say there? That tells me whether the overhead view is a remembered setting or an old build.
