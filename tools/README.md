# Project tools

Python 3.10+, standard library only. Nothing to install.

```bash
python tools/audit/check_assets.py                      # audit public/assets
python tools/audit/check_assets.py --write-attribution  # after editing the manifest
npm run test:audit                                      # fixture tests for the audit
```

Optional clean environment: `python -m venv .venv`, activate it (`.venv\Scripts\activate` on Windows), then `pip install -r tools/requirements.txt`.

## Asset folders

| Folder | Contents | In git? |
|---|---|---|
| `assets-src/<kind>/` | Raw downloads, recordings, `.blend` files, full-size textures. Never served. | No (back it up yourself) |
| `assets-src/licences/` | Saved copies of licence pages | No |
| `public/assets/<kind>/` | Processed files the app serves | Yes |

## Adding an asset

1. Check the licence on the asset's own page. Allowed: CC0-1.0, CC-BY-4.0, OFL-1.1 (fonts only), own work, Pixabay Content License, Mixamo terms (inside a model only). Everything else is blocked, including NC, ND, share-alike, editorial and unknown.
2. **Licence snapshot:** save the asset's licence page (print to PDF) as `assets-src/licences/YYYY-MM-DD_<asset-id>.pdf`, and record the URL in the manifest's `source`.
3. Put the raw file in `assets-src/` and the processed file in `public/assets/`.
4. Add an entry to `public/assets/assets.manifest.json`:

```json
{ "id": "stone-wall-01", "file": "textures/stone-wall-01.ktx2", "kind": "texture",
  "source": "https://…", "author": "…", "license": "CC0-1.0", "addedOn": "2026-11-30" }
```

Optional fields: `attributionText` (required for CC-BY), `modifications`, and `budget`. Models need `budget` (`building`, `house-detailed`, `landmark-detailed` or `avatar`; props use `building`. `house-detailed` is only for the nearby version of a detailed house, with a simpler version shown farther away), and so does audio (`audio-oneshot` or `audio-bed`). Limits are in `audit/budgets.json`.

5. Run the audit with `--write-attribution`.

The audit checks records, not truth: it cannot confirm that a stated licence is correct. That is what steps 1 and 2 are for.

## Textures (V03)

```bash
python tools/textures/fetch.py --snapshots                 # Poly Haven -> assets-src/textures/raw (+ licence PDFs via Chrome)
python tools/blender/run.py tools/textures/process.py      # 2K + 1K, ORM packing (Blender's Python and numpy)
python tools/textures/manifest.py                          # manifest entries for public/assets/textures
python tools/audit/check_assets.py --write-attribution
```

Compression (V03.5): `python tools/textures/compress.py` writes `.ktx2` next to the JPEGs and meshopt-compressed house models into `assets-src/models/buildings/compressed/`. The settings are in `src/world/config/compression.json`; `--profile etc1s|etc1s-all|uastc` writes comparison variants to `assets-src/compare/`. It needs **KTX-Software 4.4.2** (`toktx`). Without admin rights: download `KTX-Software-4.4.2-Windows-x64.exe` from the GitHub release, don't run it, and extract `toktx.exe`, `ktx.exe` and `ktx.dll` into `%LOCALAPPDATA%\Programs\KTX-Software.4.2in` (or set `TOKTX` to `toktx.exe`). Running the installer instead also works but asks for admin rights.

The set is listed in `textures/textures.json`. Image processing runs inside Blender because the standard library cannot decode JPEG and nothing new needs installing.

## Material Playground (developer only)

`npm run dev`, then open `/?playground=1`. It loads `assets-src/models/buildings/house_2f_a_lod0.glb` (build it first, see `blender/README.md`) and the 1K textures. Production builds don't include it.
