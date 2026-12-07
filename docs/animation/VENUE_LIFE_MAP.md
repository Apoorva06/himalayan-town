# Venue life map: animation and sound for the finished venues (AUDIT, step 1)

Status: audit **approved with corrections (6 Dec 2026)**; **step 2 implemented, READY_FOR_REVIEW**, behind `?anim=town` in the new
town. Preview: http://localhost:5202/?town=new&layout=suggested&anim=town (dev server: `npx vite --port 5202` in the
worktree). Step 2 results are at the end of this document.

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


---

## Step 2: implemented (6 Dec 2026)

**How it works.** `?town=new&anim=town` loads `src/anim/town/` on demand (nothing of it loads without the flag). It finds
each venue's group (`venue-<id>`, which carries the venue's own frame to its town spot) and binds the items of
`src/world/config/anim/venues.json`:
- *Patches* on what the venue already draws (lantern sway, flame flicker, electric twinkle): the material is **cloned per
  mesh** and patched; toggling off restores the original. Venue files are not changed.
- *Overlays* (steam, smoke, embers, incense, the diya flame) as children of the venue group, at anchors measured in the
  running town.
- *Objects*: the temple bell (pendulum on `temple.bell`), Mithu (idle scheduler + full fortune sequence), the cat.
Lights: **none added, none changed**: flicker and twinkle multiply emissive only. All motion uses the shared clock, wind
and bus, distance tiers (frozen far away), the low phone tier and the tab-hidden pause.

