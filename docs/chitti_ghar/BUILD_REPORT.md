# The Letter House — Chitthi Ghar: build report (V03c)

Status: **COMPLETED** (approved by the user 5 December 2026) · updated 5 December 2026 · Floor plan: [FLOOR_PLAN.md](FLOOR_PLAN.md) · Site: the approved final master layout (`docs/layout/final_layout.json`)

## Chair and curtain fix (5 December 2026)

- **Chairs, cause found in the geometry:** the seat cushion was wider than the space between the posts (it cut through the
  back posts and arm supports) and egg-shaped (lumps); the arms sat 3.5 cm outside the posts and stopped short of the back
  post; the carved flower on the back splat was not tilted with the raked back, so it poked through. Rebuilt as joined
  furniture in natural walnut: turned front legs, back leg and post as one continuous piece, seat frame with aprons,
  bent top rail and mid rail with three turned spindles, arms joined to the post and to the support over the front leg, a
  fitted box cushion with piping inside the frame (muted burgundy for the visitor pair, sage and cream elsewhere). The
  visitor chairs match and neither has a shawl. Cushion top about 0.53 m: an avatar sits without clipping.
- **Curtains at the tie-back:** the simulation now gathers a band the width of the cord (not a single pinched line),
  less tightly, with stiffer linen and local smoothing, so the folds run cleanly through the tie-back.

## Fifth pass (5 December 2026): fabric correction

Targeted: curtains, chairs and shawls, wall infill, desk brightness. Nothing else redesigned. Renders: `renders/pass5-after/`.

| Item | What changed |
|---|---|
| Curtains | Code-deformed planes replaced by **cloth-simulated models** made in Blender 5.2 (`tools/blender/export_fabrics.py`): a 1 m linen panel hung pleated from eight pinned brass rings, its tie-back band drawn to the outer edge and lifted a little while the cloth settles under gravity with self-collision. The folds converge on the tie-back, the cloth blouses above it and falls softly below; real thickness (solidify, a heavier hem), smooth shading, soft self-shadowing baked into vertex colours (Cycles AO). Two drops (1.9 m, 1.45 m), each gathered left or right; two independent panels per window on the existing rod and finials. The rigid strip (valance) at the top is gone |
| Shawls | The flat white throw replaced by a **cloth-simulated shawl** draped over the top rail (`shawl-kullu-chair`), with a Kullu woollen pattern drawn in code: a muted twill field, selvedge stripes, traditional bands of diamonds, steps and zigzags at both ends, a knotted fringe. Four colourways (oatmeal, charcoal, madder, sage): visitor chair A, the writer's chair, both writing-corner chairs. Visitor chair B is left bare on purpose |
| Chairs | The two visitor chairs now match (same chair, finish and madder cushions; turned symmetrically) |
| Armchairs | The small cloth patches on the armchairs (the white one on the green chair) removed |
| Wall infill | The lime plaster's trowelled relief restored (stronger normal detail, finer scale, a little age), still off-white |
| Desk | The writing-corner lamps' glow and light pools on the desk tops reduced; the writer's desk unchanged since the last pass |

**Reusable for other venues:** the five fabric models are in the shared library (`public/assets/models/props/`, own work,
manifest entries, `docs/assets/LIBRARY.md`), with shared materials in `src/world/materials/textiles.ts` (linen weave,
Kullu shawl in four colourways) and an instancing component `src/world/materials/FabricProps.tsx`. To make more
(another drop, a different shawl fold), run the Blender script.

**Cost:** each curtain is about 8–9k triangles, the shawl 3.6k (decimated before thickening). The rings and the cord
are joined into one mesh per material, so each model is three draw calls. Interior from the door, same camera: 136 → 152
draw calls, 233k → 322k triangles (+38%, mostly the twelve curtain panels). If that is too much on the Dell or a phone,
the next step is a lower-detail curtain for distance (or one shared panel pair per wall), not plainer fabric.

**Licensing:** everything is own work, simulated here rather than downloaded, so each model fits its window or chair
and has no licence questions. (I did not search the free model sites for alternatives.) No new dependencies.

