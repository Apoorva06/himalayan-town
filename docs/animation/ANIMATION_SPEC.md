# Animation spec: the town animation system and ambient life

Status: **READY_FOR_REVIEW** (4 Dec 2026, branch `worktree-animation`). Review in the playground:
`npm run dev -- --port 5202`, then http://localhost:5202/?anim=1 (add `&tier=low`, `&avatar=1`, `&tod=0.8`).

The motto: subtle, natural, alive. Nothing bounces, nothing loops visibly, nothing moves in step with its neighbour.

## 1. The system (`src/anim/`, `src/events/`)

| Part | File | What it does |
|---|---|---|
| Hub | `AnimHub.tsx` | The **one** `useFrame` of the animation system (priority −10). Each frame: wind → shared uniforms → scheduler tasks. Pauses while the tab is hidden. Mount once inside the Canvas. |
| Scheduler | `scheduler.ts` | Runs CPU tasks at their tier: `'frame'`, `30` Hz, `10` Hz or `'distance'` (rate from the camera distance). Priority order, staggered start, accumulated `dt`, clamped hitches, CPU-time stats. Pure; no per-frame allocation. |
| Town clock | `town.ts` | `townScheduler.time` is the town's animation time (stops while hidden). `animUniforms.uTime` is the single time uniform every animated shader reads. |
| Wind | `wind.ts` | One town wind: direction, base strength, gusts from seeded value noise (same seed + time = same gusts on every client). Writes `uWind`, `uGust`, `uWindDir`. |
| Ambient format | `ambient.ts` + `src/world/config/anim/ambient.json` | `AmbientAnimator` presets: `sway`, `flutter`, `bob`, `flicker`, `puff`, `drift`, validated by `validatePresets()`. Pure CPU twins of the shader maths (`swayAngles`, `flicker`, `bob`). |
| Shaders | `shaders.ts` | `patchAmbient(material, {sway, flicker, cloth})` adds motion to a `MeshStandardMaterial` (lighting, fog, shadows unchanged); `driftMaterial` (looping GPU particles); `flameMaterial`. |
| Idle scheduler | `idle.ts` | Data-driven creature idles: weighted actions, no repeats within `noRepeat`, cooldowns, rest gaps, an independent blink clock, `hold()` for scripted sequences. |
| Event bus | `src/events/bus.ts`, `names.ts` | The typed bus shared with sound (§2). |

### Rules the system enforces
- **Lights never change.** No animation adds, removes, hides or culls a light; the light count is fixed (5 in the playground, checked every second and by `tools/anim/measure.mjs`). "Flicker" changes `intensity` or emissive only. Lantern glass and coals flicker in the shader (`vFlick` multiplies the emissive), so most flicker costs nothing on the CPU.
- **GPU first.** Lantern sway, cloth, flames, embers, smoke, steam and bird wing beats are vertex/fragment shader work driven by `uTime` and the wind. CPU tasks only for: light intensities (distance tier), snow-puff spawning (10 Hz, writes one small attribute range), birds while airborne, Mithu, the avatar mixer, the fire flare decay.
- **No per-frame allocation** in tasks, hub or shaders' CPU side.
- **Distance LOD.** Shader motion fades to still between 60 % and 100 % of `uAnimFar` (per tier). Distance tasks: high ≤15 m every frame, ≤35 m 30 Hz, ≤70 m 10 Hz, ≤120 m 4 Hz, beyond frozen (frozen tasks accumulate no time, so they resume without a jump). Medium and low use shorter bands.
- **Tab hidden.** `visibilitychange` pauses the scheduler and the town clock; on return nothing jumps (dt is clamped to 0.1 s).
- **Quality tiers** (`QUALITY_ANIM`): low caps 30 Hz tasks to 15 Hz and 10 Hz to 5 Hz, uses 0.4× particle counts (draw range only, no buffer rebuilds), ~0.55× birds, rarer snow puffs, `uAnimFar` 50 m (high 120 m).
- **Reduced motion:** `AnimHub reducedMotion` sets `uAnimOn = 0`: sway, cloth and flicker hold still.

## 2. Shared event names (animation + sound)