**Debug list:** a "Venue life" panel in the town lists every item per venue with a toggle and a status (bound / waiting /
missing), test buttons (ring the temple bell, ask Mithu for a card), the live light count and animation CPU, and
**Approve / Replace / Reject per venue** (saved with the gallery's marks, keys `venue.<id>`).

### What is animated per venue
| Venue | Animated | Not possible without the owner (blocked) |
|---|---|---|
| Mountain Table | the two **hanging** porch lanterns sway (the two standing on the boards stay still) + flame flicker, each on its own; fairy lights: steady glow with a rare, slow, uneven dip (electric); oil lamp and indoor brass lanterns: flicker only; a few hearth embers; chai steam from the communal and fireside tea sets and a wisp from the counter kettle | porch bells and indoor prayer flags are merged into the building mesh: no individual motion |
| International café | bukhari flame flicker (emissive) + embers; flue smoke (roof found by a ray); door-garland lights twinkle (electric) | door: see "Doors" below; the potted firs are merged into the decor mesh |
| Kashmiri hall | 53 lanterns and the floor lantern: **extremely subtle** flicker (depth 3 %, each on its own); 109 bulbs: steady with a very rare slow dip; samovar steam; kahwa steam on three trays | (no sway: "extremely subtle" was the brief, and the lanterns' hooks are not in the export) |
| Temple | bell swing starting on the same `temple.bell` event as the strike sound (bell and rope swing together, decaying over about 6 s); corner-post lanterns sway + flicker; the diya flame on its stand; incense by the stand | — |
| Chitthi Ghar | the lantern over the door sways + flickers; the desk lantern flickers (indoors: no sway); the writer's chai steams; **the cat breathes**, twitches an ear now and then, moves its tail tip, and rarely does a sleepy stretch | the hanging board and the bracket / board-arm lanterns are merged into the building: no swing; mantel candle flames are merged and unnamed |
| House of Fortune | **Mithu**: the shared idle scheduler (blink, look, tilt, preen, hop, tail flick, ruffle, wing flutter, balancing) replaces his own 6.5 s loop; on `mithu.pick.start` the **complete sequence**: notices the visitor and calls, flies from the perch to the chest, picks a slip with his beak (`fortune.pick` with the card id), hops along the table, lays the slip in front of the visitor (`card.place`), looks up, flies back to the perch (`mithu.pick.end`), 9.6 s; the slip stays on the table for the visitor. Veranda and interior candles and lanterns flicker (per flame, never in step); incense curl; tea steam | pillar lanterns and the "Mithu" board are merged into the veranda mesh: no sway |

### The cat split (Chitthi Ghar), for the owner to adopt
A minimal change on this branch, touching only the cat. Geometry, colours and placement are identical; its parts are
now separate kit groups (six small meshes instead of being inside the room's merged mesh).
```diff
--- src/world/buildings/chitthiGhar/build.ts
   { const p = place(CG.cat.x, CG.cat.z);
+    k.group = 'cat-cushion';
     k.geometry('fabric', soft(...), ...);
     k.at(p.x, FLOOR + 0.12, p.z, 0.6, () => {
+      k.group = 'cat-body';      // body sphere + the two patches
       ...
+      k.group = 'cat-head';      // head + head patch
       ...
+      for each ear: k.group = e < 0 ? 'cat-ear-l' : 'cat-ear-r';
+      k.group = 'cat-tail';      // the curled tail
       ...
     });
+    k.group = 'static';
--- src/world/buildings/chitthiGhar/ChitthiGhar.tsx
-const INTERIOR = new Set(['static', 'writer', 'ceil', 'fire']);
+const INTERIOR = new Set([..., 'cat-cushion', 'cat-body', 'cat-head', 'cat-ear-l', 'cat-ear-r', 'cat-tail']);
--- tests/unit/chitthiGhar.test.ts: the expected group list gains the six cat groups
```
The animation (`src/anim/town/cat.ts`) measures its pivots from the parts' bounds, so the venue exports nothing else.
Cost: +6 small draw calls while the interior is visible.

### Doors (feasibility; the International café first)
- **International café:** the main door's two leaves are **not closed**: the generator (`tools/blender/kathkuni/cafe.py`,
  `door_leaves`) builds them swung **inwards to 170°, folded flat against the inside wall** (the access audit of 2 Dec
  2026), merged into the south wall's carved mesh. `DOOR_MAIN` is only an anchor point. **Feasible without changing
  the look:** the owner's generator exports each leaf as its own object (`DOOR_MAIN_L`, `DOOR_MAIN_R`) with its origin
  on the hinge and today's open pose as rest. The town then swings them on `door.open` / `door.close` (shared bus; the
  sound `cafe.door.wood` on the same events), and the venue's door collision (`DOOR_LEAF_OPEN_DEG` in
  `src/world/config/internationalCafe.ts`) follows the state. Multiplayer: a door state id plus start time. Closing it
  would change the approved open look, so a closed door would be used only when the host closes the café.
- **Mountain Table:** same situation (carved leaves folded back against the porch, merged): the same export change.
- The other venues have open doorways or doors that stay open (temple, Kashmiri hall, Chitthi Ghar).

### Sound (prepared; nothing plays on this branch)
One config file, **every value provisional** (distances, volumes, isolation) and every sound a **candidate**:
`src/world/config/audio/venueSounds.json`. Natural ambience only: wind, water, fire, a very quiet clock, occasional
parrot calls, and café chatter that follows the **occupancy hook** (`src/anim/town/occupancy.ts`: empty / light / busy,
default light; empty = silent). Cards, dice, writing, pouring and ginger crushing are **event-only** (future NPC or
player clip markers). Quiet zones are protected from café and stage bleed and keep their own local sounds. The temple
bell's swing and sound start on the same `temple.bell` event. At integration the sound engine subscribes to `townBus`
and reads this file.

### Frame captures (in the town, twilight)
Mithu's full sequence (perch → chest, pick → hop along the table → slip laid → back to the perch):
![Mithu sequence](venue-life/frames-mithu-seq.jpg)
The cat by the hearth (breathing is a few millimetres: compare frames in the town, not in stills):
![Cat](venue-life/frames-cat.jpg)
Samovar steam (Kashmiri hall) · porch lanterns (Mountain Table) and the Kashmiri arcade · the temple bell swinging after a strike:
![Samovar](venue-life/frames-samovar.jpg)
![Lanterns](venue-life/frames-lanterns.jpg)
![Bell](venue-life/frames-bell.jpg)
Re-shoot: `node tools/anim/town_life_shots.mjs <outDir> [cat,samovar,lanterns,bell,mithu]` with the dev server on 5202.

