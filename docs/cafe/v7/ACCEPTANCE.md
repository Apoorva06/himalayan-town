# International Café: acceptance checklist

Date: 4 December 2026. Standard: `docs/venues/ACCEPTANCE_CHECKLIST.md`.

**Verdict: NOT ACCEPTED.** The visual design is being redone (4 Dec: incremental work stopped; see `docs/cafe/v8/AUDIT_AND_RECOVERY.md`). Camera transitions, the balcony shaking and the chair flicker (fixed in code, unverified), social and multiplayer items, and night and audio are still open or blocked.

**Evidence base.**
- Final visitor walkthrough: `docs/cafe/v7/walkthrough/` (video `walkthrough.webm`, F8 shown; data `walkthrough.json`). It ran on the production build with the café's new layout, plus the Mountain Table session's camera fix (T1, in progress) and its distant low-detail version (T2).
- Access audit: `docs/cafe/v6/access-audit.txt`.
- Circulation: `docs/cafe/v7/index.html`.
- Stalls: `docs/perf/LOADING_STALLS.md`.

**Caveat.** The machine was heavily loaded by other sessions during most measurements. Frame rates are pessimistic; draw calls, triangles and shader counts are unaffected.

| Area | Item | Status | Evidence |
|---|---|---|---|
| Movement and collision | Walk through every intended entrance without obstruction | **PASS** | Front door 18/18 scripted walks, 0 stalled frames (access audit). The walkthrough passes the front, rear and balcony doors and the bridge with 0 stuck points |
| | Enter and exit from straight and diagonal approaches | **PASS** | 5 straight walks and 4 diagonal walks (40° and 52°) per direction, in and out (access audit); diagonal entry and exit in the walkthrough |
| | No unexplained movement stuck points | **PASS** | Walkthrough: 0 stuck (7 before the audit, 1 on 3 Dec) |
| | No earthquake-like shaking walking back in from the balcony (your report, 4 Dec) | **OPEN: fixed in code, not yet verified by you** | Cause: the walking step crept into the door post's corner (not the camera). Frame trace after the fix: 0 stalls (was 29 + 12 frames). Stays open until you confirm it in a visitor walkthrough |
| | No walking through solid walls, doors or furniture | **PASS** | Every move is checked by the same collision; door leaves are solid (test "open inwards…"); `move.test.ts` "never returns a blocked position" |
| | Comfortable movement between tables | **PASS, with 2 noted exceptions** | Chairs occupied: main routes 1.17–1.58 m (balcony and rear doors 3 cm under the 1.2 m target); every seat at least 0.93 m, except 2 bay-bar stools at 0.80 m between occupied stools |
| | Accessible seating and activity areas | **PASS** | Unit test: a standing spot beside every seat, the counter, fireside, piano and every door is reachable from the front door |
| | Comfortable access to balconies, terraces and stairs | **PASS** (balcony, bridge; there are no stairs) | Walkthrough: balcony out and back, rear path, bridge; balcony door lane 0.80 m at the jamb |
| Camera and immersion | No abrupt doorway camera jumps | **FAIL** (much improved, being fixed) | With T1: no fall to the head (was 3.4 m → 0 every entry). Still one step of about 0.7 m on entering (3.2 → 2.5 m), and a 2.5 → 0.55 → 2.8 m dip just outside the west jamb on the diagonal exit. Owner: Mountain Table session (T1) |
| | No camera clipping through walls, roofs or furniture | **PASS** | Walkthrough: 5 frames flagged dark; checked by eye: door framing and a dark placeholder house, never inside geometry |
| | No uncontrolled zooming or reframing | **FAIL** | 22 distance changes over 0.6 m between samples (26 before T1). Quick dips 2.5 → 1.2–1.4 → 2.5 m near walls and on the balcony (C2). Owner: T1 |
| | Natural indoor eye-level experience | **PASS** | Close view at eye level by default, roof and ceiling kept; first person on V; screenshots `walkthrough/03`, `04`, `05` |
| | Smooth indoor-to-outdoor transitions | **FAIL** | Same as the doorway item |
| | Natural seated conversation perspective | **BLOCKED** | Sitting is not built yet (no seated camera) |
| | Visitor can appreciate architectural details and surroundings | **FAIL** (your review, 4 Dec) | Eye-level views `docs/cafe/v7/shots-after/icv-*.png`; balcony and stream `walkthrough/06`, `10` |
| Rendering | No visible flickering while walking or rotating | **OPEN** | F1–F5 fixed. Chair flicker (your report, 4 Dec): every chair's back posts were flush with its back panel; fixed in code (111 flush faces → 0), **not yet verified by you**. F6 (corner stones, eave tips) still open, low. Stays open until you confirm it in a visitor walkthrough |
| | No z-fighting | **PASS, with F6 noted** | `zfight-after.json` |
| | No distracting LOD transitions | **PASS** (café: none) / NOT TESTED (Mountain Table T2 switch seen from the café) | The café has no LOD. T2's switch is the Mountain Table session's before/after |
| | Stable roof and wall visibility | **PASS** | Roof hidden only in the overhead view indoors (camera rig tests); walkthrough views |
| | Beautiful appearance from the actual visitor's perspective | **FAIL** (your review, 4 Dec) | Box furniture, noisy orange floor, white glowing lamps, no zoning. Redesign: `docs/cafe/v8/AUDIT_AND_RECOVERY.md` |
| Performance | Live F8 performance statistics available | **PASS** | F8 anywhere in the town; visible in the walkthrough video |
| | Performance measured with neighbouring venues loaded | **PASS** | Walkthrough with The Mountain Table and the whole town: 126–612 calls, 85k–242k triangles (was 964–1,292 and 830–850k with the Mountain Table in view) |
| | Cold-cache and warm-cache performance measured | **PASS (method), with a caveat** | Both measured (`docs/perf/stalls/`). After the first runs, Windows' driver shader cache makes "cold" partly warm on this laptop. A true first visit needs a fresh machine |
| | Asset-loading stalls investigated and reduced | **PASS** (venue first sight) / **open** (entry's first frame) | Shader warm-up: shader time in frames after the town appears 2.3 s → 0–0.4 s, worst frame 1.2–2.2 s → 0.15–0.28 s; transmission removed (Mountain Table T2) |
| | Frame-time spikes recorded | **PASS** | Frame-time distribution, longest frame and p50, p95 and p99 per run in `stalls-*.json`; spikes over 50 ms in F8 |
| | Texture and geometry budgets verified | **PASS** | Café: 23,877-triangle shell, about 48k triangles in view; town texture memory 184 MB est. (was 251); 52 shader programs |
| | Mobile performance tested when available | **BLOCKED** | No phone test yet |
| Social experience | Multiple avatars can pass through intended circulation routes | **BLOCKED** | Multiplayer is on its own branch (S01); aisles sized for two people at 1.2 m |
| | Visitors can comfortably occupy seating areas | **NOT TESTED** (layout checked) | Circulation measured with every chair occupied; sitting is not built yet |
| | Seated visitors can see one another naturally | **BLOCKED** | Sitting is not built yet |
| | Multiplayer circulation tested when the branch is available | **BLOCKED** | Branch S01 not merged |
| Environment | Golden dusk appearance verified | **PASS (for your review)** | Town at golden dusk in every shot; v5 lighting pass |
| | Nighttime appearance verified when available | **BLOCKED** | Town night is milestone V05 (playground only) |
| | Spatial audio tested when available | **BLOCKED** | Audio not built |

## Remaining blockers

1. **Camera transitions** (C1 doorway step, C2 dips near walls and on the balcony, the diagonal exit by the west jamb). The Mountain Table session owns the fix; my numbers have been sent to it.
2. **Commit and integration** wait for the Mountain Table files to be approved and committed first (agreed order: Mountain Table, then the café, then the house-types branches).
3. **Sitting, multiplayer, night and audio** are not built or not merged.
4. **Measurements on a quiet machine,** a fresh machine for a true cold cache, and a phone.
5. **Open option (your decision):** a north return pane on the bay window so bay seat 1 can see the new explorers' bridge (from the shared-stream session).
