# International Café: visual-quality pass (v5) — audit, asset shortlist and plan

Date: 2 December 2026. Status: **for your approval. Nothing downloaded into the app, nothing built.**
Shortlist gallery: [shortlist/index.html](shortlist/index.html) (open in a browser; data in [shortlist.json](shortlist/shortlist.json), rebuilt by `tools/cafe/asset_shortlist.py`).

Scope (as you asked): same location, architecture, large windows, balcony, stream, piano and layout. No changes to multiplayer, navigation, other venues or the town map. Every new object takes the **same footprint** as the piece it replaces, so collision, seat positions and the walking tests do not change.

## 1. Audit of what is there now

The shell (stone, timber, gallery, roof) is the Blender Kath-Kuni model from v4. Almost everything **inside and around** it is built in code from boxes and cylinders (`src/world/buildings/internationalCafe/build.ts`).

### Built from primitive shapes

| Object | Now | Problem |
|---|---|---|
| 16 chairs + 10 balcony chairs | 5–7 boxes each (slab seat, square sticks, flat board back) | Read as toy furniture; all identical |
| 2 armchairs | Fabric-coloured boxes | No cushions, no arms worth the name |
| 6 tables + 5 balcony tables | Cylinder top, cylinder stem, disc foot | Mechanical; all identical |
| Piano | 4 dark boxes and a cream strip | No legs, keys, lid or panels |
| Bukhari | 3 cylinders, a flat orange box as "fire", a flue | No door, no visible flame, no iron detail |
| Chai counter, kettles, mortar | Boxes and cylinders | Kettles are plain cans |
| Cup wall, stove shelves | Boxes with cylinder jars | Mechanically repeated |
| Bookshelves | One solid box with flat coloured boxes as books | A painted block, not a bookcase |
| Cups, books, shawls | Cylinders and thin boxes | Shawls are rigid tilted slabs |
| Pendant lamps (7) | A cord and a cream cylinder | Blown-out white drums |
| Balcony blankets | Tilted boxes | Rigid |
| Stream rocks, bridge abutments | Boxes / low-poly lumps with the rock texture | Obviously geometric |
| Potted firs, planters | Crossed cards with hand-drawn sprigs | Flat, drawn look up close |

### Repetitive or unrealistic textures

- **Walls**: the shared clay-plaster texture, tinted cream, but under orange light it reads tan-brown.
- **Floor** (timber texture × `#c9a37a` × 0.62) and **furniture** (`#d2b08a` × 0.72) are nearly the same orange-brown, so furniture melts into the floor.
- **Ceiling**: dark timber, so the room is a brown box from every side.
- **Fabrics**: flat colours on a tiled texture, no weave.
- Every chair, table, cup and lamp is a copy of the same object at the same angle.

### Proportions

- Chair legs (4 cm square) and seat slabs (5 cm) are toy-like; real bentwood or ladder-back chairs have shaped 2–3 cm members.
- The armchairs are boxes the size of a chair with no seat depth.
- The piano is the right size (1.55 × 0.65 × 1.3 m) but has no keyboard overhang or legs.
- The pendant shades are wide flat drums hung low (2.2 m).
- Measured against the new 1.75 m avatar, the doors (2.45 m), table height (0.74 m) and seat height (0.45 m) are right.

### Lighting and materials

- **Everything indoors is lit orange.** There are two point lights: the fire (`#ff8a3c`, 16) and the room light (`#ffc98a`, 11). The town's sky light is warm too (`#ffcf9e`). So all surfaces shift red, whatever their own colour.
- **There is one layer of light, from two points.** There is no soft fill, no light pools under the lamps, and no shadows or contact darkening (the town has shadows off). Furniture looks pasted onto the floor.
- **The lamps look bright but give no light.** The shades are blown-out emissive white; they don't light the tables under them.
- **Roughness is uniform.** Wood, fabric, iron and ceramic all have similar roughness, so nothing reads as polished or matte.

## 2. Asset shortlist (summary; previews in the gallery)

I reviewed 53 candidates from Poly Haven (CC0), ambientCG (CC0) and Sketchfab (CC-BY 4.0, downloadable only), and recommend 29. Triangle counts are the sources' own figures. "Web" is the plan after simplifying and compressing.

| # | Priority | Recommended | Licence | Source tris → web |
|---|---|---|---|---|
| 1 | Chairs and tables | No. 14 bentwood café chair (indoors) · ladder-back café chair (balcony) · dark-top round table (indoors) · weathered plank round table (balcony) | CC-BY | 1.7k · 2.4k · 0.6k · 5.5k → 2k |
| 2 | Upholstered | Green armchair + grey armchair (by the bukhari) · throw-pillow mesh re-covered in our own Kullu wool. *Optional:* grey sofa (needs a layout change) | CC0 | 4.2k · 5.6k · 6.4k → 1.5k |
| 3 | Piano | Cherry-wood upright, toned to walnut | CC-BY | 3.6k |
| 4 | Stove | Iron wood stove (bukhari shape) + our own fire window, flame cards and ember glow | CC-BY | 3k |
| 5 | Cups and kettles | Indian chai glass · white floral enamel kettle · porcelain tea set · brass pot | CC-BY / CC0 | 56k → 0.6k · 2k · 40k → 4k · 3.8k |
| 6 | Shelves and books | Walnut shelving modelled to the 2.4 × 0.35 m slot (no download fits) · varied real books | own / CC-BY | ~1.5k · 0.8k |
| 7 | Rugs and textiles | Our own Kullu / Tibetan-style rugs and covers in cream, sage and charcoal · wool textures (beige carpet, grey and white weaves) | own / CC0 | flat meshes |
| 8 | Snow vegetation | Poly Haven fir sapling rendered into tree cards (impostors) in Blender · tree stump | CC0 | 433k → ~200 per tree · 41k → 3k |
| 9 | Lights | Brass dome pendants ×7 · one iron lantern chandelier · brass diya lanterns (tables, balcony) · wooden lanterns (door, bridge) | CC-BY / CC0 | 4.8k → 2k · 6k · 12.7k → 3k · 8.3k → 3k |
| 10 | Rocks | Two mossy rock sets (moss toned down, snow from our shader) | CC0 | 63k / 58k → ~6k each |
| — | Surfaces | Lime plaster (walls), worn floorboards toned walnut, whitewash for ceiling boards | CC0 | — |

