# Tree references (vegetation library, round 1)

Study photos only. They are freely licensed (CC0, CC-BY, CC-BY-SA, public domain) and listed per folder in `REFERENCES.md`
(licence, author, source). They are never shipped, traced or used as textures: shipped bark is CC0 (Poly Haven) and the
needle and blossom atlas is our own painting (`tools/vegetation/atlas.py`). Re-download with
`python tools/vegetation/fetch_refs.py` (the JPEGs are git-ignored).

## Coverage per tree

What each folder shows for the six aspects the brief asks for:

| Tree | Silhouette | Branching | Bark/trunk | Needles/flowers | Snow | Dusk/night |
|---|---|---|---|---|---|---|
| Deodar (`deodar/`) | Manali shrine deodar, Kullu forest | yes | 06 | iNaturalist close-ups | Baspa valley under snow (Kinnaur) | gap |
| Blue pine (`blue-pine/`) | 01–03 (Himachal) | yes | 05 | iNaturalist | 04 | gap |
| Silver fir (`silver-fir/`) | Manali *Abies pindrow* forest, Uttarakhand | yes | iNaturalist | iNaturalist | weak (forest only) | gap |
| Wild cherry (`wild-cherry/`) | 06 (Kunming), Ooty | yes | iNaturalist | 02, 04, 05 (blossom) | gap | gap |

**Gaps (honest).**
- No freely licensed dusk or night photo of these species was found. Dusk and night looks are judged in the playground renders instead (`docs/renders/trees/`).
- Wild-cherry photos are from Thailand, Nepal and the Nilgiris: no CC-licensed Himachal photo was available. The tree is the same species; the reference for Himachal flowering is the record in `../flowers/SEASONS.md`.
- Snow on silver fir and on wild cherry is not photographed. The look follows the deodar and pine snow photos (snow sits on flat tiers and in needle bunches, and only dusts the cherry).

## Mood note (inspiration only, nothing downloaded)

Pinterest may be used for mood only. Nothing is downloaded or traced, and production assets follow the licence rules. These
searches give the soft look the user wants: "Manali deodar snow dusk", "Naggar castle winter", "Landour winter evening
lanterns", "Kashmir chinar winter", "Himalayan cherry blossom snow". What we take from them is soft warm backlight through
needles, blue shadows on snow, mist layering the fir wall into paler bands, and a few warm lanterns. The vegetation
playground's lights and mist slider are tuned toward this.
