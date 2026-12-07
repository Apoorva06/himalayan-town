# Himalayan Virtual Town
## Master product requirements, world design and engineering handoff
Version 1.0 • 29 November 2026 • Working title; brand name not decided

This document consolidates the initial design decisions through Question 9. It is the source of truth for the prototype, not a promise that every feature will ship at the first event. **Agreed** means the creative direction is settled for now; **Proposed** means a design or implementation recommendation; **Validate** means test before committing. Do not reopen agreed creative decisions without a concrete reason.

## 1. Product vision
Build an independent, persistent, browser-based 3D social town where people across the world can spend an Indian cultural evening together. No VR headset or installation required. People can walk through streets, meet strangers or friends, sit in cafés, attend performances, discover hidden natural places, interact with artisans and buy real physical products. The first town is an imaginary Himalayan Indian town, not a replica of a particular village. Longer-term vision: international cafés, country-themed streets, city-specific markets, event halls, performers, hidden places and eventually private homes. These expansions are not first-release requirements.

Primary value: social connection and belonging. Secondary value: cultural discovery and handicraft commerce. This is neither a virtual trade fair, a webinar, a dating app nor a children's game. Positioning: **An Indian cultural evening for people across the world.** The reason to attend online is to share an experience across geographic boundaries, not to reproduce a physical market more conveniently.

Audience: Indians abroad, encouraged to bring friends including non-Indians, regardless of whether they have family in India; separated friends and families; Indians in India seeking new connections; later international cultural explorers and craft enthusiasts. The town is inclusive, secular, pan-Indian and welcoming. Heritage roots with a living present; lived-in but loved, not a postcard. Core values: hospitality, craft, gathering and diversity.

## 2. Emotional and artistic direction
- Belonging is primary; wonder and curiosity are essential. Joy should be participatory, affection expressed through meaningful gifts, and quiet moments available without pressure to socialise. Nostalgia is subtle rather than the entire theme.
- Visitors contribute to the town rather than merely consume content. Encourage spontaneous discoveries and encounters.
- First occasion: an Indian winter evening, not a specific religious festival. A large Christmas tree is a seasonal landmark, not a requirement that everyone celebrate Christmas.
- Dominant architecture: Himachali Kath-Kuni stone-and-timber construction, with selected Kashmiri carved wooden doors, lattice windows and balconies. Consistent architectural language; artisans may come from all regions of India.
- **Exception, International café only (agreed 2 Dec 2026):** a mix of Himalayan and European styles. It keeps Kath-Kuni stone and timber, a slate roof, a carved door and a gallery, and adds a tall glass gable facing the stream and the mountains, winter window boxes, pendant lamps, armchairs and pale interior walls. All other buildings stay Kath-Kuni with small windows.
- One- and two-storey buildings, dark timber, slate roofs, stone foundations, warm amber windows, handwritten signs, stacked firewood, textiles, lanterns, chimney smoke and wooden bridges. Avoid generic exhibition booths and generic Western Christmas village architecture.
- Himalayan terrain: gently sloping lanes, selected hillside elevations, distant mountain silhouettes and forested edges. Main square, gathering terraces and seating areas remain relatively flat and spacious. Provide step-free main routes; slopes connect places, not obstruct gathering.
- Golden dusk at arrival, blue twilight in the middle, starry winter night at closing. Gentle snowfall, not a blizzard. Keep paths and merchandise visible. Proposed low-cost visual effects and reduced-effects setting for weaker devices.

## 3. World layout and location inventory
The following adjacency plan is agreed in principle; precise dimensions, orientation, coordinates and shop counts are proposed and adjustable after walking the prototype. Keep the playable area compact, with looping streets, visible landmarks and few dead ends. Mountains outside the playable area are scenery. Design reference images supplied by the user live in `docs/references/<location-id>/` and guide the look of that area.

**Layout direction (agreed 30 Nov 2026):** for now, build **fewer houses** and give **more space and attention to the forest trail**. This is understood to reduce plain filler houses only: the café, artisan shops, studios and other venues in the table below stay unless decided otherwise. Keep the playable area compact with looping routes and few dead ends; the main bonfire stays a short walk from the square.

