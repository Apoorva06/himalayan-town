# The "unnamed" meshes seen from the International Café

Date: 4 December 2026. Measured, not estimated. The data is in `docs/perf/meshes-piano.json`, with the matching view in `meshes-piano.jpg`.

**How it was measured.** The test pose `ic-inside` is the café entrance, looking south across the square towards The Mountain Table. The script was:

```
node scripts/identify-meshes.mjs ic-inside 0 docs/perf/meshes-piano.json
```

It lists every mesh the camera can see from that view:

- its place in the scene;
- its geometry and material;
- its triangles;
- whether it casts shadows;
- its world position.

The helper `window.__perfMeshes()` comes from the F8 overlay code. Each mesh was matched to its component through its position and the town config: `HOUSES` and `SHOPS` in `src/world/config/town.ts`, and `landmarks.ts`.

## What they are

They are **not part of The Mountain Table**. They are the original Phase-A placeholder town (milestone F02), seen across the square behind it. Each placeholder part is a plain `<mesh>` with its own inline material and no name, which is why the overlay's breakdown showed them as "Group".

From this one view there are 510 meshes and 1,020 draw calls:

| Owner (component) | Meshes in view | Triangles | Materials | Shadow casters | Distance from the visitor |
|---|---|---|---|---|---|
| Placeholder houses, `src/world/buildings/House.tsx` (12 houses, 8–14 boxes each) | 101 | 1,212 | 101 (one per mesh) | 0 | 10–77 m |
| Market stalls, `src/world/buildings/Shop.tsx` (6 stalls) | 72 | 2,808 | 72 | 0 | 41–67 m |
| String-light bulbs, `src/world/landmarks/StringLights.tsx` (3 runs over the square) | 48 | 5,376 | 48 | 0 | 41–59 m |
| Stage frame and bulbs, `src/world/landmarks/Stage.tsx` (at 13, -3) | about 25 | about 2,600 | about 25 | 0 | 16–25 m |
| Entrance arch and bulbs, `src/world/landmarks/Entrance.tsx` (at 0, 50) | about 20 | about 2,000 | about 20 | 0 | 73–76 m |
| Falling snow and embers, `src/world/weather/Falling.tsx` | 11 | 22 (points) | 11 | 0 | everywhere |
| Ground, sky, terrain | 9 | 272 | 9 | 0 | |
| **Total "unnamed"** | **about 286** | **about 14,000** | **about 286** | **0** | |
| For comparison: The Mountain Table | 158 | 320,390 | 92 | 0 | 30 m |
| For comparison: International Café | 64 | 48,449 | 26 | 0 | here |

**Draw calls.** Each placeholder mesh is one draw call, because it has its own material and no mesh is shared. So they add **about 286 draw calls** but very few triangles. The Mountain Table adds the triangles: 320k of the 822k in this view.

**Shadows.** None. No light in the town casts shadows, so there are no shadow passes and these meshes add no shadow cost.

**Do they need to be visible from here?** Mostly yes. They form the square's skyline and its lights: the houses, the stall awnings, and the bulbs that make the square glow at dusk. Hiding them would empty the view from the café.

The bulbs are tiny at 40–60 m. Each is 112–264 triangles, about 5 pixels across from the café. A single point of light per bulb would look the same.

## How to cut the cost without changing the look

These are proposals only. **I have not changed any of these files**: they belong to the base town, and the houses are being replaced by the house-types session (V03b).

| Technique | Applies to | Expected saving | Owner to agree |
|---|---|---|---|
| **Instancing**: one `InstancedMesh` per bulb colour for all the string lights, stage and entrance bulbs | StringLights, Stage, Entrance, Shop lamps | about 110 draw calls become 2–3 | base town (V04 town assembly) |
| **Merge each building into one mesh**: per-vertex colours, one material, built once | House (101 calls), Shop (72 calls) | about 170 draw calls become 18 | house-types session (V03b already replaces House.tsx: please build the new houses merged or instanced from the start) |
| **Shared materials** (same colour, same material object) | everything above | Fewer state changes. Shader programs are already shared (the count depends on material type, not colour). | same |
| **Level of detail**: bulbs as single points, or one glow sprite per run, beyond about 30 m | bulbs | triangles 7k → under 100 | base town |
| **Frustum culling** | | already on; every mesh in this table is in front of the camera | |

Together these would bring the base town from about 286 draw calls to about 25 in this view, with no visible change. The bigger saving in this view is The Mountain Table's distant low-detail version: 320k triangles and about 160 calls. The user approved it, and the Mountain Table session will build it.
