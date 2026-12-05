# Moving the venues onto the shared material library (ML1 + ML2 textiles)

**When:** in V04, as each building enters the town, its venue switches to the library (one venue at a time, each checked
against its own screenshots). Until then the venues keep their own materials; nothing here changes them.

The library (`src/materials/`, data in `src/world/config/materials/catalogue/`) sets the **quality baseline**: real-world texture
scale, correct colour spaces, a chroma band that stops the orange-brown drift, anti-tiling, shared texture instances and one
definition of every glow. Each venue keeps its **personality** through per-venue overrides in
`catalogue/venues.json`, which the tests hold to fixed limits:

| Override | Allowed | Checked by |
|---|---|---|
| `tint` | any `#rrggbb`, but the result must stay in the material kind's chroma and luminance band | `rules.ts checkOverride` |
| `brightness` | x0.7 to x1.4 of the library value | same |
| `roughness` | x0.6 to x1.6 | same |
| `normalScale` | x0.5 to x1.5 | same |
| `tileMetres` | x0.5 to x2 | same |

Anything a venue needs beyond these is a sign it wants a new library material (ask), or the material is venue art (signs,
lettering, patterns), which stays in the venue.

## How a venue uses the library

```ts
import { initLibraryTextures, createTownMaterial, createEmissiveMaterial, createEmissiveLight, setGlowForLight } from '../../../materials';

initLibraryTextures(gl);                                    // once per renderer (KTX2; 'jpg' for comparisons)
const floor  = createTownMaterial('floorboards', { venue: 'mountain-table' });             // venue mapping + override
const beams  = createTownMaterial('deodar-aged', { venue: 'mountain-table', local: 'ceiling' }); // a specific local mapping
const letter = createTownMaterial('parchment', { colorMap: letterTexture(i) });           // venue canvas art on library paper
const tint   = createTownMaterial('wood-polished-walnut', { vertexColors: true });       // per-piece tone via vertex colours
const glow   = createEmissiveMaterial('window-glow', { vertexColors: true });
const lamp   = createEmissiveLight('lamp-flame');                                         // suggested PointLight, or null
setGlowForLight('twilight');                                                              // day 0.5, dusk 1, twilight 1.4, night 1.8
```

* Geometry UVs are in **metres** (as in the building kit). The library sets the repeat (`1 / tileMetres`); do not scale UVs per material.
* Materials and textures are cached: the same id + venue + override returns the same instance; a map shared by several
  materials (brass and wrought iron share `metal-worn`) is downloaded and uploaded once.
* Load on demand: `preloadLibraryMaps(texturesFor(venueMaterialIds('international-cafe')))` before the venue is shown;
  `disposeLibraryTextures()` when leaving the area. Sizes per venue: `docs/materials/CATALOGUE.md` (Venue load lists).
