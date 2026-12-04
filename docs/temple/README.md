# Pagoda temple (Kullu style, inspired by the Hadimba Devi temple)

Status: **Architecture APPROVED** by the user (4 Dec 2026: overall form, layout, staircase, entrance and courtyard; do not redesign). Final refinement pass approved: **COMPLETED** (4 Dec 2026), **ready for town integration**. Built on its own, **not placed in the town**: the user picks the site later (near the mountains). Needs the shared `plaster-lime` texture and `lantern-brass.glb` from the asset library (committed with the library work).

Preview: `npx vite --config tools/temple-preview/vite.config.ts` then http://localhost:5211/ (orbit; **M** to walk; buttons for the review views, lights and people).
Screenshots: `node tools/temple-preview/shoot.mjs` → `docs/temple/renders/`. Reference photos and credits: `docs/references/temple/`.

## What it is
Inspired by, not a replica of, the Hadimba Devi temple (photos in `docs/references/temple/`):
- **Stone platform** 20 × 20 m, 0.9 m high, paved, with dressed coping; **front steps** (4 × 18 cm) and a **1:12 ramp** with a landing on the east side (step-free route).
- **Shrine**: 7.6 m square Kath-Kuni walls, whitewashed lime infill between dark timber beams, whitewashed plinth, corner beam ends.
- **Carved doorway**: four stepped carved frames, a frieze of five lotus-rosette panels, a carved beam, a row of turned pendants (jhalar); two carved door leaves standing open; small latticed windows either side.
- **Veranda** (circumambulation path, 1.06 m clear) of 12 timber posts on stone bases with stepped carved brackets and a deep carved wall plate; jhalar frieze over the approach; brass bell with a red cloth; two brass lanterns.
- **Three hipped roofs** of long weathered deodar planks in two lapped courses, hip caps and eave boards; a stone-and-timber drum and a slatted gallery between them; a **dark metal cone** with standing seams and a **brass kalash finial**. Height 13.9 m above the ground (the real one is ~24 m; scaled to suit a town of one- and two-storey houses).
- **Inside**: not modelled; through the door you see a dim room and a small oil lamp on a stone ledge. **No deity image** (the town is secular; see open questions).

Light: two local lights (porch, lamp). 31.9k triangles in 11 merged parts plus instanced pendants (about 15 draw calls); carving patterns are drawn in code (own work); textures are the shared CC0 library sets (plaster-lime, timber-dark, timber-weathered, stone-rustic, rock-surface, carved-wood) and the shared brass lantern model. No new assets or dependencies.

## Final refinement pass (4 Dec 2026)
Structure unchanged. Fixes and details:
- **Flicker inside the shrine (user report)**: the dark interior box was exactly the size of the room, so its faces lay in the same planes as the walls and the door reveals (z-fighting: the GPU cannot tell which is in front, and it flips as the camera moves). Now an inward-facing room (walls, floor, ceiling) set 12 cm in from the walls, and the reveals reach back to it.
- **Other overlapping surfaces found by a new check** (`tests/unit/zfight.ts`) and fixed: coping stones at the platform corners, window backings against frames and beams, veranda wall-plate corners, gallery panels against slats, crossing beam tops at the corners. What remains is hidden (faces resting on stone, inside corners, under roofs).
- **Wood**: aged grey-brown instead of orange (carved work, panels and pendants muted in the shader; Kath-Kuni timber less saturated; porch light a little less orange).
- **Pendants (jhalar)**: each one turned, lengthened and tinted slightly differently, grain at real size, matte; the row over the entrance raised so the tips stay above 2 m (they were at head height).
- **Stone and courtyard**: more slab-to-slab variation (some weathered darker, a few paler), tiny settling; no moss (tried, read as blotches).
- **Brass and carving (restrained)**: darkened brass studs and ring pulls on the door leaves; carved collars on all 12 posts; a stone **diya stand** with a brass plate and five diyas in the courtyard, west of the approach.
- **Bell**: now hangs from the east tie beam (rim 2.12 m above the platform; only the rope and cloth hang to 1.85 m). Before, it floated in mid-air in the walking path at about 1.6 m.
- **Interaction anchors** (`ANCHORS` in `src/world/config/temple.ts`, and empty `anchor-*` markers in the scene): `temple-bell` (ring-bell) and `temple-diya` (light-diya), each with the point, a standing spot and a reach. Nothing wired: animation and sound come in the shared interaction phase.
- No new lights, assets or dependencies.

## Outstanding dependencies (shared town systems)
- **Placement**: site, facing, how the platform meets the ground (`SITE` is null; V04 places it through an adapter using `COLLIDERS` and `heightAt`).
- **Town camera rig**: camera collision against the temple (its `COLLIDERS` are ready; the preview's walk mode uses them).
- **Shared deodar trees** around the temple (the preview's trees are placeholders), **roof snow** (town-wide pass), **golden dusk lighting**, **ambient sound**.
- **Bell and diya interactions**: swing, ring sound, diya flame (sprite, no extra light) in the shared interaction phase.
- **Lantern**: load through the library helper `prepareLibraryProp()` when V04 adds it.

## Files (all new)
- `src/world/config/temple.ts`: dimensions, ground heights (`heightAt`), collision boxes, review cameras, `SITE` (null until placed)
- `src/world/buildings/temple/build.ts` (pure geometry), `Temple.tsx` (materials, bell, lanterns, lamp), `carving.ts` (carving patterns)
- `tools/temple-preview/` (preview, screenshots), `tests/unit/temple.test.ts`, `tests/unit/zfight.ts` (reusable z-fighting check)

## Tests (4 Dec 2026)
- Unit `tests/unit/temple.test.ts`: 20/20 pass (posts, roof tiers, eave headroom, step risers ≤ 18 cm, ramp ≤ 1:12, walk up the ramp to the door, up the steps, full circuit of the veranda, platform edges block the drop, geometry finite/in bounds/seeded, < 60k triangles; refinement pass: no shared surfaces between the shrine interior and its walls, coping corners, gallery panels; pendants above 1.95 m; bell rim above 2.05 m with the rope in reach; anchors unique, standing spots walkable and in reach; walks to the diya stand and the bell).
- Refinement renders: `doorway`, `inside` (new), `diya` (new), `facade`, `three-quarter`, `front`.
- `tsc` on the temple files and preview: pass. oxlint: warnings only (preview file, same kinds as the Chitthi Ghar preview).
- Renders: 10 review views at dusk + one at twilight, page errors: none. Frame rate **not measured** (machine shared with other sessions).

## Open questions for the user
1. **Deity and use**: keep the shrine closed with only a lamp (current), or add something specific (e.g. the natural rock as at Hadimba)? Name of the temple?
2. **Height**: 13.9 m now. Taller (closer to the real 24 m) makes it a stronger landmark from the town.
3. **Horns**: the real temple has animal horns on its walls; left out on purpose. Add?
4. **Snow**: roofs use the light town snow preset; heavier snow waits for the town-wide snow pass.
5. **Placement**: site, facing, and how the platform meets sloping ground; also temple bells (backlog TL.5) could come from here.

When placed: set `SITE`, feed `COLLIDERS` and `heightAt` to the town's collision and ground, and load the lantern through the library helper V04 is adding (`prepareLibraryProp()`).