**Master layout (approved 1 Dec 2026):** C-final, your concept drawing with the design review's four fixes. See `docs/layout/MASTER_LAYOUT.md`. The diagram below is the earlier schematic; where they differ, the master layout wins.

```text
                         MOUNTAINS / FOREST
       Main forest bonfire --- Forest trail --- Stargazing terrace
                 |                                   |
       Community hall                       Hidden spring + small fire
                 |                                   |
       Art / poetry lane     Harsingar court     International café
                 |                |                  |
       Art studio / gifts --- CENTRAL SQUARE --- Café / bookshop lane
                             Christmas tree
                             Main stage (side)
                 |                |                  |
           Artisan shops ----- Market loop ----- Craft shops
                                  |
                         Entrance / welcome
```

Diagram is schematic, not a surveyed map. The hidden spring is specifically behind the main café. Main bonfire should be close to the square (proposed 10–15 seconds of avatar walking), slightly elevated, with a view toward the town and distant stage sound. Main stage sits to the side of the Christmas tree with clear sightlines; community performance space is separate and acoustically isolated. Quiet spring must not receive loud stage music. Exact routes and distances require testing.

| ID | Place | Design and activities |
|---|---|---|
| entrance | Town entrance | Welcome host, orientation, avatar setup access, map, activity directory, invite/join friends. **C-final (approved 1 Dec 2026):** a welcome garden where the host greets newcomers, hands out the map and offers shawl colours, with an angithi and benches. |
| square | Central square | Large Himalayan fir Christmas tree, handmade ornaments, wishing wall/tree, photos, public gathering, closing ritual; no central bonfire. **Wishing ritual (approved 4 Dec 2026):** ~~the great fir is the town's single wishing tree~~ **(changed 5 Dec 2026, user decision): a separate wishing tree, a mature Himalayan wild cherry (padam), beside the main stage carries the ritual; the great fir is the Christmas tree (decorative only, joins the closing glow with its own lights)**; see [§4.1 Approved creative direction: town wishing ritual](#41-approved-creative-direction-town-wishing-ritual). |
| stage | Professional main stage | Wooden open stage beside tree, audience space, folk/indie live music, dedications, applause, tips, group Nati, artist-invited singalong. The open mic is in the Kashmiri hall; the two are scheduled one after the other, not at the same time. |
| community | Kashmiri community performance hall | **Agreed 30 Nov 2026:** a community hall in Kashmiri carved-wood style, replacing the open courtyard. Separate, acoustically isolated visitor stage for singing, poetry, guitar, comedy and open mic; host-managed tokens; community piano and instruments inside the hall. Hall-specific sound design (room acoustics, applause, isolation from the main stage). Exact design follows the user's reference images (`docs/references/community/`). |
| fire_main | Main forest bonfire | Large fire in nearby deodar clearing, incomplete ring of benches/logs, chai counter, storytelling, Antakshari, informal singing, open-chair conversations. |
| cafe_main | International café | **Agreed 2 Dec 2026: 12 × 9 m; a coffee café (not chai, 5 Dec 2026), with a round social table for six instead of a long communal table (5 Dec 2026).** Small tables, a stream-bay window seat (4 seats), a balcony over the stream on visible timber stilts (five tables for two, all 10 seats at the open railing, blankets and lanterns), armchairs beside a bukhari stove, window tables, a chai counter with a welcoming host, a wooden world map with postcards, conversations across countries. Rear path over a footbridge to the spring; the stream is seen from the bay seats and the balcony, while shrubs and rocks keep the spring itself hidden. **Host control (2 Dec 2026):** a host can close the balcony with a gate and a small sign (its words are decided later) so people gather inside when few have come; **the piano is never closable.** **Reserved spots:** steaming cups, open books, shawls on chairs; a chai-wala and an attendant (later). Soft stream sound near the window seats (audio milestones). **Agreed 1 Dec 2026: an indoor piano that anyone can play.** One player at a time while others wait; heard only nearby (within about 8 m). For the first event it is a prop or plays simple preset tunes; live playing that others hear is **version 2**. |
| cafes | The Mountain Table Khel Khilona (chai & games) | **C-final (approved 1 Dec 2026; name agreed 2 Dec 2026):** replaces the separate Chai & cards and game cafés. Chai, cards, chess and ludo; carrom later (it needs physics). On the square's south-east corner, terrace facing the stage. |
| market | Artisan lane / market loop | Open-front shops, craft demonstrations, real merchandise, social terraces. **First event (approved 1 Dec 2026):** craft shops are lit "Opening soon" fronts with a story sign, a 2–3 item preview and a Notify me button; no seller dashboard, payments or stock yet; never show fake numbers. Two live stalls on the street: Chitthi Ghar and the Fortune cabin. |
| art | Art studio | Portrait commissions, easels, collaborative painting, art displays. Art & poetry: a shared canvas people draw on together. |
| poetry | Chitthi Ghar (poetry and letter shop) | Resident poet, original personalised handwritten poems and letters, physical delivery where supported. **C-final (approved 1 Dec 2026):** a live letter-writer's desk on the artisan street, with a lantern, inkpot and red post box; visitors order poem-letters, delivered as a digital scroll. Replaces the literary café. |
| fortune | Fortune cabin | **New (approved 1 Dec 2026):** tarot and astrology, labelled "for fun"; a visible queue with a "Now serving" board and a private one-to-one voice bubble inside. On the artisan street. |
| books | Bookshop / reading corner | Books, literary conversation, quiet reading; secret bookshop discovery may be a separate nook. C-final: the Bookshop & reading room in the quiet west plot, 35 m from the stage. |
| gifts | Gift shops | Keepsakes, postcards, wrapping, gift messages, surprise gifts. |
| flowers | Harsingar courtyard | Fallen flowers, collect and make garlands, competition with prize, exchange garlands, photo opportunity. |
| trail | Forest trail | Friendly hairy Himalayan mountain dog leading visitors, hidden poetry, mystery door, hidden artisan, viewpoints and discoveries. Fireflies appear gradually as dusk turns to night. |
| spring | Hidden freshwater spring | Behind café, mossy rocks, flowing water, footbridge, secluded seating and photography. Fireflies gather here as dusk turns to night. |
| fire_small | Small spring bonfire | Intimate gatherings and quiet conversations, distinct from main bonfire. |
| stars | Stargazing terrace | Quiet seating, mountain views, night sky. Stars with Indian nakshatra names. |

