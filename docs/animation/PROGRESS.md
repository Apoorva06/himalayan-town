# Animation library: progress

Review everything in the gallery: `npm run dev -- --port 5202`, then http://localhost:5202/?anim=gallery
(Approve / Replace / Reject per item are saved to `src/anim/review.json`; rerun `python tools/anim/progress_table.py`
to refresh the table below). Ambient life from the first phase stays in the playground, http://localhost:5202/?anim=1.

Status words: **ready-for-review** (built, waiting for your mark) · **draft** (works, known weakness noted) ·
**needs-mixamo** (a stand-in is in; the Mixamo clip in `MIXAMO_DOWNLOADS.md` replaces it) · **needs-mocap** (no
library has it and hand-keying would look stiff: placeholder only) · **branch-owned** (built in another branch;
hooks documented here).

## Deferred by the user (5 Dec 2026)
P5 is left out entirely: **the fairy** (hovering, wing flutter, appearing and disappearing, greeting, pointing and
guiding) and **the elderly-woman host** (smiling, namaste welcome, blessing, sitting and standing). Nothing is built
or stood in for them. When they return: both go on the shared skeleton; the fairy needs wing bones (two per wing) on
`Spine2`; the host's smile needs face blendshapes or jaw / cheek bones.

## Per-animation table
<!-- BEGIN progress table (tools/anim/progress_table.py) -->
### P1 · Human avatar (25)

| Animation | Id | Kind | Source | Status | Your mark | Quality note | Mixamo replacement |
|---|---|---|---|---|---|---|---|
| Standing idle | `idle` | clip | Animated Woman (CC0-1.0) | ready-for-review | — | CC0 mocap-style idle; breathing layer adds chest and shoulder rise | Breathing Idle |
| Standing idle (variant B) | `idle.b` | clip | Animated Human (CC0-1.0) | ready-for-review | — | second idle for variety | Idle (2 more variants) |
| Natural breathing (layer) | `breath` | clip | own-work | ready-for-review | — | additive: chest and shoulders rise 1-2 deg over 4.4 s |  |
| Walk | `walk` | clip | Animated Woman (CC0-1.0) | ready-for-review | — | foot speed measured per body; foot.plant markers | Walking (in place) |
| Walk (variant B) | `walk.b` | clip | Animated Human (CC0-1.0) | ready-for-review | — |  | Walking (in place) |
| Run | `run` | clip | Animated Woman (CC0-1.0) | ready-for-review | — |  | Jogging (in place) |
| Run (variant B) | `run.b` | clip | Animated Human (CC0-1.0) | ready-for-review | — |  |  |
| Turn to look (upper body) | `turn.look` | clip | own-work | ready-for-review | — | upper-body turn; stepping turns in place need Mixamo | Left Turn / Right Turn (in place) |
| Sit down on a chair | `sit.down` | clip | Animated Woman (CC0-1.0) | ready-for-review | — |  | Stand To Sit |
| Sitting idle (chair) | `sit.idle` | clip | Animated Woman (CC0-1.0) | ready-for-review | — |  | Sitting Idle |
| Stand up | `stand.up` | clip | Animated Woman (CC0-1.0) | needs-mixamo | — | sit-down played backwards: acceptable stand-in, weight shift is not quite right | Sit To Stand |
| Sitting back on a sofa | `sit.sofa` | clip | own-work | ready-for-review | — | additive on sitting idle: leans back, arms relaxed |  |
| Sitting cross-legged (carpet, cushion) | `sit.cross` | clip | own-work | draft | — | additive on sitting idle: hips to the floor, knees out, shins crossed; the transition down to the floor needs Mixamo | Sitting (cross-legged / on ground), Stand To Sit (ground) |
| Wave hello | `wave.hello` | clip | own-work | ready-for-review | — |  | Waving |
| Wave goodbye | `wave.goodbye` | clip | own-work | ready-for-review | — | lower, slower than hello |  |
| Namaste | `namaste` | clip | own-work | ready-for-review | — | palms together at the chest, small bow of the head and chest |  |
| Clapping | `clap` | clip | own-work | ready-for-review | — | hands.clap markers | Clapping |
| Laughing | `laugh` | clip | own-work | draft | — | body only; a real laugh needs a face (blendshapes) | Laughing |
| Talking with hand gestures | `talk.gesture` | clip | own-work | ready-for-review | — | loop with alternating open-palm gestures | Talking (2-3 variants) |
| Listening and nodding | `listen.nod` | clip | own-work | ready-for-review | — |  |  |
| Drinking chai or coffee | `drink.cup` | clip | own-work | ready-for-review | — | kulhad in the right hand; cup.sip marker | Drinking |
| Pointing towards a place | `point` | clip | own-work | ready-for-review | — | index finger only: the test bodies have thumb + index bones | Pointing |
| Picking something up | `pick.up` | clip | Animated Woman (CC0-1.0) | ready-for-review | — |  |  |
| Working with the hands (CC0) | `work` | clip | Animated Human (CC0-1.0) | ready-for-review | — | generic standing work loop; base for kitchen tasks |  |
| Himachali Nati (basic step) | `nati.basic` | clip | own-work | needs-mocap | — | placeholder rhythm only: the Nati's slow, linked, swaying step needs mocap or careful hand animation (E06.1) |  |

