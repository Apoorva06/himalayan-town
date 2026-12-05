# Venue life map: animation and sound for the finished venues (AUDIT, step 1)

Status: **audit for the user's review, 5 Dec 2026. Nothing is implemented yet.** After confirmation, step 2 binds the
"animate" items to each venue's anchors behind `?anim=town` in the new town.

Covered: the finished, approved venues: the Mountain Table and the International café (`cafes-camera-integration`), the
Kashmiri hall, the temple (main), Chitthi Ghar (`chitthi-ghar`) and the House of Fortune (`worktree-fortune`, latest).
Shops, the Whispering Garden and the square trees come later, once those buildings are approved.

How the inventory was made: each venue's own data and build code (every prop, lamp, fire, cup, sign and hanging thing
it actually places), its approved screenshots (thumbnails below), and the animations it **already** runs itself, so
nothing is duplicated. Only things that exist and would visibly benefit are animated: no invented props.

Sounds come from the shared library on `worktree-sound` (`src/audio/catalogue.json`). **Every sound below is a
candidate**: the user has not reviewed the sound gallery yet. Event links use the shared bus names (`src/events/names.ts`),
so one event drives the animation and its sound.

## Loudness and reach (all venues)
The sound engine's rules (SOUND_DESIGN_SPEC §5–6) apply: inverse-distance panners, a venue's own sounds heard from
outside get −12 dB and a ~1.5 kHz low-pass that opens as you step in, outside sounds indoors get 0.2–0.25 isolation, the
current zone takes its share first (no bleed), quiet zones win.

| Where the listener is | Café chatter and music | One-shots (cups, cards, bell) | Fire / samovar loops |
|---|---|---|---|
| Inside | bed at full level (music allowance: café 0.2, Fortune 0.1) | full, positional | full, positional (reach 6–8 m) |
| At the door | −6 to −9 dB, slightly muffled | −12 dB | −12 dB, low-passed |
| Square's edge (25–40 m) | **faint: about −28 to −32 dB**, a warm murmur that draws you in, never words | silent | silent |
| Quiet zones (Whispering Garden, spring, stargazing) | **silent** (allowance 0, isolation 0) | silent | silent |

Rule of thumb for step 2: a venue's murmur bed gets `refDistance` ≈ 4 m and `maxDistance` ≈ 45 m with a gentle rolloff
(≈ 0.8), so it fades to a whisper at the square's edge; one-shots get `maxDistance` ≈ 12 m; loops at anchors ≈ 8 m.

---

## 1. The Mountain Table (games café)
![Mountain Table](venue-life/mountain-table.jpg)

