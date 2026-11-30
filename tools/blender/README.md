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
python tools/blender/run.py tools/blender/render.py -- --glb assets-src/models/buildings/house_2f_a_lod0.glb --out docs/renders/v02
```

- `buildings.json` lists variants; each may override any value in `kathkuni/params.py` (unknown names are rejected).
- `kathkuni/house.py` builds the house; `lod 1` merges or drops fine detail.
- Plain colours only. Textures and UVs come in V03.
- Design sources: the approved photos and the user's reference PDF (double-beam walls with cross-ties, corner stones, small lower openings, upper wrap-around gallery, flared slate roof). Reference only; nothing is copied into the model as an image.
