# Sketchfab downloads for the shared asset library

Date: 2 December 2026. For: the International café visual pass (v5); every model goes into the **town-wide library**, so other venues can reuse it.

**10 recommended** (approved in principle) and **2 optional alternatives**. (An earlier message said "12 recommended"; the correct count is 10.)
All 12 were listed as **CC Attribution 4.0** (CC-BY) by the Sketchfab API on 2 Dec 2026. CC-BY means: free to use and change, as long as we credit the author. The credit goes into `public/assets/ATTRIBUTION.md` (generated) and the credits screen.

## How to download (about 2 minutes each)

1. Sign in to Sketchfab with a **free** account (no payment needed; sign up at sketchfab.com if you do not have one).
2. Open the link, check the licence line under the model says **"CC Attribution"** (if it says anything else, skip it and tell me).
3. Click **Download 3D Model**. Under **Autoconverted format**, choose **glTF** (the `.zip`, *not* "Original format" and *not* USDZ). If a **GLB** option is shown, GLB is equally good.
4. Save the file **unchanged** (do not unzip, do not rename) into:
   `himalayan-town/assets-src/library/_downloads/`
   (create the folder if needed; `assets-src` is for source files and is not shipped to the browser.)
5. Tell me when they are there. I will check each file, record the licence snapshot, cut the textures to 1K, simplify, compress, and add the manifest and credit entries.

Big ones: some have 4K or 8K source textures (up to 149 MB). That is expected: the shipped versions will be about 0.2–1 MB each.

## The list

| # | Library id (our name) | Sketchfab title | Author (credit) | Link | Triangles | Download size |
|---|---|---|---|---|---|---|
| 1 | `chair-bentwood` | Thonet nº14 (classic No. 14 bentwood café chair) | Alba Gonzalez | [open](https://sketchfab.com/3d-models/thonet-no14-8fadb3165a874c36993a39d4704c897d) | 1,680 | 21.5 MB |
| 2 | `chair-ladderback` | Cafe Chair | nandana.sethu.10 | [open](https://sketchfab.com/3d-models/cafe-chair-e1c2457c404942c7ae3d0b15db5b10d3) | 2,360 | 18.7 MB |
| 3 | `table-round-darktop` | Weathered Round Table Metal Top & Wooden Legs | Nikoleta.Zhecheva | [open](https://sketchfab.com/3d-models/weathered-round-table-metal-top-wooden-legs-6cd4d2509f2b4e4ea97d8f6a93c94c43) | 574 | 77 MB |
| 4 | `table-round-plank` | Round Table | James.Moore | [open](https://sketchfab.com/3d-models/round-table-54102629bec34474aca394044e18a231) | 5,472 | 14.3 MB |
| 5 | `piano-upright` | Brown Cherry Wood Upright Piano | Glowbox 3D | [open](https://sketchfab.com/3d-models/brown-cherry-wood-upright-piano-ae0529d9da834820b8a9c30ec0b6228f) | 3,604 | 1.7 MB |
| 6 | `stove-iron` | Iron Woodstove | Snomss | [open](https://sketchfab.com/3d-models/iron-woodstove-060914f6c2f84a2094ddd20fb12efc96) | 3,020 | 2.6 MB |
| 7 | `glass-chai` | Indian Tea Glass ( Chai ) | bhagathgoud | [open](https://sketchfab.com/3d-models/indian-tea-glass-chai-bc87e1579d544bbd9f7d132095e40e3d) | 56,016 | 3.0 MB |
| 8 | `kettle-enamel` | Old Soviet teapot (white enamel, flowers) | Amagitsune | [open](https://sketchfab.com/3d-models/old-soviet-teapot-9b087673052446299e6decda222a42da) | 1,971 | 7.3 MB |
| 9 | `books-variety` | Variety of Books | Spookyghostboo | [open](https://sketchfab.com/3d-models/variety-of-books-9ecd80af3b7e4cd59efb4c141511a55b) | 780 | 2.6 MB |
| 10 | `pendant-brass-dome` | Nautical Pendant Lamp | Mostly Quads | [open](https://sketchfab.com/3d-models/nautical-pendant-lamp-4d5b4f8785bc43ad88cb7dbea94c0622) | 4,826 | 5.7 MB |
| 11 *(optional)* | `piano-upright-vintage` | Vintage Upright Piano (with bench) | Zack_Hawley | [open](https://sketchfab.com/3d-models/vintage-upright-piano-535d2c6465d243c4a17dd87650fa2c88) | 10,834 | 17.3 MB |
| 12 *(optional)* | `pendant-stained-glass` | Meiji Retro Stained Glass Pendant Lamp | suzuart | [open](https://sketchfab.com/3d-models/meiji-retro-stained-glass-pendant-lamp-ccd8c4fce32d4d548f43eb893eddc2c7) | 2,752 | 9.3 MB |

Already in the shared library (no download needed): the grey armchair (`armchair-upholstered`), brass diya lantern (`lantern-brass`), oil lamp, brass pot, porcelain tea set and a round table. They were added by another venue on 2 Dec 2026 from Poly Haven (CC0). The remaining CC0 picks (green armchair, throw pillows, iron lantern chandelier, wooden lantern, mossy rocks, tree stump, fir sapling, and the ambientCG surfaces) need no account and I download them myself.

Brand note: the chair is listed under its maker's name on Sketchfab; in the town it is called "No. 14 bentwood chair" (a design from 1859, no logos). No other brands appear.

## Kashmiri venue (added 3 December 2026)

Same steps and folder as above (`assets-src/library/_downloads/`). Licence checked with the Sketchfab API on 2 Dec 2026:
**CC Attribution 4.0**. Approved by the user on 2 Dec 2026 (reference gallery `docs/visual-references/shared-assets`, #52).

| # | Library id (our name) | Sketchfab title | Author (credit) | Link | Triangles | Note |
|---|---|---|---|---|---|---|
| 13 | `samovar-kashmiri` | Samovar | pixelsbyzuhaib | [open](https://sketchfab.com/3d-models/samovar-db4fbe60c7f04742945b3a34b2caf952) | 286,958 | Modelled by a Kashmiri artist from a family samovar. **Optional (4 Dec 2026):** download needs a signed-in account, so the venue now uses an own-work samovar (`tools/blender/props/samovar.py`, about 2,400 triangles, engraving in textures). Download this only if the user wants to swap it in. Licence checked 4 Dec 2026: CC Attribution (credit pixelsbyzuhaib). |
