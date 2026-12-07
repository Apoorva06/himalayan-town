# Phase 2: character animation backlog

**The animation work is NOT complete after the environmental animations.** Phase 1 (this branch) gave the town its
ambient and object life (`?anim=town`) and the shared animation library (`?anim=gallery`). Phase 2 brings people and
hosts. A separate character-animation agent builds it.

Everything here is previewable **independently of multiplayer**: in the gallery (`?anim=gallery`) and in the town with a
local test NPC, using the shared clips, the prop sockets and the sound event markers that already exist
(`docs/animation/LIBRARY.md`). Multiplayer later sends only `{ state, startAt, seat?, prop? }` and gesture events.

## Ground rules (from the user)
- **No sound without a visible action.** Cards, dice, writing, pouring and ginger crushing sound only from a visible
  character's clip markers (the event-only list in `src/world/config/audio/venueSounds.json`).
- Natural, subtle motion; never game-like. Where hand animation looks stiff, mark it "needs mocap / Mixamo" instead of
  shipping it.
- Foot speeds natural: walk ≈ 1.3 m/s, run ≈ 3.3 m/s (the player moves at 4.5 / 8 m/s today: P02.5 must change that).
- Prerequisite for anything in the town: **a rigged town avatar body** on the shared skeleton (spike AV-1). The current
  avatar is primitives without a skeleton.

## Backlog (priority order)
| # | Item | Venue / anchor | Clips available now | Needs | Sound links (event → sound) |
|---|---|---|---|---|---|
| 1 | Avatar locomotion: idle, walk, run, turning, natural foot speed | town | idle, walk, run (CC0), breath layer | rigged town avatar; Mixamo Walking / Jogging / Left-Right Turn; P02.5 speeds | `foot.plant` → footsteps (snow / stone / wood / bridge) |
| 2 | Social gestures: wave, namaste, clap, laugh, talk, listen, point | town | all hand-keyed (P1) | Mixamo Waving, Clapping, Talking; face blendshapes for the laugh | `hands.clap` |
| 3 | Sitting and standing: chairs, sofas, benches, cross-legged on carpets and cushions | cafés, Kashmiri hall, temple | sit.down, sit.idle, stand.up (reversed), sit.sofa, sit.cross | Mixamo Stand To Sit / Sit To Stand / sitting on the ground; seat anchors per venue (AV-03 alignment) | `chair.pull` |
| 4 | **Chai-making NPC** (Mountain Table counter): ginger crushing **synced with its sound**, stirring, spices, pouring, serving | `mountain_table` chai counter (copper kettles, khal-batta) | crush.ginger (chai.strike / chai.scrape markers), chai.stir, chai.spice, pour.kettle, serve.cups | the NPC body; a home recording of adrak kutna; kettle prop alignment (open issue) | `chai.strike`, `chai.scrape`, `chai.kettle`, `pour.start`, `chai.cup` |
| 5 | **Coffee-making NPC** (International café counter) | `international_cafe` coffee counter | coffee.prepare (draft) | barista clips (tamp, grind, steam); an espresso / grinder sound | `coffee.tamp`, `pour.start`, `chai.cup` |
| 6 | **The fairy host** (back in scope): hovering, wing flutter, appearing / disappearing, greeting, pointing and guiding | town | wave, point (shared) | a fairy body on the shared skeleton **plus wing bones** (two per wing on `Spine2`); appear / vanish particles | `fairy.appear`, `fairy.vanish` |
| 7 | **The elderly-woman host** (back in scope): smile, namaste welcome, raised-hand blessing, sitting and standing | entrance, Kashmiri hall | namaste, sit / stand | her body; **face blendshapes or jaw / cheek bones** for the smile; a slower, gentler timing layer | `blessing.give` |
| 8 | Musical performances: santoor, guitar, bansuri, dhol, singing with a microphone; audience clap and "Wah!"; bow | Kashmiri hall stage, main stage | santoor.play (draft), guitar.play (needs Mixamo), flute.play (needs mocap), dhol.play (draft), sing.mic, audience.clap, audience.wah, performer.bow | instrument props; mocap for authentic technique; the music itself (slots) | `santoor.strike`, `guitar.strum`, `dhol.beat`, `audience.wah`, `performance.applause`, `performance.bow` |
| 9 | **Himachali Nati** (solo and group) | bonfire clearing, Kashmiri courtyard | nati.basic, nati.group (placeholders) | **mocap** (or careful hand animation, E06.1); group formation logic | `foot.plant`, music slot (dhol and nagara) |
| 10 | Letter writing and sealing (the writer at Chitthi Ghar; visitors) | `chitthi_ghar` desk | write.pen, page.turn, letter.fold, letter.envelope, wax.seal, letter.open, letter.handover, letter.post | seated desk anchor; pen / wax / seal prop alignment | `letter.stamp`, `letter.seal`, `wax.drip`, `letter.open`, `paper.fold`, `page.turn`, `letter.post` |
| 11 | Tarot and astrology interactions (reader, astrologer, visitor) | `fortune_cabin` tarot room and astrology room; Mithu's station (done: his sequence) | tarot.shuffle, tarot.spread, tarot.select, tarot.flip, reader.gesture, astro.chart | seated anchors; card props; a reader NPC | `fortune.shuffle`, `tarot.spread`, `tarot.select`, `card.flip` |
| 12 | Wishing-tree interactions | wishing tree (square) | wish.write, ribbon.tie (+ the wish → light / flower previews) | the ritual branch's choreography; reach anchors on the tree | `wish.write`, `wish.tie`, `wish.bloom` |
| 13 | Game interactions (animations only; no game logic) | `mountain_table` tables | cards.shuffle, cards.deal, card.place, dice.roll, piece.move, game.celebrate | seated anchors; table props | `cards.shuffle`, `cards.deal`, `card.place`, `dice.roll`, `piece.place`, `game.win` |
| 14 | Temple: folding hands in prayer, offering flowers, ringing the bell | `temple` (anchors `temple-bell`, `temple-diya`) | temple.pray, offer.flowers, ring.bell (temple.bell marker drives the bell swing already built) | stand anchors (in `ANCHORS`) | `temple.bell`, `flowers.offer`, `lantern.light` |

## Mixamo clips most urgent for when people arrive
Download in this order (exact settings in `MIXAMO_DOWNLOADS.md`):
1. Breathing Idle, Walking (in place), Jogging (in place)
2. Stand To Sit, Sitting Idle, Sit To Stand
3. Sitting Talking, Sitting Clap
4. Waving, Talking, Drinking
5. Left Turn / Right Turn (in place)
