# V03.5: compression comparison and choice (1 Dec 2026)

Tools (user approved 1 Dec 2026): `@gltf-transform/cli` 4.5.1 (npm devDependency) and KTX-Software 4.4.2 `toktx`.

**toktx install without admin:** the official installer asks for administrator rights (`requireAdministrator` in its manifest), so it was **not run**. Its files (`toktx.exe`, `ktx.exe`, `ktx.dll`) were extracted from the installer (signature checked: valid, The Khronos Group Inc) into the per-user folder `%LOCALAPPDATA%\Programs\KTX-Software\4.4.2\bin`. There was no UAC prompt and nothing was added to PATH. `tools/textures/compress.py` finds it there or through `TOKTX`.

Measured on the Dell (Iris Xe, Chrome headless with D3D11, dev server on localhost). House `house_2f_a`, Heritage House look (5 texture sets × 3 maps = 15 textures). Pixel difference = % of pixels whose largest colour channel changes by more than 10%, and the mean absolute difference (0–255), against the original, at the same camera.

## Comparison

| Variant | House models (LOD0 + far + weights), gzip | Heritage textures | Texture GPU memory | LOD0 load+decode | Textures ready | Close / medium / distant difference |
|---|---|---|---|---|---|---|
| Original (GLB + JPEG) | 1,620,805 B | 4,289,125 B (JPEG) | 80.0 MB (RGBA8) | 165 ms | 589 ms | (reference) |
| Draco (Blender) + JPEG | 1,318,671 B (LOD0 233,803) | 4,289,125 B | 80.0 MB | 242 ms | 540 ms | 0.07% / 0.5 · 0.01% · 0% |
| meshopt + JPEG (geometry only) | 1,186,631 B (LOD0 303,478) | 4,289,125 B | 80.0 MB | 181 ms | 718 ms | 0.08% / 0.21 · 0.02% / 0.11 · 0.01% |
| meshopt + KTX2 ETC1S, UASTC normals | 1,186,631 B | 7,350,892 B | 20.0 MB (BC7) | 165 ms | 901 ms | 0.10% / 1.20 · 0.02% · 0.01% |
| **meshopt + KTX2 ETC1S everywhere (chosen)** | **1,186,631 B** | **3,415,480 B** | **20.0 MB (BC7)** | **159 ms** | **775 ms** | **0.11% / 1.43 · 0.02% / 0.22 · 0.01% / 0.05** |
| meshopt + KTX2 UASTC everywhere | 1,186,631 B | 14,161,307 B | 20.0 MB (BC7) | 162 ms | 1,086 ms | 0.08% / 0.61 · 0.02% · 0.01% |

All 11 sets: JPEG 9,554,537 B → ETC1S 7,262,136 B (UASTC 30,216,068 B). LOD0 alone: 1,692,272 B → **564,820 B** with meshopt (V03.6 limit 1,048,576: **pass**). Far version: 1,403,636 B → 740,260 B (meshopt + its atlas in KTX2 UASTC). After the V03.14 gallery fix: LOD0 560,504 B, far 735,624 B (the comparison above was measured before the fix).

Frame rate held 58–60 fps in every normal view for both the original and compressed assets (see TESTING_BOOK §13). In the A/B split view (each frame drawn twice), the original managed 41 fps and the compressed 57.

Evidence: `docs/renders/v03-compression/` (`*_close.png`, `*_medium.png`, `*_distant.png`, `results*.json`, `sizes.json`, `perf.json`). These are local, not in git.

## Choice and why

- **Geometry: meshopt** (`gltf-transform meshopt --level high`). It's the closest to the original (mean difference 0.21 vs Draco's 0.50) and decodes faster than Draco (≈160–180 ms vs 242 ms). It cuts LOD0 by 67% and passes the 1 MB budget. Draco downloads about 70 KB smaller per house (gzip); that is the only point in its favour.
- **Textures: KTX2 ETC1S for every map.** This is the only KTX2 option that cuts **both** download (−20%) **and** graphics memory (−75%, 80 → 20 MB). UASTC normal maps were expected to be worth it, but they are 2.6× larger to download than ETC1S normals (and 2.7× the JPEGs), and their visual gain wasn't measurable here (mean difference 1.20 vs 1.43 out of 255; no visible difference in side-by-side close-ups). The far version's atlas stays UASTC (fine window bars and lattice).
- **Cost:** textures take about 0.2 s longer to become ready on localhost (browser transcoding).

**Configurable:** `src/world/config/compression.json` (`enabled`, geometry method/level, encoding and quality per map). Switching a map to `uastc`, or raising `etc1sQuality`/`etc1sLevel`, needs no code change. The playground's **Assets** control switches between the original and compressed files live for side-by-side checks (VIS-08).

**Validator:** compressed LOD0 has 0 errors, 0 warnings. The far file has 0 errors and 4 warnings: the validator build we have (2.0.0-dev.3.10) doesn't recognise the `image/ktx2` type of the standard KHR_texture_basisu extension.
