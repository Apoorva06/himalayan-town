# Sound design spec: the town soundscape

Status: library and engine READY_FOR_REVIEW (4 Dec 2026). Nothing is integrated into a venue until the user approves each
sound in the gallery (`/?sound=1`). Builds on TECHNICAL_SPEC §6 (audio system) and PRODUCT_SPEC §5. Map: DEVELOPMENT_MAP
Layer 5 (A01–A06). Catalogue with every file, licence and load list: `docs/assets/SOUNDS.md`.

## 1. Intent

A December evening in a Himalayan hill town (Kullu, Naggar, Manali, Landour, Kashmir): **realistic, relatable, dreamy,
misty**. Sound is intimate, warm and alive, never loud, never game-like. Silence and air are part of the design: the town
is quiet enough that a kettle, a crow or a temple bell is an event.

Rules of taste:
- Prefer authentic Indian and Himalayan field recordings (Himachal forest birds, an Indian house crow, an Indian imam-dasta
  mortar, an Indian temple bell, herders whistling near Manali). Where none exist under an allowed licence, use the closest
  honest stand-in and say so (§9).
- Nothing harsh: high-pass every file, tame 3–4 kHz, no clipping (true peak ≤ −1.5 dBTP).
- Nothing mechanical: loops are long (20–40 s) with crossfaded seams and random start phase; one-shots come from pools with
  no repeats, gain ±2 dB and rate ±4% jitter, and random gaps.
- Winter honesty: no insects, no cicadas, no dawn chorus. Sparse birds before dusk (bulbul, crows, a coal tit), a distant raven,
  an owl after dark.

## 2. Categories (what the library holds)

| Category | Contents | Behaviour |
|---|---|---|
| Ambient beds | wind through deodars (soft, gusty), quiet snowy night air, distant valley (village at night), winter night forest, leaves rustling, distant chatter (low-passed), café murmur, soft room tone, indoor hearth room, lodge interior | Zone beds, looping, crossfaded by the mixer (1.5 s) |
| Nature | Himachal forest birds, bulbuls, house crow, distant raven, coal tit, owl, distant dogs, herders whistling, branch creaks, snow sliding off a roof | Random emitters, positioned 15–45 m around the listener, gaps 25–300 s |
| Footsteps | snow crunch, stone path, wooden floor, bridge planks (+ footbridge creak) | `onFootstep(material, speed)`, pools of 6–8 |
| Fire | bonfire (large), small fire / angithi, pressure-lantern hiss (very soft), match strike | Positional loops; match strike in the lantern event |
| Bells | Indian temple bell (single strikes, soft ringing), small brass bell, entrance bell, wind chimes, singing bowl | Events and occasional emitters |
| Water (shared set) | spring trickle, calm stream, rocky stream, small cascade, single droplets | Positional loops, louder near the water (stream agent uses these ids) |
| Café / kitchen | adrak kutna (metal and stone mortars + scrapes), kettle boil, kettle whistle, chai bubbling, samovar (stand-in), chai pour, kahwa pour, cup on saucer, cup set down, spoon stir, coffee brewing, laughter, wooden door, chair | Chai-cycle scheduler + random emitters |
| Games | card shuffle, deal, dice (several / one), wooden pieces, carrom-style strike, small applause, audience applause | Events |
| Fortune | rose-ringed parakeet, wing flutter, page turn (+ shared shuffle, brass bell, singing bowl, wind) | Emitters + events |
| Letters (Chitthi Ghar) | paper rustle, paper unfolding, pen scratch, rubber stamp, envelope, wax seal, old clock ticking | Events + clock loop |
| Ritual / magic | ribbon tie (cloth), writing a wish, wish bloom, closing glow, closing bells, fairy appear / vanish, discovery, blessing, lantern glow | Named event hooks; **own-work synthesis** (§4) |
| UI | soft wood-tick clicks (3), confirm, toggle | Interaction bus, local only |
| Music | **empty labelled slots only** (pahari flute, santoor, acoustic guitar, dhol and nagara for Nati, closing instrumental, café background, crowd cheering, "Wah! Wah!") | Music bus; filled only with rights-cleared material |

## 3. Zones and venue collections

Every sound belongs to one or more **collections** (`tools/audio/sounds.json` → `catalogue.json`). A zone declares the
collections it needs; the engine loads them when the listener comes within 30 m and can free far ones (`unloadExcept`).
Nothing is loaded at town entry except `town` + `ui` (≈ 1.1 MB Opus, ≈ 69 MB decoded: see the memory note in SOUNDS.md).

