# Kashmiri courtyard: handover for town integration

Status, 4 December 2026: the venue's look is approved by the user ("preserve this appearance"). It is ready to be placed in the town once an integration task is approved (W09.2 and W09.3 in `docs/DEVELOPMENT_MAP.md`). This note describes what exists and what the app needs to do. **No app code has been changed.**

## What is delivered

| File | What it is |
|---|---|
| `assets-src/venues/kashmiri/venue.glb` | The whole venue: hall and forecourt, meshopt-compressed (≈ 4.6 MB with the lightmap) |
| `assets-src/venues/kashmiri/lightmap.webp` | Baked light for the matte surfaces (second UV set, `TEXCOORD_1`) |
| `assets-src/venues/kashmiri/venue.json` | Everything the app needs besides the model (see below) |
| `tools/blender/kashmiri_courtyard.py`, `kashmiri_nav.py` | Source. Rebuild with the commands in `tools/venue-preview/README.md` |
| `public/assets/models/props/*.glb` | The venue's props as shared library models: `santoor`, `samovar-kashmiri`, `kahwa-service`, `kahwa-cup`, `table-walnut-carved`, `cushion-*` (4 styles), `bolster-crewel-ivory`, `tree-chinar`. They are listed in `docs/assets/LIBRARY.md`. |
| `tools/blender/props/` | The same props as code for any Blender-built venue, plus `snow.py` (soft snow banks along walls, meant for the town-wide snow) |

The venue does not load the library GLBs. It builds the same props itself, so they share its lightmap and instancing. The library copies are for other venues and the town.

## Coordinates

- **Source (Blender):** x right, y from the entrance (south, y ≈ −7) to the performer's takht (north, y ≈ 13.4), z up. Metres. The forecourt centre is the origin.
- **GLB and three.js:** y up. A Blender point `(x, y, z)` is `(x, z, −y)` in three.js. This is the `toWorld` in `tools/venue-preview/main.js`.
- **Town placement:** W09 places the venue on the west side, entered from the south at town `(−31, −21.5)`. The entrance arch is at venue `(0, −5.55)`, so translate by the difference. No rotation is needed if the town's "south" is three.js `+z`. Confirm against `src/world/config/` when integrating.

## venue.json contract

| Key | Contents | App use |
|---|---|---|
| `nav.bounds`, `nav.spawn`, `nav.doorY` | Walkable rectangle, start point, hall threshold | Collision bounds; indoor/outdoor switch at `doorY` |
| `nav.boxes`, `nav.circles` | Obstacles with names and **heights** (`z0`, `z1`): walls, columns, furniture, sign board, arcade columns and hanging lanterns | Walker collision (2D, radius 0.3 m) **and** camera collision (3D) |
| `nav.soft` | Floor cushions | Walkers may cross; wheelchair routing must avoid |
| `nav.surfaces` | Ramp and takht heights | Floor height (step-free check: ramp 1:12) |
| `nav.camera` | Camera-only blockers: door lintel, entrance arch top, arcade roofs, chinar trunk | Camera collision |
| `nav.targets` | The 12 activity spots (samovar, sign-up board, kahwa tables, chinar seat, cushions, takht via the ramp, host spot …) | Interaction anchors; the walk check proves each is reachable |
| `lights` | 94 lamp positions, colours and powers | Live lamps for unbaked parts. The viewer clusters them to 6 when a lightmap exists |
| `lightmap` | File and brightness scale | `MeshBasicMaterial({ map, lightMap, lightMapIntensity: scale × π })` for matte surfaces |
| `textures` | Material name → shared library set and tile size (walnut → `carved-wood`, plaster → `plaster-clay`, stone → `rock-surface`, snow → `snow` …) | Load `/assets/textures/<set>/<set>_color_1k.jpg` **by path** (never copy) and tint to the material colour |
| `instances` | Meshes drawn many times (lanterns, bulbs, cups, kettles, samovar parts, deodars): key → list of placement matrices | The GLB holds one shared mesh per key. Build one `THREE.InstancedMesh` per key from these placements (as `main.js` does), so 300+ items cost a few draw calls |
| `views` | Named camera views | Optional: menus, thumbnails |
| `ownTrees.instances` | Instance keys of the venue's temporary backdrop deodars | **Skip these keys** in the town: it places the shared vegetation instead. They hold no lights. The preview's `?ownTrees=0` shows the result. Far ridges and peaks are separate meshes named `far__*` |

## Rendering rules (keep these: they produce the approved look)

1. **Material mix.** Matte materials use an unlit material × the lightmap. Shiny ones (metalness ≥ 0.5 or roughness ≤ 0.3: brass, copper, gold) keep `MeshStandardMaterial` with the lightmap, plus a reflection map: one PMREM snapshot of the room taken once at load. See `main.js`, "Material mix" and "Reflections".
2. **Cut-out textures.** The window lattice (`pinjrakari`) is drawn **blended** (`transparent: true, alphaTest: 0.02`), not hard cut out. That removes most of the far-window shimmer at every quality level. Other cut-outs (twigs, santoor strings, table fretwork) use `alphaToCoverage` under 4× MSAA.
3. **Edge smoothing and glow.** Never switch these off entirely: distant bulbs and the lattice turn harsh. Lower levels swap MSAA for SMAA and run bloom at half resolution (`LEVELS` in `main.js`). Bloom is strength 0.12, radius 0.3, threshold 1.15 (lowered from 0.16 / 1.1 on 4 Dec 2026 at the user's request).
4. **Lights.** `lights` are sources only: the GLB contains no real lights, and lamp glass is emissive with its light baked. Use a fixed number of real lights that follow the nearest sources (the preview uses 6 fixed clusters). Never change the count at runtime. Nothing in the venue uses transmission.
5. **Third-person camera.** Use `tools/venue-preview/camera.js` (pure functions, unit-tested by `camera.test.mjs`): `cameraFree(nav, head, wanted)` returns how far the camera may go before an obstacle. Pull in at once and ease back out. The old one-rectangle rule hid the avatar in the doorway.

## Checks to re-run after any change

All are listed in `tools/venue-preview/README.md`: the walk check (activity spots and the 0.8 m wheelchair route), GLB validation, browser screenshots, `check_camera.mjs` (view blocked or not, against the real model; walking into obstacles), `check_shimmer.mjs` (lattice flicker), `bench_tour.mjs` (the same walkthrough at each quality level).

## Open decisions for the integration task

- **Triangle budget.** The venue is about 114 k triangles. The `landmark-detailed` budget is 40 k (`tools/audit/budgets.json`). Budgets are provisional (CLAUDE.md, visual principle 4). Measure on the Dell laptop and a phone inside the town, then decide with the user. The first candidates, which don't change the look, are LOD for the hall interior while you're outside, and hiding the forecourt props while you're in the hall.
- **App loader.** The app must use the second UV set (`TEXCOORD_1`) for the lightmap, and build the instanced meshes from `venue.json`. Both are standard three.js and work in React Three Fiber; keep per-frame state out of React (CLAUDE.md rule 7).
- **Snow.** Forecourt snow banks use `props/snow.py`. When town-wide snow arrives, use the same function along town walls so the snow matches. Banks and caps are plain snow (material `snow_drift`, no library texture): the library snow's crack lines looked like dark streaks on smooth mounds. Caps sit inside the surface they rest on.
- **Background trees.** Replace with the shared town vegetation (skip `ownTrees.instances`).
- **Samovar.** It's own work (`props/samovar.py`), because the Sketchfab model #52 needs a signed-in download. It's still optional (`docs/assets/SKETCHFAB_DOWNLOADS.md`, row 13).