**Already animated by the venue (keep, don't duplicate):** the hearth's real light flickers (intensity, two sines) and
chimney smoke puffs rise from the roof.

| Animate | Where (anchor / object) | Why |
|---|---|---|
| Porch lanterns: gentle sway + emissive flicker | the two hanging porch lanterns (models on chains) | they hang in the open porch: wind sway is the first thing a visitor sees |
| Fairy lights in the pine swags: very slow twinkle (emissive) | swags along the porch beam | they are already there; a slow, uneven twinkle reads "evening", not "disco" |
| Brass porch bells: tiny sway, chime on a gust | the bells where the swags dip | they hang in the wind; a rare chime is charming |
| Prayer flags under the beam: soft flutter (indoors: very small) | `prayer flags` hanger over the open floor | cloth that never moves looks painted; indoor air barely moves it |
| Chai steam from the kettles and the "chalk cup" | the copper kettles on the chai counter, the cup on the communal table | warm drinks without steam look cold in a snowy scene |
| Hearth embers + flame (shader) on top of the existing light | the fireplace (`hearth` anchor) | the fire box needs visible flames; the light already flickers |
| **Skip:** cards, dice, chess and carrom on tables (static) | — | without people, moving game pieces would be spooky; they come with avatars |
| **Skip:** the door | — | its carved leaves are folded back open against the porch (with the garland and wreath): nothing to swing |
| **Skip:** pendant lamps (indoor) | — | they hang in still indoor air; sway would look like an earthquake |
| **Skip:** wall map, boards, sign | — | fixed to walls |

| Sound (candidate) | Kind | Anchor / trigger |
|---|---|---|
| `amb.hearth.room` + `amb.cafe.murmur` (low) | bed inside | zone `mountain_table` |
| `fire.bonfire.small` | loop | fireplace, reach 7 m |
| `games.cards.shuffle`, `games.cards.deal`, `games.dice.wood`, `games.pieces`, `games.carrom` | random one-shots (4–15 s), tables | sparse, as if people play; stop when avatars arrive (then from clip markers) |
| `cafe.cup.setdown`, `cafe.spoon.stir`, `cafe.laugh` | random one-shots | counter / tables |
| `cafe.kettle.boil` → `cafe.pour.chai` (chai cycle) | sequence | chai counter (steam animation follows the same cycle) |
| `bell.chimes` (soft) | event `chime.ring` | porch bells on a gust |
| `steps.wood` | footsteps | porch boards and floor |
| Gaps | — | real **carrom** (stand-in is crokinole); a **khal-batta / adrak** home recording for the counter |

## 2. The International café (coffee, not chai)
![International café](venue-life/international-cafe.jpg)

**Already animated (keep):** the bukhari's real light flickers, the stream under the bridge ripples, steam sprites rise
from cups, and the balcony candles flicker each on its own (a calm 4–5 s "breath").

| Animate | Where | Why |
|---|---|---|
| Door and gallery lanterns: sway + emissive flicker | lanterns at the door and on the gallery (shell anchors) | outdoor hanging lanterns in the wind |
| Door garland's tiny warm lights: slow twinkle | garland along the door lintel | already there; slow and uneven |
| Firs in tubs by the door: slight sway with the wind | the two small firs | shared town wind, so they move with the trees around |
| Bukhari: visible flame + embers through the stove window (shader) | the bukhari | the light flickers but no flame is seen |
| Chimney smoke from the bukhari flue | the chimney profile | it is a wood stove in winter: smoke belongs there |
| **Skip:** coffee steam | — | the venue already has cup steam sprites; don't double it (optionally upgrade them to the shared steam later, owner's call) |
| **Skip:** curtains | — | none in the model |
| **Skip:** the door | — | double doors are modelled closed into the frame; an animated leaf would need a hinge split in the venue (owner's call) |
| **Skip:** pendants, books, piano, world map | — | still indoor air; static by nature |

| Sound (candidate) | Kind | Anchor / trigger |
|---|---|---|
| `amb.cafe.murmur` + `amb.room.tone`; `music.slot.cafe_background` (allowance 0.2) | bed | zone `intl_cafe`; at the square's edge only a faint murmur |
| `cafe.coffee.brew` | loop | coffee counter, reach 6 m |
| `cafe.cup.saucer`, `cafe.spoon.stir`, `cafe.laugh` | random one-shots | tables |
| `fire.bonfire.small` (low) | loop | bukhari, reach 5 m |
| `water.stream.calm` | loop | the stream under the bridge (stream zone) |
| `bell.entrance`, `cafe.door.wood` | events `door.bell`, `door.open` | the door (when someone enters, later) |
| Gaps | — | a proper espresso / coffee-grinder sound (only a percolator in the library); the café's music itself (slot only) |

## 3. The Kashmiri hall (courtyard and Mehfil hall)
![Kashmiri hall](venue-life/kashmiri-hall.jpg)

**Already animated:** nothing (a baked, exported venue: lamps are emissive with baked light; up to 6 real lights follow
the nearest sources).

Inventory from `venue.json` and the town shot: 53 hanging lanterns (arcade and hall, plus floor lanterns on the carpets), 109 string bulbs along the arcade, one samovar (three parts) at the
kahwa station, 6 kettles, 23 kahwa cups (`khos`), 7 trays, the chinar, the window lattice (`pinjrakari`).

| Animate | Where | Why |
|---|---|---|
| Arcade lanterns: sway + emissive flicker (instanced: 2 draw calls for all 53) | `instances.lantern` matrices (outdoor ones sway more, hall ones barely) | the courtyard's main charm at dusk |
| String bulbs: very slow, uneven glow breathing | `instances.bulb` | 109 bulbs dead-still read as a render |
| Samovar steam (lid) + a soft coal glow at the base | `samovar_*` instance at (−5.2, 0.26, 3.15) | the kahwa station is the heart of the courtyard |
| Kahwa steam from a few cups on trays (not all 23) | `khos_kahwa` instances nearest the samovar and the takht | a few steaming cups say "just poured"; all 23 would be fog |
| **Skip:** curtains | — | there are none in the export (the doorway is open with a carved arch) |
| **Skip:** chinar leaves | — | December: the chinar is bare; the shared vegetation will sway it |
| **Skip:** kettles | — | they sit on trays, not on a fire |

| Sound (candidate) | Kind | Anchor / trigger |
|---|---|---|
| `amb.cafe.murmur` (low) + `amb.night.snow_air` in the courtyard | bed | zone `kashmiri` |
| `cafe.samovar` (stand-in: slow-boiling pot) | loop | samovar, reach 6 m |
| `cafe.pour.kahwa`, `cafe.cup.setdown` | random one-shots | kahwa station / trays |
| `music.slot.santoor` (allowance 0.1 in the hall) | music | stage, only when a performance runs |
| `venue.applause.audience`, `venue.slot.wah_wah` | events `performance.applause`, `audience.wah` | mehfil |
| Gaps | — | **a real samovar** (none found); **"Wah! Wah!"** needs an own recording (2–3 friends); the santoor itself (music slot) |

## 4. The temple (Hadimba-style pagoda)
![Temple](venue-life/temple.jpg)

**Already animated (keep):** the inner lamp's real light and its flame sprite flicker (intensity / scale).

| Animate | Where | Why |
|---|---|---|
| Bell swing on an event (decaying pendulum, clapper lagging) | `ANCHORS` `temple-bell` (`BELL` position) | ringing the bell is the temple's interaction; it must move when it sounds |
| Diya flame (shader flame + flicker) | `ANCHORS` `temple-diya` (`DIYA_STAND`) | a stand for a diya exists; lighting it (`lantern.light`) brings a small flame |
| Outer lanterns: sway + emissive flicker | `model.lanterns` | outdoor, in the wind |
| Incense curl from the shrine | near the inner lamp | a temple at dusk smells and looks of incense |
| **Skip:** doors | — | carved doors stand open; no interaction designed |
| **Skip:** the frieze pendants | — | carved wooden pendants fixed to the frieze, not hanging on cords |

| Sound (candidate) | Kind | Anchor / trigger |
|---|---|---|
| `amb.wind.deodar_soft`, `amb.night.snow_air` | bed | temple zone (quiet, reverent) |
| `bell.temple` → `bell.temple.ringing` tail | event `temple.bell` | the bell (also rare distant strikes, TL.5) |
| `fire.match.strike` + `magic.lantern.glow` | event `lantern.light` | lighting the diya |
| `bell.singing_bowl` (very soft, rare) | random one-shot | inner shrine |
| Gaps | — | none essential; a recorded **aarti handbell (ghanti)** would be more authentic than the big bell for small rituals |

## 5. Chitthi Ghar (The Letter House)
![Chitthi Ghar](venue-life/chitthi-ghar.jpg)

**Already animated (keep):** the hearth's real light flickers and chimney smoke puffs rise.

| Animate | Where | Why |
|---|---|---|
| Lanterns: by the door (tie-beam), on the post bracket, at the board's arm: sway + emissive flicker | the three outdoor lanterns | outdoor, in the wind |
| The invitation board on its arm and chains: a very small swing | the hanging board beside the door | a board on chains in wind moves a little; it catches the eye |
| Desk lamp, mantel candles, candle on the brass holder: emissive flicker | desk / mantel / notebook stack | candlelight is never still; emissive only, no light changes |
| Hanging brass lantern over the desk: flicker only (no sway indoors) | over the desk | |
| Steam from the writer's chai cup | the cup on its saucer at her right | a warm cup at a writing desk |
| The sleeping cat by the hearth: slow breathing (a few millimetres) | the cat on its cushion | a breathing sleeping cat is the kind of detail people love. **Blocked:** the cat is merged into the room's shared mesh; it needs to be its own small mesh in the Chitthi Ghar branch (owner's change) |
| **Skip:** dried flower and herb bunches | — | indoors, still air; tiny sway would look like a tremor |
| **Skip:** a letter fluttering on the board | — | nothing is pinned on the outside board (it is a painted invitation); papers are indoors on the desk |
| **Skip:** curtains | — | linen panels drawn aside into tie-backs, indoors: a tied curtain does not stir |
| **Skip:** the door bell ringing | — | waits for someone entering (event `door.bell`, later) |

