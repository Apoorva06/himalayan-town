# V03.5: gltf-transform and toktx: validation before install

Status: **approved by the user and installed on 1 Dec 2026** (the pre-install check below was written before approval). gltf-transform: `npm install --save-dev @gltf-transform/cli@4.5.1`. toktx: the installer needs admin rights, so it was not run; its files were extracted into `%LOCALAPPDATA%\Programs\KTX-Software.4.2in` with no admin rights (see `v03-compression-report.md`). Results and the choice: `v03-compression-report.md`.

## Why we need them

| Need | Today (measured) | With the tools |
|---|---|---|
| House LOD0 file (V03.6 budget ≤ 1 MB, shared textures excluded) | **1,692,272 bytes: fails.** Adding UVs (V03.3) grew it from 1,307,124 bytes | meshopt geometry compression (gltf-transform). Not measured yet |
| Graphics memory of shared textures | 1K JPEG decodes to RGBA: ≈5.3 MB per texture with mipmaps. The playground's default look loads 12 textures ≈ 64 MB; A/B with different textures ≈ 96 MB | KTX2 (Basis) stays compressed on the GPU, typically 4–8× less. Not measured yet |
| Budget "≤ 15 MB graphics memory per building design (≤ 5 MB with KTX2)" | Shared across all buildings, but still high for phones | Needed before phone testing (V07) |

Reference point without new tools: Blender's built-in Draco export of the same LOD0 is **254,656 bytes** (`tools/blender/build_all.py --variants`). Draco needs a decoder at runtime (shipped inside three.js, so no new npm package, but self-hosted under `public/decoders/` in V04.1). The spec chose meshopt (faster to decode, works with gltf-transform's other steps); the user may prefer either.

## @gltf-transform/cli 4.5.1 (npm, published 28 Sep 2026)

- **Licence:** MIT (its core, functions and extensions packages are MIT too).
- **Size:** the CLI is 0.44 MB, but it pulls in `sharp` (image resizing) with its Windows binary `@img/sharp-win32-x64` at 19.2 MB, plus `draco3dgltf`, `meshoptimizer`, `gltf-validator` (already installed) and its own core/functions/extensions (≈ 5.9 MB). Estimated total **≈ 30 MB in `node_modules`**, as a devDependency only. Nothing is added to the app bundle.
- **Licence note:** the `sharp` Windows binary bundles libvips under **LGPL-3.0-or-later**. That is fine for a build tool we don't ship, but it isn't on the asset allowlist, so it must never end up in `public/`.
- **Install (Windows):** `npm install --save-dev @gltf-transform/cli@4.5.1`, then run `npx gltf-transform --version`.
- **Use:** `npx gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress ktx2` (the KTX2 step calls `toktx`, below).

## KTX-Software 4.4.2 (`toktx`, published 4 Oct 2025, latest release)

- **Licence:** Apache-2.0 for the project's own files. Some bundled third-party parts carry other open-source licences (as its LICENSE.md says). It's a build tool only, and its output (`.ktx2` textures) is ours.
- **Size:** Windows installer `KTX-Software-4.4.2-Windows-x64.exe` is 6.4 MB.
- **Install (Windows):** download that installer from github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2, run it, and tick "Add to PATH". Then check with `toktx --version` in a new terminal. It's not an npm package; the version gets pinned in `tools/README.md` like Blender's.
- A Python wheel (`pyktx`) exists, but it only covers cp312 and our system Python is 3.10, so the installer is simpler.

## Plan once approved

1. Install both. Add a `tools/textures/compress.py` step (Python wrapper, standard library) that writes `.ktx2` next to the JPEGs, with a quality setting.
2. Keep compression **configurable** (off / on, quality level). Adopt it only after the VIS-08 side-by-side (uncompressed vs compressed screenshots, enlarged details, pixel-difference measure) and the user's approval.
3. Re-run V03.6 on the meshopt-compressed LOD0.
