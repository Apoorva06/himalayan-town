# Moving the venues onto the shared material library (ML1)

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
| window_pane | flat `#ffe2b0`, opacity 0.2, self-lit | `glass-clear` | none: the warm read comes from `window-glow` behind the glass (see open question 2) |
| glow / glowDim | `WINDOW_GLOW` / `WINDOW_GLOW_DIM` | `window-glow` / `window-glow-dim` | per-venue `extras.windowGlow` -> `createEmissiveMaterial(id, { scale })` |
| lamp | `#ffb347` x`lampGlow` | `lamp-flame` | `{ scale: extras.lampGlow / 2.4 }` |
| fire | `#ff7a1c` x2.6 | `fire` | none |
| stays venue-owned | timber/carved/stone/slate exterior slots (kit look), snow, bank, painted, fabric (phase 2), leaf/foliage/fir, water, signs, world map | | |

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
| stays venue-owned | embroidered, fabric, sheepskin (phase 2), fir/pine, snow, icicles, painted, firebox, all canvas art (weave, rugs, signs, chess, ludo, cards, map) | |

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
| stays venue-owned | crimson, ivory, winter_blue, carpet, fringe (phase 2 textiles); pinjrakari and khatamband (pattern art over `wood-polished-walnut`); chinar, leaves, deodar, peak; kahwa, ink | |

For Blender bakes, export the library values with the material: tint x brightness as base colour, roughness factor x the ORM
mean, and the same texture files (`public/assets/textures/<set>/`).

## Houses (building kit)

Unchanged in ML1: the kit keeps `library.json`, the approved Heritage House look and the playground's surface shader. The
mapping in `venues.json` (`houses`) documents which library material each kit slot corresponds to, so new kit parts and LOD
bakes can use the library, and `WINDOW_GLOW` is the same value in both (a unit test checks it).

## Duplicates resolved

| Defined in | Glass | Window glow | Fire | Lamp | Iron | Fairy lights | Brass/copper | Ceramic / leather / paper | Floor |
|---|---|---|---|---|---|---|---|---|---|
| Café | own | own (+dim) | own | own | own | - | - | - | veneer |
| Mountain Table | own | own (1.6) | own | - | own | own | own (flat) | own (flat) | veneer |
| Kashmiri (Blender) | own | own (+dim) | - | own | own | own (bulb) | own (flat) | - | - |
| **Library** | `glass-clear`, `glass-frosted` | `window-glow`, `window-glow-dim` | `fire` | `lamp-flame`, `candle-flame` | `iron-wrought` | `fairy-lights` | `brass-antique`, `copper-aged` | `ceramic-glazed`, `leather-aged`, `parchment` | `floorboards` |

Rugs and fabric (drawn in the café and the Mountain Table, carpets in the Kashmiri concept) are phase 2: the textile schema is
in `catalogue/textiles.json` and `src/materials/types.ts` (`TextileDef`).