## Fourth pass (4 December 2026): final visual refinement before town integration

Architecture, layout, letter-wall position, writing corners and furniture arrangement unchanged (approved). Before and after
images from the same cameras: `renders/pass4-before/` and `renders/pass4-after/`.

| Item | What changed |
|---|---|
| Curtains | New baked drape (`curtainGeo` + `curtainPanel`): full width on a wooden rod with turned finials and brass rings, drawn aside to a cord tie-back with a tassel, a few irregular soft folds that deepen where gathered, blousing above the tie, a rippled hem; fold shading baked into vertex colours. Warm ivory linen with a fine weave (was a coarse stripe). No cloth simulation |
| Chairs | The handmade chair rebuilt: proportioned turned legs, back posts raked back, bent top rail, carved vase splat with a flower, H-stretchers, scrolled arms, plump cushions (no rigid slabs), lighter honey wood. **Found and fixed:** the shared `turnedPost` folds back on itself below about 0.6 m, so every short leg, arm post, bench spindle and side-table stem was malformed (inside-out faces, possible flicker); they now use a height-proportioned `leg` profile. The Poly Haven armchair was checked and kept (clean, correctly scaled) |
| Blankets and textiles | Throws are now draped cloth over the chair's top rail or the armchair's arm (`drapeGeo`), with folds that deepen as they fall; the bench blanket is folded with one end over the front edge. Wool used to come out near-black because the shared `wool-knit` colour map is a dark brown knit: now only its knit relief is used and each blanket has its own colour |
| Rugs | The chequered (khaden) and bright striped rugs replaced with muted Himalayan weaves drawn in code: a Kullu *pattu* runner (writing corners, door), a faded-indigo Tibetan rug under the desk, a natural-wool striped rug at the hearth |
| Letter wall | 40 envelope faces (backs with flaps and wax seals in five colours, the seal also raised in 3D; fronts with handwritten addresses in Hindi and English, perforated stamps, round postmarks from hill towns, a few airmail borders), aged and foxed papers; bundles of 3–9 letters tied with twine and a bow, the top envelope showing; leaning sepia photographs; ten handwritten slips (e.g. "माँ, जल्दी घर आऊँगा।", "Read this when it snows.", "Never sent, never forgotten."); postcards; dried flowers; ink bottles. Eye-level cells are never empty. One 2048 atlas, one extra draw call. Shelving unchanged |
| Walls and wood | Interior plaster lime-washed off-white; interior timber darker and less saturated, so structure and infill read apart; the ceiling paler, scratch and crack lines removed; floor and furniture less orange |
| Lighting | Desk light moved up and dimmed (1.5, was 3.2), desk halos and spills reduced: no more burnt desk. Fill neutral and a little stronger; the cool window light stronger for warm/cool contrast; warm floor pools at the fireside armchairs. Contact shadows added under the lamp, inkpots, cups, vase, books and candle on the desks. Still four local lights, no new dynamic lights |
| Windows | Clear glass (opacity 0.14, faint cool tint, soft reflections, no painted view), so the real town shows through after integration |
| Desk | Fresh rhododendron vase replaced with an earthenware vase of dried everlastings, lavender, seed heads and a dried rose; a stack of stationery with a ribbon-tied card box; the rest kept (fountain pens, ink, wax sticks and seal, letters, postcards) |
| Character | Placeholder writer hidden by default (`writer={false}`); `built.writerSeat` gives the shared town character's seat and facing. No separate character system |
| Library | Interior recipes moved to shared code: `src/world/materials/heritageInterior.ts` (lime plaster, aged timber, floor, honey wood, walnut, ceiling, linen, wool, window glass), built only from existing CC0 sets. `LIBRARY.md` is generated from asset files, so it does not list code recipes |

No new asset files, so the asset manifest is unchanged. No new dependencies.

### Checks (4 December 2026)