**Rejected, and why:**
- The black leather sofa and tufted chair: too formal.
- The white painted chair: clashes with walnut.
- The rusty barrel stove: reads as junk.
- The Persian pictorial carpet: busy, and from another culture.
- Both stylised snowy-tree packs: cartoonish.
- The orange parquet floor.
- The Poly Haven bookcase: too deep for the slot.

**Licences and attribution:**
- **CC0 (Poly Haven, ambientCG):** no conditions.
- **CC-BY 4.0 (Sketchfab):** free to use. We credit each author in `ATTRIBUTION.md` (generated by the asset audit) and on the credits screen. Each file gets its `assets.manifest.json` entry, as always.
- **Brand names:** none are used (for example, "No. 14 chair", not the maker's name).
- **Downloading:** Sketchfab needs a free account (see decisions).

## 3. Improvement plan (in order; each step reviewed with before/after shots)

### Step 1: palette and surfaces (no new models)

- **Walls:** lime plaster `#ece3d2`.
- **Floor:** walnut boards `#5b4331`, darker and cooler than the furniture so the two separate.
- **Furniture:** natural walnut `#6e4f38`, with varied roughness (oiled tops shinier, legs matte).
- **Ceiling:** light boards `#d9cdb8` between the existing dark beams.
- **Fabrics:** oatmeal and warm grey wool.
- **Accents:** muted sage `#7d8a6a` and deep pine `#3f5446` (one armchair, cushions, rug borders), brass `#b08a4a`, charcoal iron `#2d2b2a`.
- Each has a slider in the Material Playground's café panel.

### Step 2: layered lighting (not brighter emissives)

1. **Base: baked light.** Render the room's soft bounce light and contact shadows in Blender into one light-map texture for the floor, walls and ceiling. It's free at runtime, and it's how the performance rules ask us to light static rooms.
2. **Fill: neutral-warm.** Retune the café's room light to about 3000 K (`#ffd9b0`), and reduce the orange sky light's effect indoors. Then cream reads as cream.
3. **Key: pools under the pendants.** Baked into the light map, plus a soft glow on each brass shade. The shades stop being white drums.
4. **Fire.** The stove's light stays orange and flickers, but becomes the accent, not the whole room. You see the fire through the stove window (animated flame cards, embers).
5. **Accents:** diya lanterns on tables with small flame glows; the chandelier; warm windows seen from outside.
6. **Contact shadows:** one shared soft shadow texture under each chair, table and armchair, so nothing floats.
7. **Budget:** still the café's **2** real lights (the town stays at 8 of 8).

### Step 3: hero models (shortlist picks)

**Pipeline**, using tools we already have (no new dependency):
1. Download.
2. In Blender, set the real size and fit each model to its existing footprint; check it against the 1.75 m avatar; remove hidden faces.
3. Simplify with `gltf-transform` (meshopt): textures to 1K (512 for small props) in KTX2, meshes compressed.
4. Add manifest and attribution entries.
5. **Instancing**: all 16 chairs draw as one object, as do the 5 balcony tables, 7 pendants and the cups.
6. **Distance versions**: beyond about 25 m only the window view matters, so small props hide and the furniture swaps to a simpler version.

The custom pieces (counter, shelving, cup wall, stream-bay plank table) are rebuilt in Blender with bevels, panels and real textures, in the same craft as the shell.

### Step 4: outside (vegetation, rocks, lanterns)

- The fir cards are replaced by impostors rendered from the CC0 fir sapling.
- Mossy rocks go along the banks and the bridge ends; wooden lanterns at the door and on the bridge.
- The snow on all of them comes from the existing snow shader.

### Budgets (targets to measure, not results)

| | Now | Target |
|---|---|---|
| Café interior triangles | ~25k (primitives) | ≤ 120k drawn (instanced) |
| Café draw calls when inside | ~45 | ≤ 70 |
| Extra download | 0 | ≤ 6 MB, loaded only when you are near the café |
| Real lights | 2 | 2 |
| Texture memory | — | ≤ 12 textures at 1K (KTX2) |

Measured on your Dell laptop first, as CLAUDE.md asks; any loss of quality goes back to you with before/after images.

### Not touched

Multiplayer and networking, navigation and collision, seat positions, other venues, the town map, the café's position and the shell's architecture.

## 4. Decisions for you

1. **Shortlist.** Approve the recommended picks, or swap in any alternatives from the gallery.
2. **Sofa.** Keep two armchairs by the bukhari (layout unchanged), or swap them for the grey sofa (changes the seating plan)?
3. **Sketchfab downloads** (12 recommended models are there). The site needs a free account to download. Either:
   - **(a)** you download the listed files yourself (I give you the exact list), or
   - **(b)** you create a free account and give me its API token for this task.
4. **Palette.** Approve the proposed colours (swatches at the end of the gallery).
5. **Order.** Start with steps 1–2 (palette and lighting: the biggest visible change, with no downloads) while the downloads are sorted out?
