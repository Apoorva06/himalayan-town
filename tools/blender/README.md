# Blender tools

**Pinned version: Blender 5.2 LTS** (checked with 5.2.5, build `5f2fd03c4701`, on 30 Nov 2026). Free and open source, from blender.org. Scripts use Blender's own Python, not the system Python.

Run from the project root:

```bash
python tools/blender/run.py tools/blender/hello.py -- --out assets-src/models/hello.glb
```

`run.py` looks in the default Windows install folder, then `PATH`. Set `BLENDER` to the full path of `blender.exe` to override.

Check an exported file with the official Khronos validator: `npm run validate:glb -- path/to/file.glb`.