- **Unit tests:** Chitthi Ghar 8/8 (2 new: letter-wall variety, writer seat). Run with `npm test`; plain `npx vitest` from a lowercase `c:` path fails for every suite (known; the wrapper fixes it).
- **Plan checks:** 16/16 pass.
- **Walk routes:** 3/3 pass (desk, writing corner, fireside bench).
- **Build:** `npm run build` passes. Lint shows no findings in the changed files.

### Performance (same cameras, same headless browser, before → after)

| View | Draw calls | Triangles |
|---|---|---|
| Interior from the door | 134 → 136 | 209k → 233k |
| Letter wall | 90 → 89 | 152k → 175k |
| Writer's desk | 73 → 69 | 153k → 175k |
| Fireplace seating | 169 → 173 | 204k → 231k |
| Writing corner 1 | 79 → 83 | 179k → 207k |
| Cut-away | 127 → 128 | 199k → 221k |

Draw calls stay flat: the letter wall's new faces are one atlas and one mesh. Triangles rise 10–20%, mostly from the draped
curtains and the 3D letter bundles; the cloth grids were already cut once (from 40×30 to 22×20 per panel). Settled numbers
(`stats.mjs`, house only): interior 111 calls / 210k (third pass 117 / 221k), from the garden 121 / 213k. GPU memory: one more
2048 atlas (about 21 MB with mipmaps). Raw data: `renders/pass4-before/stats.json`, `renders/pass4-after/stats.json`,
`renders/stats-pass4.json` (its `from-market` rows used a camera that no longer exists, so ignore them).

### Remaining issues

- The fireplace flames are still the simple static cones until the shared animated fire is placed at `fireAnchor`.
- The curtains are static baked geometry: good from the room, plainer in extreme close-up. Cloth simulation is out of scope.
- The armchair throw follows a generic arm radius; the model's arm is close but not traced exactly.
- The writer seat waits for the shared town character.
- The headless renders use SwiftShader. Colour and light on a real GPU may differ a little; check on the Dell.

## Third pass (4 December 2026): realism, softness, integration, rendering cost

The design identity is unchanged: same cabin, floor plan, signs, desk, letter wall, fireplace, writing corners and postbox.

### Moved to its approved site

The final master layout (approved 3 Dec) keeps Chitthi Ghar on the artisan street at C-final's spot, not on layout D's plot by the square.

| | |
|---|---|
| Position | (8.65, 37.2), ground +0.3 m |
| Rotation | −71.6° as in `final_layout.json`: the door faces the street and turns towards the welcome garden |
| Signature board | Moved to the south front corner, turned towards arriving visitors (gate and garden) |
| Signpost and pillar postbox | Where the artisan street enters the square, facing the square |
| Writing corners | Now look south, over the welcome garden and the town, as your brief asks ("snowy trees and the town"). Mirroring the room to face the mountains would mirror every sign, so I didn't. |

The placement tool can still move it in town.

### What changed

| Brief point | Done |
|---|---|
| 1. Materials | Only the town's shared CC0 textures, no new texture files. Inside walls are warm clay plaster (`plaster-clay`) between the timber courses, so the stone is gone from inside and the walls are calmer. Wood is aged, matte and warmer (`timber-honey`, `carved-wood`, `timber-weathered`), with more tone variation per floorboard. Scratch lines and wet-looking shine removed. |
| 2. Fabrics | Curtains are real draped cloth: soft folds, gathered at a tie-back, flaring below, with a gathered valance. Cushions are plump and puffed. Woollen throws drape over chair backs and armchair arms. A folded blanket sits on the bench. Wool uses the library's `wool-knit` texture; embroidery is a fine paisley. Palette: cream, burgundy, sage. |
| 3. Writing corners | Each desk is a small antique writing desk with a carved apron, a drawer and a letter rack holding envelopes. On it: a brass lamp with a cream fabric shade (warm pool of light), handmade paper, a fountain pen, an ink bottle, pressed flowers, a stack of postcards and a cup of tea. A handwritten note: "Write what your heart remembers.", "कुछ बातें कही नहीं जातीं, लिखी जाती हैं।" or "Dear someone, take your time." The chair is handmade, with a wool cushion and a blanket over its back. The desks stay at the windows. |
| 4. Writer's desk and letter wall | Rhododendron trusses with real petals and leaves, wax drips on the candle, gilt lines on the book spines. Handwritten tags on the letter wall (माँ, Shimla 1987, Unsent, 1994…), on top of the varied envelopes, rolled letters, bundles and photographs. |
| 5. Fireplace corner | A round side table with books, a cup of tea and a candle. A low railed bench with plump cushions and a folded wool blanket. A cushion and a throw on each armchair. The flames sit in their own group, with `fireAnchor` (position, width, height) where the shared animated fire will go. |
| 6. Lighting | Lantern glare cut, glows about 40% softer, the shared warm self-light on interior materials halved and made neutral, so the room is no longer uniformly orange. Cool light: tinted window glass and blue light pools on the floor under every window, plus one soft cool light at the writing corner. Warm pools under the desk lamps. Visible at twilight: [renders/4-interior-entrance-twilight.png](renders/4-interior-entrance-twilight.png). |
| 7. Integration | See the next section. |
| 8. Rendering cost | See "Before and after". |
| 9. Previews | See the renders table below. |

