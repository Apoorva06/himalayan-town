# The shared animation library

One library for every animated body and object in the town, like the material and sound libraries. Gallery:
http://localhost:5202/?anim=gallery (dev only). Progress per item: `docs/animation/PROGRESS.md`. Mixamo checklist:
`docs/animation/MIXAMO_DOWNLOADS.md`. The ambient system (scheduler, wind, bus, ambient life) is in
`ANIMATION_SPEC.md`; this library builds on it and duplicates none of it.

## 1. Sources and licences

| Source | What | Licence | Where | Manifest |
|---|---|---|---|---|
| Quaternius "Animated Woman" (poly.pizza/m/9kF7eTDbhO) | idle, walk, run, sit.down, sit.idle, pick.up | CC0 1.0 | `public/assets/animations/cc0-base-a.glb` (clips only, 355 KB) | `anim-cc0-base-a` |
| Quaternius "Animated Human" (poly.pizza/m/c3Ibh9I3udk) | idle.b, walk.b, run.b, work | CC0 1.0 | `public/assets/animations/cc0-base-b.glb` (clips only, 239 KB) | `anim-cc0-base-b` |
| Hand-keyed (own work) | everything else (see PROGRESS.md) | own work | compiled at load from `src/anim/library/clips/*.ts` (no files) | `src/anim/library/manifest.json` |
| Object animations (own work) | doors, kettles, bells, chimes, flowers, wish previews... | own work | `src/anim/gallery/objects.tsx` + `src/anim/life/` | `src/anim/library/manifest.json` |
| Mixamo (Adobe terms) | pending: the user downloads (`MIXAMO_DOWNLOADS.md`) | `mixamo-adobe-terms`, embedded in GLB only | will be `public/assets/animations/mixamo-*.glb` | to add on arrival |

Both CC0 files were downloaded from poly.pizza without a login on 4 Dec 2026. The two test bodies (the same CC0
models, clips stripped) live in `src/anim/playground/assets/` and are loaded only by the dev gallery, so they are not
shipped. Checked and rejected: the other CC0 humans on poly.pizza use other rigs; several "animated character" models
there are CC-BY **3.0** (not allowed by our licence rule); Quaternius' Universal Animation Library download page links
only to Patreon / itch.io (not verified as login-free, so not used).

## 2. Pipeline
1. **Shared skeleton:** Mixamo bone names without the prefix (`src/anim/library/skeleton.ts`, `SHARED_BONES`). Clips
   bind by name, so one clip file drives every body. `findBone()` also accepts `mixamorig:` names.
2. **Clip files:** `tools/anim/pack_clips.mjs clips in.glb out.glb "Src=dst,..."` keeps only the named clips under the
   town's ids, drops scale tracks and every translation except `Hips` (another rig's bone lengths must not be forced
   onto a body), resamples and meshopt-compresses. Bodies: `pack_clips.mjs body` (no clips, 512 px WebP texture).