### Shop architecture
Prefer permanent little shops belonging to the town, not identical stalls. Proposed reusable building types: open-front artisan shop, enclosed carved-wood boutique, covered textile stall and working artisan studio. Most shops should open toward the street; a few special interiors are explorable (proposed). Distinguish with signs, product displays, regional textiles and workspaces. Portrait shop has easel/seat; textile shop hanging shawls; poetry shop desk, ink and paper; toy shop wooden spinning tops and moving displays. Provide space outside each shop for visitors to mingle without blocking paths.

### Natural environment
Use Himalayan vegetation: deodar, blue pine, fir, chinar near sheltered courtyards; moss, ferns, pinecones, fallen leaves, snowy rocks, icicles, water ripples and footprints. Hidden flowers and natural discoveries rather than decoration everywhere. Candidate flowers: Bergenia, wild primulas, Buransh and sheltered winter camellias. Harsingar is retained for the garland activity as a deliberate storybook exception; several of these plants do not bloom in snowy December and camellias are a garden choice, not a claim of native Himalayan winter flora. Validate botanical details if strict realism is desired. Mountain dog, sleeping cat, occasional birds; **Fireflies are a confirmed feature (agreed 30 Nov 2026)** around the hidden spring and along the forest trail. They appear gradually as dusk turns into night, adding a quiet magical moment. Like Harsingar, they are a deliberate storybook exception, not a claim of realistic winter fauna.

### Town Life (agreed 1 Dec 2026)
"Town Life" covers everything that makes the town feel lived-in but isn't a main place. Items already planned stay in their existing milestones and order. New items wait in the backlog at the end of `DEVELOPMENT_MAP.md`, to be checked and added at the end.

