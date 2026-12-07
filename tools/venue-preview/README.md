# Building → browser workflow

Use this for every building. Judge it in the browser **before** spending time on detailed art or Blender stills.
Run all commands from the project root. No new packages are needed.

## Commands (Kashmiri venue)

```bash
# 1. build in Blender and export (fails if geometry blocks a required space)
#    the lighting bake takes about 30 minutes at 2048 px / 64 samples on the Dell laptop;
#    add --bake-size 0 to skip it while working on shapes (the preview then uses live lamps)
python tools/blender/run.py tools/blender/kashmiri_courtyard.py -- --web assets-src/venues/kashmiri
# 2. can every activity spot be reached? (walker, and 0.8 m wide with cushions as obstacles)
node tools/venue-preview/check_walk.mjs assets-src/venues/kashmiri/venue.json
# 3. is the GLB valid?
node tools/blender/validate.mjs assets-src/venues/kashmiri/venue.glb
# 4. walk it yourself, then open http://localhost:5199/?venue=kashmiri
npx vite --config tools/venue-preview/vite.config.mjs
# 5. with step 4 running: screenshots, frame rate and a keyboard walk (one headless browser)
node tools/venue-preview/browser_check.mjs http://localhost:5199/ docs/renders/venue-browser
# 6. camera: is the view ever blocked (rays against the real model), and can the walker be pushed into obstacles?
node tools/venue-preview/camera.test.mjs        # the collision maths alone (no browser)
node tools/venue-preview/check_camera.mjs http://localhost:5199/ docs/renders/venue-browser/checks
# 7. far window lattices: flicker while the camera creeps sideways (previous cut-out vs current blended edges)
node tools/venue-preview/check_shimmer.mjs http://localhost:5199/
# 8. benchmark: one fixed walkthrough (entrance, samovar, sign board, tables, chinar, doorway, hall) per level
node tools/venue-preview/bench_tour.mjs http://localhost:5199/ lowest,medium,high
# 9. after approval: the props as shared library models (public/assets/models/props/), then the catalogue
python tools/blender/run.py tools/blender/export_props.py
python tools/audit/library_catalogue.py
```

Add `--views doorway,plan --scale 35 --samples 16` to step 1 only when a quick Blender still helps.

Close-up in the browser for any check: `?cam=x,y,z,tx,ty,tz,lens` (Blender coordinates, metres), e.g.
`http://localhost:5199/?cam=-4.25,-4.45,1.15,-5.0,-3.15,0.55,40` looks at the samovar.

## Shared library textures

Wood, plaster, stone and snow use the town library's CC0 sets (`public/assets/textures/<set>/`), loaded by path in
the browser and never copied: pass `textures={material: (set, metres per repeat)}` to `web_export.export()`.
Those materials get world-size box-projected UVs (no stretching), and the viewer tints each set to the material's
palette colour, so the palette stays and the grain is added. The preview server serves `public/assets` at `/assets`.
No rebake is needed when textures change (the lightmap stores light, not colour). `?tex=0` turns them off.

## Shared props

Reusable props are built in `tools/blender/props/` (helpers in `common.py`; one file per prop: `santoor.py`, `samovar.py` (engraved copper samovar on a drip tray, own work), `kahwa.py` (tray,
kettle, cups), `walnut_table.py`, `textiles.py` (embroidered cushions and bolsters; knotted, runner, namda and gabba
carpets), `chinar.py` (winter chinar with bark, twig and leaf cards)). Repeated small pieces use `shared()`, so they
are drawn as instances. Textures are drawn in numpy and can be previewed without Blender (no bpy needed for the
image functions). Venues pass their own palette materials so props share draw calls. Approved props are
also exported to the town-wide library (`public/assets/models/props/`, see `docs/assets/LIBRARY.md`).

## For a new building

| File | What to write |
|---|---|
| Building script in `tools/blender/` | The geometry. Name hideable parts `ceil*` or `roof*`, far scenery `ridge*`/`cap*`. Tag repeated objects that share one mesh with `o['inst'] = key` (see `shared()` and `place()` in `kashmiri_courtyard.py`). Use image textures for fine repeated detail (lattice, fringes). End with a call to `web_export.export()`. |
| A `*_nav.py` next to it | `spawn`, `bounds`, `doorY`, `boxes`, `circles`, `soft`, `surfaces` (ramps, raised floors), `clear` (spaces that must be empty) and `targets` (one per activity spot). See `kashmiri_nav.py`. |

