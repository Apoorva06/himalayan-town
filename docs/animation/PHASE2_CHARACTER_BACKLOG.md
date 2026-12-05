# Phase 2: characters and interaction animation (status)

Branch `worktree-characters` (on `worktree-animation` + `merge-stage1`). Started 5 Dec 2026, updated 6 Dec 2026.
Review: `http://localhost:5216/?anim=characters` (gallery) and
`http://localhost:5216/?town=new&layout=suggested&npcs=1` (NPCs in the town; add `&tier=low` for the low tier).
Status words: **ready-for-review**, **stand-in** (works, look to be improved), **needs-mixamo**, **needs-mocap**,
**backlog**, **design to be approved**.

## 1. Character base
| Item | Status | Notes |
|---|---|---|
| Body on the shared skeleton | stand-in | One CC0 body (Quaternius "Animated Woman", 1,908 tris) for everyone; builds (man / woman / elder / fairy) by bone offsets; a man's chest flattened, ears tucked, hair cropped or tucked under caps. Other CC0 characters checked: own rigs or CC-BY 3.0 (LIBRARY.md §11). A Mixamo character body is the best upgrade (MIXAMO_DOWNLOADS.md). |
| Dressing (13 looks) | ready-for-review | `src/characters/looks.ts`: Himachali men (sadri / pattu jacket, Kullu topi with woven band), women (pattu dress, pattu shawl with woven border, dhatu), Kashmiri pheran with tilla border + skullcap, visitors in winter layers (beanie, muffler), barista (sweater + apron). Region repaint (vertex colours) + one cloth shader (wool twill, slub, woven hem borders). |
| Faces | stand-in | The body's simple face kept (no uncanny detail); smiles and expressions later. |
| Animation LOD | ready-for-review | NPCs are 'distance' tasks of the town scheduler (every frame < 15 m, 30 / 10 / 4 Hz further, frozen beyond 120 m high / 40 m low); not drawn beyond 90 / 70 / 45 m; paused with the hidden tab (AnimHub). Events are only emitted from an update, so a frozen NPC is silent. |
| Budget proposal | ready-for-review | Per person ≈ 2.0k triangles (body 1.9k + attachments ≤ 0.4k), 1 skinned draw + ≤ 4 attachment draws, one shared cloth program. Mixer ≈ 0.05–0.13 ms per close NPC (gallery, Dell laptop). Proposal: ≤ 16 animated NPCs in view on high, ≤ 6 on low; ≤ 3k triangles per person until LOD impostors exist. |

## 2. Locomotion and social gestures
| Item | Status | Notes |
|---|---|---|
| idle + breathing, walk (1.16 m/s clip), run (3.2 m/s) | ready-for-review (CC0) / needs-mixamo for realism | Player option walks at 1.3 m/s with planted feet (`LocomotionRig`). |
| turning | needs-mixamo | turn.look (head/trunk) only; in-place turn clips in MIXAMO_DOWNLOADS P1. |
| sit chair / sofa / cushion / carpet, stand up | stand-in | sit.down, sit.idle, sit.sofa, sit.cross; stand.up = sit-down reversed. Cross-legged is a pose on the chair base (needs-mixamo). |
| wave, namaste, talk, nod, clap, laugh | ready-for-review | Hand-keyed library clips; elder adds welcome.open and blessing.raise. |
| Rigged player avatar option | ready-for-review (not wired) | `src/characters/player/PlayerRig.tsx`: `LocomotionRig(character).update(dt, speed)`. **Swap:** in `src/player/Avatar.tsx` render `usePerson(lookId,'player').character.model` instead of the procedural body, and call `rig.update(dt, groundSpeed)` from Player's frame loop (drop the leg-cylinder swing). Player speeds must come down to 1.3 / 3.2 m/s (P02.5) or the feet slide. src/player/ is untouched. |

