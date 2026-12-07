# Avatar animation plan

Status: research + a small test, 4 Dec 2026 (branch `worktree-animation`). **Nothing is wired into the town.**
Related: TECHNICAL_SPEC §8 (MakeHuman vs Mixamo), DEVELOPMENT_MAP P01 (spike AV-1), P02.3 (shared animation GLB),
S02.2 (animation-state sync), E06.1 (hand-keyed Nati).

## 1. Where we are
`src/player/Avatar.tsx` is a procedural stand-in: cylinders for legs swung by `Player.tsx`, a coat, shawl, head and
Himachali cap. No skeleton, no clips. The player moves at 4.5 m/s walking and 8 m/s running, about three times natural
speed (people walk at 1.2–1.5 m/s and jog at 2.5–3.5 m/s); P02.5 retunes this, and the clips below need it.

## 2. Clips the town needs, and where each can come from

Legend: **M** Mixamo (free Adobe login; Adobe terms allow use in games, not redistribution of raw files),
**Q** Quaternius (CC0: Universal Animation Library and the animated character packs), **H** hand-keyed in Blender
(own work), **—** not available.

| Clip | Who uses it | Mixamo | Quaternius CC0 | Recommendation |
|---|---|---|---|---|
| idle (several variants) | everyone | many (breathing, look around, weight shift) | yes (idle variants) | M for realism; Q as the CC0 fallback |
| walk, run (in place) | everyone | many, with an "In Place" option | yes | M (more natural gait); test clip measured below |
| sit: chair (down, idle, up) | cafés, Chitthi Ghar, tarot reader | Stand To Sit, Sitting Idle, Sit To Stand | sit down / sitting idle | M |
| sit: floor cushion (cross-legged) | Mehfil hall, temple | a few cross-legged / sitting-on-ground clips (check names when logged in) | not reliable | M if a good one exists, else H (one pose + breathing) |
| sit: bench | street, bonfire | chair clips work with a lower seat anchor (AV-03 ≤ 5 cm) | as chair | M + anchor offset |
| wave | greeting | Waving (several) | yes | M |
| namaste | greeting, host | — (TECHNICAL_SPEC §8) | — | **H**: a pose (palms together at the chest, small bow) blended over idle, ~2 s |
| garland placing (host) | welcome, blessing.give | reach / give clips as a base | — | **H** on top of an M "reach forward" clip; garland is a prop parented to the hands |
| card shuffle + dealing (tarot reader) | House of Fortune, games café | some card / dealing clips exist on Mixamo (verify while logged in) | — | M if usable, else **H** (seated upper-body loop; cards are props); events `fortune.shuffle`, `cards.deal` |
| writing (Chitthi Ghar) | letter desk | seated writing / typing clips (verify) | — | M seated base + H hand pass; events `letter.stamp`, `letter.seal` |
| clapping | performances, `performance.applause` | Clapping, Sitting Clap | — | M |
| holding chai | everywhere | — | — | **H** pose layer (arm + hand) over idle/walk/sit |
| Nati dance | E06.1 | — | — | **H** (already planned) |

Other CC0 / CC-BY sources checked: Kenney's animated characters (CC0, toy-like proportions, few clips), the Khronos
glTF samples (test files only), CMU motion capture (free, but not CC0 / CC-BY: excluded by our licence rule).
Ready Player Me and VRoid are out (licence / anime style). Poly Pizza hosts Quaternius' CC0 characters with direct
GLB links and no login, which is how the test character below was fetched.

## 3. Recommended pipeline (one shared animation library, like the material and sound libraries)
1. **Rig standard: the Mixamo humanoid skeleton, names without the `mixamorig:` prefix** (`Hips`, `Spine`, `Spine1`,
   `Spine2`, `Neck`, `Head`, `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand` + fingers, `LeftUpLeg`, `LeftLeg`,
   `LeftFoot`, `LeftToeBase`, mirrored). Mixamo, Quaternius' library and the test character already use it, so most
   clips need **no retargeting**. MakeHuman / MPFB2 bodies (TECHNICAL_SPEC §8) are rigged by uploading them to Mixamo's
   auto-rigger (or with an MPFB2 Mixamo-compatible skeleton if it fits), then all presets share this one skeleton.
2. **Retargeting** only for clips on another rig: in Blender (free), with a free retarget add-on, never at runtime.
   Hand-keyed clips (namaste, garland, holding chai, writing hands) are made directly on the shared skeleton.
3. **Clip format:** in place (no root motion; the controller moves the avatar), 30 fps, resampled, quantized and
   meshopt-compressed with gltf-transform (`tools/anim/pack_avatar_test.mjs` is the template). Clip ids follow the
   town's naming: `idle`, `walk`, `run`, `sit.chair.down`, `sit.chair.idle`, `sit.floor.idle`, `wave`, `namaste`,
   `clap`, `cards.shuffle`, `cards.deal`, `write`, `garland.place`, `hold.chai` (a layer).
4. **Shared library:** avatar bodies ship **without** clips; clips live in a few library files loaded once
   (`public/assets/animations/locomotion.glb`, `social.glb`, `seated.glb`, `venue-<name>.glb`), catalogued in
   `docs/animation/CLIPS.md` and the asset manifest (Mixamo content as `mixamo-adobe-terms`, kind `model`, embedded
   only). three.js binds clips to bones by name, so one clip drives every avatar. Venue-specific clips load with
   their venue.