### Cost (6 Dec 2026, Dell laptop, Iris Xe, real Chrome 1600×900, overview of the square; machine shared, CPU 39 %)
| Tier | FPS without `anim=town` | FPS with | Animation CPU per frame | Lights (overview and the walk past all six venues) |
|---|---|---|---|---|
| High | 36 (min 29) | 34 (min 31) | 0.025 ms | 24, never changed |
| Low | 32 (min 29) | 30 (min 28) | 0.004 ms | 24, never changed |
An earlier run under heavier load gave 45 → 33 (high) and 27 → 30 (low): FPS here is indicative only; the ≈ 2 fps
cost is the extra overlay particles and the first shader compiles of the patched materials. `node tools/anim/town_life_perf.mjs`.

### Remaining blockers
- **Owner changes:** door leaves as separate hinged objects (International café, Mountain Table); merged parts that
  cannot move on their own (Mountain Table porch bells and indoor prayer flags, Chitthi Ghar hanging board and bracket
  lanterns, House of Fortune pillar lanterns and "Mithu" board); adopt the cat split above (Chitthi Ghar).
- **Mithu's real model:** being integrated on `worktree-fortune` with the same `onParts` interface; the binder reads
  `root.userData.parts`, so it needs no change. A rigged model with clips would use the bone map in `mithu.json`.
- **Sound:** nothing plays on this branch (the engine is on `worktree-sound`); every sound is a candidate and every
  distance / volume provisional (`venueSounds.json`).
- **Phase 2 (people):** `docs/animation/PHASE2_CHARACTER_BACKLOG.md`.

### Update (6 Dec 2026, user feedback)
- **Steam on every cup:** cups are found from each venue's own meshes (cups and saucers as small clusters at table
  height; tea-set cups by skipping the tray; every full kahwa cup by instance): Mountain Table 8 (4 cups + 4 tea-set
  groups: communal table, counter, fireside), Kashmiri hall 23 kahwa cups, Chitthi Ghar 4 (the writer's and the
  visitors' cups: all have tea in them), House of Fortune 1 (the visitor's tea; the small ink bottle is excluded by size). One shared particle system per venue (one draw
  call), each cup on its own rhythm, fading out beyond about 22 m, fewer particles on the low tier.
  ![Cups](venue-life/frames-cups.jpg)