### Ready for the town

- **Nothing global inside:** the component brings no sky, terrain, mountains or weather. Only the building, its local lights and the signpost.
- **Switches:** `ownSnow` turns off its own snow when the town-wide snow arrives. `ownFire` turns off its own flames, and `fireAnchor` gives the shared fire its place. `interiorLights` turns off the local lights. `cullDistance` sets how far away the interior stops being drawn.
- **Local lights:** the four lights (fire, desk lamp, warm fill, cool window) sit in their own `local-lights` group. That uses half of the town's limit of 8.
- **Human scale:** checked with the town's 1.75 m avatar ([walk-1](renders/walk-1.png), [walk-2](renders/walk-2.png), [scale-inside](renders/scale-inside.png), [scale-door](renders/scale-door.png)).
- **Measurements (a unit test):** door 2.30 m high and 1.6 m wide, about 2.46 m under the beams, porch lantern at 1.97 m, desk 0.76 m, seats 0.46 m.
- **Walking check (three routes, real collision):** door → visitor chairs, door → writing corner, door → fireside bench. All pass. Every seat is also reachable in the floor-plan check.
- **Still to do in town:** collision is a list of boxes in the building's own frame (`COLLIDERS`). The town's collision uses axis-aligned boxes, so mounting it (V04) needs those boxes rotated into the town, or an oriented-box test.

### Before and after (same cameras, same headless browser)

| View | Before | After |
|---|---|---|
| From the market (where the street meets the square), at the old site | 555 draw calls, 586,000 triangles | **179 calls, 131,000** |
| Close exterior from the path | 414 calls, 550,000 | **153 calls, 231,000** |
| Interior from the entrance | 310 calls, 560,000 | **122 calls, 200,000** |

What the numbers came from, and what fixed them:
1. **The biggest cause:** the reused Poly Haven lantern's glass used *transmission*. When any material in the scene does, three.js draws every solid object a second time each frame. That doubled the triangles. Fixed by plain transparent glass, which looks the same at lantern size. **The Mountain Table uses the same lantern model, so it very likely has the same hidden cost. I have not changed its files.**
2. **Paper and signs:** 63 signs, letters, postcards and poems, 4 rugs, 4 floor-edge shadows and 17 glow sprites were all separate draw calls. They are now 3 texture atlases (signs, paper, rugs) with one merged mesh each, one instanced mesh for the glows, and one edge mesh.
3. **Heavy lamp models:** five kerosene lanterns (about 6,000 triangles each, plus glass) became small built lanterns. The two oil lamps were replaced by the new desk lamps.
4. **Visibility culling:** the whole interior (furniture, paper, rugs, inside models, inside light pools, local lights) is skipped when the camera is outside and more than 24 m away.
5. **Lighter shapes:** the snow blanket mesh and the flower centres.