| Sound (candidate) | Kind | Anchor / trigger |
|---|---|---|
| `letters.clock.tick` + `amb.hearth.room` | bed | zone `chitthi_ghar` (quiet: music allowance low) |
| `fire.bonfire.small` (low) | loop | hearth |
| `letters.pen.scratch`, `letters.paper.rustle`, `fortune.page` | random one-shots (sparse) | the writer's desk |
| `letters.stamp`, `letters.wax.seal`, `letters.envelope` | events `letter.stamp`, `letter.seal`, `letter.open` | interactions (later) |
| `bell.entrance` | event `door.bell` | the brass bell over the door |
| Gaps | — | a **cat purr** (very soft) would suit the sleeping cat; a **letterbox drop** for posting |

## 6. The House of Fortune (Kismat Ka Pitara)
![House of Fortune](venue-life/house-of-fortune.jpg)

**Already animated (keep):** Mithu's stand-in has its own small head tilt and blink; the room light cross-fades between
the rooms as you walk.

| Animate | Where | Why |
|---|---|---|
| **Mithu: the shared idle scheduler** (blink, look, tilt, preen, hop, tail flick, ruffle, wing flutter) replacing his own loop | `anchors.mithu_station.mithu` | the venue's centrepiece; his current loop repeats every 6.5 s. Needs his tail, wings and body split into groups in the fortune branch (or the bone map for the CC-BY model) |
| **Mithu picks a card** on `mithu.pick.start` | perch → the chest of fortune slips (`mithu_station`) | the venue's signature moment |
| Pillar lanterns (iron arms) and the lantern by the door: sway + emissive flicker | `lanterns` on every pillar, door lantern | outdoor, in the wind |
| The hanging "Mithu" board under the beam: a very small swing | two-sided board | it hangs on cords |
| Candles (holder, floor stand, candlesticks): emissive flicker | tarot room, cabinet, partition | candlelit rooms must flicker |
| Incense curl | the holder with the glowing tip on the cabinet | it is already modelled glowing: smoke completes it |
| Steam from the visitor's cup of tea | the cup on its saucer | |
| **Skip:** tarot cards, books, the open book's pages | — | static until a reader avatar exists |
| **Skip:** the burgundy cloth, shawls | — | indoors, still |