### P2 · Environment (11)

| Animation | Id | Kind | Source | Status | Your mark | Quality note | Mixamo replacement |
|---|---|---|---|---|---|---|---|
| Gentle snowfall (town-wide) | `env.snowfall` | object | own-work | ready-for-review | — | GPU flakes in a box that follows the camera; 800 / 2,000 / 4,000 by tier (TECHNICAL_SPEC 5.8); drifts with the town wind |  |
| Snow settling on surfaces | `env.snow.cover` | object | own-work | ready-for-review | — | upward faces whiten as uSnowCover rises while it snows (eases off as it deepens); also drives the vegetation's uSnow. Preview ramps 0 to 1 over 20 s; in town it is minutes |  |
| Deodar and pine sway, needles rustling | `env.tree.sway` | object | own-work | ready-for-review | — | stand-in tree: crown sway + tip flutter from the town wind. Real trees: AnimHub vegUniforms feeds the vegetation library's own wind (trees branch) |  |
| Bonfire flames, sparks and embers | `env.bonfire` | object | own-work | ready-for-review | — | from phase 1 (life/Fire.tsx): noise flames, embers, smoke, coal flicker, fire.stoke flare; light intensity only |  |
| Chimney smoke | `env.chimney.smoke` | object | own-work | ready-for-review | — | slow grey drift bent by the wind (preset chimney.smoke) |  |
| Lantern flames | `env.lantern.flame` | object | own-work | ready-for-review | — | from phase 1: sway + emissive flicker in the shader |  |
| Wind chimes | `env.wind.chimes` | object | own-work | ready-for-review | — | rods swing with the wind; a rising gust strikes them: chime.ring events (never on a timer) |  |
| Curtains in a doorway | `env.curtain` | object | own-work | ready-for-review | — | from phase 1: cloth.curtain flutter |  |
| Harsingar flowers falling | `env.harsingar` | object | own-work | ready-for-review | — | night-jasmine flowers (white, orange tube) drift down tumbling and lie on the ground before fading. Season note: harsingar blooms Aug to early Dec, so it fits the start of December only |  |
| Stream flow (stream branch) | `env.stream` | object | branch | branch-owned | — | owned by the stream branch. Hooks: read animUniforms.uTime and uWind / uWindDir for ripples, and snowUniforms.uSnowCover for the banks |  |
| Spring ripples and reflections (stream branch) | `env.spring` | object | branch | branch-owned | — | owned by the stream branch; same hooks. The hidden spring stays behind the café |  |

### P3 · Café and kitchen (12)