5. **Runtime:** one `AnimationMixer` per visible avatar, run as a `'distance'` task of the town scheduler (every frame
   close, slower far away, frozen beyond ~70 m; distant avatars switch to a cheap pose or an impostor). Locomotion is a
   speed-driven blend (`locomotionWeights`) with each clip's playback rate set so the feet stay planted
   (`clipTimeScale` = ground speed ÷ the clip's own foot speed, measured from the clip at load by
   `footSpeedFromSamples`). Walk and run stay in step while blending. Gestures are one-shots that fade over the
   locomotion or seated layer; "holding chai" is an additive or masked upper-body layer.
6. **Events:** clips emit the shared bus names at their key frames (`cards.deal` when a card leaves the hand,
   `letter.stamp`, `performance.applause`, footsteps through the sound engine's `onFootstep` hook), so sound lines up.

### Does the user need to download anything?
**Yes, for the realistic set: Mixamo clips need the user's free Adobe login.** Suggested batch (FBX, "Without Skin",
30 fps, "In Place" ticked for locomotion): 3 idles, walk, slow walk, run, stand-to-sit, sitting idle, sit-to-stand,
one cross-legged floor sit, waving, clapping, sitting clap, any card-dealing and writing clips found. Put the raw FBX
files in `assets-src/animations/mixamo/` with a dated snapshot of Adobe's terms in `assets-src/licences/`; the
agent then converts and packs them. Quaternius' CC0 Universal Animation Library is the no-login fallback (its download
page on quaternius.com / itch.io was not verified in this session).

## 4. The test (done)
- **Character:** Quaternius "Animated Woman" (CC0, https://poly.pizza/m/9kF7eTDbhO), downloaded without a login on
  4 Dec 2026. Mixamo-named skeleton (41 joints), 1,908 triangles, one texture. Stylised low-poly: a pipeline test only,
  **not** the town's look.
- **Packed:** `tools/anim/pack_avatar_test.mjs` kept 5 clips (idle 8.3 s, walk 1.17 s, run 0.67 s, sit.down 4.4 s,
  sit.idle 6.4 s), renamed them, resampled, quantized, meshopt + WebP 512 px. 1,379,768 B → **497,936 B**; of that the
  5 clips alone are about **195 KB** (≈ 7 KB per second of clip for 41 joints). Validator: 0 errors. The source's
  skinned-mesh node carried an FBX scale of 100 (ignored by glTF); the pack script clears it.
- **Where:** `src/anim/playground/assets/quaternius-woman-test.glb`, loaded only by the dev playground (lazy, with
  `?avatar=1`), so it is not in the production build and not in `public/assets` (no manifest entry needed; record it in
  the manifest if it is ever shipped).
- **Blend:** `src/anim/avatar/AvatarTest.tsx` walks a circle at the speed slider, blending idle → walk → run, and sits
  (stand-to-sit, then sitting idle) and stands on a button. The body is sized to 1.62 m from its drawn bounds.
- **Measured foot speed:** walk clip **1.16 m/s**, run clip **3.20 m/s** (planted-foot speed from 60 samples per cycle).
  Natural values, so the clips play at rate 1.0 at those speeds; at today's 4.5 m/s the rate would hit the 1.7 cap and
  feet would slide: P02.5 must bring walking near 1.2–1.5 m/s.
- **Cost:** mixer update **0.013–0.03 ms** per frame for one character walking (5 actions, 3 blending), up to
  ~0.13 ms during a cross-fade, on the Dell laptop (shared machine: indicative).
  Rough scaling: 30 avatars ≈ 0.5–1 ms CPU if all were close; the distance tiers cut that sharply.
- **Checked (scripted, with screenshots):** walk at 1.2 m/s and run at 3.5 m/s blend and move round the circle;
  sit-down plays through (4.4 s) and hands over to sitting idle; standing up returns to walking. Not checked: seat
  alignment (the playground has no seat under her: AV-03), clothing clipping (no clothes on the test body), and the
  look of the blend by the user.
- **Lesson for the real pipeline:** in development React runs memos and effects twice (StrictMode). Measuring a
  model and starting its actions must not depend on running once: reset the scale before measuring, start actions
  in an effect, and keep per-avatar state out of props that change.

## 5. Multiplayer: what is synced
Never bone poses. Per avatar, the server relays:
- **Transform** (position, heading) at ~10 Hz; clients interpolate. Locomotion speed comes from the interpolated
  movement, so walk/run blending and foot rates are computed locally.
- **State id + start time** when it changes: `{ state: 'sit.chair' | 'sit.floor' | 'sit.bench' | 'idle' | …, seat?: anchorId, startAt }`.
  Late joiners jump straight into the steady state (sitting idle), not the transition.
- **Gestures** as bus events with an id and `startAt` (`avatar.wave`, `avatar.namaste`, `avatar.clap`): each client
  plays the clip once (de-duplicated by id, like every other event) and sounds follow from the same event.
- **Idle variation** (which idle variant, when) is local and seeded per avatar: never sent.
That is a few bytes per change, plus the transform stream that movement needs anyway.

## 6. Next steps (when P01 / P02 are approved)
1. User downloads the Mixamo batch (§3). 2. Spike AV-1 bodies rigged on the shared skeleton. 3. Pack
`locomotion.glb` + `social.glb` + `seated.glb`; catalogue them. 4. Hand-key namaste, holding chai, garland, writing
hands. 5. P02.5 speeds, then wire `AvatarTest`'s blend into `Player.tsx` behind a quality-tier check.
