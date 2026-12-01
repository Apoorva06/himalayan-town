# Alternative A: the 41-place plan

Status: **not chosen.** This was the first master layout proposal. The design review ([DESIGN_REVIEW.md](DESIGN_REVIEW.md)) compared it with B and C, and the layout to follow is now **C-final** in [MASTER_LAYOUT.md](MASTER_LAYOUT.md). Kept for reference. Date: 1 December 2026.

- Map: [review/A-plan.png](review/A-plan.png) (or the [SVG](review/A-plan.svg)). North is up; the entrance is at the bottom.
- Source and checks: `python tools/layout/master_layout.py` (positions in metres, the same coordinates as the app).

## Approach

- **Reuse:** every existing location from `src/world/config/` keeps its coordinates (square, tree, stage, café, spring, both fires, Harsingar courtyard, art studio, poetry shop, bookshop, chess & carrom, all 10 craft shops and the entrance). The only moves are the gift shop (9 m from its reserved spot) and the hall building, which grows on its old plot.
- **Fewer houses, more trail:** the two plain houses with no purpose are removed. Two others get a role (Welcome house, Chai & cards café), and the community-hall placeholder becomes the hall. The forest trail gains a new upper scenic loop with five discoveries.
- **Walking loops:** four connected loops, with step-free main routes. The only dead ends are the hidden places, which are meant to be tucked away.

## What changes compared with today

| Change | Why |
|---|---|
| Plain house by the square's north-west corner → **wishing corner** (wishing wall under a chinar) | spec: wishing wall in the square; fewer houses |
| Plain house at the entrance → **arrival garden** (deodars, benches, activity board) | fewer houses, warmer arrival |
| Plain house at the entrance → **Welcome house** on a new entrance plaza | spec: welcome host, map, avatar setup, invite friends |
| Plain house north-east of the square → **Chai & cards house** | spec: smaller cafés (plural) |
| Community-hall placeholder → **Kashmiri community hall** (about 12 × 9 m) with a forecourt on the poetry lane | agreed hall; design from your reference images |
| New **gift & postcard shop**, **covered textile stall**, **working artisan studio** | spec shop types and gift shops |
| New **craft terrace + cross lane** at the end of the artisan lane | joins the market lanes into a loop; space for demonstrations |
| New **courtyard lane**: poetry lane → Harsingar courtyard → café | a middle loop; links the courtyard instead of a dead end |
| New **café forecourt terrace** and **rear garden path** to the spring | spec: rear path to the spring |
| **Removed:** the open side path from the café lane to the spring | it exposed the "hidden" spring from the street |
| West road shortened to end at the art studio | today it runs through the studio building |
| New **forest path** (hall → bonfire), **bonfire chai counter**, **resting spots** on the lower trail | spec: chai counter at the bonfire; resting spots |
| New **upper scenic trail**: valley viewpoint, hidden poetry stones, mystery door, mountain dog's hut and hidden woodcarver, firefly glade | spec: trail discoveries; your request for more trail; fireflies |
| New **stone steps** spring ↔ stargazing terrace (not step-free; the step-free way is the lower trail) | spec diagram links stars and spring |
| New **hidden bookshop nook** off the Harsingar courtyard; **photo spot** facing the tree; optional **clock tower** | spec: secret bookshop, photos, clock-tower chime |

## Walking loops (at the app's walking speed, 4.5 m/s)

| Loop | Route | Length | Time |
|---|---|---|---|
| Market loop (each side) | square → artisan lane → craft terrace → back lane → square | 74 m | 16 s |
| Courtyard loop | square → Harsingar courtyard → courtyard lane → café → café lane → square | 54 m | 12 s |
| Village loop (the spec's diagram) | square → art studio → poetry lane → hall → bonfire → lower trail → stars → spring → café → square | 183 m | 41 s |
| Forest loop | bonfire → upper scenic trail → stars → lower trail → bonfire | 137 m | 30 s |

The app's speed is a brisk game pace. At a real walking pace of about 1.4 m/s, these times would be roughly three times longer.

## Rule checks

| Check | Result |
|---|---|
| Square edge → main bonfire (target 10–15 s) | 58 m / 12.9 s by the west road; 54 m / 12.1 s by the courtyard lane ✅ |
| Entrance → square | 34 m / 7.6 s ✅ |
| Community hall at least 30 m from the main stage | 51 m ✅ |
| Spring behind the café, within 25 m | 17 m, behind ✅ |
| Christmas tree in the square; no bonfire there | tree 7 m from the centre; nearest fire 57 m away ✅ |
| Quiet places at least 30 m from the stage | spring 39 m ✅, stars 55 m ✅, hidden nook 36 m ✅, **bookshop 20 m ❌** (decision 1) |
| Step-free main routes (gradient within 1:12) | planned using the elevations in TECHNICAL_SPEC §5.1 (poetry lane about 5%, forest path about 8%, lower trail about 6%); **measured only once the terrain exists (W01–W02)** |

## Decisions needed

1. **Bookshop noise:** it sits behind the stage, 20 m away. I recommend keeping it there for browsing (the stage faces away from it) and making the **hidden bookshop nook** the quiet reading corner. The alternative is to move the bookshop further from the stage.
2. **Clock tower:** include it (the spec calls it "proposed")?
3. **Plain houses:** remove both, or keep one as a small lived-in home for warmth?
4. **Upper scenic trail:** are the five discoveries and the route right? The trail needs a narrow corridor cut through the forest; forest density elsewhere stays as it is.
5. **Spring access:** only through the café's rear path, the trail and the stone steps (the open side path is removed). Agreed?

## Not decided by this map

- **Shapes:** building outlines are placeholders. Their final shapes come from the building designs, and the hall's from your reference images.
- **Heights:** elevations and gradients need the terrain milestone (W01) before they can be measured.
- **Phones:** walking times and the sense of distance still need checking on a phone.

## After approval

The approved layout becomes the location registry and route data in `src/world/config/`, built through the Layer 3 milestones W01–W12 in order, one milestone at a time. Performance work is deferred until the new buildings and materials are integrated.