| Sound (candidate) | Kind | Anchor / trigger |
|---|---|---|
| `amb.room.tone` + `amb.hearth.room` (very low) + `amb.wind.deodar_soft` on the veranda | bed | zone `fortune` (music allowance 0.1) |
| `fortune.parakeet` | random (1–3 min) and event (pick-card start) | Mithu's perch, reach 10 m |
| `fortune.wings` | Mithu's flutter and hop actions | perch |
| `games.cards.deal` | event `fortune.pick` | the chest |
| `bell.brass.small` | event `fortune.bell` | the bell by the station |
| `bell.singing_bowl` (very soft, rare) | random | tarot room |
| `fire.lantern.hiss` (very soft) | loop | veranda lanterns, reach 3 m |
| Gaps | — | Mithu's call is one rose-ringed parakeet recording: **2–3 more calls** (soft chatter, a single squawk) would avoid repetition |

---

## Summary for review
| Venue | Animate (new) | Already animated (kept) | New sounds wired | Gaps |
|---|---|---|---|---|
| Mountain Table | 6 | fire light, chimney smoke | 10 | carrom, adrak home recording |
| International café | 5 | fire light, stream, cup steam, candles | 8 | coffee machine, music |
| Kashmiri hall | 4 | — | 6 | samovar, "Wah!", santoor |
| Temple | 4 | lamp flicker | 5 | aarti handbell (optional) |
| Chitthi Ghar | 5 (+ the cat when split) | fire light, chimney smoke | 7 | cat purr, letterbox |
| House of Fortune | 7 (incl. Mithu) | Mithu's own small loop (replaced) | 7 | more parakeet calls |

Every animation in step 2 uses the shared town clock, wind and bus, changes intensity or emissive only (the light count
never changes), runs on distance tiers with a low phone tier, pauses with the tab, and sits behind `?anim=town`.
