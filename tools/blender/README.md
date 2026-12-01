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