`web_export.py` and the preview page are shared. `browser_check.mjs` still has this venue's view names and walk
route written into it, so change those for a new building.

## What survives the export

| Survives | Does not survive |
|---|---|
| Shapes, flat colours, metal, roughness, glow, image textures and their UVs, **baked light and shadow** (lightmap) | Blender procedural noise and bump; live Cycles lighting on unbaked parts (lanterns, bulbs, trees, leaves get a few simple lamps) |

So for detailed art: **make materials as image textures**. Do not judge a material from a Blender still.

## Speed measures in the export (all automatic)

- Merge by material (few draw calls); repeated objects are drawn as instances.
- Lighting baked into one lightmap; baked surfaces use an unlit material in the browser.
  - Detail per metre is even, then shifted by `weights` in the `bake` argument (big snow fields get little,
    carpets and cushions get more). The export prints `LIGHTMAP px/m` per mesh; aim for 15+ on surfaces people
    walk past. Kashmiri venue, 2 Dec 2026: 18-21 px/m (was 7.5, which showed as dark blocks on the carpets).
  - Gaps between UV pieces are an exact fraction of the atlas (`margin_method='FRACTION'`). Thousands of
    small trim pieces still use about a third of the atlas as gaps; fewer, larger pieces bake sharper.
  - A light smoothing pass removes speckle noise without bleeding into empty atlas space.
  - Parts much smaller than a lightmap pixel (santoor bridges, mallets, later cup handles) turn black when baked.
    Tag them `o['live'] = True`: they go to a separate 'live' mesh that the browser lights with its lamps.
- **Material mix.** Matte surfaces show colour x baked light with an unlit material (cheapest). Shiny materials
  (metallic >= 0.5 or roughness <= 0.3: brass, copper, gold, black metal, kahwa, glass) keep the full material:
  baked light for their soft light and shadows, plus a reflection snapshot of the main room taken once at load.
  Before this, baked metal showed as pure black (a diffuse bake stores no light for metal).
  Override the list with `meta.shiny` in venue.json or `?shiny=brass,walnut` in the URL. On this laptop the
  extra cost was within measurement noise (polished walnut everywhere was not worth it: flatter, slower).
  The material player can recolour everything; roughness and metal only show on the shiny list.
- meshopt geometry compression and WebP images (gltf-transform, already a dev dependency).
- The preview lowers its own quality while the frame rate stays below 42. Lower levels swap 4x MSAA for SMAA
  and render the glow at half size; they never switch smoothing or glow off (distant bulbs and lattice turned
  into harsh, jagged dots without them).

## Limits of the checks

- The walk check uses hand-written collision data. Only the `clear` volumes are compared with the real model,
  so add one for every doorway, ramp and main route.
- It tests a circle on a grid. It does not test wheel placement on ramp edges, turning, or sitting down.
  It is not an accessibility certification.
- Frame rates from the headless browser are a guide only. Test by hand on the laptop and a phone.

## Camera, collision and benchmarks

- **Camera collision** (`camera.js`): every obstacle in `venue.json` → `nav` has a height (`z0`, `z1`), and `nav.camera`
  adds blockers only a camera reaches (door lintel, entrance arch top, arcade roofs, chinar trunk). The camera stops
  0.18 m in front of the first one between it and the head, pulls in at once and eases back out. It passes over low
  furniture. `?camera=old` shows the previous rule for comparison.
- **Lattice edges:** the pinjrakari is drawn blended, which stays steady when far away. `?lattice=cut` shows the
  previous hard cut-out.
- **Benchmark tour:** `window.venueTour = { path, speed }` walks a fixed route in real time and leaves frame-time
  statistics in `window.venueTourResult`. `?quality=` accepts high, medium, low and lowest.
- Integration notes for the town: `docs/kashmiri/INTEGRATION.md`.