| Collection | Venue / zone | Signature layers |
|---|---|---|
| `town` | open town, lanes | wind, snowy air, valley, birds, dog, creaks, snow slide, chimes, snow/stone steps |
| `square` | central square + main stage | distant chatter, temple bell, lantern hiss, applause, music slots |
| `bonfire` | main bonfire clearing | large fire, gusty wind, owl, creaks |
| `cafe` | chai café (`cafe_main`) | murmur, room tone, chai cycle (adrak, kettle, bubbling, pour, cups), spoon, laughter, door, chair, entrance bell |
| `intl_cafe` | International café | murmur, coffee brewing, cups, spoon, laughter, door, entrance bell |
| `mountain_table` | Mountain Table & Khel-Khilona | cards, dice, pieces, carrom, small applause, laughter, wooden floor |
| `kashmiri` | Kashmiri courtyard / hall | kahwa pour, samovar, murmur, applause, santoor slot, "Wah" slot |
| `chitthi_ghar` | Letter House | paper, pen, stamp, envelope, wax seal, clock, hearth, page turn |
| `fortune` | House of Fortune | parakeet, wings, shuffle, card pick, brass bell, singing bowl, soft wind, hearth, lantern hiss |
| `harsingar` | Harsingar garden | leaves, breeze, small fire, night forest, coal tit, owl |
| `spring` | hidden spring + explorers' area | trickle, droplets, calm stream, bridge steps and creak, distant wind, discovery cue |
| `stream` | the mountain stream | calm, rocky, cascade |
| `ritual` | wishing tree, ceremonies, fairy | ribbon, wish write/bloom, glow, bells, fairy, blessing, lantern |
| `homes` | houses with a hearth | hearth room, lodge interior, room tone, door, wooden floor |

Music allowances (TECHNICAL_SPEC §6.1): square 1.0, lanes 0.5, main bonfire 0.15, café 0.2, community hall 0.1,
House of Fortune 0.1, **spring / reading / stars 0**. Final zone shapes and positions are set after building placement and
terrain (A05.1); `src/audio/soundscape.example.json` is an illustration only.

## 4. Magical signature sounds (own work)

Stock "magic" sounds are loud and game-like, so these are synthesised (`tools/audio/synth.py`, numpy, fixed seeds): soft
attacks, D-major pentatonic (sits with Pahari and Kashmiri folk), warm low-passed tones, kalimba / glass / handbell timbres
and a generated room reverb. They are candidates like everything else; any of them can be replaced by a recording.

| Event hook | Sound | Character |
|---|---|---|
| `fairy.appear` | `magic.fairy.appear` | delicate crystalline chimes, rising, airy shimmer |
| `fairy.vanish` | `magic.fairy.vanish` | soft fading shimmer, descending |
| `wish.write` | `magic.wish.write` (or `letters.pen.scratch`) | soft pen on cloth |
| `wish.tie` | `ritual.cloth.tie` | fabric rustle (recording) |
| `wish.bloom` | `magic.wish.bloom` | ascending kalimba arpeggio over a gentle swell |
| `discovery.found` | `magic.discovery` | four-note melody, local only |
| `lantern.light` | `fire.match.strike` + `magic.lantern.glow` | match, then a soft whoomp |
| `blessing.give` | `magic.blessing` | warm low chord, one soft bell |
| `closing.bells` / `closing.glow` | `magic.closing.bells` / `magic.closing.glow` | soft handbells; warm swell before the closing music |

Usage: `engine.emit('wish.bloom', { pos, eventId, origin })`. The full list is in `src/audio/events.ts`.

## 5. Behaviours

- **Beds:** per zone, mixed by the pure mixer with equal-power shares; the engine ramps gains with a 0.5 s time constant
  (≈ 95% in 1.5 s). Each bed starts at a random point in its loop.
- **Random one-shots (emitters):** `minGap…maxGap` per emitter (cups 4–15 s, birds 25–90 s, dog 90–300 s, owl 60–180 s),
  no-repeat pools (never one of the last half of the pool), gain ±2 dB, rate ±4%. Active only while the listener's share of
  the emitter's zone is > 0.2.
- **Chai cycle (café):** TECHNICAL_SPEC §6.2 exactly: wait 60–300 s (mean 150) → 6–14 strikes 0.45–0.75 s apart with a
  mid-bout speed-up and a softer final strike, 50% scrape → 10–30 s later kettle boil → bubbling → pour → cup set down.
  Two mortar characters per session (metal imam-dasta, stone), rotating per bout.
- **Footsteps:** `engine.onFootstep(material, speed)` from the walk cycle, `material` from the ground under the player
  (`snow | stone | wood | bridge`); faster = slightly louder and brighter. Local only.
- **Indoor/outdoor:** a venue's own sounds heard from outside get −12 dB (`leak 0.25`) and a ~1.5 kHz low-pass that opens
  smoothly as you step in (log interpolation with the zone share). Outside sounds heard indoors get `isolation` (0.2–0.25).
- **Captions:** optional (`settings.captions`); notable sounds carry text such as "[ginger being crushed]".

## 6. Technical rules

- **One audio manager:** `src/audio/engine.ts` (`AudioEngine`). Plain class, outside React; the town calls `update(listener,
  heading, dt)` per frame (internally 10 Hz for mixing).