| Animation | Id | Kind | Source | Status | Your mark | Quality note | Mixamo replacement |
|---|---|---|---|---|---|---|---|
| Crushing ginger (mortar and pestle) | `crush.ginger` | clip | own-work | ready-for-review | — | four strikes then a grinding scrape; chai.strike / chai.scrape markers match the adrak-kutna sound cycle |  |
| Stirring chai | `chai.stir` | clip | own-work | ready-for-review | — | small circles with a spoon over the pot | Stirring |
| Adding tea and spices | `chai.spice` | clip | own-work | ready-for-review | — | a pinch shaken in; chai.kettle marker |  |
| Pouring chai from a kettle | `pour.kettle` | clip | own-work | draft | — | kettle lifts as it pours (the chai pull); pour.start / pour.end; glass in the left hand. Open: the kettle sits above the hand instead of hanging from it (socket offset to tune with the real kettle prop) |  |
| Pouring kahwa from a samovar | `pour.samovar` | clip | own-work | ready-for-review | — | left hand holds the glass under the tap, right hand turns the tap; pour.start / pour.end |  |
| Serving cups on a tray | `serve.cups` | clip | own-work | draft | — | tray offered level with a small bow; chai.cup marker | Picking Up Object |
| Preparing coffee (International café) | `coffee.prepare` | clip | own-work | draft | — | tamp twice, twist, wait; generic barista rhythm |  |
| Chai bubbling in the pot | `obj.chai.bubbling` | object | own-work | ready-for-review | — | bubbles in the surface shader, steam drift, stove ring glow |  |
| Kettle tilt and chai stream | `obj.kettle.pour` | object | own-work | ready-for-review | — | scrubbable; the glass fills; pour markers |  |
| Samovar tap and stream | `obj.samovar.tap` | object | own-work | ready-for-review | — | scrubbable; steam from the lid |  |
| Wooden door opening and closing | `obj.door` | object | own-work | ready-for-review | — | heavy-door ease with a small settle; door.open / door.close |  |
| Steam from drinks | `obj.steam.drinks` | object | own-work | ready-for-review | — | kulhad and cup wisps (steam.chai) |  |

### P4 · Venue sets (49)