**Still the largest:** interior furniture and details (about 80k triangles) and the porch with its flowers (about 50k). Next steps would be distance detail levels for the flowers and greenery, and baking the static interior into one GLB with lightmaps (the shared library's "matte surfaces baked" approach).

**Build time:** building the cottage in code takes several seconds. The tests measured 6.6 s on a busy machine; Blender was running at 100% CPU, so this needs measuring on an idle machine. If it stays slow, the fix is to bake the build to a GLB once instead of building at load.

### For the shared material library

- **Reused, no new files:** `plaster-clay`, `timber-honey`, `carved-wood`, `timber-weathered`, `wool-knit`, `snow`, plus the shared Poly Haven props.
- **Code-drawn, so candidates for the library:**
  - the linen weave (there is no linen texture in the library yet)
  - the paisley embroidery
  - the rug designs
  - the paper set: letters, envelopes, postcards, tags, note cards
  - the draped-curtain, cushion and throw shapes in `build.ts` (`curtainGeo`, `pillowGeo`, `throwGeo`), which are reusable for other venues

### Not done in this pass

- **The writer** is still the placeholder figure. A realistic, rigged character waits for your choice of model.
- **Not perfected, as you asked:** snow, the placeholder mountains, trees and visitor avatars.

## Second pass (2 December 2026, after the user's first review)

The structure was approved. This pass refined the look without rebuilding or moving anything. Snow was left as it is: it will be done for the whole town together (your decision).

| Review point | What changed |
|---|---|
| 1. Main sign | One hand-carved board with an arched top and scrolled ends. The letters look cut into the wood and painted ivory, with carved vines along the ends. Hierarchy: **The Letter House** / Chitthi Ghar / ✉ / *Letters, Poetry & Personalised Keepsakes*. It hangs under the gable, clear of the roof. |
| Too many signs | The five service planks were removed from the porch post. Outside there are now only the main sign, the signature board, the invitation board by the door, and the signpost at the street mouth. |
| 2. Exterior softness | Flower boxes with trailing stems under five windows, two hanging baskets, a berry vine up the left post and along the beam, berry bushes at the corners and by the signature board, and carved brackets under the eaves. |
| 3. Stepping stones | Organic stone slabs of different sizes, set loosely and partly sunk into the snow. |
| 4. Materials | Same approved Heritage textures, gentler settings. Interior wood, floor and ceiling are now matte. The shine came from the textures' own roughness maps, so these surfaces now use a fixed roughness. The stone is less rough and busy, and the wood is lighter and weathered rather than polished. |
| 5. Lighting | Halos and light pools about 40% softer, lantern glass less bright, and a third, wide warm fill light so the corners are dim rather than dark (3 point lights in all). |
| 6. Chairs | The office-like leather chairs are gone. The writer and both visitors have handmade wooden chairs with turned legs, a carved back with a flower, embroidered cushions, and a woollen throw on two of them. |
| 7. Desk | An embroidered runner hanging over the front edge, an open notebook, a framed photograph, a tray of nibs, an amber ink, scattered postcards and a sprig of flowers, added to the letters, inks, wax, chai and notebooks already there. |
| 8. Letter wall | Every cell differs: envelopes in 11 papers and many sizes, rolled letters tied with ribbon, bundles tied with string, old photographs, dried flowers, small ink bottles, and about a fifth of the cells empty. |
| 9. Softening | Gathered cream curtains with embroidered valances, brass rods and red tie-backs at every window. An embroidered wall hanging, a string of postcards and two framed poems over the fireside bench. The embroidery is now a fine paisley, not large dots. |
| 10. Writer | **Not done:** it needs a licensed, rigged human model, which is your choice (MakeHuman CC0 or Mixamo). The placeholder figure stays. |
| 11. Standing avatar | Checked with the town's own 1.75 m avatar: [scale-door](renders/scale-door.png), [scale-inside](renders/scale-inside.png). Door 2.30 m, under the beams about 2.46 m, desk 0.76 m, chair seat 0.46 m. The porch lantern over the door was raised to 1.97 m, so it clears a visitor's head. Now a unit test. |
| 12. Planned dusk | Rendered under the Material Playground's **blue twilight** preset (the planned winter-evening light): [exterior](renders/1-exterior-path-twilight.png), [interior](renders/4-interior-entrance-twilight.png), [from the market](renders/from-market-twilight.png). The other renders use the app's present golden dusk. |

The isolated preview has flat ground, cone mountains and nothing around the house. The real look should be judged again once it is in the town with terrain, trees, neighbours and the town's lighting.

## How to look at it

```bash
npx vite --config tools/chitthi-preview/vite.config.ts          # then open http://localhost:5198/
node tools/chitthi-preview/shoot.mjs                            # the review renders (server running)
node tools/chitthi-preview/walk_check.mjs                       # walk in through the door (server running)
python tools/chitti_ghar/chitti_ghar_plan.py                    # floor-plan checks; writes src/world/config/chitthiGhar.json
```

In the preview:
- **M** switches between walking and orbiting. In walk mode, use WASD and drag to look.
- **C** turns the cut-away view on or off.
- The buttons jump to each review view.

The preview places the house on its layout-D site, with the town's evening light, mountains and snowfall. The Christmas tree and the square are flat stand-ins.

## Renders (4 December 2026)

| View | Town light (golden dusk) | Planned twilight | Daylight |
|---|---|---|---|
| Entrance from the path | [1-exterior-path](renders/1-exterior-path.png) | [twilight](renders/1-exterior-path-twilight.png) | [day](renders/1-exterior-path-day.png) |
| Arriving, from the welcome garden | [from-garden](renders/from-garden.png) | [twilight](renders/from-garden-twilight.png) | [day](renders/from-garden-day.png) |
| From the gate | [from-gate](renders/from-gate.png) | | |
| Complete interior | [4-interior-entrance](renders/4-interior-entrance.png) | [twilight](renders/4-interior-entrance-twilight.png) | |
| Writer's desk | [5-writer-desk](renders/5-writer-desk.png) | | |
| Letter wall | [letter-wall](renders/letter-wall.png), [close-up](renders/8-letters-closeup.png) | | |
| Writing corners | [corner 1](renders/writing-corner-1.png), [corner 2](renders/writing-corner-2.png) | [corner 1](renders/writing-corner-1-twilight.png) | |
| Fireplace seating | [fireplace-seating](renders/fireplace-seating.png) | | |
| Material close-ups | [wall and floor](renders/material-wall-floor.png), [fabrics](renders/material-fabric.png), [carving](renders/material-carving.png) | | |
| Human-scale walking views (1.75 m avatars) | [walk-1](renders/walk-1.png), [walk-2](renders/walk-2.png), [scale-door](renders/scale-door.png), [scale-inside](renders/scale-inside.png) | | |
| Through the window to the writer | [3-window-writer](renders/3-window-writer.png) | | |
| Signpost and postbox where the street meets the square | [signpost](renders/signpost.png) | | |
| Cut-away and overview | [cutaway](renders/cutaway.png), [overview](renders/overview.png) | | |

## What was built (first pass, 2 December; later passes above)

**Exterior**
- **Walls:** a single-storey Kath-Kuni cottage, 8.8 × 6.4 m, in stone and deodar courses with proud log ends. It uses the same approved Heritage House materials as The Mountain Table.
- **Roof:** slate with deep, soft snow, a snow lip and icicles, plus a stone chimney with smoke.
- **Porch:** the roof runs 1.35 m out over a stone-flagged porch. Two carved posts carry a tie-beam with dentils and a band of carved flowers. A carved board fills the gable, with a carved sunburst.
- **Windows:** two large display windows and three smaller ones, all in carved casings with flower rosettes, painted sashes, clear glass, stone sills with snow, and warm light spilling onto the snow.
- **Entrance:** a 1.6 m wide doorway with both doors open, flowers carved up the jambs, and a brass bell over the door. The threshold is step-free.
- **Lanterns:** on the posts, over the door, beside the planters and on the signature board.
- **Outside the door:**
  - a bench with embroidered cushions and a folded woollen blanket
  - two planters of red berries and snowy leaves
  - a red wall letter box
  - a slightly uneven flagstone path toward the square

**Signs** (the agreed plan, with exact text from real fonts)

| Sign | Text | Where |
|---|---|---|
| Main sign | The Letter House / Chitthi Ghar / ✉ / Letters, Poetry & Personalised Keepsakes | Carved board under the front gable, facing the square |
| Signature board | कुछ बातें कही नहीं जातीं, लिखी जाती हैं। / Some things are not spoken. They are written. | Hanging from a carved post at the front corner, turned toward the street mouth, lit by a lantern, snow on top |
| Invitation board | Letters for the ones you love / अपनों के लिए चिट्ठी / A letter · A poem · A postcard / Written for you, for your near and dear ones. | On an easel beside the door |
| Signpost + pillar postbox | The Letter House / चिट्ठी घर · letters for your near and dear ones; पत्र पेटी · LETTER BOX | Where the artisan street meets the square |

**Inside**
- **Writer's desk (the centrepiece):** an antique walnut desk with drawers, a leather writing top and a carved panel. It faces the door, so the writer can be seen from the entrance and through the window. On the desk:
  - a brass desk lamp
  - two glass inkpots and a dip pen, plus a fountain pen on a tray
  - a half-written letter on handmade paper
  - envelopes tied with thread
  - red and burgundy sealing wax, a brass seal and a fresh seal
  - pressed flowers and a vase of rhododendrons
  - chai on a saucer
  - old notebooks and a candle
- **Visitor chairs:** two handmade wooden chairs with embroidered cushions, opposite the writer.
- **Letter wall:** a 13 × 7 pigeonhole cabinet behind her, with about 300 envelopes in many papers. Some have ribbons, labels or wax seals, some cells are empty, and readable envelope fronts sit at eye height. A plaque reads "चिट्ठियाँ · Letters waiting to be sent".
- **Writing corner:** two desks under the north (mountain) windows, each with an oil lamp, paper, a pen, postcards and wool cushions.
- **Postcard rack:** seven illustrated postcards (the mountains, cottages, deodars, the town square, the bonfire, the Koti-banal tower, a winter evening). Framed original poems and a sample letter hang above it.
- **Fireplace and waiting area:** a stone fireplace with a carved mantel, candles and firewood. A bench with cushions and a throw, two armchairs, and a sleeping cat on a cushion.
- **Window display:** letters on stands, sealed envelopes, scrolls tied with ribbon, ink bottles, candles, a framed poem, and a string of postcards and envelopes across each window.
- **Room:** rugs, a clock, dried flowers strung under the beam, plank floor, beamed ceiling, soft contact shadows and warm light pools.
- **Writer:** a seated woman writing, facing the door. She wears a burgundy kurta, a cream embroidered shawl, gold jhumkas and a bangle, and holds a fountain pen. This figure is a **placeholder** (see below).

**Modular**
- The building is split into groups: walls, roof, ceiling, porch, interior and writer.
- Future interactive objects are separate pieces: the visitor chairs, the writing-corner chairs, the writer's seat and the postbox.
- One data file drives the building, its collision and the plan checks.

## Checks

| Check | Result |
|---|---|
| Floor plan (`chitti_ghar_plan.py`) | 14/14 pass: all 8 visitor seats reachable from the door, no overlaps, writer visible from the door, site matches layout D, writing corner faces north |
| Unit tests (`tests/unit/chitthiGhar.test.ts`) | 6/6 pass: parts present, seats reachable using the real collision boxes, entrance faces the tree, board faces the street mouth, texts spelled exactly, fits a standing 1.75 m adult |
| Whole unit suite | 157/157 pass (after the refinement) |
| Walk in the browser (`walk_check.mjs`) | Pass: from 9 m outside, walking forward goes through the door and stops at the visitor chairs (x = 0.18, where a 0.3 m circle meets them) |
| `npm run build` | Pass (the town app is unchanged; it does not include this building yet) |
| Lint on the new files | Clean |
| Asset audit | 0 problems (3 new font files, OFL-1.1) |

## Assets used

- **New:**
  - **Kalam** Regular and Bold (Indian Type Foundry, OFL-1.1): handwritten Hindi and English.
  - **Tiro Devanagari Hindi** (Tiro Typeworks, OFL-1.1): the main sign.
  - Both are in `public/assets/fonts/`, listed in the manifest, with licence texts in `assets-src/licences/`.
- **Reused:**
  - Poly Haven CC0 models already in the project: armchair, painted chair, kerosene lantern, brass lantern, oil lamp, wicker basket.
  - The Heritage House materials and textures.
  - The Mountain Table's kit, shapes, rugs and glow textures.
- **Own work, drawn in code:** every sign, postcard, envelope, letter, poem, clock face and the shawl pattern. The poems on the walls are original.
- **Nothing paid. No new code dependency.**

## Not done yet, or placeholder

1. **The writer is a placeholder figure built from simple shapes.** Your brief asks for a realistic, properly rigged human. That needs a licensed model, and I didn't want to pick one without you. Free options that fit the project's licence rules:
   - a **MakeHuman** export (CC0), dressed and posed in Blender
   - a **Mixamo** character (Adobe terms, already allowed by the rules), with its free seated and writing animations

   Both mean a new asset with your approval. I'd recommend MakeHuman for a natural Indian face and clothing we control.
2. **Not in the town yet.** Layout D isn't approved yet, and the town still has the old square at this spot. Another session is also editing the shared town files (`Town.tsx`, collision, player). To integrate:
   - mount `<ChitthiGhar />` in `Town.tsx`
   - add the rotated collision boxes to `src/physics/collision.ts`
   - put the signpost at the street mouth

   This is a small step once D is approved.
3. **Lighting is the town's current golden dusk.** The cooler blue and lavender exterior in your brief belongs to the lighting milestone (V05). Bloom, baked light and real shadows are not in yet.
4. **The view from the mountain windows** is sky and the placeholder mountains. Real terrain (W01) will fill it.
5. **Not done, as the brief says:** animations, sound, the visitor service flow, payments, delivery, conversational AI.

## Performance (first pass, 2 December; superseded, see "Before and after" in the third pass)

| Measure | Value |
|---|---|
| Merged geometry | about **204,000 triangles** in 96 meshes (5,668 pieces). It was 125,000 before the refinement: flowers, carved chairs, curtains and the fuller letter wall added about 80,000 |
| Signs and paper | 63 textured planes |
| Glows | 17 halo sprites |
| Models | 14 (instanced) |
| Lights | 3 point lights (fire, desk lamp, soft fill), within the town's limit of 8 |
| Whole preview scene, outside | about 390 draw calls and 540k triangles (including the placeholder mountains and tree) |
| Whole preview scene, close-up inside | about 70–130 draw calls |

The Mountain Table's structure pass was about 14,000 triangles, so this building is much heavier. Most of it is interior detail (82k) and the porch with its flowers (49k). Hiding the interior beyond about 25 m removes the largest share from distant views.

Before it goes into the town I'd:
- **Hide the interior at a distance:** the interior and writer groups only need drawing within about 25 m.
- **Merge the paper:** the 62 sign and paper planes into one or two texture atlases, so a few draw calls instead of 62.
- **Fewer halos:** draw the halos as one instanced mesh, as the shadows and light pools already are.

Frame rates in the headless browser here are not reliable. They should be measured on the Dell and a phone.

## Found on the way

The shared `snowSlope()` in `mountainTable/shapes.ts` collapsed roof snow into a thin sheet and faced it downward. The Mountain Table had the same bare roof. The café session has since fixed it in `shapes.ts`. Chitthi Ghar's build keeps a small check that the snow faces up.

## Future animation and sound (separate task list, per brief §11)

- **Writer:** writing with the pen, looking up when someone comes near, a gentle smile, turning pages, folding a letter, sealing with wax, handing a letter over, drinking chai.
- **Room:** fire movement (the light already flickers), lanterns flickering, hanging postcards swaying, the cat stirring now and then.
- **Sound:** pen scratching, envelopes rustling, pages turning, the fire crackling, the clock ticking, wind outside, the door bell, very quiet instrumental music.
