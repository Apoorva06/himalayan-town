# Venue acceptance checklist (shared standard for every venue)

Written 4 December 2026 from the user's checklist. It is proposed as the standard for every venue: International Café, The Mountain Table, Chitthi Ghar, the Kashmiri hall, the stages, and any venue added later.

**Status values.**
- **PASS**: tested and meets the criterion. Evidence is linked.
- **FAIL**: tested and does not meet it.
- **NOT TESTED**: possible to test, but not done yet.
- **BLOCKED**: cannot be tested yet because the feature or dependency does not exist (multiplayer branch, town night lighting, spatial audio, a phone).

An unavailable feature is never marked PASS. Every PASS needs evidence: a test, a measurement file, a recording or a screenshot.

**How to measure.** The tools are shared, so every venue can reuse them:

| What | Tool |
|---|---|
| Doorway walks (straight and diagonal, in and out) | a venue access-audit unit test, like `tests/unit/cafe-access-audit.test.ts` |
| Aisle and seat clearance, chairs empty and occupied | `tools/cafe/circulation.py` (venue-specific: reads the venue's config) |
| Visitor walkthrough with stuck, camera-jump and blocked-frame detection, F8 numbers and video | `scripts/walkthrough-international-cafe.mjs` (copy per venue; route in the script) |
| Live performance | F8 overlay (`src/dev/PerfOverlay.tsx`), anywhere in the town |
| Cold and warm cache, longest stall, frame-time distribution, stall causes | `scripts/profile-stalls.mjs` |
| What is drawn from a viewpoint, by owner | `scripts/identify-meshes.mjs` |
| Same-plane surfaces (z-fighting) | `tools/audit/zfight_scan.py` |

**Targets.**
- Main routes and gathering areas 1.2–1.5 m wide; secondary routes at least 0.9 m. Both are measured with chairs occupied.
- Avatar collision radius 0.30 m (a 1.75 m adult).
- 60 fps (the screen's limit) with the venue in view on the Dell (Iris Xe).
- No frame over 100 ms after the first 10 s, warm cache.

## Checklist

| Area | Item | Status | Evidence |
|---|---|---|---|
| Movement and collision | Walk through every intended entrance without obstruction | | |
| | Enter and exit from straight and diagonal approaches | | |
| | No unexplained movement stuck points | | |
| | No walking through solid walls, doors or furniture | | |
| | Comfortable movement between tables | | |
| | Accessible seating and activity areas | | |
| | Comfortable access to balconies, terraces and stairs | | |
| Camera and immersion | No abrupt doorway camera jumps | | |
| | No camera clipping through walls, roofs or furniture | | |
| | No uncontrolled zooming or reframing | | |
| | Natural indoor eye-level experience | | |
| | Smooth indoor-to-outdoor transitions | | |
| | Natural seated conversation perspective | | |
| | Visitor can appreciate architectural details and surroundings | | |
| Rendering | No visible flickering while walking or rotating | | |
| | No z-fighting | | |
| | No distracting LOD transitions | | |
| | Stable roof and wall visibility | | |
| | Beautiful appearance from the actual visitor's perspective | | |
| Performance | Live F8 performance statistics available | | |
| | Performance measured with neighbouring venues loaded | | |
| | Cold-cache and warm-cache performance measured | | |
| | Asset-loading stalls investigated and reduced | | |
| | Frame-time spikes recorded | | |
| | Texture and geometry budgets verified | | |
| | Mobile performance tested when available | | |
| Social experience | Multiple avatars can pass through intended circulation routes | | |
| | Visitors can comfortably occupy seating areas | | |
| | Seated visitors can see one another naturally | | |
| | Multiplayer circulation tested when the branch is available | | |
| Environment | Golden dusk appearance verified | | |
| | Nighttime appearance verified when available | | |
| | Spatial audio tested when available | | |

Filled-in copies: International Café, `docs/cafe/v7/ACCEPTANCE.md`.
