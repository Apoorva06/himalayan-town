# Mithu: model candidates (for the user to download)

Today Mithu is an **own-work stand-in** (`src/world/buildings/houseOfFortune/Mithu.tsx`): a male rose-ringed parakeet at
real size (about 40 cm beak to tail tip, tail about 22 cm), green with a red hooked beak, black chin stripe, black-and-rose
neck ring, blue-tinged nape and blue-green tail tip, on a carved table-top perch (never caged). It has a cheap idle head
tilt and blink. It is simple geometry; a scanned or sculpted model would look far better.

Sketchfab needs a login to download, so the user downloads; the agent cannot. Found through the Sketchfab API
(`downloadable=true`) on 4 Dec 2026. Check each licence on the page again before downloading (licences can change), and
record the author and URL for the CC BY credit. Avoid NonCommercial (NC) models.

| Rank | Model | Author | Licence | Triangles | Link | Notes |
|---|---|---|---|---|---|---|
| 1 | Parakeet | w4dek | CC BY 4.0 | 38k | https://sketchfab.com/3d-models/9f2d2ae712774c02a9c84e0b72dba664 | Check the species (green parakeet?); needs decimation to about 8-10k |
| 2 | Realistic Parrot | fudailshajahan | CC BY 4.0 | 37k | https://sketchfab.com/3d-models/0680623e5d4d432fa1732446e609fb8d | "Realistic"; check that it reads as a rose-ringed parakeet |
| 3 | Alexandrine Parakeet | MonuTheBirb | CC BY 4.0 | 235k | https://sketchfab.com/3d-models/6747fa3a5ef344a792c279451252c3a8 | Closest relative of the rose-ringed parakeet (same genus, ring and red beak; larger, maroon shoulder patch that would be repainted). Heavy: decimate hard |
| 4 | Parakeet | 69.ash.lucas.69 | CC BY 4.0 | 7k | https://sketchfab.com/3d-models/186c4984fa68448ebdb76f7118d3cb47 | Light; species to check |
| 5 | Green Parakeet | sinica580 | CC BY 4.0 | 161k | https://sketchfab.com/3d-models/a160e5503ae643acafa403c90f1bd4ab | Green; heavy |
| 6 | Parakeet bird | MaitreFAKIR | CC BY 4.0 | 49k | https://sketchfab.com/3d-models/cb4d425c165a47f89aa8478537f2f364 | Check species |

Not suitable: "RDR2 Carolina Parakeet" (NonCommercial, and a game rip); the MooreLab scans are other species
(monk, Carolina, nanday parakeets).

Poly Pizza (CC0/CC-BY low-poly) had no rose-ringed parakeet in a quick check; its parrots are stylised and would look
cartoonish next to the venue.

## When a file arrives
1. Put the original in `assets-src/models/mithu/` with a licence snapshot in `assets-src/licences/`.
2. Decimate to about 8-10k triangles in Blender, scale to 0.40 m beak to tail tip, feet at the origin, facing +Z; one
   512 px texture; export GLB (meshopt), run it through `prepareLibraryProp()`.
3. Add a manifest entry (CC-BY-4.0 with `attributionText`) and swap `<Mithu />` for the GLB at the same anchor
   (`anchors.mithu_station.mithu`). Idle animations (blinking, head tilts, preening, hopping) come later.

## Animatable parts (stand-in, 5 Dec 2026)

`<Mithu onParts={(p) => ...} />` hands over named groups (also on the root's `userData.parts`). Each group sits at its
pivot (`PIVOTS` in `Mithu.tsx`), so rotating it moves the part naturally. Mithu's local frame: feet at the origin on the
perch bar, facing +z; the venue turns him 0.5 rad towards the entrance.

| Part | Group name | Pivot (m) | Bone name for the real model |
|---|---|---|---|
| `root` | `mithu` | feet (0, 0, 0) | `root` |
| `body` | `mithu-body` | feet (0, 0, 0) | `spine` / `body` |
| `head` | `mithu-head` | neck (0, 0.155, 0.035) | `neck` (rotate here), `head` (child) |
| `beak` | `mithu-beak` | beak base, in the head (0, 0.004, 0.026) from the head centre | `beak` / `jaw` |
| `wingL` | `mithu-wing-L` | left shoulder (-0.03, 0.15, 0) | `wing_L` |
| `wingR` | `mithu-wing-R` | right shoulder (0.03, 0.15, 0) | `wing_R` |
| `tail` | `mithu-tail` | tail base (0, 0.02, -0.07) | `tail` |
| `feet` | `mithu-feet` | feet (0, 0, 0) | `foot_L`, `foot_R` |

A downloaded model should be rigged (or re-parented) to the same names and pivots, so the idle and fortune animations
written against these groups carry over. The current idle (head tilt and blink) rotates `head` about the neck.

## Fortune sequence anchors (`HOF.anchors.mithu_station`, venue local frame)

- `perch`: Mithu's feet on the crossbar (= `.mithu`), facing 29 degrees.
- `chest_card_slot`: the top of the open fortune chest, where the beak picks a card.
- `delivery`: the table's front edge, where the chosen card is laid for the visitor (faces the visitor).
- `visitor`: where the visitor stands, facing the table.