| Animation | Id | Kind | Source | Status | Your mark | Quality note | Mixamo replacement |
|---|---|---|---|---|---|---|---|
| Santoor (seated, two mallets) | `santoor.play` | clip | own-work | draft | — | alternating wrist flicks with santoor.strike markers; real santoor technique (fast tremolo, the hands crossing) needs mocap for authenticity |  |
| Guitar | `guitar.play` | clip | own-work | needs-mixamo | — | stand-in strum loop with guitar.strum markers | Guitar Playing |
| Bansuri (flute) | `flute.play` | clip | own-work | needs-mocap | — | hands raised to the right of the mouth, head tilted, fingers lifting in turn; finger work needs mocap and finger bones |  |
| Dhol | `dhol.play` | clip | own-work | draft | — | stick on the bass side, palm on the treble: dha-tin-dha-dha with dhol.beat markers | Playing Drums (base only) |
| Singing with a microphone | `sing.mic` | clip | own-work | ready-for-review | — | mic at the mouth, slow sway, the free hand rises with the phrase | Singing |
| Poetry recitation (seated, mushaira) | `poetry.recite` | clip | own-work | ready-for-review | — | the open hand rises on the second line; poetry.couplet marker cues the audience |  |
| Storytelling gestures | `story.tell` | clip | own-work | ready-for-review | — | wider, leaning gestures than talking; looks between listeners |  |
| Audience clapping (seated) | `audience.clap` | clip | own-work | ready-for-review | — | hands.clap markers; crowds also use performance.applause | Sitting Clap |
| Audience "Wah!" | `audience.wah` | clip | own-work | ready-for-review | — | raised open hand and head tilt; audience.wah marker (TL.6) |  |
| Performer bowing | `performer.bow` | clip | own-work | ready-for-review | — | hands together, bow from the hips; performance.bow marker | Quick Formal Bow |
| Host drawing a token | `host.token` | clip | own-work | ready-for-review | — | reach into the bowl, lift, show the token; token.draw marker |  |
| Group Nati | `nati.group` | clip | own-work | needs-mocap | — | linked arms, side steps together: rhythm placeholder (E06.1) |  |
| Writing with a pen | `write.pen` | clip | own-work | ready-for-review | — | seated at the desk, small hand loops, head bowed | Writing |
| Turning a page | `page.turn` | clip | own-work | ready-for-review | — | page.turn marker |  |
| Folding a letter | `letter.fold` | clip | own-work | ready-for-review | — | two folds, paper.fold markers |  |
| Putting a letter in an envelope | `letter.envelope` | clip | own-work | ready-for-review | — | letter.open marker (envelope sound) |  |
| Wax sealing | `wax.seal` | clip | own-work | ready-for-review | — | wax stick tilted over the flap (wax.drip), then the brass seal pressed (letter.seal) |  |
| Opening a letter | `letter.open` | clip | own-work | ready-for-review | — | letter.open marker |  |
| Handing a letter over | `letter.handover` | clip | own-work | ready-for-review | — | offered with the right hand, left hand under the forearm (respectful), small bow; letter.give |  |
| Posting a letter in the letterbox | `letter.post` | clip | own-work | ready-for-review | — | letter.post marker |  |
| Mithu idle (blink, look, tilt, preen, hop, tail flick, ruffle, wing flutter) | `mithu.idle` | object | own-work | ready-for-review | — | data-driven idle on the stand-in; works on a rigged model through the bone map |  |
| Mithu picks a card (walk to the cards, pick, return) | `mithu.pick` | object | own-work | ready-for-review | — | sequence from mithu.pick.start with a shared start time; fortune.parakeet, fortune.pick, mithu.pick.end |  |
| Tarot shuffle | `tarot.shuffle` | clip | own-work | ready-for-review | — | overhand shuffle; fortune.shuffle markers |  |
| Tarot spread | `tarot.spread` | clip | own-work | ready-for-review | — | one sweep across the cloth; tarot.spread |  |
| Selecting a card (visitor) | `tarot.select` | clip | own-work | ready-for-review | — | the hand hovers, then touches one card; tarot.select |  |
| Flipping a card | `tarot.flip` | clip | own-work | ready-for-review | — | card.flip marker at the turn |  |
| Reader's gestures | `reader.gesture` | clip | own-work | ready-for-review | — | open palm to the visitor, pointing to a card |  |
| Astrologer writing and explaining | `astro.chart` | clip | own-work | ready-for-review | — | writes figures, looks up, points back to the chart |  |
| Shuffling cards (riffle) | `cards.shuffle` | clip | own-work | ready-for-review | — | cards.shuffle marker |  |
| Dealing cards | `cards.deal` | clip | own-work | ready-for-review | — | four flicks to four seats; cards.deal markers with data.seat |  |
| Picking up and placing a card | `card.place` | clip | own-work | ready-for-review | — | card.pick and card.place |  |
| Rolling dice | `dice.roll` | clip | own-work | ready-for-review | — | shake in the hand, throw; dice.roll |  |
| Moving a piece | `piece.move` | clip | own-work | ready-for-review | — | piece.place |  |
| Celebrating a win | `game.celebrate` | clip | own-work | ready-for-review | — | contained joy: hands up, a laugh, a small clap; game.win | Cheering |
| Writing a wish on a ribbon | `wish.write` | clip | own-work | ready-for-review | — | ribbon held in the left hand; wish.write |  |
| Tying a ribbon | `ribbon.tie` | clip | own-work | ready-for-review | — | reach up, wrap, pull the knot; wish.tie |  |
| Ribbons moving in the wind | `wish.ribbon.wind` | object | own-work | ready-for-review | — | cloth flutter from the town wind |  |
| Magical particles | `wish.particles` | object | own-work | ready-for-review | — | warm sparkles drifting up (wish.sparkle) |  |
| Wish becomes a light (option A) | `wish.to.light` | object | own-work | ready-for-review | — | preview option for the ritual branch: a light lifts from the knot and opens into a soft lamp |  |
| Wish becomes a flower (option B) | `wish.to.flower` | object | own-work | ready-for-review | — | preview option for the ritual branch: a bud forms and opens petal by petal, glowing faintly |  |
| The tree gradually lighting up | `tree.lightup` | object | own-work | ready-for-review | — | a wave of light climbs the tree (closing-ceremony feel); instanced glow points, no lights |  |
| Lanterns being lit | `lanterns.lighting` | object | own-work | ready-for-review | — | match flare then the flame grows; emissive only; lantern.light |  |
| The bridge moving very subtly | `bridge.sway` | object | own-work | ready-for-review | — | a few millimetres of give and a slow roll |  |
| Bell swing | `temple.bell.swing` | object | own-work | ready-for-review | — | decaying pendulum after the strike, clapper lagging; temple.bell |  |
| Diya flicker | `temple.diya` | object | own-work | ready-for-review | — | noise flame + oil glow flicker; no light |  |
| Incense smoke | `temple.incense` | object | own-work | ready-for-review | — | thin rising curl |  |
| Folding hands in prayer | `temple.pray` | clip | own-work | ready-for-review | — | palms together, head bowed, held | Praying |
| Offering flowers | `offer.flowers` | clip | own-work | ready-for-review | — | cupped hands forward, a bow, release; flowers.offer |  |
| Ringing the temple bell | `ring.bell` | clip | own-work | ready-for-review | — | reach up and pull; temple.bell at the strike |  |

Totals: branch-owned 2, draft 7, needs-mixamo 2, needs-mocap 3, ready-for-review 83 · 97 items
<!-- END progress table -->