One emit drives both: `townBus.emit('wish.bloom', { pos, eventId, origin })` (`anim.emit` is the same object).
The payload is the sound engine's `emit(name, { pos, eventId, origin })` shape, plus `startAt` (shared start time
for timed sequences) and `data`. `pos` is `{x, y?, z}`, structurally the sound engine's `Vec2 {x, z}`.

| Rule | Detail |
|---|---|
| Naming | `area.action`, lower case, dots (`fortune.pick`, `birds.lift`). Every name in the sound branch's `AUDIO_EVENTS` is listed in `TOWN_EVENTS` with the same spelling. |
| Ids | Networked events carry `eventId = makeEventId(senderId, counter)`. The bus drops an id seen in the last 30 s (same rule and code as the sound engine's `EventDeduper`), so an echo, retransmit or reconnect replay animates and sounds once. |
| Local-only | `localOnly` names (UI, own discovery cue) from `origin: 'remote'` are dropped (sound's `shouldPlay`). |
| Ambient | Client-side life (`birds.lift`, `snow.puff`) is `networked: false`: each client runs its own; never sent. |
| Sequences | A sequence starts with one networked event (`mithu.pick.start`, with `startAt` on the server clock). Every client runs it locally; its sub-events get ids derived from the start id (`<id>/fortune.pick`), so a relayed copy is also dropped. Late joiners compute their position from `startAt`. |
| Aliases | `EVENT_ALIASES`: `ceremony.glow` → `closing.glow` (the sound name). The ritual branch should emit `wish.tie`, `wish.bloom`, `closing.glow`; the alias keeps its current spelling working. |

| Event | Networked | Sound | Animation |
|---|---|---|---|
| `wish.write`, `wish.tie`, `wish.bloom` | yes | ritual sounds | ritual branch choreography (unchanged there) |
| `closing.glow` (alias `ceremony.glow`), `closing.bells` | yes | magic glow / bells | ritual closing wave |
| `fairy.appear`, `fairy.vanish`, `blessing.give`, `lantern.light` | yes | magic set | to build per venue (lantern.light ramps emissive, never a new light) |
| `fortune.parakeet`, `fortune.pick` | yes | parakeet call, card | fired by Mithu's pick-card sequence at 0.15 s and 2.35 s |
| `mithu.pick.start`, `mithu.pick.end` | yes | — | start / end of the pick-card sequence |
| `fortune.shuffle`, `cards.shuffle`, `cards.deal` | yes | cards | avatar clips at integration (tarot reader, games café) |
| `temple.bell`, `fortune.bell`, `door.bell` | yes | bells | `bell.hanging` sway preset ready; bell swing at integration |
| `letter.stamp`, `letter.seal`, `letter.open` | yes | letters | writing clip at integration (Chitthi Ghar) |
| `performance.applause`, `game.win` | yes | applause | clapping clip at integration |
| `fire.stoke` | yes | (later) | flame and ember flare for ~3 s (`data.key` picks the fire) |
| `birds.lift`, `birds.settle` | no | (later: wing flutter) | flock lifts / lands (`data.key` picks the flock) |
| `snow.puff` | no | (later: soft slump) | emitted when a puff spawns |
| `ui.*`, `discovery.found` | local only | UI | — |

### How the sound engine adopts the bus (at integration)
1. Move `EventDeduper` out of `src/audio/policy.ts` to the one in `src/events/bus.ts` (same behaviour, same 30 s), or keep both: the bus has already dropped duplicates, so the engine's deduper never fires twice.
2. In the engine's start-up: `townBus.on('*', (e) => this.emit(e.name, { pos: e.pos, origin: e.origin }))`. Unknown names return false in `AUDIO_EVENTS` lookup, so animation-only events are ignored.
3. Interactions call `townBus.emit(...)` instead of `audio.emit(...)`; animation listens to the same bus.
4. `src/anim/random.ts` duplicates `rng` / `NoRepeatPool`-style helpers from `src/audio/random.ts`; merge into one module at integration.

### Vegetation wind hook
`<AnimHub vegUniforms={vegUniforms} vegWindScale={1} />` (trees branch: `src/world/vegetation/library/material.ts`
exports `vegUniforms`). The hub then writes `vegUniforms.uWind = townWind.strength × scale` and `uTime` every frame
(`shareWindWith`), so trees, flags, lanterns and smoke move with the same gusts. Without the prop the vegetation keeps
its own (default off) wind.

## 3. Per-animation behaviour (presets in `src/world/config/anim/ambient.json`)

| Animation | Component | Behaviour | CPU per frame |
|---|---|---|---|
| Lanterns | `life/Lanterns.tsx` `HangingLanterns` | Pendulum sway ~2° (period 3.4 s + a 2.3× overtone), leaning downwind and swinging more in gusts; phase from position. Glass and flame flicker ±12 % with a rare dip. 2 draw calls for any number of lanterns. Point lights near them: `useLightFlicker` (intensity only). | 0 (shader); light flicker = 1 distance task per light |
| Cloth | `life/Cloth.tsx` `PrayerFlags`, `ClothPanel` | Flutter pinned on the top (or left) edge, travelling ripple + second harmonic, normals bent so light moves across folds; gust fronts travel downwind across the town. Lung-ta colours in order (blue, white, red, green, yellow), sun-faded, hand-cut sizes. Presets: prayer flag, banner, curtain, shawl, pennant. | 0 |
| Snow puffs | `life/SnowPuffs.tsx`, `life/snow.ts` | Each source (branch or roof edge) sheds snow at random gaps (9–26 s branch, 14–40 s roof); a few clumps then fine powder, air drag, wind drift, fade. One pooled `Points` (ring buffer, ≤8 live puffs), partial attribute upload per puff. Sources beyond `uAnimFar` skip. | 10 Hz check (5 Hz low) |
| Fire | `life/Fire.tsx` | Bonfire: three crossed noise-flame quads, embers (36), smoke (26, slow, grey, wind-bent), coals emissive flicker, stones, logs. Angithi: iron brazier, glowing coals, small flame, sparse embers. `fire.stoke` flares for ~3 s. | flare decay at 30 Hz only while flaring |
| Smoke, steam | `life/Drift.tsx` | Incense: a thin rising curl that widens; samovar steam; chai-cup wisps. GPU looping particles; counts follow the tier. | 0 |
| Birds | `life/Birds.tsx`, `life/flock.ts` | 9 small dark birds on a ridge (5 on low). At dusk (time of day 0–0.55) the flock lifts every 50–140 s, climbs, circles once or twice over the street (16–26 s) with wing beats and glides, and glides back to its own spots. One InstancedMesh; wing beats in the shader. | 0 while perched; 30–60 Hz distance task while airborne |
| Mithu idle | `mithu/*`, `src/world/config/anim/mithu.json` | Blink every 2.2–6.5 s (18 % double), breathing, small stepped head re-aims, and actions: look (snap to a side, hold, snap back), tilt (the head cock), preen (head round to the wing, nibbling), hop (sideways along the perch and back), tail flick, ruffle. No action repeats within 2; preen, hop and ruffle have cooldowns. | 1 distance task |
| Mithu pick-a-card (stub) | `mithu/pose.ts` `pickCardPose` | Look at the visitor and call (`fortune.parakeet`), hop down to the chest, dip, pull a card (`fortune.pick` at 2.35 s), hop back, present it with a head cock, `mithu.pick.end` at 5.2 s. | same task |

### Mithu on the stand-in now and a real model later
The idle and the sequence write **channels** (`MithuChannels`: head yaw/pitch/roll, body pitch/roll, root offset,
tail, wings, fluff, blink, beak, card). Adapters map channels onto a model:
- `standInAdapter({ root, body, head, lids, tail, wingL, wingR, card })`: separate groups. The playground has a light
  stand-in (`MithuStandIn.tsx`). The fortune branch's `Mithu.tsx` already has `head` and lids as separate parts; to use
  every channel it needs its tail, wings and body split out of the merged body group (a small change in that branch),
  and its own `useFrame` idle removed in favour of `MithuAnimator`.
- `boneAdapter(model, map)`: a rigged GLB; the channel → bone map is `bones` in `mithu.json` (fill in bone names when
  the CC-BY model from `docs/fortune/MITHU_MODEL.md` arrives). Missing bones are skipped.
- A model with hand-made clips uses the `clips` map (action id → clip name) and plays clips instead of channels.

## 4. Budgets (measured 4 Dec 2026, playground, Dell laptop, Iris Xe, real Chrome; details in TESTING_BOOK §13)

| Measure | Budget | Measured |
|---|---|---|
| Animation CPU per frame (all scheduler tasks) | ≤ 0.5 ms high, ≤ 0.25 ms low | 0.10 ms high (0.13 with the avatar), 0.022 ms low |
| Extra draw calls for the whole ambient set | ≤ 60 | +50 (67 → 117) |
| Lights added by animation | 0 | 0 (5 before, while toggling, after) |
| Per-frame allocations in tasks | 0 | 0 by construction (allocations only on spawn / action change) |
| Avatar mixer (1 character, 5 clips) | ≤ 0.1 ms | 0.013–0.03 ms walking; up to ~0.13 ms while cross-fading into sitting |

Reliability: the laptop was shared with other sessions' GPU work. One clean GPU run (above); two later GPU runs lost
the WebGL context, so the post-fix re-check ran in software rendering (light count, pause, de-dup, avatar: all pass;
its FPS is meaningless). Treat FPS as indicative and the CPU ms as reliable to about ±50 %.

## 5. Integration steps per venue (nothing is wired into the town yet)
Common: mount `<AnimHub quality={settings.quality} reducedMotion={settings.reducedMotion} vegUniforms={vegUniforms} />`
once in the town Canvas; the 5-light pool of the v04 town stays as it is, and each pooled light that sits by a fire or
lantern gets `useLightFlicker(lightRef, baseRef, pos, preset)`.

| Venue (data) | Anchors / data to use | Animations |
|---|---|---|
| House of Fortune (`houseOfFortune.json`) | `anchors.mithu_station.mithu` (perch), `mithu_station` (table = card chest: pass `chest` relative to the perch), `visitor` (for `visitorYaw`); `free_tarot_station`, `tarot_room` | `MithuAnimator` + `standInAdapter` (or `boneAdapter`); the booking flow emits `mithu.pick.start` with an id and `startAt`; lanterns at the veranda; `fortune.shuffle` / `cards.deal` drive the reader's avatar clips later |
| Kashmiri courtyard and Mehfil hall (`public/assets/venues/kashmiri/venue.json`) | `instances` `samovar_*`, `kettle`, `khos_kahwa`, `lantern`, `deodar*`; `lights` (baked) | `Drift steam.samovar` at each samovar lid, `steam.chai` over `khos_kahwa`; `HangingLanterns` or `patchAmbient` sway + flicker on the `lantern` instance material; `SnowPuffs` on the courtyard deodars and roof eaves |
| Pagoda temple (`src/world/config/temple.ts`) | `ANCHORS` `temple-bell` (ring-bell), `temple-diya` (light-diya) | `temple.bell` event → bell swing (`bell.hanging` preset, a decaying swing) + sound; `lantern.light` / diya flame with `lamp.flame` flicker; `smoke.incense` at the shrine; prayer flags on the approach |
| International café, Mountain Table (`internationalCafe.json`, `mountainTable.json`) | `CHAI_MAKER`, `ATTENDANT`, `AUDIO_fire`, `AUDIO_kettle`, `AUDIO_cups`, `AUDIO_cards`; International café `1 chai sound`, `3 host` | Fireplace: `Fire kind="angithi"`-style coals + flames at `AUDIO_fire`; `steam.chai` at `AUDIO_kettle` / cups; curtains with `cloth.curtain`; TL.4 chai pour in time with the sound's chai cycle (`chai.ts` events) |
| Town (v04) | the 5-light pool, venue adapters | Prayer flags across the street and at the bonfire clearing; bonfire `Fire kind="bonfire"` in the deodar clearing (never in the square); birds on two or three roofs; snow puffs on roofs along the main street; the town wind shared with the trees |
| Ritual (wishing tree) | its own branch | Keeps its choreography; only switch its emits to `townBus.emit('wish.tie' / 'wish.bloom' / 'closing.glow', …)` |

## 6. Files
`src/anim/` (system, `life/`, `mithu/`, `avatar/`, `playground/`), `src/events/`, `src/world/config/anim/`,
`src/anim/review.json` (review marks), `tools/anim/measure.mjs`, `tools/anim/pack_avatar_test.mjs`,
`tests/unit/anim-system.test.ts`, `vite.config.ts` (dev-only `/__anim-review`), `src/main.tsx` (dev-only route).
