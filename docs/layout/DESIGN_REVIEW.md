# Spatial design and visitor experience review

Date: 1 December 2026 • Status: **review complete.** You chose C as the direction and drew your own version of it. With the review's fixes applied, that became **C-final**, now the master layout in [MASTER_LAYOUT.md](MASTER_LAYOUT.md); see section 13. Nothing has been implemented.

- Plans and visitor maps: [`review/`](review/). Measurements: `python tools/layout/review.py`, which reproduces every number below.
- Layouts compared: the **current prototype** (as built), **A** (my 41-place plan with minimal improvements), **B** (compact mixed-use village) and **C** (unfolding mountain town).

## Summary

**I recommend C, the unfolding mountain town, with two lessons borrowed from B.** C is a single main street that climbs gently from the gate to a smaller square. Short side loops each return to the square, and the cafés are spread out to suit their surroundings. The quiet places sit progressively further from the music.

The measurements were more mixed than I expected, so here is what they actually say:

- **B is the best for meeting people.** It puts about 35–50% more visitors within 25 m of each other, and arrivals see the most people. But it has the most junctions (12), the weakest quiet places and the least sense of journey.
- **C is the easiest to understand.** It has a single main street, 7 junctions and no unintended dead ends. It also has the best progression from lively to intimate to quiet, the best views, and the easiest growth. On meeting people it is only about 10% better than A.
- **The square is the biggest problem in today's layout and in A.** At 804 m², it needs about 29 people to feel alive. In free time with 30 visitors, only 6–7 are there. **A smaller square (396 m²) with lively edges matters more than which layout we choose.**
- **Several assumptions should change** (see "Assumptions I challenge"): the 41-place count, the avatar walking speed, forced registration, and seconds-based distance targets.

## 1. What the research says