- **Sound now plays** (`worktree-sound` merged): with `?anim=town` the shared engine runs `venueSounds.json` through
  `townBus` (`src/anim/town/TownSound.ts`). A "Turn sound on" button sits in the Venue life panel; any first click or key
  also unlocks (`&mute=1` turns it off). Checked in the browser (`node tools/anim/town_sound_check.mjs`): beds per venue
  (hearth room, room tone, murmur), wind and snow air outdoors, fires, the samovar, the clock, lantern hiss, the stream;
  the bell strike and its ringing tail on `temple.bell` with the swing; Mithu's call, wings, card and slip sounds inside his
  sequence; the Whispering Garden hears only its own wind, leaves and owl (no café bed or murmur). The café murmur is a
  positional loop (≈ −32 dB at the square's edge, provisional). All sounds remain candidates.

### Update (7 Dec 2026, user review of the Mountain Table)

| Problem | Finding in the integrated town (:5220, worktree-stabilise) | Fix |
|---|---|---|
| Porch lanterns not visibly swaying | Selector binds: `porch-lanterns` **2** (both porch lanterns) | 1.6° was too small. Now 4.8° with an uneven rhythm: each lantern gets its own slow gusts on top of the town's (`env` in `patchAmbient`), its own phase; glass flicker depth 0.28 |
| Pine swags not seen | They exist (`pine` material, beam and door) but are thin solid cones that read as a dark rope | Real swags from the vegetation library: fir/deodar needle cards from the shared atlas with the library's foliage material (snow, shade, needle flutter) along the beam (same line and sag, so the bells still hang at the dips) and draped on both railings; fairy bulbs (emissive, twinkle); each swag swings about its ends (≤ ~4°). `porch-swags`, 516 cards, 4 draw calls (+4 bulbs) |
| Indoor flame flicker not seen | Selector binds: `indoor-flames` **2**. The flames sit inside opaque chimneys, and the chimney is lit mostly by its own lamp's light, so an emissive-only flicker changed the picture by ~2 % | Flicker curve spread to the full range (three noises plus a rare gutter); new `indoor-lamp-glass` item; `whole` dims the whole glass/flame surface with the flame (the light never changes); flames breathe and lean (`wobble` 0.12). Chimney brightness now varies 11-16 grey levels frame to frame (was 3.4); a control wall region stays constant |
| Chatter sounds like a loop | One 40 s `amb.cafe.murmur` loop | Generative crowd (`src/audio/crowd.ts`, engine `crowds`): 25 CC0 fragments of 2-5 s from five recordings (`tools/audio/crowd.py`), played from 4 MT tables (IC 4, Kashmiri 3), random gap / gain / pitch ±3 % / position (so the pan moves), never the same fragment within 15 picks, density from the occupancy hook; a quiet room tone bed; rare laugh, cup on saucer, chair creak, and cards only at the card booth |

Crowd sources (all CC0, licence pages snapshotted in `assets-src/licences/`): Freesound 162676 (Indian restaurant), 509950 (café), 457895 (coffee shop), 455567 (bakery), 757318 (interior walla); chair creak 556763. **Gap:** no CC0 Hindi conversation exists on Freesound; the fragments are English and indistinct. A short home recording of Hindi table talk (own work) would complete the mix.

60 s inside the MT (`node tools/anim/town_crowd_check.mjs`, `venue-life/crowd-60s.json`): 24 fragments, 17 distinct, all 4 tables, pitch 0.977-1.028, no run of 3 fragments ever recurring in order; the nearest repeat of one fragment was 30 s later at another table and pitch. Decoded audio with the crowd loaded: 50.1 MB (was 35.9 MB peak): the fragments are decoded (instant, sample-accurate), the beds stream.

Frames: `venue-life/mt-review/` (porch before/after, railing, two lantern frames 1.4 s apart, two oil-lamp frames).

### Flame audit (7 Dec 2026, integrated town after merging worktree-stabilise e79652f)

Inventory: `node tools/anim/flame_inventory.mjs` (every lamp / lantern / candle / diya / fire material in the scene and its animation patch). Visibility: `node tools/anim/flicker_check.mjs` (6 frames 300 ms apart per lamp; 95th-percentile per-pixel change round the lamp vs a control box; `venue-life/flicker/flicker.json`). Lights: **24** throughout (never changes). Every flicker is emissive / surface only, each flame on its own phase.

| Place | Item | Bound | Flicker | Sway | Visible change (p95, grey levels; control) |
|---|---|---|---|---|---|
| Six shops | `shops/lamps`: inside lamp + outside lantern glass (12 meshes, 6 shops) | 12 | yes (0.45, base 0.75; phase per lamp cluster) | no: merged with its brass cap and bracket | 16 (0) |
| Six shops | `shops/string-bulbs` (electric) | 1 | twinkle | — | — |
| House of Fortune | `veranda-flames` (glass + candle flame, several lanterns in one mesh) | 2 | yes (0.45, cluster phase, flame breathe/lean) | no: merged with the veranda's brass (owner's split needed) | 44 (0) |
| House of Fortune | `interior-flames` | 2 | yes (as above) | indoor | — |
| Chitthi Ghar | `door-lantern` (hanging, outdoor) | 5 | yes (0.3, glass + flame) | yes 1.5° | 161 (0; includes the sway) |
| Chitthi Ghar | `desk-lantern` | 1 | yes (0.35, whole, wobble) | indoor | — |
| Chitthi Ghar | `stove-fire` (new) | 1 | yes (0.3) | — | — |
| Mountain Table | `porch-lanterns` | 2 meshes / 5 lanterns | yes (0.28) | yes 4.8° (hanging ones) | see MT review |
| Mountain Table | `indoor-flames`, `indoor-lamp-glass` | 2 + 2 | yes (0.32 / 0.3, whole, wobble) | indoor | 11-16 (0) |
| Mountain Table | `hearth-fire` (new) | 1 | yes (0.35) | — | — |
| Kashmiri hall | `lanterns`: 53 instanced lanterns (brass + glow) | 2 meshes / 53 | yes (0.45, base 0.75, own phase each) | indoor | 17 (0) |
| Kashmiri hall | `floor-lantern` | 1 | yes (0.45) | — | — |
| International café | `candleholders` (new) | 1 mesh / 2 | yes (0.3, whole, wobble) | indoor | flames a few px at test distance |
| International café | `brass-lanterns` (new) | 2 meshes / 2 | yes (0.28, whole, flame wobble) | indoor | — |
| International café | balcony candles + bukhari glass | venue's own (Salon.tsx) | yes (venue) | — | — |
| International café | `bukhari-flame` | **0: selector bug** (`^fire$` does not exist in the v5 sitting room) | removed; the venue animates it | — | — |
| Temple | `corner-lanterns` (hanging, outdoor) | 8 | yes (0.3, glass + flame) | yes 3° | automated camera blocked by a post |
| Temple | `diya` (flame overlay) | 1 | yes (own flame shader) | — | — |
| Road lanterns | `street/road-lanterns` (one instanced mesh, one head per post) | 1 mesh / ~42 | yes (0.45, base 0.75, own phase) | yes 3° about the hook | 15 (0) |
| Garden lantern posts | `garden_posts/post-lanterns` (placeholder markers) | 3 | yes (0.45) | standing: no | — |
| Whispering Garden | real garden lanterns | not merged yet (worktree-garden) | — | — | — |