3. **Hand-keyed clips** are data: a few key poses in **anatomical channels** (`arm.fwd`, `arm.side`, `forearm.bend`,
   `head.pitch`, `thigh.out`, `knee.inward`, ...; degrees, in the character's frame). `compilePoseClip()` turns them
   into an additive three.js clip for each body, using that body's pose in the base clip's first frame, so a clip
   authored once is right on rigs whose bones are rolled differently (unit-tested). Curves are smooth Hermite splines
   between keys; a small deterministic "life" noise keeps holds from looking frozen. Seated clips are authored against
   the sitting pose.
4. **Runtime** (`Character` in `src/anim/library/character.ts`): sizes the body (1.62 m default), measures each walk /
   run clip's planted-foot speed, adds `foot.plant` markers at foot contacts, makes `stand.up` (the sit-down clip
   played backwards, until Mixamo's "Sit To Stand" arrives), builds the prop sockets, and plays a base clip plus an
   additive gesture layer with cross-fades. Characters of the same body share the compiled clips.

## 3. State graph and transitions (`graph.ts`)
Base states: `idle`, `walk`, `run`, `sit.chair`, `sit.sofa`, `sit.floor`. Walk / run choose by ground speed with
hysteresis (no flicker at a boundary). Standing states cross-fade (0.25–0.3 s). Sitting goes idle → `sit.down` →
seated loop; standing up through `stand.up`; one seat to another through standing. Gestures (wave, namaste, clap,
talk, drink, point, …) are additive overlays on whichever base is playing, so a seated person can talk or clap.

## 4. Root motion and foot speed
All clips are in place. Measured planted-foot speeds on the 1.62 m test body: **walk 1.16 m/s, run 3.20 m/s**
(variant B: walk 0.83, run 3.77). Playback rate = ground speed ÷ clip speed, clamped to 0.6–1.7.
**Recommended player speeds (P02.5):** walk **1.3 m/s** (rate 1.1 on clip A), stroll 1.0 m/s, run **3.3 m/s**; never
4.5 / 8 m/s as today (rate would hit the clamp and the feet would slide).

## 5. Prop sockets
`SOCKETS` in `skeleton.ts`: `hand_R`, `hand_L` (8 cm along the hand, 3 cm towards the palm), `head`, `back`, `hips`.
Each socket is oriented like the character frame in the reference pose, so per-clip prop offsets
(`PoseClipDef.props: { socket, prop, from, to, offset, rot }`) mean the same on every body. The gallery shows
stand-in props (`props.ts`: kulhad, glass, kettle, card, deck, pen, letter, envelope, seal, wax, bansuri, mic, dhol
stick, santoor mallet, ribbon, harsingar flower, garland, token, dice, piece, pestle, spoon, book, diya, tray); the real
props come from the shared asset library and keep the socket offsets.

## 6. Event markers
Clips carry markers (`{ t, event, data }`); the `Character` emits them on the shared `townBus` as the clip passes
them (once per pass, loop-safe), with ids `<character>:<clip>:<pass>:<t>`, origin `local`. Names are in
`src/events/names.ts` (`foot.plant`, `hands.clap`, `cup.sip`, `pour.start`, `strike`, `card.flip`, …), so the sound
engine plays them through the same bus. In the gallery the sound branch's files are not present: markers play a soft
synthesised tick (`gallery/sound.ts`) and show in the event log.

### Markers and networked names
Some marker names are also networked event names (`cards.deal`, `fortune.shuffle`, `temple.bell`, `letter.seal`,
...). Rule: when a person's action is a clip, the network sends only the **gesture start** (`{ state | gesture,
startAt }`); the sound then comes from the clip's marker on each client. Do not also relay the marker name, or it
would sound twice (the id rule would not catch it, because the marker ids are per client).

## 7. Multiplayer
Never poses. Per avatar: transform at ~10 Hz (interpolated), and on change `{ state, startAt, seat?, prop? }`
(`seat` = a venue anchor id, `prop` = a prop id). Gestures are bus events with an id and `startAt`. Each client walks
the state graph and plays the clips itself; markers are local events (every client fires its own, so nothing is
sent twice). Late joiners jump to the steady state (seated loop, not the sit-down).

## 8. Budgets and mobile
| Item | Budget | Measured (5 Dec 2026, Dell, Iris Xe, shared machine) |
|---|---|---|
| Clip file size | ≤ 60 KB per second of 41-joint clip (meshopt) | ~11 KB/s (cc0-base-a: 355 KB for 32 s) |
| Hand-keyed clip | 0 bytes shipped; compile ≤ 20 ms per clip per body | all 25+ compile in well under a second per body, once (shared by every instance of that body) |
| Mixer per avatar | ≤ 0.1 ms per update | 0.05–0.08 ms (base + gesture layer) |
| 10 / 30 / 60 avatars, high | ≥ 60 fps; anim CPU ≤ 3 ms | 356 / 196 / 126 fps; 0.77 / 1.28 / 2.0 ms (after P4; P1 run: 261 / 157 / 101) |
| 10 / 30 / 60 avatars, low (phone tier) | anim CPU ≤ 1 ms | 395 / 236 / 168 fps; 0.04 / 0.12 / 0.28 ms |
Animation LOD comes from the scheduler's distance tier (`QUALITY_ANIM`): close avatars every frame, then 30 / 10 /
4 Hz, frozen beyond 120 m (low tier: 30 / 15 / 5 Hz, frozen beyond 40 m). Phones should also: cap visible animated
avatars (about 20), drop gesture layers beyond 20 m, and skip finger tracks.

## 9. What is in the library (5 Dec 2026)
97 items (`PROGRESS.md` has the full table): **P1** human (25), **P2** environment (11, two owned by the stream
branch), **P3** café and kitchen (12), **P4** venue sets (49). P5 (fairy, elderly-woman host) is deferred by the user.
Hand-keyed clips: `clips/human.ts`, `clips/cafe.ts`, `clips/venues.ts`. Objects: `gallery/objects.tsx` (P2),
`gallery/objectsVenue.tsx` (P3), `gallery/objectsP4.tsx` (P4), using the effect components in `src/anim/life/`
(`Nature.tsx`: `Snowfall`, `patchSnowCover` + `useSnowAccumulation`, `SwayingDeodar`, `WindChimes`, `HarsingarFall`).
Hand-keyed clips compile lazily on first play and are shared by every character of the same body.

### Hooks for other branches
- **Vegetation (trees branch):** `<AnimHub vegUniforms={vegUniforms} />` drives `uWind` / `uTime`;
  `useSnowAccumulation(snowing, rate, start, vegUniforms)` drives `uSnow`.
- **Stream (stream branch):** read `animUniforms.uTime`, `uWind`, `uWindDir` for ripples and
  `snowUniforms.uSnowCover` for the banks. The hidden spring stays behind the café.
- **Ritual (ritual branch):** `wish.to.light` and `wish.to.flower` are preview options to choose from; the
  ritual branch owns the choreography and emits `wish.tie`, `wish.bloom`, `closing.glow` on `townBus`.
- **Fortune branch:** split Mithu's tail, wings and body into groups for `standInAdapter`, or give the CC-BY model
  the bone names in `mithu.json` (`bones`), including the new `flutter` action.

## 10. The current town avatar
`src/player/Avatar.tsx` is primitives (cylinders, a torus shawl, a cap) with two leg groups swung by code. It has no
skeleton, so no library clip can play on it; the gallery shows it with that note. It must be replaced by a body
rigged on the shared skeleton (spike AV-1: MPFB2 / MakeHuman body → Mixamo auto-rigger, or a CC0 body), keeping its
look (woollen coat, shawl, Himachali cap) as clothing on that body.

## 11. Phase 2 characters (6 Dec 2026)
| What | Where | Licence |
|---|---|---|
| CC0 body (Quaternius "Animated Woman", Mixamo-named skeleton, 1,908 triangles) | `public/assets/characters/cc0-body-a.glb` | CC0-1.0 (poly.pizza/m/9kF7eTDbhO) |
| Looks (13 dressed people), runtime dressing, cloth shader | `src/characters/looks.ts`, `body.ts`, `dress.ts` | own work |
| Attachments: Kullu topi with woven band, dhatu knot, beanie, muffler, bun, fairy wings and glow | `src/characters/attachments.ts` | own work |
| Character clips: crush.strike, crush.grind, ginger.add, letter.stamp, blessing.raise, welcome.open, fairy.hover / greet / guide, kahwa.offer | `src/characters/clips.ts` | own work |
| NPC runner, routines, chai-cycle scheduler, anchors | `src/characters/npc/`, `src/world/config/npcs.json` | own work |
Checked and rejected: other Quaternius characters on poly.pizza use their own rig (Abdomen / Torso / Foot.L bone names, not
the shared skeleton), and the "Animated Base Character" and "Worker" pages state CC-BY 3.0 (not allowed). The "Animated
Human" mannequin shares bone names but not the rest frame (its hips sit at the armature origin, scale 69): the cc0-a clips
throw it off-screen, so it is not used for NPCs.