* Interior "inside" self-light (the venues' `INSIDE` / `WARM` emissive trick) is not part of a material. Keep it in the venue
  until interior lighting exists; add it with `material.emissive.set(...)` on a venue-owned clone only if still needed.

## Library props: `prepareLibraryProp` (every venue)

Every GLB prop from `public/assets/models/props/` goes through one helper after loading. It is where the town's material rules
live, so all venues get the same, cheap result:

```ts
import { prepareLibraryProp } from '../../../materials';
const gltf = await loader.loadAsync('/assets/models/props/lantern-kerosene.glb');
const report = prepareLibraryProp(gltf.scene, { litGlass: true });   // litGlass: a lit lamp's glass glows faintly warm
// report.replacedTransmission -> ['Lantern_01_brass']
```

**Rule 1: no transmission in town assets** (4 Dec 2026). A transmissive glass (`KHR_materials_transmission`, MeshPhysicalMaterial
`transmission > 0`) makes three.js render the whole scene again into a transmission buffer. The café measured it on the
kerosene lantern: 1,063 draw calls and 823k triangles with it, 565 and 426k without, about twice the frame time and multi-second
shader-compile stalls. The helper replaces such a material with a transparent MeshStandardMaterial (same colour, maps and
roughness; opacity 1 - 0.85 x transmission, at least 0.15; no depth write; optional faint lamp-flame emissive). Shared source
materials get one shared replacement. The asset audit (`npm run audit:assets`) fails on any GLB under `public/assets` that still
uses `KHR_materials_transmission`, so the fix should also be made at the source (re-export without the extension).

Text for `docs/assets/LIBRARY.md` (that file is not in the material-library worktree; add this line when it is committed):

> **No transmission in town assets.** Glass uses plain transparency (opacity, no depth write) and, for lit lanterns, a little
> emissive. `KHR_materials_transmission` renders the scene twice (measured 565 -> 1,063 draw calls); the asset audit rejects it and
> `prepareLibraryProp()` (src/materials/props.ts) replaces it at load time.

## International café (`src/world/buildings/internationalCafe/materials.ts`)

| Local | Today | Library id | Override (personality) |
|---|---|---|---|
| plaster | plaster-clay, `#e9dcc4` x0.9 | `plaster-mud` | tint `#e2dcd2`, brightness 0.9 (the old tint was at the band edge, s 0.13) |
| floor | timber-honey, `#c9a37a` x0.62 | `floorboards` | tint `#f0e4d6`, brightness 1.15 (real boards instead of veneer) |
| wood | timber-honey, `#d2b08a` x0.72 | `wood-polished-honey` | none |
| deck | timber-weathered, `#9a8670` x0.7 | `wood-weathered-exterior` | tint `#b4aca2`, brightness 0.8 |
| walnut | carved-wood, `#b08868` x0.8 | `wood-polished-walnut` | none (old tint C 0.08 was outside the band) |
| rock | rock-surface, `#9a968f` | `stone-rock` | brightness 1.2 |
| dark (iron) | flat `#1b1613`, metal 0.3 | `iron-wrought` | none |
| window_pane | flat `#ffe2b0`, opacity 0.2, self-lit | `glass-clear` | none: neutral glass, the warm read comes from `window-glow` behind it (user decision 3 Dec 2026; no warm-glass exception) |
| glow / glowDim | `WINDOW_GLOW` / `WINDOW_GLOW_DIM` | `window-glow` / `window-glow-dim` | per-venue `extras.windowGlow` -> `createEmissiveMaterial(id, { scale })`. The library glow is now warm amber after tone mapping (`#ff7f1e` x 1.1; the old `#ffb648` x 2.2 rendered cream), so drop any local boost first and compare |
| lamp | `#ffb347` x`lampGlow` | `lamp-flame` | `{ scale: extras.lampGlow / 2.4 }` |
| fire | `#ff7a1c` x2.6 | `fire` | none |
| fabric (cushions, seat pads) | flat colour x vertex colour | `cushion-upholstery` | palette colourway as tint (madder, indigo, moss, saffron, plum) |
| fabric (curtains, napkins) | flat colour | `linen-natural` | palette `natural` / `bleached` / `oat` |
| stays venue-owned | timber/carved/stone/slate exterior slots (kit look), snow, bank, painted, leaf/foliage/fir, water, signs, world map | | |

```ts
// before
floor: textured('floor', { set: 'timber-honey', emissive: WARM, emissiveIntensity: 0.4, normal: 1.2 }),
// after
floor: createTownMaterial('floorboards', { venue: 'international-cafe', vertexColors: true }),
```

## The Mountain Table (`src/world/buildings/mountainTable/materials.ts`, `surfaces.ts`)

| Local | Library id | Override |
|---|---|---|
| stone, stone_interior | `stone-wall` | interior brightness 1.0 |
| timber, timber_interior, ceiling | `deodar-aged` | interior brightness 0.66; ceiling tileMetres 2.4, brightness 0.7 |
| carved | `wood-polished-walnut` | roughness 0.62 (carving, not polished) |
| slate | `slate-roof` | tileMetres 2.2 (the venue's chosen scale) |
| floor | `floorboards` | none |
| wood | `wood-polished-honey` | none |
| walnut | `wood-polished-walnut` | tileMetres 1.2 |
| brass, copper, iron | `brass-antique`, `copper-aged`, `iron-wrought` | none (now textured: tarnish, dents, verdigris) |
| ceramic | `ceramic-glazed` | tint per piece |
| leather | `leather-aged` | none |
| paper | `parchment` | lettering via `colorMap` |
| window_pane | `glass-clear` | none |
| glow, fairy_lights, fire | `window-glow`, `fairy-lights`, `fire` | glow used 1.6, the standard is 2.2: `{ scale: 0.73 }` keeps today's look |
| fabric (`weaveTexture()`: cushions, upholstery) | `cushion-upholstery` | colourway tint per piece (keep the venue's vertex colours for tone variation) |
| blankets over the armchairs | `blanket-wool` | none |
| embroidered (`embroideryTexture()`) | `kashmiri-sozni` | none |
| rugs (`rugTexture(style)`, all styles) | `rug-dhurrie` (2.0 x 1.4 m), `rug-dhurrie-runner` (2.6 x 0.8), `rug-dhurrie-large` (3.6 x 2.6) | pick the size that fits the floor (no stretching); rug UVs in metres from a corner |
| rug fringes | `rug-fringe` + `createRugFringe([length, width])` | one merged mesh per rug, placed at the rug's corner like the rug itself |
| table runners | `linen-natural` | none |
| stays venue-owned | sheepskin (alpha-cut fleece), fir/pine, snow, icicles, painted, firebox, canvas art (signs, chess, ludo, cards, map) | |

The Mountain Table already uses standard materials for speed (surfaces.ts, 2 Dec 2026); the library keeps that approach, so the
migration does not change its frame rate. `surfaceColour()` and the per-material `UV` table are replaced by the library's
tint and tileMetres; the wood "swap" (grain along the piece) stays in the venue's geometry UVs.

## The Letter House, Chitthi Ghar (`src/world/buildings/chitthiGhar/textures.ts`)

All its textures are venue art (signs, lettering, flowers, vines, postcards; OFL fonts) and stay in the venue. What changes is
the material **under** the art:

```ts
const plank = createTownMaterial('wood-weathered-exterior', { colorMap: servicePlankTexture(i) }); // wood relief + roughness
const letter = createTownMaterial('parchment', { colorMap: letterTexture(i) });                   // paper fibre + roughness
const postbox = createTownMaterial('iron-wrought');
// the shawl (`shawlTexture()`): a wool ground and Kullu-style border bands on the two end strips
const shawl = createTownMaterial('wool-himalayan', { venue: 'chitthi-ghar', local: 'shawl (ground)', side: THREE.DoubleSide });
const shawlBand = createTownMaterial('kullu-shawl-border', { side: THREE.DoubleSide });   // strip UV v = 0..0.25 m
const deskCloth = createTownMaterial('linen-natural');
```

When `colorMap` is given the material is not cached and gets no anti-tiling (the art is not a tiling texture).

## Kashmiri hall and kahwa courtyard (`tools/blender/kashmiri_courtyard.py`, concept stage)

The Blender concept uses 30 flat/noise materials. When it becomes a game venue:

| Blender material | Library id | Override |
|---|---|---|
| walnut / walnut_dark / walnut_light | `wood-polished-walnut` | brightness 0.8 / 0.58 / 1.1 |
| brass | `brass-antique` | none |
| antique_gold | `brass-antique` | tint `#d4b06c`, roughness 0.45 |
| copper | `copper-aged` | none |
| black_metal | `iron-wrought` | none |
| plaster | `plaster-lime` | none |
| stone0..3 | `stone-rock` | vertex colours for the four tones |
| glass | `glass-clear` | none |
| window_glow, window_dim*, lamp_glow, bulb | `window-glow`, `window-glow-dim`, `lamp-flame`, `fairy-lights` | |
| carpet (procedural image) | `rug-kashmiri-pile-large` (3.6 x 2.6 m) | the hall is a big room: the large carpet, not a repeated medium one; `rug-kashmiri-pile-runner` is available for an aisle |
| carpet_fringe | `rug-fringe` + `createRugFringe([3.6, 2.6])` | none |
| crimson / ivory / winter_blue (cushions) | `wool-himalayan` | tint = the palette colourway (`crimson`, `ivory`, `winter-blue`) |
| embroidered panels, shawls on display | `kashmiri-sozni` | none |
| crimson_dark (cushions) | `wool-himalayan` | tint `#5a0d1b`, brightness 0.8: the named band exception `crimson-dark` (approved 4 Dec 2026; measured C 0.10, s 0.35, at the band's edge) |
| stays venue-owned | pinjrakari and khatamband (pattern art over `wood-polished-walnut`); chinar, leaves, deodar, peak; kahwa, ink | |

For Blender bakes, export the library values with the material: tint x brightness as base colour, roughness factor x the ORM
mean, and the same texture files (`public/assets/textures/<set>/`).

## Houses (building kit)

Unchanged in ML1: the kit keeps `library.json`, the approved Heritage House look (deodar on `timber-weathered` at 5.4 m, user decision 3 Dec 2026) and the playground's surface shader. Its `WINDOW_GLOW` (`#ffb648` x 2.2) differs from the library's warm-amber standard until V04 adopts it. The
mapping in `venues.json` (`houses`) documents which library material each kit slot corresponds to, so new kit parts and LOD
bakes can use the library. Interior blankets and rugs for houses (future) map to `blanket-wool` and `rug-dhurrie`.

## Duplicates resolved

| Defined in | Glass | Window glow | Fire | Lamp | Iron | Fairy lights | Brass/copper | Ceramic / leather / paper | Floor |
|---|---|---|---|---|---|---|---|---|---|
| Café | own | own (+dim) | own | own | own | - | - | - | veneer |
| Mountain Table | own | own (1.6) | own | - | own | own | own (flat) | own (flat) | veneer |
| Kashmiri (Blender) | own | own (+dim) | - | own | own | own (bulb) | own (flat) | - | - |
| **Library** | `glass-clear`, `glass-frosted` | `window-glow`, `window-glow-dim` | `fire` | `lamp-flame`, `candle-flame` | `iron-wrought` | `fairy-lights` | `brass-antique`, `copper-aged` | `ceramic-glazed`, `leather-aged`, `parchment` | `floorboards` |

Textiles (phase 2, ML2) resolve the second group of duplicates:

| Defined in | Weave / fabric | Rugs | Embroidery | Shawl | Cushions |
|---|---|---|---|---|---|
| Café | flat `fabric` | - | - | - | flat `fabric` |
| Mountain Table | canvas `weaveTexture()` | canvas `rugTexture()` | canvas `embroideryTexture()` | - | `weaveTexture()` x colour |
| Chitthi Ghar | - | - | - | canvas `shawlTexture()` | - |
| Kashmiri (Blender) | flat crimson/ivory/blue | procedural `carpet()` | - | - | flat colours |
| **Library** | `linen-natural`, `cotton-soft`, `wool-himalayan` | `rug-dhurrie`, `rug-kashmiri-pile` | `kashmiri-sozni` | `wool-himalayan` + `kullu-shawl-border` | `cushion-upholstery`, `blanket-wool` |

Rugs (4 Dec 2026): three sizes per design (runner 2.6 x 0.8, medium 2.0 x 1.4, large 3.6 x 2.6 m), each its own drawing at real motif
spacing, all ending in the shared fringe:

```ts
import { createRugFringe, createTownMaterial } from '../../../materials';
const rug = new THREE.Mesh(rugGeometry /* UVs 0..3.6 x 0..2.6 m from a corner */, createTownMaterial('rug-kashmiri-pile-large'));
const fringe = new THREE.Mesh(createRugFringe([3.6, 2.6], { seed: 7 }), createTownMaterial('rug-fringe', { side: THREE.DoubleSide }));
fringe.position.copy(rug.position); fringe.rotation.copy(rug.rotation);
```

The Kashmiri embroidery (`kashmiri-sozni`) is now stitched, not printed: satin fills that follow each motif, aari chain-stitch
outlines, raised relief, silk-low roughness on the stitches and a MeshPhysical sheen (the only textile on MeshPhysical).

All textile geometry follows the same rule as the rest of the library: UVs in metres. For cloth seen from both sides pass
`side: THREE.DoubleSide`. Rugs: UVs from 0 at one corner to 2.0 x 1.4 at the other. Migration of all venues is planned for V04.