Not flames (left alone): window glows, the café's electric `lamp` garland (twinkle), the shops' additive glow sprites. Square lanterns: in this build the square is lit by the same road lantern posts.

### Mithu's fortune for a visitor (7 Dec 2026)

- At the `mithu_station` prompt (the shared prompt system: `promptActions` in `src/world/signage/prompts.ts`, shown by the walking HUD) the visitor sees **"Ask Mithu for your fortune (E / tap)"**. E or a tap emits `mithu.pick.start` with a stable event id (`mithu-<visitor>-<time>`) and the chosen slip, so multiplayer can later replay the same sequence for onlookers.
- The visitor keeps control; if they walk away, Mithu finishes, lays the slip on the table (it stays there) and flies back to his perch.
- When he lays it down (`card.place` with this visit's id) a paper slip opens on screen (`src/anim/town/MithuVisit.tsx`): parchment with deckled edges, maroon ink, a red seal, English with Hindi below, a close button. If Mithu cannot be seen doing it, the slip opens after 11 s anyway.
- One complimentary slip a day per visitor (kept in the browser). Asking again: "Mithu has already chosen for you today", with "Open my slip".
- 30 new DRAFT fortunes, English and Hindi, in `src/world/config/mithuFortunes.json` (Himalayan imagery, nothing about health, money or death, non-predictive); the fortune session's first 30 drafts are kept there as `earlierDrafts`.
- Sounds: the existing Mithu call, wings, card and slip sounds, through the same events.
- Test: `tests/e2e/mithu-fortune.spec.ts` (click-to-walk to the station, E, sequence, slip shown, second ask refused, slip re-opened). Frames: `venue-life/mithu/`.