| Finding | Source | What it means for us |
|---|---|---|
| Squares begin to feel deserted above about 21 m across, or with more than about 28 m² per person; about 12 people can enliven a square 18 m across | Alexander, *A Pattern Language*, pattern 61 (summary: [patterns-dev](https://patterns-dev.github.io/patterns/clean2/apl61/apl61.htm)) | Size the square for the people we expect, not for a grand event |
| Faces become readable at about 25 m; conversation happens at about 7 m; what people *see* matters more than what they could walk to | Gehl's "social field of view", via [Happy Cities](https://happycities.com/blog/how-to-create-vibrant-streets-focus-on-what-people-can-see) and [Planetizen](https://www.planetizen.com/news/2023/09/125446-how-social-field-view-impacts-street-life) | Put activity pockets about 25–30 m apart along the main route, within sight of each other |
| People attract people; places with seating draw more visitors; a shared focus ("triangulation") starts conversations between strangers | Whyte, *The Social Life of Small Urban Spaces* (summaries: [The Marginalian](https://www.themarginalian.org/2013/08/22/the-social-life-of-small-urban-spaces-whyte/), [visitor studies](https://archive.informalscience.org/sites/default/files/VSA-a0a1v6-a_5730.pdf)) | Seats at the edges, chai stalls, demonstrations and performers as conversation starters |
| Christmas markets work as village-like hut layouts with small gathering pockets; the central tree serves as meeting point and landmark; lighting and atmosphere are what visitors value most | [Monocle market tips](https://monocle.com/business/christmas-market-business-tips/), [Polish fairs essay](https://architekturaibiznes.pl/en/christmas-fairs-a-possession-of-the-city,17941.html), [LGA market impacts](https://www.local.gov.uk/festive-cheer-local-impacts-christmas-markets) (practitioner sources, not research) | Tree as the beacon, standing-table pockets, warm string lights |
| Dilli Haat: about 6 acres, about 60 craft stalls, a food court, an open-air theatre and a children's area, with a traditional brick look | [Wikipedia](https://en.wikipedia.org/wiki/Dilli_Haat) and student case studies (approximate) | Food and performance anchor a craft bazaar; stalls alone don't hold people |
| Surajkund: 43.5 acres, about 1,183 huts, two open-air stages (chaupals) spread among the stalls | [Haryana Tourism](https://haryanatourism.gov.in/fair-and-festivals/surajkund-international-craft-mela/) | Performance stages placed among stalls spread people around and create stopping points. Our town is far smaller, so it should copy the principle, not the size |
| Landour: a 3 km walking loop with a café cluster (Char Dukan) at a junction, and Lal Tibba cafés with view decks | [Mussoorie Handbook](https://mussooriehandbook.com/markets/landour-chaar-dukan-sisters-bazaar/), [Adani One](https://adanione.com/blog/exploring-the-loop-trail-from-mussoorie-to-landour) | Cafés belong at junctions and viewpoints, and a loop never makes you retrace your steps |
| Himalayan settlements follow the contours, around a focal point such as a temple; houses gather around shared courtyards | [Kath-kuni (Wikipedia)](https://en.wikipedia.org/wiki/Kath_kuni_architecture), [Himal Mag](https://www.himalmag.com/the-story-of-kath-kuni-preserving-vernacular-architecture-himalaya-2021), [Naggar](https://livehistoryindia.com/story/places/the-many-charms-of-naggar) | A main street that follows the slope and climbs to a focal point; courtyards as pockets |
| Naulas (stone water spouts) are traditional village meeting places | [Naulas (Wikipedia)](https://en.wikipedia.org/wiki/Naulas), [IDR](https://idronline.org/ground-up-stories/the-ancient-water-harvesting-system-of-kumaon/) | An authentic, non-commercial pocket on the main street |
| Jibhi and Shoja: wooden guesthouses along a river, with deodar trails leading out of the village | [Lonely Planet / Holidify](https://www.holidify.com/places/jibhi) | The forest trail as an optional ring around a lived-in core |
| People walk at about 1.0–1.1 m/s in cities and about 0.5 m/s while browsing | [Napier University](https://napier-repository.worktribe.com/OutputFile/260249) | Our 4.5 m/s avatar is a jog. Distances feel short and game-like |

**Limits of this research.** These come from written sources and summaries; for Gehl and Alexander I used secondary summaries, not the books. I didn't watch walking videos or download new photographs for this review; the Kath-Kuni photos you approved earlier remain the architectural reference. No Pinterest material was used. Every number from the research is a starting point to test in a walkthrough, not a rule.

## 2. Design rules derived from the research and measurements

| Rule | Value | Why |
|---|---|---|
| Square, short side | **about 18 m (no more than 21 m)**; about 400 m² including tree and stage | Alexander's limit. 50 people still fit for the closing ritual |
| Lively edges on the square | café terraces, seats, the stage apron | Whyte: in free time, people sitting at the edges keep the square alive |
| Activity pocket spacing on the main route | **about 20–30 m**, always within sight | Gehl's 25 m |
| Main street width between building fronts | **about 7–8 m** (today's artisan lane is about 13 m) | Visitors can see across the street and still pass in groups |
| Always-open places within walking distance of the square | **about 30–60 m** (about 15–30 s at a 2.2 m/s walk) | Short enough that someone who comes alone can wander between places |
| Visitor-facing destinations | **6–7** | People without gaming experience can hold that many in mind |
| Avatar walking speed | **about 2.2 m/s, with a 4.5 m/s run** (to test) | Feels like a brisk walk, so the town feels bigger and calmer |

## 3. The two existing layouts

| Measure | Current prototype | A: 41-place plan | B | C |
|---|---|---|---|---|
| Named places | 17 | 24 map spots (41 features) | 20 | 22 |
| Core size (m) | 62 × 103 | 57 × 95 | 69 × 72 | 52 × 94 |
| Paved paths (m) | 264, plus 128 m of unpaved gaps | 539 | 465 | 383 |
| Optional forest trail (m) | 50 | 100 | 100 | 90 |
| Junctions | 2 | 10 | 12 | 7 |
| Unintended dead ends | **9** | 0 | 2 | 0 |
| Square area | **804 m²** (needs about 29 people) | **804 m²** | 396 m² (about 14) | 396 m² (about 14) |
| Gate → square centre | 50 m | 50 m | 44 m | 52 m |
| Square → bonfire | 80 m | 78 m | 39 m | 55 m |
| Square → main café | 44 m | 41 m | 36 m | 31 m |
| Square → community hall | 63 m | 63 m | 61 m | 51 m |

At a 2.2 m/s walk, divide distances by 2.2. For example, C's square to bonfire is 25 s; the current 4.5 m/s takes 12 s and a real stroll takes 55 s.

**Simulated attendance** (average; walls not modelled):

| Visitors | When | Current | A | B | C |
|---|---|---|---|---|---|
| 15 | free time | 3.3 near · 3.5 in square · 7.5 seen on arrival | 3.3 · 3.1 · 7.2 | **5.0 · 2.8 · 9.8** | 3.7 · 2.6 · 7.0 |
| 15 | stage event | 8.7 · 11.0 · 12.4 | 8.7 · 10.9 · 12.3 | **10.1 · 10.4 · 13.2** | 8.9 · 10.3 · 11.7 |
| 30 | free time | 6.8 · 7.0 · 15.1 | 6.9 · 6.2 · 14.4 | **10.4 · 5.7 · 19.6** | 7.7 · 5.1 · 13.9 |
| 30 | stage event | 17.9 · 22.0 · 24.8 | 18.0 · 21.7 · 24.6 | **20.9 · 20.8 · 26.3** | 18.3 · 20.6 · 23.3 |
| 50 | free time | 11.4 · 11.7 · 25.2 | 11.6 · 10.4 · 24.0 | **17.6 · 9.6 · 32.6** | 12.9 · 8.4 · 23.1 |

- **How the simulation works:** each visitor spends time at places weighted by the same interest values in every layout, or walks the paths.
- **What the columns mean:**
  - "Near" counts other visitors within 25 m.
  - "In square" counts people inside the square.
  - "Seen on arrival" counts people within 60 m in front of the gate.
- **Caveat:** walls aren't modelled, so lane layouts with many buildings (B) look better here than they would in the town.

**Current prototype.** It's compact, and the tree is easy to find, but:
- **Dead ends:** 9 of them, and 128 m of the intended routes have no path at all. The back lanes connect to nothing, and nothing joins the community area to the bonfire.
- **Square:** far too big for normal attendance.
- **Cafés:** grouped in one lane, with the bookshop 20 m behind the stage.
- **Street:** the artisan lane is about 13 m between shop fronts, which is wide enough to feel like a road.

**A (41 places).** It fixes the dead ends and adds loops, but:
- **Spread:** it doubles the path length (539 m) and spreads the same visitors over more places. Meeting people barely improves on today.
- **Square:** still 804 m².
- **Junctions:** 10, so a newcomer needs the map.
- **Bonfire:** 78 m away, behind the hall, so it can't be seen from the square.

## 4. The three alternatives

### A. The 41-place plan, minimal improvements

Plan: [A-plan.png](review/A-plan.png) · Visitor map: [A-visitor-map.png](review/A-visitor-map.png)

- **Changes:** the bookshop's quiet reading moves to the hidden nook, plus a literary café; places are marked "always open" or "event only"; standing-table pockets along the lane; walking speed 2.2 m/s.
- **Dimensions:** as in the table above. The square is 32 m across.
- **Elevations:** square 0; café +0.5; hall +2; bonfire +3; stars +6; spring −0.5.
- **Sightlines:**
  - **Strong:** gate → tree, straight up the artisan lane.
  - **Weak:** square → bonfire, blocked by the hall and trees.
- **Gathering places:** the square, the bonfire and the café lane.
- **Bottlenecks:** none physical. The risk is emptiness, not crowding.
- **Sound:** active in the square and market; intimate in the café lane; quiet at the spring, stars and nook. The bookshop sits close to the stage.
- **First visit:** the visitor sees the tree straight ahead and walks 50 m to the square, which feels sparse. They then choose between four lanes, with no visible pull towards the bonfire.
- **15 visitors:** the square has about 3 people, so the town feels half asleep outside events. **30 visitors:** still a thin square in free time.
- **For:** almost all of it is designed already; implementation is low effort. **Against:** sparse, map-dependent, and the cafés are still grouped.

### B. Compact mixed-use village

Plan: [B-plan.png](review/B-plan.png) · Visitor map: [B-visitor-map.png](review/B-visitor-map.png)

- **Layout:** an 18 × 22 m square ringed by four mixed blocks (shops, cafés and a garden in each), joined by a ring lane with radial lanes. The hall, the craft workshops, the bonfire knoll, the spring and the stargazing terrace sit just outside the ring, and a perimeter forest trail circles it all.
- **Dimensions:** everything is within about 40 m of the square. The core is 69 × 72 m; the bonfire is 39 m away and the café 36 m.
- **Elevations:** square 0; bonfire knoll +4; stars +5; spring −1 below the café terrace.
- **Sightlines:** the knoll looks over the square. Inside the ring lanes, views stop at the next building.
- **Gathering places:** the square, the knoll and every block's café.
- **Bottlenecks:** none. The risk is disorientation, not crowding.
- **Sound:** lively almost everywhere. **Quiet places are compromised:** the spring is 34 m from the square and below a café.
- **First visit:** the visitor enters through a short lane, sees the tree at once and reaches the square in 20 s. They then face 5 exits, and the ring lanes look alike.
- **15 visitors:** the busiest of the four: arrivals see about 10 people. **30 visitors:** lively, but quiet seekers have nowhere to go.
- **For:** the most social; short distances. **Against:**
  - 12 junctions, and the lanes look alike, so it's easy to get lost.
  - Weak views and little feeling of a journey.
  - Every building is in view at once: no mystery, and more to draw on screen.
  - Hard to expand.
  - High effort: almost every building moves.

### C. Unfolding mountain town (recommended)

Plan: [C-plan.png](review/C-plan.png) · Visitor map: [C-visitor-map.png](review/C-visitor-map.png)

- **Main street (the bazaar):** gate → arrival chowk (Welcome house and **Chai & cards café**: people seated with chai are the first thing you see) → the street climbs gently with craft shops on both sides → the **naula pocket** (stone water spout, seats, craft demonstrations) → the **town square** (tree, stage, and the **chess & carrom café** terrace on its corner).
- **Side loops,** each returning to the square:
  - **Artisans' courtyard:** working studios, joined from the naula pocket to the square's south-west corner.
  - **Poets' lane:** art studio → **literary café & bookshop** → Kashmiri community hall → bonfire, then down the upper lane past the **Harsingar garden** (with the hidden nook) back to the square.
  - **Café path:** from the square past the chess café to the **International café** and its scenic terrace. Behind it lie the hidden spring and the small fire. A step-free trail runs on to the stargazing terrace and the bonfire.
  - **Optional forest trail:** five discoveries between the bonfire and the stars.
- **Dimensions:**
  - **Square and street:** square 18 × 22 m; street about 7 m between fronts; pockets at the chowk, the naula and the square, 20–24 m apart.
  - **Distances from the square:** gate 52 m · bonfire 55 m · café 31 m · hall 51 m.
  - **Size:** core 52 × 94 m; 383 m of paved paths.
- **Elevations** (relative to the gate): chowk +0.3; street rising about 1:20 to the square at +1.8; café +2.5; spring +1.5, in a hollow behind the café; hall +4; bonfire +5; stars +8; trail up to +9.
- **Sightlines:**
  1. The tree's star shows above the roofs from arrival onwards, and the street frames it.
  2. The bonfire's glow and smoke rise beyond the square, and from the bonfire you look down over the roofs to the tree and the valley.
  3. The International café terrace looks out over the valley; the spring stays hidden behind it.
  4. At night the stargazing terrace overlooks the whole town.
- **Gathering places:** the arrival chowk, the naula pocket, the square with the chess café terrace, the bonfire ring, the literary café, the International café terrace and the artisans' courtyard.
- **Bottlenecks:**
  - **Closing ritual:** everyone moves up the bazaar at once. This is fine if avatars pass through each other, which is assumed and needs confirming in multiplayer.
  - **Arrival:** portal arrivals need several spawn points across the chowk, not one spot.
- **Sound:** gets quieter step by step away from the main street.

| Zone | Sound |
|---|---|
| Lively | square and stage music; bazaar chatter and artisans; arrival café cups and voices; bonfire singing |
| Intimate | literary café, artisans' courtyard, International café (chai, kettle, ginger crushing) |
| Quiet | Harsingar garden and nook, spring, stars, trail (water, wind, fireflies) |

- **15 visitors:** about as social as A today. The difference is that the people are on the route you're already walking, and the chowk café and naula pocket give arrivals someone to see. **30 visitors:** a lively street and square in free time, with quiet places that really are quiet.
- **For:** easy to understand; a real journey; distributed cafés with a sense of place; strong views; authentic hill-town form; easy growth (new streets can branch from the square or the bazaar). **Against:**
  - Fewer chance meetings than B, unless the edges are kept lively.
  - Elevation work is needed (the street slope, the raised bonfire).
- **Effort: medium.** It keeps the tree, stage, café, spring, small fire, stars and bonfire close to where they are now. The craft shops move about 1.5 m closer together across the street, and the art studio, literary café and hall move a few metres.

## 5. First-time arrival (designed for C)

Website invitation → **guest entry** (no forced registration; optional sign-in later to keep your avatar and friends) → choose one of about 6 ready-made avatars (customise later) → **portal, 5–8 s and skippable** (snow drifting through deodars, a short flute phrase, the gate opening; it also hides the loading) → arrival at the chowk.

| Moment | What the visitor experiences |
|---|---|
| **First 10 s** | They stand in a small lantern-lit chowk, facing **up the bazaar to the glowing tree**. Distant music and chatter. People at chai & cards café tables to the right. The welcome host says one sentence ("Welcome! The square is just up the street; music starts at 8:30") and shows one hint (how to walk). |
| **30 s** | They've walked up the bazaar past warm shop windows. The naula pocket has someone at a demonstration and someone sitting by the water spout. The ginger crushing and kettle sounds come from the cafés. |
| **2 min** | They're in the square: the tree, the stage, the chess café terrace. The activity board shows what's on now ("Watch / Take me there / Join"). They notice the bonfire glow up the hill and a quieter lane to the west. |
| **5 min** | They've found a seat, a chai or a conversation, or followed the glow to the bonfire or the poets' lane. The spring, stars and trail are still undiscovered: things to come back for. |

## 6. People and behaviour

- **Seating for every group size:** single stools at café windows, pair benches in pockets, the bonfire ring (an incomplete circle so newcomers can join), group tables at the cafés, and steps on the square for watching.
- **Visitors who come alone:** the chai counters, the naula demonstrations, conversation cards at the chai table and the open-chair indicator all give them a natural reason to stay.
- **Observers:** edge seats overlooking the square and street, and the bonfire with a view: you can watch without taking part.
- **Low attendance:** keep only about **9 places "always open"** (chowk café, bazaar, naula, square, chess café, bonfire, literary café, International café, artisans' courtyard). The hall, the stars and the trail **open for scheduled moments**, which the host announces and the clock-tower chime marks. That gathers people instead of spreading them.
- **During events:** the square holds 50 at the closing ritual. Two stages shouldn't run at the same time while attendance is under about 50, or the audience splits.

## 7. Emotional and sensory journey (C)

| Feeling | Where it comes from |
|---|---|
| **Wonder** | the portal, then the tree glowing at the top of a lantern-lit street; snow; distant music |
| **Curiosity** | half-hidden lanes, smoke rising from the bonfire, a flute from the poets' lane, the sound of flowing water somewhere |
| **Comfort** | warm windows, chai and the ginger-crushing rhythm, a seat at an edge, a host who greets you |
| **Belonging** | the bonfire ring with a gap for you, shared songs, the closing ritual at the tree |
| **Discovery** | the spring behind the café, fireflies, poetry stones, the mystery door, the stargazing terrace |

The architecture stays Kath-Kuni throughout, with Kashmiri carved woodwork on the café, the hall and the literary café, and Indian crafts in the bazaar and courtyard. Lighting does the wayfinding: the brightest lanterns line the main street, the side lanes are softer, and the trail is lit only by firefly light and moonlight.

## 8. Navigation

- **Visitor map:** 7 named places (Entrance, Bazaar, Town square, Poets' lane, Community hall, Bonfire, International café). Hidden places appear on the map only once discovered.
- **Teleporting:** optional, to 3 gathering places (square, bonfire, community hall when it's in use), arriving at the edge of the space. A **"Return to the square"** button is always one tap away.
- **Information at each place:** a small card at each venue showing what's happening there and how to join.
- **Natural wayfinding:** the tree (visible from everywhere in the core), the bonfire glow, music, the brightness of the lanterns, and the main street always leading back.

## 9. Comparison

Scores are 1–5, from measurements where possible and otherwise from design judgement.

| Criterion | A | B | C | Basis |
|---|---|---|---|---|
| Simple for visitors | 2 | 2 | **5** | junctions 10 / 12 / 7; a single main street in C |
| Social encounters | 3 | **5** | 4 | simulated "near" counts; C relies on its lively pockets |
| Visual beauty and views | 3 | 2 | **5** | sightlines, slope, unfolding views |
| Authenticity (hill-town form) | 3 | 3 | **5** | contour street to a focal point; naula; courtyards |
| Craft discovery (without a mall feel) | 3 | 4 | **4** | B's shops are in every block; C's street mixes shops with seats and water |
| Accessibility | 4 | 4 | 4 | step-free main routes in all three; C needs gradient care |
| Performance | 3 | 3 | **4** | B shows every building at once; A has the most paths; C's bends limit what's in view |
| Future growth | 3 | 2 | **5** | C branches new streets; B's ring is closed |
| Implementation effort | **5** (low) | 1 (high) | 3 (medium) | building moves required |

## 10. Recommendation

**C, with two lessons from B:** keep the square at 18 m and give it busy edges, and put a café at the arrival chowk so newcomers see people at once.

The decisive argument isn't the simulated density, where C is only about 10% better than today. It's that **C makes the same number of visitors feel like more**:
- Activity sits along the one route everyone walks.
- The square is small enough to fill.
- Every pocket can be seen from the previous one.

C also has the only design where quiet places are truly quiet without being far away. B would win if attendance were expected to stay at about 15 for a long time and simplicity mattered less than density.

## 11. Assumptions I challenge

1. **41 places.** That's too many for 15–30 visitors to be open at once. Keep about 9 always open, with the rest scheduled or hidden.
2. **Avatar speed 4.5 m/s** is a jog. It makes the town feel small and game-like. Try a 2.2 m/s walk with a 4.5 m/s run, in a short walkthrough.
3. **"Bonfire within 10–15 seconds"** was calculated at 4.5 m/s. Express it as a distance instead: about 40–60 m and visible from the square.
4. **"Simple registration" before entry** conflicts with the spec ("never force registration"). Let people in as guests from the invitation; sign-in should stay optional.
5. **One big ceremonial square** feels empty at our attendance. A smaller square with lively edges feels fuller; the closing ritual still fits.
6. **Cafés grouped in a "café lane"** weakens them all. Give each café its own setting (you suggested this, and the data supports it).
7. **Two stages at once** splits a small audience. Schedule them one after the other until attendance grows.
8. **Teleporting as the main way to move** would hide distance problems. Use it only to reach gathering places, never to fix the layout.

## 12. Uncertainties and how to resolve them

- **The simulation ignores walls and camera view.** Resolve it with a **greybox walkthrough**: plain blocks with no detail, so the layout can be judged quickly. Build C's blocks in the app, then walk it with 3–4 friends, timing routes and noting where people stop and get lost.
- **The thresholds from Alexander and Gehl are for real people,** not avatars on a screen. Check them in the same walkthrough, on the Dell and on a phone.
- **Walking speed:** compare 2.2 and 4.5 m/s by playtest.
- **Avatars passing through each other** is assumed for crowding. Confirm it in the multiplayer proof of concept (S01).
- **Building footprints are placeholders,** and the slopes need the terrain milestone (W01).

## If C is approved

1. Write the approved layout into `src/world/config/` as data. Keep the current town available behind a switch until C has been walked and approved, which keeps the change reversible.
2. Do a quick greybox walkthrough and review.
3. Then follow the Layer 3 milestones (W01–W12) in order. No existing assets or code are removed before that review.

## 13. Outcome: C-final

You sent a concept drawing based on C: an arrival portal and welcome garden, a winding artisan street with a side lane and a scenic lane, a round Christmas square, cafés spread out to suit their surroundings, and a quiet north-east cluster. I measured it against this review and found four weaknesses:
1. The square was too big and round.
2. The arrival was empty.
3. Parallel lanes split the traffic.
4. The buildings stood apart along the street.

**C-final** is that drawing with the four fixes, plus the place names from your place plan. It passes every rule check and beats C on every social measure, with 12–14% more neighbours within 25 m and about 25% more people seen on arrival. Plan, measurements and the decisions to confirm: [MASTER_LAYOUT.md](MASTER_LAYOUT.md). Drawings: [C-final-plan.png](review/C-final-plan.png) and [C-final-visitor-map.png](review/C-final-visitor-map.png).