- **Graph:** voice → [low-pass] → [PannerNode, inverse distance] → gain → bus (ambient / music / voice / interaction) →
  duck → master → output. Sliders for every bus + Mute all, persisted (`src/audio/settings.ts`).
- **Unlock:** nothing is created until `unlock()` runs in a user gesture ("Enter the town" / "Sound on").
- **Pure, tested logic:** `mixer.ts` (zones → gains, music allowance, no-bleed priority, occlusion), `chai.ts`, `random.ts`
  (seeded pools and emitters), `policy.ts` (format, de-duplication, ducking, voice limit, footsteps).
- **No bleed:** zones are visited by priority; the current zone takes its share first, so a neighbouring venue only gets what
  is left. Quiet zones have `musicAllowance 0` and `isolation 0` and the highest priority. Unit tests prove T01/AUD-01/AUD-02.
- **Formats:** Opus in WebM (mono 32 kbps, stereo 48 kbps) with MP3 fallback (64 / 96 kbps), chosen by `canPlayType`; if a
  WebM decode fails (older Safari), the engine switches the whole library to MP3.
- **Seamless loops:** 2 s equal-power crossfade at the seam, 0.25 s wrap-padding on both sides, and `loopStart`/`loopEnd`
  from the catalogue: robust against MP3 encoder delay. Seam check after encoding (AUD-07).
- **Mobile:** ≤ 32 voices (16 suggested on phones), one-shots steal the oldest one-shot; positional sources below −60 dB are
  stopped; decode on demand per collection; `unloadExcept` frees far collections. The context is suspended while the tab
  is hidden, so no events pile up (ADK-F5).
- **Ducking:** `setDucking(true)` while the voice bus is active or a live performance runs: music and ambient −6 dB within
  150 ms, back within 1 s (AUD-04). Voice arrives in Phase C.
- **Multiplayer safety (rules; no networking built):**
  1. Every networked sound event carries an `eventId` (sender id + counter). `EventDeduper` plays each id once (30 s memory):
     an echo of your own action, a retransmit or a reconnect replay never plays twice.
  2. Local-only events (own footsteps, UI, discovery cue) are never sent and never played for remote origins (`shouldPlay`).
  3. Other players' footsteps are not networked: each client synthesises them from the avatar's animation, if at all.
  4. Ambient emitters and the chai cycle are per-client and seeded locally; they are atmosphere, not shared state.
  5. Shared moments (closing ceremony, a wish blooming) are triggered by the server's event with one id, played positionally.
- **Assets:** one library (`public/assets/audio/<category>/`), loaded by id from `src/audio/catalogue.json`; every file in
  `assets.manifest.json`; CC BY entries carry attribution text (ATTRIBUTION.md).

## 7. Tools

`tools/audio/` (Python; ffmpeg from the free `imageio-ffmpeg` pip package):
`search_freesound.py` (CC0 / CC BY search without an API key) → `fetch.py` (licence check, page snapshot, HQ preview) →
`process.py` (filter, segment, loop, normalise, encode, seam check; writes catalogue + manifest) → `sounds_md.py`
(SOUNDS.md) → `python tools/audit/check_assets.py --write-attribution`. `synth.py` renders the own-work sounds;
`audiolib.py` holds loudness (BS.1770 in numpy, checked against ffmpeg's ebur128), slicing, loops and spectral bands.

## 8. Review process

1. Open `http://localhost:5200/?sound=1` (dev server only).
2. **Library:** play each sound (loop test for one-shots plays the pool's variants in turn), set volume, read licence and
   source. Mark **Approve / Replace / Reject** with a note. Marks save to localStorage and to `src/audio/review.json`
   through the dev server; **Export review** downloads them.
3. **Venue mixes:** play a collection together (café with a fast chai cycle for the demo).
4. **Walk the zones:** drag the listener through the example zones; hear crossfades, occlusion and music allowances (a
   test tone stands in for stage music).
5. **Event hooks:** trigger every named event and the footstep hook.
6. Replace / Reject sounds go back to sourcing (or a home recording, §9); only Approved sounds are wired into venues
   (A02–A05 integration, after placement and terrain).

## 9. Known gaps and stand-ins (see the final report / SOUNDS.md)

- **Adrak kutna:** one authentic Indian metal mortar recording (CC BY 4.0, short); the stone character is a Thai mortar.
  A home recording (TECHNICAL_SPEC §6.2, ~1 hour: steel, brass, stone, fresh ginger) is still the best source (A03.1).
- **Himalayan bulbul:** no CC0/CC BY Himalayan bulbul found; the bulbul pool is an unidentified bulbul species; the Himachal
  forest recording carries real local birds but also some vehicle noise between calls.
- **Samovar:** no recording found; stand-in is a slow-boiling pot.
- **Carrom:** stand-in is crokinole (the Canadian cousin of carrom).
- **"Wah! Wah!":** nothing usable; needs a short own recording (2–3 friends, a few takes).
- **Snow sliding off a roof:** stand-in is a softened impact on snow.
- **Music:** none sourced on purpose (slots only).