## 3. Venue NPCs (`src/world/config/npcs.json`)
| NPC | Anchor (venue export) | Status |
|---|---|---|
| Mountain Table chai-maker | `MT.anchors.CHAI_MAKER`, facing the kettle anchor | ready-for-review: seeded chai cycle (§6.2): bout of 6–14 strikes 0.45–0.75 s apart, speed-up mid-bout, softer last strike, grind tail 50%, ginger into the pan, bubbling 10–30 s, pour, serve (cup appears on the counter), wait 60–300 s. The pestle is phase-locked to each scheduled `chai.strike`. |
| International café barista | `IC.anchors['1 coffee sound']` | ready-for-review: coffee.prepare (coffee.tamp), pour, serve, idle. Coffee, not chai. |
| Chitthi Ghar postmaster | `CG.writer` (seated) | ready-for-review: write, page turn, fold, envelope, wax seal (wax.drip, letter.seal), stamp (letter.stamp), rest. |
| House of Fortune tarot reader / astrologer | `tarot_room.reader_seat`, `astrology_room.astrologer_seat` | ready-for-review: shuffle (fortune.shuffle), spread, select, flip, reading gestures / chart, explain. |
| Kashmiri hall: samovar attendant | `nav.targets.samovar` | ready-for-review: pour.samovar, kahwa.offer (chai.cup), idle. |
| Kashmiri hall: santoor + placeholder musician, 3 listeners | `targets['performer takht']`, `targets['back chairs']` | stand-in: one shared programme (scene seed): rest 40–90 s, piece 70–150 s; santoor.strike markers; listeners say "Wah!" (audience.wah) and clap (hands.clap) together at the end; one lead fires performance.applause once. Placeholder instrument = standing flute. Musicians on a moodha stool (cross-legged needs-mixamo). |
| Elderly woman host | building `welcome_host_cottage`, 3.4 m in front | **design to be approved**: namaste welcome, open-handed welcome, blessing (blessing.give), sits on a bench and stands. |
| Fairy | the square fir (`ground.square.tree`) | **design to be approved**: soft light spirit (emissive robes, translucent veined wings, motes; no lights), hover bob, appear / vanish fade (fairy.appear / fairy.vanish), greet, guide. |
| Nati dance | backlog / needs-mocap | nati.basic exists in the library; not convincing hand-keyed as a group. |
| Card players (Mountain Table, table A) | ready-for-review | `MT.seats` A1 and A4, facing each other: shuffle (cards.shuffle), deal (cards.deal), think, place cards, roll dice, move a piece, celebrate. |
| Wishing-tree ribbon | backlog | ribbon.tie exists; the wishing tree belongs to the ritual branch (no anchor exported yet). |

## 4. Framework
| Item | Status |
|---|---|
| Data-driven config `npcs.json` (look, routine, seed, anchor, scene) | ready-for-review |
| Behaviour runner: seeded, deterministic per cycle (seed + startAt reproduce everything; no poses synced) | ready-for-review (unit-tested) |
| Anchor resolution from venue exports, carried by `venueDelta` like the venues | ready-for-review (unit-tested) |
| Distance LOD / hide / tab pause | ready-for-review |

## 5. Measurements (6 Dec 2026, Dell laptop, headless Chrome, shared machine: indicative)
See TESTING_BOOK §13 entry "Phase 2 characters". High tier, suggested layout, dusk: light count 24 with and without NPCs
(constant); 13 NPCs add ≈ 27k triangles and ≈ 29–46 draw calls; scheduler CPU ≈ 0.7 ms/frame average with all NPCs
(all animation tasks together).

| Tier | View | NPCs | FPS median (off → on) | Lights (off / on) | Triangles added | NPC tasks frozen | Scheduler CPU (avg ms) |
|---|---|---|---|---|---|---|---|
| high | Kashmiri hall, 6 NPCs in view | 13 | 3.4 (warm-up) → 24.7 | 24 / 24 | +26k | 0 | 0.70 |
| high | over the square | 13 | 14.8 → 14.0 | 24 / 24 | +27k | 0 | 0.72 |
| low | Kashmiri hall | 15 | 25.8 → 32.6 | 24 / 24 | +23k | 6 | 0.37 |
| low | over the square | 15 | 17.4 → 18.8 | 24 / 24 | +11k | 11 | 0.16 |
Headless Chrome on a shared machine: FPS moves ±30% between runs (no NPC cost shows above that noise). The light count is
constant (NPCs use emissive and sprites only). `node tools/characters/measure.mjs high|low` repeats it.

## 6. Open issues
- The CC0 body is stylised low-poly; dressing lifts it but realism needs a better body (Mixamo character or MPFB2).
- Sleeve / cuff seams follow triangle edges (some zig-zag at the wrists).
- Seated NPCs sit on the chair clip; floor / cross-legged sitting needs a Mixamo clip.
- Props in hands are simple stand-ins (props.ts); real props from the shared asset library later.
- Placements tuned for the suggested layout; the elder's bench and the fairy's spot are proposals.
