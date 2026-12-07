# Crochet flowers: free sources searched (5 Dec 2026)

Searched for freely licensed crochet and knit flower assets (CC0 / CC-BY 4.0 only). Checked through the sites' public
APIs on 5 Dec 2026.

## Sketchfab (downloadable, licence filtered)

Searches: "crochet flower", "crochet rose", "knitted flower", "amigurumi flower", "crochet tulip".

| Model | Licence | Author | Faces | Link | Use |
|---|---|---|---|---|---|
| rose ("rose crochet") | CC Attribution 4.0 | yingxuee | 6,041 | https://sketchfab.com/3d-models/rose-33e20ae850bb44f5892712c02c78bf93 | **Candidate hero rose.** Needs a Sketchfab login to download. |
| Rosy Crochet Confidence | CC Attribution 4.0 | restore50 | 298,786 | https://sketchfab.com/3d-models/rosy-crochet-confidence-2c00676fb5ed4c919e2cb55d5991a902 | Too heavy for the town (~300k faces); reference only. |
| Crochet Flowers | Sketchfab "Free Standard" | Arsal_fx | 876,764 | https://sketchfab.com/3d-models/crochet-flowers-539ec5c046e44fd59aa231864bdc4734 | Not allowed (not CC0 / CC-BY), and very heavy. |

**For the user:** to try the hero rose, log in to Sketchfab, download "rose" by yingxuee (glTF) from the link above, and
put the archive in `assets-src/crochet/`. It is CC-BY 4.0, so it needs the credit "rose by yingxuee (Sketchfab), CC BY 4.0"
in the manifest. It would then be decimated and textured with our stitch map and used for the window and statement
bouquets only.

## Poly Haven (CC0, direct download)

Knitted or wool textures: `knitted_fleece` (already in the library as `textures/wool-knit`), `wool_boucle`,
`jersey_melange`, `terry_cloth`, `caban`, `poly_wool_herringbone` (already in the library). These are machine knits and
fleeces, not crochet stitches. The flowers use our own crochet stitch normal map instead (rounds of V stitches with loop
tops, which match crochet at flower scale); `wool_boucle` is a good later addition for the yarn balls.

## ambientCG (CC0)

"knit" / "wool" searches return general fabrics (Fabric016–085, Carpet016); no crochet or flower assets.

## Wikimedia Commons

Crochet flower photos exist (CC-BY-SA mostly). No CC0 / CC-BY set with clean, isolated flowers suitable for impostor
cards was found in a short search, so none were used.

## What the shop uses now

Own-work procedural crochet (`src/world/buildings/shops/crochetGeo.ts`):
- rolled-strip roses, layered puffy five-petal flowers, thick cupped tulips, bell clusters (buransh), harsingar, buds,
  and leaves with a vein stitch
- a crochet stitch normal map, an alpha-tested fibre fringe on the petal edges, a fibre rim sheen, and per-flower
  dye-lot colour variation
- hero and lite versions of each flower, instanced across the street

## Trial of the Sketchfab rose (6 Dec 2026): removed

The user downloaded "rose" by yingxuee (CC BY 4.0). It was processed (meshoptimizer: 186, 543, 1,026 and the full 6,036 triangles; the albedo normalised to KTX2), credited, and placed: first in the statement bouquets and on the jewellery, and finally as a single full-detail centrepiece in a vase at eye level. At every level it read dark and crumpled, not as soft crochet, and clearly worse than the camera-facing CC0 photo roses next to it (comparison shot: docs/renders/shops/model-rose-trial_vase_evening.png, kept locally). Following the agreed rule (keep it only if it is better than the photo cards), the model, its texture, its code and its manifest and attribution entries were removed. The vase keeps a photo rose.

## CC BY 2.0 approved (user, 6 Dec 2026)

The user approved CC BY 2.0 (attribution required, handled like CC BY 4.0); `tools/audit/check_assets.py` allows
`CC-BY-2.0` with an `attributionText` (unit-tested). Shipped from it: `textures/crochet/five_card.png` from "Buttercup I"
by Siona Karen (Flickr), the five-petal card (also used, tinted ivory, for harsingar). A daisy card from "Daisy Brooch I"
was tried but its white petals could not be separated cleanly from the white cloth, so it was not shipped. Buds use a
small photo rose.