| Group | Item | Status |
|---|---|---|
| Stalls and carts | Chai stall (welcome garden, by the angithi) | New, backlog TL.1 |
| | Chestnut seller (naula pocket on the artisan street) | New, backlog TL.2 |
| | Balloon cart (where the street meets the square) | New, backlog TL.3 |
| Ambient animations | Chai being poured | New, backlog TL.4 (pour sound already in A03.6) |
| | Cat on a wall | Planned: W11.5 (sleeping cat) |
| | Smoke from chimneys | Planned: V06.5, W12.9 |
| Ambient sounds | Kettles | Planned: A03.6 |
| | Wind | Planned: A02.2 (also wind chimes, A04.2) |
| | Distant temple bells | New, backlog TL.5 |
| Small interactions | Holding a cup | Planned: N04.1 |
| | The Wah button | New, backlog TL.6 |
| | Tying a wish ribbon | New, backlog TL.7 (extends the wishing tree, N07.1); full ritual in [§4.1 Approved creative direction: town wishing ritual](#41-approved-creative-direction-town-wishing-ritual) |

## 4. Visitor journey and interaction requirements
1. Open website; see invitation and enter town. Optional interests: music, singing, poetry, stories, games, shopping, meeting people or exploring. Never force registration for activities.
2. Choose a ready-made human avatar or customise appearance and outfit. Enter alone or with invited friends/family. Provide quick entry.
3. Arrive at welcoming square; discover tree, host, stage, activity board and surrounding lanes. Explore freely or select a destination.
4. Discover activities in three ways: optional entry interests, contextual buttons at activity locations, or global activity directory. Directory shows location, status, capacity/queue where relevant, and actions such as Watch, Take me there, I want to participate, Join queue.
5. Guided walking is preferred (proposed): highlight a route, optionally follow it; do not force movement. Optional instant travel later. Keep tree as landmark and provide return-to-square guidance.
6. Individual performances: choose activity, request participation, receive token, continue exploring, host draws/selects token, notify visitor, guide to correct venue, allow accept/decline and timeout. Group activities allow direct joining when capacity permits. Professional stage accepts dedications, not unsolicited visitor microphone access.
7. Socialise, shop, discover hidden places, participate or simply watch. No forced introductions. At closing, host invites everyone to tree, final gentle song, wishes, goodbyes and group photo. Allow visitors to leave earlier.

<!-- BEGIN wishing-ritual (added 4 Dec 2026, worktree-ritual) -->
### 4.1 Approved creative direction: town wishing ritual
Approved by the user on 4 Dec 2026. Extends the wishing tree (DEVELOPMENT_MAP N07.1) and the wish ribbon (TL.7). Mood: realistic, relatable, dreamy, misty; palette mostly green, white and warm amber, with occasional pink and red.

**Journey**
1. **The explorers' bridge.** Near the International café, an old rustic footbridge, the town's only stream crossing, visible from the café balcony. Sign: "For the Curious — जिज्ञासुओं के लिए". It leads along the explorers' trail to the still spring pool (the hidden spring behind the café).
2. **The reflection.** At the still spring the visitor sees **their avatar's reflection** in the calm water. Natural seating rocks around the pool. No webcam, ever.
3. **The wish.** The visitor writes a wish on a small, beautiful **cloth ribbon**, a nod to the Himachali *mannat* thread tied at sacred trees. Handwritten look (Latin and Devanagari).
4. **The walk back.** The ribbon is carried back to the square, visible in the avatar's hand.
5. **The tree.** The visitor ties it on the town's ~~single wishing tree: the great Himalayan fir in the central square~~ **wishing tree: a separate, mature Himalayan wild cherry (padam, about 6–8 m) in the square beside the main stage; the fir is the Christmas tree** *(changed 5 Dec 2026, user decision: two different trees; the cherry flowers in December, so "a wish becomes a blossom" is botanically honest)*, on a free bough **within reach** (a glowing "tie here" spot); the ribbon stays there.
6. **The light flower.** Beside the ribbon a small **flower of light** appears as a warm closed bud, then **gently drifts up and settles at a free spot anywhere on the ~~fir~~ wishing tree (5 Dec 2026)** (about 3 s). There it **opens slowly (about 4–5 s)**: the petals unfurl one by one into a glowing, cherry-flower-shaped blossom, soft pink-amber, a soft light swells, a few sparkles rise, and it grows slightly as it settles. The camera eases in close to the bud, follows it up, holds while it opens, then eases back out to show the whole fir (user review, 4 Dec 2026). Flowers never overlap and favour the outer branch tips, so over the evening **the whole dark fir fills evenly** with glowing flowers (user review, 4 Dec 2026).
7. **The closing ceremony.** At the close, everyone's wishes glow together (a gentle wave, then all at once), as part of the closing gathering at the tree (§4 step 7). *(5 Dec 2026: the wave runs on the wishing tree; the Christmas fir answers the same `closing.glow` event with a gentle rise of its own fairy lights.)*

**Two trees in the square (user decision 5 Dec 2026)**
- **Christmas tree:** the great Himalayan fir (silver fir, about 16 m) in the centre of the square: handmade ornaments (Kashmiri papier-mâché baubles, crochet flowers and snowflakes, brass bells, felted pom-poms, carved wooden stars, kraft and cloth bundles), warm fairy lights with a slow twinkle, a pierced brass star topper, a dry-stone and timber surround with gifts and lanterns, a small carved "Christmas Tree" board. No wishes on it.
- **Wishing tree:** a mature Himalayan wild cherry (padam), beside the main stage (V04 places the slot): bare dark branches, sparse December blossom, snow on the branches; the ribbons, light-flowers, closing wave, the carved "Wishing Tree · मन्नत का पेड़" board, and the "Wishes from the town" board's spot nearby.

**Privacy**
- Participation is optional; no visitor is prompted repeatedly or shown as "not participating".
- Wishes are **private by default**: only the writer can read their own ribbon text, when close to it; a small tag says "Only you can read this". To everyone else the ribbon is folded and blank (and they still see its light flower).
- Public sharing is **opt-in only, anonymous and moderated**. Ticking "Share anonymously" explains: "Your wish will be shown without your name after a moderator checks it." The wish first shows "Waiting for moderation"; once approved, anyone close to the ribbon can read it, with no name, and it can appear on the **"Wishes from the town · शहर की मन्नतें" board** near the tree: a carved deodar notice board with a small slate roof and a snow cap, the header carved into the wood, wishes pinned as handwritten paper cards and cloth slips (English and Hindi), softly lit by a hanging lantern (glow only, no real light); a slip flutters, fades and is replaced every few seconds; readable at 3–4 m. A shared wish can be withdrawn.

**Device fallback**
- High tier: a real planar reflection at the spring (one extra render of the nearby scene).
- Lower-end devices: the **stylised reflection** (the avatar mirrored and dimmed under a translucent water surface, no extra render); **approved by the user on 4 Dec 2026**. Chosen automatically, with a manual override in settings.
- Wishes use emissive materials plus a lightweight glow (camera-facing sprites or a cheap bloom-friendly emissive), drawn with instancing. **No dynamic light per wish.**

**Space reservations** (final placement decided at terrain integration)
- Around the tree: a clear visitor ring (proof of concept: 6 m from the trunk, standing spots 1.2 m apart, about 40 people on two rings) so many visitors can tie wishes at once without blocking each other or the main stage beside the tree.
- At the spring: the reflection spot and seating rocks sit to the side of the pool, never on the bridge or the trail line.
- The explorers' trail stays mysterious and peaceful: no stage music, no signs beyond the bridge sign, soft light only.

**Later (not in Phase A)**
- Persistent wishes (they survive the evening and return next visit).
- Shared tree state across multiplayer (everyone sees everyone's flowers, live).
- Personalised, shareable keepsakes (for example a card of your ribbon and flower).

**Still to be reviewed with the user**
- The exact ribbon design (cloth, colours, knot, text placement).
- The reflection interaction (how you "look into" the water; camera; what the reflection shows).
- The tree animation (bud, drift and bloom timing, sparkle, sway). Decided 4 Dec 2026: ribbons on reachable boughs, flowers all over the fir.
- The ceremony choreography (who triggers it, the wave, music cue, duration).
- Final placement and scope at terrain integration.

Proof of concept (dev only, `?ritual=1`): one small walkable scene with the fir and the spring ~30 m apart along a path; `src/ritual/`; tests RIT-01…RIT-14 in `TESTING_BOOK.md`.
<!-- END wishing-ritual -->

### Avatars and social mechanics
Agreed: realistic human 3D avatars, selectable clothing. Proposed implementation: natural proportions and stylised-realistic rendering rather than expensive photorealism. Inclusive skin tones, faces, hair, body types; traditional Indian winter wear (pherans, shawls, kurtas, woollen sarees), contemporary coats, sweaters, boots, scarves, regional caps and fusion outfits. Ready-made options. Gestures: walk/run, sit correctly on chairs/benches, wave, smile/laugh, namaste, hold chai, clap, dance, give flower/gift, pose, warm hands by fire; instrument playing and other gestures later. Optional profiles with display name, broad location and interests; open to conversation / with friends / exploring modes. Open-chair indicator, conversation cards, communal chai ritual, optional introductions by hosts. Mutual friend requests, invitations and photo sharing later; never expose personal contacts without consent.

Social-first activities: chess, carrom, cards, garland competition, collaborative painting, storytelling, Antakshari, open mic, song dedications, collective travelling story, group photographs, flower gifts, wishes and shared exploration. Human hosts initially welcome, introduce and moderate. Mute/block/report, consent-based microphones, no forced voice, text alternative. Private conversation spots are socially quiet, not a guarantee of confidentiality; group audio access must be enforced separately.

## 5. Music, sound and evening arc
Arrival: calm instrumentals, fire crackling. Middle: main folk or indie set, gentle Nati dance as energy peak. Closing: soft lullaby-like song, lanterns and communal farewell. Music is part of the town, not a nonstop concert. Scheduled anchors plus spontaneous activities. Candidate genres: gentle Pahari folk from Himachal/Uttarakhand, soft Kashmiri folk with santoor, indie-folk guitar songs about mountains/journeys/home, Northeast acoustic including English. One or two independent paid performers proposed for first event; candidates previously discussed include Ady Manral, Yuvraj and Group, Pandavaas, Pragnya Wakhlu, Taba Chake and Bipul Chettri; availability, fees and suitability not verified. Original town melody using flute/santoor/guitar is a proposed future brand asset.

| Sound zone | Behaviour |
|---|---|
| Square/stage | Clear live music, softer along nearby lanes, absent at distant edges. |
| Main bonfire | Crackling, local storytelling/singing/Antakshari, distant stage music at low volume. |
| Community hall | Indoor hall acoustics (warm wooden-room reverb), visitor performances, applause, independent host queue; isolated from the main stage. Detailed ambience designed with the hall's reference images. |
| Cafés | Cups, kettle, soft background music, table/group conversations. |
| International café piano | Audible only within about 8 m, so it does not carry to other areas, including the hall and its forecourt. First event: preset tunes if it plays at all; live shared playing is version 2. |
| Market | Gentle chatter and artisan voices nearby. |
| Spring/reading/stars | Water, wind, quiet fire; no intrusive stage music. |

Ambient sound: wind through deodars, chimes, kettle, snow footsteps, distant chatter. Clock tower chime proposed to mark key moments. Now-playing cards with artist/song/region and brief English context. **Voice (agreed 2 Dec 2026; details in TECHNICAL_SPEC §6.4):** walking around, you hear people within about 8–10 m, louder when closer and fading as you move away, with soft background music underneath that ducks while someone speaks. At a game table you hear only your table, and people walking past don't hear you. During a performance everyone in the venue hears the performer and the audience is muted. The mic starts off; one tap turns it on, so there's no accidental noise from someone's kitchen. Only authorised hosts broadcast announcements town-wide. Separate music/ambient/voice volume sliders and mute all; browser audio unlocked by user gesture. Turn-based singing to manage latency. Use original, licensed or public-domain material with appropriate rights; no unlicensed streaming. Tip jar and dedications subject to moderation and payment integration.

### Song dedications (agreed 30 Nov 2026)
Visitors choose from a **curated, rights-cleared song catalogue**, never free-text song requests or unlicensed tracks. Under "Dedicate a song", the catalogue is organised into categories. The proposed categories are:
- Love & affection
- Friendship
- Missing someone
- Home & nostalgia
- Celebration
- Peace & healing

The flow: the visitor selects a category, selects a song, and optionally adds a personal message. Messages are moderated before they are shown or read out. Every song in the catalogue needs a recorded rights clearance (T04). Paid dedications, if any, follow the marketplace rules (§6).

## 6. Marketplace and fulfilment (pending validation)
Real physical products, not merely virtual props. Social experience remains primary. Categories to test: personalised portraits, poems, handwritten letters, illustrated postcards, gifts, Kutch embroidery, Channapatna toys, Jaipur blue pottery, Madhubani, Dhokra, Kashmir papier-mâché, Pattachitra, Northeast bamboo/cane, miniature paintings, chikankari, textiles and books. Winter bakery is optional and local delivery only unless safe feasible fulfilment established. Books may have domestic or selected international delivery. Do not promise worldwide shipping. Show delivery eligibility based on destination, shipping cost, lead time, seller and product availability; real checkout only after fulfilment and policies validated. Digital flower gifts and virtual keepsakes may exist independently of physical orders. Future virtual try-on of real artisan clothing, premium stall placement and city-specific delivery markets are ideas, not first prototype requirements. Revenue/commission/pricing not decided.

## 7. Development plan and engineering handoff
### Phase A — first walkable prototype (start here)
Build a local browser app with Himalayan terrain, compact connected streets, Kath-Kuni placeholder buildings, central tree, main stage, market lane, one café, main forest bonfire, hidden spring behind café and small fire. Reserve space for all other locations, including the community hall. Golden dusk, gentle snowfall, distant mountains, basic human avatar and camera/movement. Use labelled procedural geometry or legally reusable assets until quality models are available. No accounts, real payments, voice servers or production multiplayer required for this phase. The prototype is for internal exploration, not a public event.

### Phase B — interactive world
Add avatar selection/outfits, sitting and gestures, activity directory, route guidance, shop interactions, garland collection, wishes, basic photo capability, ambient sound zones and controls. Mock activity status and token queues locally, explicitly labelled as demo data. Refine geometry, sightlines, mobile controls and assets after walking the world.

### Phase C — social pilot
Implement multiplayer authoritative movement/state, rooms, reconnect, group voice/text, consent and moderation, hosts, live stage audio, queues and notifications. Test with 3–4 friends before inviting 30–50 people (proposed pilot targets). Prioritise social interaction and reliable audio over elaborate commerce. Implement only the activities needed for a credible pilot; reserve others.

### Phase D — marketplace and ongoing town
Seller onboarding, catalogue, delivery eligibility, secure checkout, orders, commissions, fulfilment and support. Expand persistent identity, friendships, events, virtual clothing, new districts and international markets after evidence of demand.

### Proposed technical stack (not locked)
React + TypeScript + Vite; Three.js through React Three Fiber and Drei; Blender and licensed GLB/glTF assets; optional physics library such as Rapier if collision requirements justify it. Later Colyseus for multiplayer, LiveKit for voice and live audio, Supabase/Postgres for persistence/auth. Use browser-first responsive controls, keyboard/mouse and touch; no VR dependency. Evaluate alternatives before locking services. User is a Python/data engineer; provide clear setup instructions and explain unfamiliar frontend/3D concepts.

### Proposed code organisation
```text
src/
  app/             # entry, UI shell, settings
  world/           # scene, terrain, buildings, vegetation, lighting, weather
  world/config/    # location registry, paths, zones, spawn, asset manifests
  player/          # avatar, camera, movement, collision, input
  activities/      # directory, participation, queue state, guidance
  audio/           # zones, settings, later voice integration
  social/          # later multiplayer, groups, moderation
  marketplace/     # later catalogue, fulfilment and checkout
  ui/              # reusable accessible interface components
public/assets/     # licensed models, textures, sounds and attribution
```

Keep world locations data-driven: stable ID, display name, position, orientation, bounds, elevation, linked path nodes, activity IDs, sound zone, visibility and phase. Use a route graph for guidance, not hard-coded UI destinations. Activity model: ID, venue ID, type, status, capacity, participation mode, host, start/end, queue. Later server-authoritative tokens and notifications. Separate public profile from private account information. Never expose secrets in client code. Use explicit mock adapters rather than fake successful purchases or live connections.

### Prototype acceptance criteria
- App starts locally with documented commands; no paid credentials required for Phase A.
- Visitor can enter, move and navigate without falling through terrain or passing through major solid objects; camera remains usable.
- Tree and stage visible from square; stage sightline not blocked by tree. Main fire nearby; hidden spring accessible behind café. Main routes are continuous and flat gathering areas are usable.
- Golden dusk, light snowfall, warm timber/stone visual direction and mountains are recognisable; no generic flat exhibition hall.
- Location labels/map allow developer to verify each required location; reserved areas are clearly identified.
- Responsive desktop and basic touch input tested; measure frame rate/load time on actual target devices rather than claiming performance. Proposed target 30 FPS on representative lower-end devices, to validate.
- README, asset provenance, known limitations, test results and next steps included. Build/typecheck passes. Do not claim tests that were not run.

## 8. Testing Book — separate validation backlog
| ID | Test / concern |
|---|---|
| T01 | Audio bleed between stage, community hall, bonfires and quiet areas. |
| T02 | Music ducking and independent volume controls. |
| T03 | Voice latency, turn-taking and Antakshari. |
| T04 | Copyright, live covers, recordings and performance rights. |
| T05 | Artist fees, availability, willingness and technical setup. |
| T06 | Artist connectivity failure and authorised backup recording. |
| T07 | English context and international visitor inclusion. |
| T08 | Navigation, slopes, collision, route guidance and visibility. |
| T09 | Tokens, queue fairness, notifications, no-shows and host controls. |
| T10 | Independent activity discovery and willingness to participate. |
| T11 | Crowd distribution, empty areas, walking distances and social density. |
| T12 | Mobile/desktop performance, asset sizes, snow, lighting and slow internet. |
| T13 | Consent, moderation, abuse reports, blocking and privacy. |
| T14 | Domestic/international shipping, customs, food restrictions and delivery costs. |
| T15 | Product demand, artisan participation and fulfilment reliability. |
| T16 | Avatar quality, clothing fit, sitting and animation realism. |
| T17 | Multiplayer reconnect, room capacity and audio reliability. |
| T18 | Whether visitors feel belonging, return and invite friends; test against physical-event alternatives. |
| T19 | Accessibility: touch, keyboard, readable controls, reduced motion, audio alternatives. |
| T20 | Feasibility of December event; scope based on actual pilot readiness. |

All tests pending unless documented otherwise. T16–T20 are additional proposed engineering/experience tests. Do not treat this backlog as completed work.

## 9. Decision tracker and open business questions
Q1 audience, Q2 Indian identity, Q3 emotions/activities, Q4 architecture, Q5 environment, Q7 social mechanics, Q8 music and Q9 initial layout: settled initial direction. Q6 merchandise: pending validation. Q10 date/duration/time zones, Q11 marketing, Q12 revenue/pricing, Q13 success criteria: pending. Q14 technology: proposed stack ready for prototype. Tentative event 19–20 December 2026; earlier ideas include 8:30 pm IST for India/UK/Gulf, separate US session if needed, free entry, 90 minutes, 20-minute music set. These are not final commitments. Candidate success signals: people stay 30+ minutes, form groups, buy where supported, ask about next event. No final metrics or budget. Three weeks is an ambitious timeline for a public multiplayer event; do not promise it based on a single-player prototype.

## 10. Instructions to Claude / coding agent
Read this entire specification before writing code. Inspect the existing repository if one exists; do not overwrite working files without understanding them. Start with Phase A only. Preserve all later requirements in a backlog and location registry. Propose a concise implementation plan and then create the runnable project in small verifiable steps. Use reusable components, data-driven world configuration, legally usable assets and clearly identified placeholders. Do not replace the Himalayan architecture with a generic city, remove the Christmas tree, place the main bonfire in the square, merge professional and visitor stages, or move the hidden spring away from behind the café. Keep the social-first vision. Ask only for decisions that block implementation; otherwise state assumptions and proceed. Provide exact installation/run commands, files changed, tests actually executed, limitations and next milestone. Prioritise a working walkable world over speculative backend complexity. Do not attempt to implement the whole product in one response.
