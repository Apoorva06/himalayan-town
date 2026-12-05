# Blender tools

**Pinned version: Blender 5.2 LTS** (checked with 5.2.5, build `5f2fd03c4701`, on 30 Nov 2026). Free and open source, from blender.org. Scripts use Blender's own Python, not the system Python.

Run from the project root:

```bash
python tools/blender/run.py tools/blender/hello.py -- --out assets-src/models/hello.glb
```

`run.py` looks in the default Windows install folder, then `PATH`. Set `BLENDER` to the full path of `blender.exe` to override.

Check an exported file with the official Khronos validator: `npm run validate:glb -- path/to/file.glb`.

## Kath-Kuni house (V02)

```bash
python tools/blender/run.py tools/blender/build_all.py -- --config tools/blender/buildings.json --out assets-src/models/buildings
python tools/blender/stats.py assets-src/models/buildings/*.glb
python tools/blender/run.py tools/blender/render.py -- --glb assets-src/models/buildings/house_2f_a_lod0.glb --out docs/renders/v03-after --textured
```

- `buildings.json` lists variants; each may override any value in `kathkuni/params.py` (unknown names are rejected).
- `kathkuni/house.py` builds the house; `lod 1` merges or drops fine detail.
- UVs (V03.3): every face gets texture coordinates in metres on its own plane (`kathkuni/uv.py`), with timber grain turned to run along each beam. Tests: `npm run test:blender`.
- Materials stay plain colours inside the GLB; their names match the shared library `src/world/config/materials/library.json`, and the app (or `render.py --textured`) attaches the shared tiling textures by name.
- Design sources: the approved photos and the user's reference PDF (double-beam walls with cross-ties, corner stones, small lower openings, upper wrap-around gallery, flared slate roof). Reference only; nothing is copied into the model as an image.

## House types (V03b)

`buildings.json` variants take a `type`: `house` (the approved two-storey gallery house, the default), `cottage`,
`farmhouse`, `granary`, `tower`. Each type starts from its own defaults (`kathkuni/params.py` `TYPE_DEFAULTS`, from
`docs/references/houses/types.md`) and lives in its own module (`cottage.py`, `farmhouse.py`, `granary.py`, `tower.py`);
all of them build from the shared parts in `kathkuni/parts.py` (walls, openings, roof, gallery, stairs, details).

- Variation: `roof_covering` (`slate` or `shingle`), `gallery_sides` (any of front/right/back/left; the farmhouse
  always keeps `front`, where its stair arrives), `storeys` (tower: 3 or 4), and `vary: true` for seed-based small
  differences in size, height and door position. `variations.json` holds three seeds per type for review renders.
- Medium/distant versions of the new types: `kathkuni/lod_types.py` (same baked atlas + weights method as the house,
  whose own `lod.py` is unchanged).
- The gallery house is checked byte-identical against its V03 build (`test_types.py` pins its geometry hash).

```bash
python tools/blender/run.py tools/blender/build_all.py -- --config tools/blender/buildings.json --out assets-src/models/buildings [--only cottage_a] [--lod0-only]
python tools/textures/compress.py --models-only
python tools/blender/run.py tools/blender/render.py -- --glb assets-src/models/buildings/tower_a_lod0.glb --out docs/renders/v03b/geometry/tower --textured --views review
```

Farmhouse dressing (`kathkuni/farm.py`, user review 2 Dec 2026): `"farm": "garden"` adds three dry-stone terrace
beds stepping up the slope beside the house with rows of winter vegetables, a flagged path with steps and apple crates;
`"farm": "harvest"` hangs maize and chillies from the balcony rail and the rafters and puts pumpkins on the roof skirt.
Produce uses one `produce` material: the produce atlas (`kathkuni/produce.py` layout, painted by `kathkuni/produce_paint.py`, own work: crop picture cards with alpha, cabbage head and leaf, tilled soil with seedlings, a white cell) times a vertex colour from `geometry.PALETTE`; alpha cut-out (glTF MASK), both sides drawn. The garden's leafy crops are 2–3 crossed picture cards each, cabbages low-poly heads with cut-out leaves; `compress.py` turns the embedded atlas into KTX2 (ETC1S). `"animal_spot": true`
keeps a clear 3.0 m x 3.6 m space beside the byre for a cow and goats later (W11), marked by the `ANIMALS_01` anchor.

Slope-ready (user request 2 Dec 2026): every type continues its plinth stonework 1.5 m below the ground line
(`parts.FOOTING`) in plain textured courses, and stone steps, stairs, landings, bench legs, stair feet and the ground
props (firewood, hay, baskets, crates, pumpkins) get hidden footings, so on a slope everything runs into the ground and
nothing floats. Medium and distant versions carry the skirt as a plain box. `garden_slope` (default 0) turns the
kitchen-garden beds into terraces stepping down a hill falling away to the left of the house. Each variant in
`buildings.json` has a `slope_ready` note saying which side should face downhill (a note only).
`render.py --views demo --slope 0.18 --downhill front [--flat 6.05]` renders a model on a test slope.

`render.py --views review` frames any model (front and back three-quarter, above, both sides, under the eaves);
`--only-object LOD1` renders one version from a `_far` file.
