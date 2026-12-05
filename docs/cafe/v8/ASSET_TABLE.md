# International Café: asset integration table (sitting-room prototype, round 1)

Date: 4 December 2026.

**Status meanings**
- **Model:** a real library model replaced the placeholder.
- **Built:** joinery or architecture made in the café's own code, because no library model fits.
- **Placeholder:** still waiting for a model.
- **Not started.**

**Costs**
- **Triangles:** per copy, from `tools/models/stats.json`.
- **GPU texture memory:** per model, uncompressed with mipmaps; each model's textures are loaded once, however many copies.
- Library models are CC0 from Poly Haven, or CC-BY 4.0 from Sketchfab (credited in `public/assets/ATTRIBUTION.md`); all processed by `tools/models/process.mjs`, with a manifest entry, and catalogued in the shared library.

Furniture counts as replaced only where a model or new geometry replaced it, never where only its material changed.

## Furniture and objects

| Object | Previous placeholder | Replacement | Source and licence | Status | Triangles (per copy × copies) | Texture cost |
|---|---|---|---|---|---|---|
| Social table (round, six seats) | 1 m cylinder table, 4 seats | `table-round` at 1.4 m | Poly Haven *round_wooden_table_01*, CC0 | **Model** | 5,184 × 1 | 3 × 512², 4.2 MB |
| Social table chairs | slab chairs (box seat, box legs) | `chair-bentwood` (5 Dec; replaced the CC0 leather chairs, which The Mountain Table also uses) | Sketchfab *Thonet nº14* by Alba Gonzalez, **CC-BY 4.0** (credited) | **Model** | 1,680 × 6 | 3 × 512², 4.2 MB |
| Chandelier over the social table | 7 white cone pendants with 1.2 m glow discs | `chandelier-brass` | Poly Haven *Chandelier_02*, CC0 | **Model**: only its linen shades glow | 10,967 × 1 | 4.2 MB |
| Counter pendants | white cones | turned brass domes on cords, bulb under the rim | own (code) | **Built** (no CC0 brass dome pendant) | about 200 × 2 | none |
| Fireside sofa | (none) | `sofa-linen`, oatmeal | Poly Haven *Sofa_01*, CC0 | **Model** | 2,079 × 1 | 4.2 MB |
| Armchairs (lounge, bay, piano corner) | 2 box armchairs | `armchair-sage` (sage) | Poly Haven *GreenChair_01*, CC0 | **Model** | 4,213 × 4 | 4.2 MB |
| Armchairs (lounge, glass gable) | box armchair | `armchair-upholstered`, oatmeal | Poly Haven *ArmChair_01*, CC0 (library) | **Model** | 5,626 × 3 | 4.2 MB |
| Lounge low table | (none) | `table-tea` | Poly Haven *chinese_tea_table*, CC0 (library) | **Model** | 2,508 × 1 | 4.2 MB |
| Side tables (lounge, glass gable) | (none) | `side-table-tall` | Poly Haven *side_table_tall_01*, CC0 | **Model** | 6,408 × 2 | 4.2 MB |
| Table lamp, piano floor lamp, two map sconces | (none) | turned brass bases, linen shades, bulbs | own (code) | **Built** (no CC0 fabric-shaded lamp exists) | about 300 each | none |
| Wood stove | black cylinder with a white square | `stove-iron` on the slate hearth, flue into the breast under the mantel (5 Dec) | Sketchfab *Iron Woodstove* by Jace B., **CC-BY 4.0** (credited) | **Model** | 3,020 × 1 | 3 × 1024², 16.8 MB |
| Chimney breast, slate hearth, walnut mantel | (none) | lime-plastered breast, raised slate hearth, mantel on corbels | own (code) | **Built** (approved 4 Dec) | about 150 | shared surfaces |
| Mantel objects | (none) | `clock-mantel`, `candleholders-brass`, `vase-ceramic-blue`, `picture-landscape` | Poly Haven *mantel_clock_01*, *brass_candleholders*, *antique_ceramic_vase_01*, *fancy_picture_frame_01*, CC0 | **Model** | 7,715; 10,514 × 2; 3,762 × 2; 938 × 2 | 0.7; 4.5; 0.7; 5.6 MB |
| Café counter | dark box | walnut counter with five raised panels, slate top, recessed plinth, brass foot rail | own (code) | **Built** | about 400 | shared surfaces |
| Dresser behind the counter | stove shelves (boxes) | `dresser-glazed` | Poly Haven *vintage_cabinet_01*, CC0 | **Model** (simplified to 10,397 triangles; textures cut from 1024² to 512²: 39 → 9.8 MB) | 10,397 × 1 | 7 × 512², 9.8 MB |
| Counter stools | (none) | `stool-turned`, walnut tint | Poly Haven *wooden_stool_01*, CC0 (library) | **Model** | 5,088 × 3 | 4.2 MB |
| Coffee counter (5 Dec: the café makes coffee, not chai) | box cups | `espresso-lever` (lever espresso machine), `coffee-grinder`, `moka-pot` ×2, `cezve-copper`, `cake-carrot`, `pastry-croissant` ×2, `jug-floral` (milk) | Sketchfab, **CC-BY 4.0**, credited: *Willoughsby Coffee Maker 1* and *Moka Pot* by Kuba Wójcik, *Coffee Grinder* by Mateusz Woliński, *Cezve* by wwwlas; Poly Haven *carrot_cake*, *croissant*, *jug_01*, CC0 | **Model** | 10,668; 3,107; 1,774 × 2; 2,536; 6,894; 1,990 × 2; 3,540 | 2.8; 0.7; 1.0 MB |
| Cup collection shelves | rows of small cylinders | walnut shelves on brass brackets, with library ceramics and brass | own shelves + library models | **Built + model** | shelves about 100 | (models above) |
| Bookshelves | box carcass | walnut carcass, cornice, plinth, five shelves | own (code) | **Built** | about 150 | shared surfaces |
| Books | coloured boxes | cloth-bound volumes (spine texture, gilt bands, cream page edges, one leaning per run), styled with ceramics and brass between runs | own (code) | **Built**: the library's *book_encyclopedia_set_01* looked good but is 20,000 triangles and cannot be simplified (its parts have texture seams), so it fails the 12,000-triangle budget | 24 per book, about 150 books | 1 small canvas |
| World map | crude stylised map (dark blobs) | vintage world map in a walnut frame | `maps/world-vintage.jpg`, own work from Natural Earth data (library; also used by The Mountain Table) | **Library asset** | 2 | 0.1 MB file |
| Postcards | (none) | `postcards` beside the map | Poly Haven *postcard_set_01*, CC0 (library) | **Model** | 2,720 × 1 | 2.8 MB |
| Piano | two dark boxes and a cream strip | `piano-upright`, cherry toned towards walnut (5 Dec) | Sketchfab *Brown Cherry Wood Upright Piano* by Glowbox 3D, **CC-BY 4.0** (credited) | **Model** | 3,604 × 1 | 3 × 1024², 16.8 MB |
| Piano bench | small cylinder stool | `ottoman-leather`, oatmeal-tinted | Poly Haven *Ottoman_01*, CC0 | **Model** (stands in until the piano model's own bench) | 2,120 × 1 | 4.2 MB |
| Plant by the piano | (none) | `plant-potted` | Poly Haven *potted_plant_02*, CC0 | **Model** (simplified 42,271 → 10,426) | 10,426 × 1 | 5.6 MB |
| Stream-bay table | plank box | `console-table` | Poly Haven *chinese_console_table*, CC0 | **Model** | 6,824 × 1 | 4.2 MB |
| Stream-bay window bench | (plank seats) | walnut bench with panelled front, rounded oatmeal cushions, sage bolsters | own (code) | **Built** | about 1,500 | wool normal map |
| Bench pillows | (none) | `pillows-throw`, re-coloured sage and oatmeal | Poly Haven *throw_pillows_01*, CC0 | **Model** | 6,362 × 2 | 4.2 MB |
| Table lanterns (bay, gable, balcony) | glowing boxes | `lantern-brass` | Poly Haven *brass_diya_lantern*, CC0 (library) | **Model** | 6,445 × 7 | 4.2 MB |
| Rugs (social table, lounge, bay, piano, entrance) | (none) | five rugs, one texture atlas: fine border, narrow kilim bands, herringbone | own (code) | **Built** | 2 to 96 each | 1 atlas 1024 × 1536 |
| Balcony chairs and tables | slab chairs, cylinder tables, glowing boxes | `chair-painted` (walnut-tinted) and `table-round` with lanterns | Poly Haven *painted_wooden_chair_01*, *round_wooden_table_01*, CC0 (library) | **Model** | 724 × 10; 5,184 × 5 | 4.2 MB each |

## Surfaces and architecture

| Surface | Before | Now | Source and licence | Status |
|---|---|---|---|---|
| Floor | worn high-contrast *old_wooden_floor_03*, glossy, tinted blue-grey | **wide matte planks (chosen by you, 5 Dec)**, roughness 0.88, weak normal map. Alternative `?floor=oak` (quiet oak boards) | Poly Haven *laminate_floor_02* and *wood_planks*, CC0, new library sets `floor-oak-quiet`, `floor-planks-matte` | **Material** (new texture sets, for your choice) |
| Walls | mottled plaster texture (read as stains) | even cream limewash `#ece3d2`, only the plaster's relief | `plaster-lime` normal map, CC0 | **Material** |
| Furniture timber | carved-door veneer on chairs and tables | not used anywhere in the new interior; joinery uses the quiet oak grain stained walnut | `floor-oak-quiet`, CC0 | **Material** |
| Ceiling beams | 14 × 20 cm, dark, carved texture | 12 × 16 cm, lighter oiled walnut | own (code) | **Built** |
| Lighting | 2 real lights, white glow discs, the dusk sun shining through the walls | the same 2 real lights (fire, chandelier); 10 "virtual lamps" lighting only the café's materials; the sun kept outside; a warm neutral fill; contact shadows under furniture | own (code) | **Built**: first pass; Blender bake for bounce light and soft shadows is round 2 |
| Shell: stone bands, projecting timber, window frames, balcony railings | heavy frames with the streaky texture | | Blender re-export (approved) | **Not started** (round 2) |

## The 29 shortlisted items from 2 December

| Shortlist item | Status now |
|---|---|
| Bentwood café chair, ladder-back café chair | **Integrated**: bentwood chair (Sketchfab, CC-BY) at the social table; ladder-back not used |
| Dark-top round table, weathered plank table | Replaced by the CC0 round wooden table |
| Green armchair, grey armchair | **Integrated** (*GreenChair_01*, *ArmChair_01*) |
| Throw pillows | **Integrated** (re-coloured) |
| Grey sofa (optional) | **Integrated** as the linen sofa (*Sofa_01*) |
| Upright piano, iron wood stove | **Integrated** (Sketchfab, CC-BY, 5 Dec) |
| Chai glass, enamel kettle | Dropped: the café makes coffee (5 Dec); replaced by the coffee counter models above |
| Tea set, brass pot | Tea sets removed (the café makes coffee); brass pot **integrated** |
| Walnut shelving, varied books | **Built** (shelving and books in code) |
| Rugs and textiles | **Built** (five rugs) |
| Brass dome pendants ×7, lantern chandelier | Two brass pendants built in code; a brass and linen chandelier (CC0) instead of the lantern chandelier |
| Diya lanterns | **Integrated** (brass diya lantern) |
| Wooden lanterns (door, bridge), fir impostors, tree stump, mossy rocks | Outside: not in this interior prototype |
| Lime plaster, floorboards, whitewash ceiling | **Integrated** (floor changed to a quieter set) |

## Sketchfab downloads (received 5 Dec 2026)

The piano, the wood stove, the bentwood chair and the coffee pieces were downloaded by the user (glTF, CC-BY 4.0, licence texts checked and kept in `assets-src/licences/`). They were processed by `tools/models/process.mjs` (now reads Sketchfab sources too, and converts old specular-glossiness materials), have manifest entries with their credit lines, and appear in `public/assets/ATTRIBUTION.md`. The coffee models (espresso machine, grinder, moka pot, cezve) followed on 5 Dec the same way. Asset audit: every café item passes; the 4 remaining failures are another session's curtain models.
