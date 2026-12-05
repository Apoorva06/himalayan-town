# Testing Book — Himalayan Virtual Town

Version 0.1 • 30 November 2026 • **No tests in this book have been executed yet**, unless the Results Log (§13) says otherwise.

This book covers every testing requirement. It keeps the product spec's backlog IDs **T01–T20** unchanged and adds detailed, executable checks under area prefixes. Technical references point to `docs/TECHNICAL_SPEC.md`.

## 1. How to use this book

**Status values:**
- `Pending`: not run.
- `Pass` / `Fail`: has dated evidence.
- `Blocked`: needs something not available yet.
- `N/A-phase`: not needed until a later phase.

**Methods:**

| Code | Method | Tooling |
|---|---|---|
| U | Unit test (automated, Node) | Vitest |
| E | Browser test (automated) | Playwright (Chromium, Firefox, WebKit) |
| A | Offline audit script | Python (`tools/audit`, `tools/audio`) |
| M | Manual developer check with a checklist | the app in dev or preview mode |
| D | Real-device measurement | target devices (§2) |
| L | Listening test with people | §7 protocol |
| R | User research / pilot observation | Phase B–C sessions |
| B | Business / legal validation | desk research, contracts |

**Evidence rule:** a test counts as Pass only with a dated entry in §13 giving the command or device, the result, and a link to any artefact (log, screenshot, CSV, spectrogram). "Should work" is not evidence.

**Automated test commands** (planned, not yet set up):
```bash
npm test                 # Vitest unit tests
npm run test:e2e         # Playwright
python tools/audit/check_assets.py
python tools/audio/analyse.py public/assets/audio/cafe/adrak/
```

## 2. Test environments and devices

| ID | Device / browser | Role | Status |
|---|---|---|---|
| DEV-1 | Same Dell laptop as DEV-2 (development use) | Primary dev | Available |
| DEV-2 | **Dell Inspiron 15 3511** (i5-1135G7, Intel Iris Xe integrated GPU, 16 GB RAM, Windows 11), Chrome + Edge | Initial performance device; 30 FPS target | Available |
| DEV-3 | Mid-range phone (Android Chrome) | Touch input, mobile performance | To be named |
| DEV-4 | iPhone / iPad Safari, or Playwright WebKit as a partial stand-in | Safari audio and WebGL quirks | To be named |
| NET-1 | Chrome DevTools throttling: "Fast 4G" and 10 Mbps custom | Load-time tests | Available |

---

## 3. Phase A acceptance checklist (spec §7)

| # | Criterion | Tests | Status |
|---|---|---|---|
| ACC-A1 | App starts locally with documented commands; no paid credentials | REG-03, M | Pending |
| ACC-A2 | Move and navigate without falling through terrain or passing through solid objects; camera usable | NAV-*, COL-*, CAM-* | Pending |
| ACC-A3 | Tree and stage visible from the square; tree does not block the stage sightline | VIS-02, VIS-03 | Pending |
| ACC-A4 | Main fire nearby; hidden spring reachable behind the café | NAV-05, NAV-06 | Pending |
| ACC-A5 | Main routes continuous; flat gathering areas usable | NAV-02, NAV-03, NAV-04 | Pending |
| ACC-A6 | Golden dusk, light snowfall, warm timber/stone, mountains recognisable; no flat exhibition hall look | VIS-01, VIS-04, VIS-05 | Pending |
| ACC-A7 | Labels/map let a developer verify each required location; reserved areas identified | LOC-01, LOC-02 | Pending |
| ACC-A8 | Desktop and basic touch input tested; FPS/load measured on real devices | INP-*, PERF-* | Pending |
| ACC-A9 | README, asset provenance, known limitations, test results, next steps exist; build/typecheck passes | REG-03, ASSET-01, DOC-01 | Pending |

---

## 4. Regression: preserving the working prototype

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| REG-01 | Baseline capture of the current prototype before any code change: screenshots from fixed camera poses (tour view, entrance, square facing the tree, square facing the stage, artisan lane, café, spring, main bonfire); record build output and bundle size | E + M | Images and log saved under `tests/baseline/` and committed |
| REG-02 | After the behaviour-preserving refactor (step A1), the same poses render the same | E | Pixel diff ≤ 1% per image (snow particles disabled through a test flag); differences reviewed by eye |
| REG-03 | `npm install && npm run build && npm run lint` succeed from a clean clone | M/E | Exit code 0 |
| REG-04 | Tour mode: drag rotates, scroll zooms, auto-rotate works; "Enter the town" switches to walk mode at the entrance facing the town | E + M | All behave as before |
| REG-05 | Walk mode: W/S/A/D, arrows, Shift to run; joystick moves; "You are at" readout updates | E + M | As before |
| REG-06 | Run REG-02 to REG-05 again after every step that touches rendering code | — | — |

## 5. World: locations, navigation, terrain, collision, camera (T08, T11)

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| LOC-01 | Every spec §3 location ID exists in `locations.ts` with a name, position, bounds, sound zone, phase and status | U | All 17 IDs present; no duplicates |
| LOC-02 | Reserved locations show a "(coming)" label and appear in the dev map | M | Visually confirmed |
| LOC-03 | Layout rules: the tree is inside the square; **no bonfire inside the square**; the stage is beside the tree; the community hall ≠ the stage location and ≥ 30 m away; **the spring lies behind the café** (on the opposite side of the café's front facing direction, within 25 m) | U | All assertions pass |
| NAV-01 | Route graph is valid: edges reference existing nodes; no isolated nodes | U | Pass |
| NAV-02 | Every non-reserved location is reachable from `entrance` by `main` + `secondary` edges | U | Pass |
| NAV-03 | Gradient on every `main` edge ≤ 8.3% (1:12), sampled every 0.5 m along `heightAt` | U | Max gradient reported; ≤ 8.3% |
| NAV-04 | Gathering plateaus (square, café terrace, bonfire clearing, community hall) have slope ≤ 2% within their radius | U | Pass |
| NAV-05 | Square edge → main bonfire route length gives a 10–15 s walk at 4.5 m/s (45–68 m) | U + M | Computed length in range; manual stopwatch walk agrees within ±2 s |
| NAV-06 | The spring is reachable via the rear café path; no route reaches it through the main square directly | U | Pass |
| NAV-07 | A* returns the shortest path; the guidance overlay follows it and updates as the player deviates | U + M | Pass |
| NAV-08 | Scripted walk e2e: the bot walks entrance → square → café → spring → back → bonfire and never gets stuck (position changes ≥ 0.5 m every 2 s) | E | Completes in < 3 min with no stalls |
| NAV-09 | Player Y follows the terrain within ±5 cm everywhere on routes; never below terrain | U | Pass over 10,000 random route samples |
| NAV-10 | Visibility: from the square, the café sign, the stage and the lane entrances are visible; the tree is visible from every lane mouth (landmark) | M | Screenshot checklist |
| COL-01 | Oriented-box collision correct at 0°, 30°, 45°, 90° | U | Pass |
| COL-02 | Wall sliding: moving diagonally into a wall slides along it rather than sticking | U | Pass |
| COL-03 | No tunnelling at run speed and 50 ms frames (dt clamp) through 0.3 m thin walls (shop sides) | U | Pass |
| COL-04 | Player cannot leave the world boundary or enter the bonfires/spring pool | U | Pass |
| COL-05 | Spatial hash returns the same result as a brute-force check for 10,000 random queries | U | 100% match |
| CAM-01 | The camera never renders from inside a building (pulls in on collision) | E + M | Scripted walk alongside walls: no frames with the camera inside a collider |
| CAM-02 | The camera stays above the terrain on slopes | U/E | Pass |
| INP-01 | Keyboard controls; focus loss (alt-tab) clears held keys | E | Pass |
| INP-02 | Touch joystick on a phone: multi-touch safe; the page does not scroll or zoom while steering | D (DEV-3) | Pass |
| INP-03 | UI buttons usable at 360 × 640 viewport | E | No overlap; buttons ≥ 44 px |
| T11 | Crowd distribution, empty areas, walking distances and social density | R (Phase C) plus heatmap of pilot positions | N/A-phase |

## 6. Visual direction (T12 visual part)

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| VIS-01 | Golden dusk at arrival, blue twilight in the middle, starry night at the end (time-of-day slider at 0%, 50%, 100%) | E screenshots + M review | All three moods clearly distinct; paths and merchandise readable in all |
| VIS-02 | Stage sightline: from 5 audience points in front of the stage, a ray to stage centre does not hit the tree collider | U + screenshot | Pass |
| VIS-03 | Tree visible from the square's edges and from the entrance approach | M | Pass |
| VIS-04 | Snowfall gentle: particles do not obscure shop fronts at 10 m | M | Reviewer agrees |
| VIS-05 | Architecture review against the Kath-Kuni checklist (TECHNICAL_SPEC §7.2): alternating courses, corner timbers, slate roofs, galleries, selected Kashmiri carving; nothing generic-Western or booth-like | M (ideally someone familiar with Himachal) | Checklist complete |
| VIS-06 | Window glow, lanterns and fires read as warm at night without blowing out (High tier bloom) | M | Pass |
| VIS-07 | Reduced-effects and Low tier still look coherent | M | Pass |
| VEG-01 | Instanced vegetation looks identical to the original: same views with old and new versions, pixel difference | A (screenshots in real Chrome) + e2e baselines | ≤ 0.01% of pixels visibly changed; baselines pass without updating |
| VIS-08 | Compression or adaptive resolution: side-by-side screenshots (same view, uncompressed vs compressed, full vs adaptive resolution), enlarged details and a pixel-difference measure | A + M | No difference the user notices; user approves before adoption |
| LOD-01 | Automatic level choice matches `THREE.LOD` and does not flicker near a switching distance (hysteresis) | U | Pass |
| LOD-02 | Visible change at each switch: share of pixels that change between neighbouring levels at the switching distance | A (screenshots) + M | ≤ 5% and no obvious pop to the user |
| FX-01 | Fireflies: none at golden dusk; gradual fade-in through twilight; full at night; only around the hidden spring and forest trail; off under reduced effects | E (time-of-day slider screenshots) + M | All conditions met; ≤ 0.5 ms per frame on the Dell |
| RLD-01 | Reload: "Continue where you left off" and "start at entrance" both work; a blocked or invalid saved spot falls back to the entrance | U + E | Pass |
| RLD-02 | Reload in multiplayer: rejoins the group if the room exists, clear message if not; microphone stays off | E + M | Pass |
| RLD-03 | Cart survives reload; changed price, stock or eligibility is shown before payment | E | Pass |
| RLD-04 | Pay, then close or reload before returning: the order exists on the server, and the buyer can find it with their order link or receipt (test mode) | E + M | 0 lost orders |
| RLD-05 | Reload, back button, double click and repeated payment confirmations create exactly one order and one charge (test mode) | U + E | Pass |
| HALL-01 | Community hall acoustics: reverb sounds warm and natural; speech and singing stay clear; outside the doors it is muffled; no main-stage bleed inside (≤ −24 dB) | L (3 listeners) + U (mixer) | Listeners rate "natural" ≥ 4/5; limits met |
| DED-01 | Dedication catalogue: every song has a rights record; all 6 categories present; no song without clearance can be selected | U + B | 100% of songs cleared |
| DED-02 | Dedicate flow: category → song → optional message works by keyboard and touch | E | Pass |
| DED-03 | Dedication messages: length limit, filter and host approval; script/HTML injection escaped | U + E | No unsafe message displayed |

## 7. Audio (T01, T02, café soundscape and adrak kutna)

### 7.1 General audio

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| AUD-01 / **T01** | Audio bleed: the pure mixer gives stage music gain at listener positions: square 1.0× (reference), main bonfire ≤ −18 dB, community hall ≤ −24 dB, café ≤ −14 dB, **spring/reading/stars ≤ −60 dB (inaudible)** | U | All positions within limits |
| AUD-02 / **T01** | The community stage source does not reach the main stage audience above −24 dB, and the reverse also holds | U | Pass |
| AUD-03 / **T02** | Music, Ambient (and later Voice) sliders are independent; Mute all silences everything; settings persist after reload | E + M | Pass |
| AUD-04 / **T02** | Ducking (Phase C): music and ambient dip ~6 dB within 150 ms of voice activity and recover within 1 s after | U (envelope logic) + R | N/A-phase until voice |
| AUD-05 | Autoplay: no sound before the user gesture; sound starts on "Enter the town" or "Sound on"; no console errors | E (Chromium + WebKit) | Pass |
| AUD-06 | Zone crossfade: walking café → lane → square has no clicks, gaps or level jumps > 3 dB within 1 s | M + recorded meter | Pass |
| AUD-07 | Loops are seamless: no click at the loop point for each bed | A (sample-continuity check at the boundary) + M | Pass |
| AUD-08 | Format support: Opus/webm plays in Chrome, Edge, Firefox; Safari plays (Opus or MP3 fallback) | E (WebKit) + D (DEV-4) | Pass |
| AUD-09 | Audio CPU: ≤ 32 concurrent voices; audio adds ≤ 2 ms per frame on DEV-2 | D | Measured and recorded |
| AUD-10 | Sound captions toggle shows text for notable sounds | E | Pass |

### 7.2 Adrak kutne ki awaaz: naturalness, frequency, volume

**Scope:** the ginger-crushing (mortar and pestle) layer at the café chai counter (TECHNICAL_SPEC §6.2). "Frequency" is tested in **both** senses: **occurrence** (how often it happens) and **spectral** (which pitch ranges it contains).

**Starting parameters** (tune them, then record the final values in §13): gap mean 150 s, clamped 60–300 s; 6–14 strikes per bout; 0.45–0.75 s between strikes ±40 ms; pool of ≥ 8 strikes + 3 scrapes; gain ±2 dB; rate ±4%; peak 4–8 dB above the café bed at 2 m.

#### A. Naturalness

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| ADK-N1 | Scheduler variation: the same sample never plays twice in a row; across 200 simulated bouts no two bouts have an identical sample/timing sequence; gain/rate/timing jitter stay within configured ranges | U (seeded) | Pass |
| ADK-N2 | Bout shape: interval shortens slightly mid-bout; the final strike is quieter than the bout median; the scrape tail appears in 35–65% of 1,000 bouts | U | Pass |
| ADK-N3 | **Blind listening test.** Three 2-minute café clips in random order: (a) naive loop of one crushing recording, (b) our scheduler, (c) an uncut real recording of someone making adrak chai. ≥ 6 listeners, ≥ 3 of whom grew up hearing this in Indian kitchens. Each rates realism 1–5 and answers "Did anything sound repeated or mechanical?" | L | Mean realism of (b) ≥ 3.5 **and** within 0.7 of (c); ≤ 1 in 6 report repetition for (b); (b) beats (a) |
| ADK-N4 | **Unprompted recognition:** play clip (b) and ask "What sounds do you hear?" (no hint) | L | ≥ 60% of the Indian listeners mention ginger / spice crushing / mortar / chai preparation |
| ADK-N5 | **10-minute soak:** a tester sits in the café for 10 minutes in-world and notes any audible pattern, clipping or fatigue | M | No mechanical pattern noticed; no fatigue |
| ADK-N6 | Context: crushing is followed by kettle/boil/pour within 10–30 s in ≥ 95% of cycles | U | Pass |

#### B. Frequency of occurrence

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| ADK-F1 | 8-hour seeded simulation: mean gap between bouts 120–180 s; min ≥ 60 s; max ≤ 300 s; strikes per bout always 6–14 | U | Pass; histogram saved |
| ADK-F2 | Duty cycle: crushing audible ≤ 10% of café time | U | Pass |
| ADK-F3 | Two café sources (if a second counter is added) never crush at the same time | U | Pass |
| ADK-F4 | **Perceived frequency questionnaire** after a 10-minute café stay: "Too rare / About right / Too often", plus annoyance on a 1–5 scale | L (same panel as N3) | ≥ 70% "About right"; mean annoyance ≤ 2; nobody rates 5 |
| ADK-F5 | Pause behaviour: when the tab is hidden, scheduling pauses; on return, no burst of queued strikes | E | Pass |

#### C. Spectral frequency content

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| ADK-S1 | Rumble: energy below 70 Hz ≥ 30 dB under the sample's peak band | A (`tools/audio/analyse.py`, FFT per file) | Every file passes |
| ADK-S2 | Character bands present: "thud" ≈150–400 Hz and "crunch/click" ≈2–6 kHz each within 12 dB of the strongest 1/3-octave band | A | Every strike file passes |
| ADK-S3 | Small-speaker audibility: ≥ 40% of the strike's energy is above 300 Hz | A | Pass |
| ADK-S4 | Harshness: no 1/3-octave band in 2.5–4.5 kHz exceeds its neighbours by > 8 dB | A | Pass |
| ADK-S5 | Spectrograms (PNG) generated for every sample and reviewed next to a real reference recording | A + M | Saved under `tests/artifacts/audio/`; reviewer sign-off |
| ADK-S6 | Device playback: recognisable and not boomy or harsh on laptop speakers, phone speaker and headphones | D + L (3 listeners) | Recognisable on all three |

#### D. Volume

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| ADK-V1 | Per file: true peak ≤ −1 dBTP; each strike's short-term loudness within ±1.5 LU of the pool median | A (pyloudnorm) | Every file passes |
| ADK-V2 | Mixer maths at listener positions: 2 m from counter → strike peak 4–8 dB above the café bed; café table at 5 m → 0–5 dB above the bed; café door → below the bed; outside café wall → wall attenuation (−12 dB + low-pass) applied; **at the spring → contribution ≤ −60 dB** | U | Pass |
| ADK-V3 | In-browser meter (dev AnalyserNode, recorded at master): peak/RMS at counter, table, door, lane and spring | E/M | Table recorded in §13; agrees with V2 within ±2 dB |
| ADK-V4 | Loudness impact: integrated loudness of a 3-minute café recording with adrak on vs off differs by < 1 LU | A (MediaRecorder capture → pyloudnorm) | Pass |
| ADK-V5 | Controls: Ambient slider at 0 → silent; Mute all → silent; the Music slider does not affect it | E | Pass |
| ADK-V6 | **Perceived volume questionnaire:** "Too soft / About right / Too loud"; "Did it ever cover what people were saying?" (clip includes a background conversation) | L | ≥ 70% "About right"; nobody reports masking speech |
| ADK-V7 | Phase C: with live voice active, crushing is ducked and speech intelligibility is unaffected | R | N/A-phase |

#### E. Provenance and accessibility

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| ADK-P1 | Every adrak file has a manifest entry: `own-work` (with recording date, mortar type) or CC0/CC-BY with attribution | A | Pass |
| ADK-P2 | With captions enabled, "[ginger being crushed]" appears during bouts while the player is inside the café zone | E | Pass |

**Listening-test protocol (N3, N4, F4, V6, S6):**
- Use headphones plus one speaker condition.
- Normalise playback level to a comfortable fixed volume before starting.
- Randomise the clip order and do not tell listeners which clip is which.
- Record the listener's background (grew up with this sound: yes/no) but no personal data beyond that.
- Store answers as CSV in `tests/artifacts/listening/YYYY-MM-DD.csv`.
- Six to eight friends or family members are enough for Phase A, and it costs nothing.

### 7.3 Voice (Phase C; rules in TECHNICAL_SPEC §6.4)

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| VOI-01 | Walking: proximity gain from `voiceGain` | U + M (3 people) | Full up to ~2 m, falls smoothly, 0 at 10 m and beyond; in the walkthrough a speaker at 8 m is faint and at 12 m silent |
| VOI-02 | Background music stays under conversation | R + M | Music audible while walking; ducks ~6 dB while someone in range speaks (AUD-04); speech stays intelligible |
| VOI-03 | Game table isolation | U + M | Players at a table hear each other at a steady level; a person 1 m outside the table hears nothing and is not heard; the server denies the subscription (checked in the LiveKit room) |
| VOI-04 | Performance mode | U + M | During a performance everyone inside the venue hears the performer; audience mics are muted by the server, and an audience member's speech never reaches others |
| VOI-05 | Microphone default | E + M | The mic is off on entry and after a reload; one tap turns it on with a visible indicator; while off, no audio track is published |

## 8. Performance and loading (T12)

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| PERF-01 | Bundle: main JS gzip size recorded per build | A (build output) | ≤ 450 KB; baseline 366 KB on 30 Nov 2026 (record only) |
| PERF-02 | Draw calls and triangles at 8 standard poses (from the r3f-perf overlay) | E/M | ≤ 250 calls, ≤ 600k tris on Medium |
| PERF-03 | FPS: 60-second scripted walk; record median and 5th-percentile FPS per tier | D (DEV-1, DEV-2, DEV-3) | DEV-2 median ≥ 30 on Low/Medium (target, to validate) |
| PERF-04 | Load time to interactive at 10 Mbps and Fast 4G, cold cache | D + NET-1 | ≤ 8 s at 10 Mbps (target) |
| PERF-05 | Asset budgets (TECHNICAL_SPEC §9.2) | A (`check_assets.py`) | No violations |
| PERF-06 | Memory: GPU texture memory and JS heap after 10 minutes; no growth > 10% (leak check) | D (Chrome DevTools) | Pass |
| PERF-07 | Auto quality tier: on an FPS drop the tier steps down once and does not oscillate | E (CPU throttle) | Pass |
| PERF-08 | Snow cost: the GPU snow system adds ≤ 1 ms per frame on DEV-2 | D | Recorded |

## 9. Avatars (T16) and spike AV-1

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| AV-01 | Budget: each avatar ≤ 15k tris, ≤ 1.5 MB, ≤ 2 materials, shared skeleton | A | Pass |
| AV-02 | 30 avatars idle/walking on DEV-2 | D | Median FPS ≥ 30 (target) |
| AV-03 | Sit alignment on a bench and chair (`SEAT_*` anchor) | M (measure in Blender/app) | Hips/hands error ≤ 5 cm; no sinking into the seat |
| AV-04 | Clothing clipping during walk, run, sit, wave, clap for pheran, kurta + shawl, coat | M | No visible clipping at normal camera distance |
| AV-05 | Representation review: skin tones, faces, body types and clothing judged respectful and recognisable by ≥ 3 Indian reviewers from different regions | L | No objections unresolved |
| AV-06 | Licence checklist: MakeHuman assets used are CC0 stock (or CC-BY with attribution); Mixamo terms snapshot recorded | B/A | Pass |
| AV-07 | MakeHuman vs Mixamo comparison table filled with measured values (TECHNICAL_SPEC §8) | M | Decision recorded in PROGRESS |
| T16 | Avatar quality, clothing fit, sitting and animation realism | Summary of AV-01…05 | Pending |

## 10. Accessibility (T19)

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| A11Y-01 | All UI reachable by keyboard; visible focus | E (axe-core with Playwright, free) + M | No critical axe violations |
| A11Y-02 | Text contrast ≥ 4.5:1 on HUD over bright dusk sky and dark night | A/M | Pass |
| A11Y-03 | Reduced-motion setting (and OS `prefers-reduced-motion`) disables auto-rotate and camera bob, and slows snow | E | Pass |
| A11Y-04 | Audio alternatives: captions for notable sounds; no information carried only by sound | M | Pass |
| A11Y-05 | Touch targets ≥ 44 px; joystick usable left-handed (setting to swap sides; Phase B) | M | Pass |
| A11Y-06 | Step-free main routes (= NAV-03) | U | Pass |

## 11. Assets and licensing

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| ASSET-01 | Every file under `public/assets/` has a manifest entry, and every entry's file exists | A | 0 mismatches |
| ASSET-02 | Licence in allowlist (TECHNICAL_SPEC §9.1); CC-BY entries have attribution text | A | 0 violations |
| ASSET-03 | `ATTRIBUTION.md` regenerated from the manifest and up to date | A | Diff empty |
| ASSET-04 | Textures: power-of-two dimensions, ≤ tier max size, KTX2 in shipped models | A | Pass |
| ASSET-05 | GLB: triangle count and size within budget; no embedded uncompressed textures | A | Pass |
| ASSET-06 | Blender generator determinism: same params and seed → same geometry hash | A (runs Blender headless twice) | Hashes equal |
| ASSET-07 | No network fetches to third-party CDNs at runtime (fonts, decoders self-hosted) | E (record requests) | Only same-origin requests |
| DOC-01 | README has setup/run commands, asset provenance link, known limitations, latest test results, next steps | M | Pass |

## 12. Spec backlog T01–T20 (from `PRODUCT_SPEC.md` §8)

| ID | Concern | Phase | Method | Detailed tests | Status |
|---|---|---|---|---|---|
| T01 | Audio bleed between stage, community hall, bonfires, quiet areas | A (mixer) / C (live) | U, M, R | AUD-01, AUD-02 | Pending |
| T02 | Music ducking and independent volume controls | A (sliders) / C (ducking) | E, U, R | AUD-03, AUD-04 | Pending |
| T03 | Voice latency, turn-taking and Antakshari | C | D, R: measure mouth-to-ear latency (target < 300 ms, to validate); scripted Antakshari with 4 friends across 2 countries | — | N/A-phase |
| T04 | Copyright, live covers, recordings, performance rights | C | B: confirm licensing with performers/rights bodies before any public stream; written permissions stored | — | N/A-phase |
| T05 | Artist fees, availability, willingness, technical setup | C | B | — | N/A-phase |
| T06 | Artist connectivity failure, authorised backup recording | C | R: simulate dropout during rehearsal; backup plays within 10 s | — | N/A-phase |
| T07 | English context, international visitor inclusion | B | L: non-Indian testers understand now-playing cards and activities without help | — | N/A-phase |
| T08 | Navigation, slopes, collision, route guidance, visibility | A | U, E, M | NAV-*, COL-*, CAM-* | Pending |
| T09 | Tokens, queue fairness, notifications, no-shows, host controls | B (mock) / C | U (mock queue logic: FIFO/draw fairness, timeout); R | — | N/A-phase |
| T10 | Independent activity discovery, willingness to participate | B–C | R: % of testers who find ≥ 3 activities unaided within 10 min | — | N/A-phase |
| T11 | Crowd distribution, empty areas, walking distances, social density | C | R + position heatmaps | NAV-05 (distances) | N/A-phase |
| T12 | Mobile/desktop performance, asset sizes, snow, lighting, slow internet | A | D, A, E | PERF-*, VIS-* | Pending |
| T13 | Consent, moderation, abuse reports, blocking, privacy | C | U, R, security review | — | N/A-phase |
| T14 | Shipping, customs, food restrictions, delivery costs | D | B | — | N/A-phase |
| T15 | Product demand, artisan participation, fulfilment reliability | D | B, R | — | N/A-phase |
| T16 | Avatar quality, clothing fit, sitting, animation realism | A spike / B | see §9 | AV-* | Pending |
| T17 | Multiplayer reconnect, room capacity, audio reliability | C | D: kill network 10 s → auto-rejoin; load test with simulated clients | — | N/A-phase |
| T18 | Belonging, return, inviting friends vs physical events | C | R: post-session survey; return/invite rate | — | N/A-phase |
| T19 | Accessibility | A–B | see §10 | A11Y-* | Pending |
| T20 | Feasibility of the December event; scope based on actual pilot readiness | — | B: go/no-go review on a date set by the user, based on PROGRESS evidence | — | Pending |

<!-- BEGIN wishing-ritual tests (added 4 Dec 2026, worktree-ritual) -->
### 12.1 Wishing ritual (RIT-*, `PRODUCT_SPEC.md` §4.1; N07.1, TL.7)

| ID | Test | Method | Pass criteria |
|---|---|---|---|
| RIT-01 | Reflection, high tier | V + P (dev page `?ritual=1&view=reflection&tier=high`, later in town) | The avatar's own reflection is clearly visible and correctly mirrored in the still spring at dusk, twilight and night; water reads as calm and deep, not as a mirror sheet; no webcam permission is ever requested; laptop ≥ 60 fps (vsync) at the spring |
| RIT-02 | Reflection fallback, low tier | V + P (`&tier=low`, and automatic choice) | No second scene render (draw calls ≤ scene-only + 5); a stylised reflection (or static environment capture) is visible and believable; weak, software or < 4 GB devices get it automatically; manual override works both ways |
| RIT-03 | Ribbon writing, private by default | E + M + A | Wish text up to 80 characters in Latin and Devanagari, shown handwritten (OFL font) on the ribbon; private by default: the writer reads it when close, with an "Only you can read this" tag; to any other visitor the ribbon is folded and blank (unit tests of the visibility rules; "View as another visitor" check); no network request carries the text unless the visitor opts in to anonymous sharing; skipping the ritual is always possible |
| RIT-04 | Ribbon carried in hand | V + M | From the spring to the square the ribbon stays visibly in the avatar's hand while walking, running and turning; it does not clip through the body; it is dropped/kept sensibly if the visitor sits, teleports or leaves |
| RIT-05 | Tying on the tree | V + A | *(5 Dec 2026: "the tree" and "the fir" in RIT-05, RIT-09 and RIT-10 now mean the separate wishing tree, the wild cherry beside the main stage; on the cherry the ribbon spacing at 500 is ≥ 0.12 m and the flowers' ≥ 0.20 m, see RIT-16)* A glowing "tie here" spot shows the free bough within reach nearest the visitor; the ribbon ties there (reach band 0.95–1.75 m, outer bough tips) without overlapping other ribbons (unit test); the light flower then drifts up (~3 s) to a free spot anywhere on the fir: flowers cover every tier, favour outer tips and never overlap (≥ 0.30 m at 500); the tie animation is short (≤ 1.5 s) and readable |
| RIT-06 | Light flower bud to bloom | A + V | A glowing closed bud drifts up (~3 s), then opens over 4–5 s (unit tests of the bloom curve): petals unfurl one by one, a soft light swells, sparkles rise near the end, the flower grows up to 1.25× as it settles; cherry-flower shape, soft pink-amber, colour never clips to white; the camera eases in close, follows the bud, holds while it opens and eases back out; "Replay bloom (close-up)" replays it; user's visual approval of the 4-frame sequence (bud, opening, half-open, full) |
| RIT-07 | No dynamic light per wish | A + P | Scene light count is independent of the number of wishes; wish draw calls are constant (instancing: ribbons, flowers and glow = 3 calls for any count) |
| RIT-08 | FPS budget with many wishes | P (50 / 200 / 500 wishes, night, wide view) | Dell laptop: ≥ 60 fps with vsync and ≤ 1 ms extra frame time at 500 vs 0 wishes; low tier with 4× CPU throttle ≥ 30 fps; a real mid-range phone ≥ 30 fps (to run) |
| RIT-09 | Many visitors at the tree | V + A (+ multiplayer later) | A clear visitor ring (≥ 6 m from the trunk) with standing spots ≥ 1.2 m apart for ≥ 40 people; nobody blocks another's reach or the route past the tree and the main stage |
| RIT-10 | Closing ceremony glow | V + M | All wishes glow together: a gentle wave from base to crown (~4 s), then all at once; no flashing (< 3 brightness changes per second, photosensitivity); frame rate stays within RIT-08 |
| RIT-11 | Moderation of public wishes | M + E (POC: simulated locally; real in Phase C) | Opt-in only, with the explanation "Your wish will be shown without your name after a moderator checks it"; the wish shows "Waiting for moderation" and stays folded to others until approved; after approval anyone close can read it and it can appear on the "Wishes from the town" board, never with a name; private, pending and rejected wishes never appear on the board (unit tests); withdraw and report work; blocked words never shown |
| RIT-12 | Persistence (later) | E (Phase C/D) | Wishes survive reload and return on the next visit; the shared tree state matches across clients; the visitor can delete their wish |
| RIT-15 | "Wishes from the town" board | V | Carved deodar board with slate roof and snow cap; header carved into the wood; slips readable at 3–4 m in English and Hindi; one slip flutters, fades and is replaced every few seconds; softly glowing at dusk and night with no real light; only approved anonymous wishes and seeded samples |
| RIT-16 | Two trees: wishing tree separate from the Christmas fir (user decision 5 Dec 2026) | A + V (`?tree=1`, `tests/unit/square-trees.test.ts`) | The wishing tree is the library's wild cherry (`wishcherry_hero`, 6–8 m): flowers sit beside real blossom/twig points, cover all 8 directions and all three height thirds at ≥ 50 wishes, never overlap (spacing ≥ 0.30 m up to 200, ≥ 0.20 m at 500); ribbons stay in the reach band 0.95–1.75 m on the cherry's own low limbs (spacing ≥ 0.20 m up to 200, ≥ 0.12 m at 500); the tie ring has points all round the trunk; the wish layer's draw calls are constant (4 objects at 0/200/500); no real light on either tree; the Christmas fir carries no wish system and its board reads "Christmas Tree"; events `wish.tie`, `wish.bloom`, `closing.glow` (alias `ceremony.glow`) and `ritual.tieHere`; named anchors `wishing_tree.arrival`, `wishing_tree.tie_ring`, `wishes_board` |
| XT-01 | Christmas fir: look and craft | V (`?tree=1`, renders in `docs/renders/xmas-tree/`) | A majestic, natural fir (14–18 m) with snow on the boughs; ornaments sparse and hand-made (papier-mâché, crochet, brass, felt, carved wood, kraft/cloth), never overloaded; warm amber fairy lights spiralling through the boughs, a slow twinkle (each bulb 3.5–8 s), never disco; a softly glowing pierced brass star; dry-stone and timber surround, gifts, lanterns; gorgeous at dusk, twilight, night and the closing glow; user's approval per element |
| XT-02 | Christmas fir: performance | P (`node tools/xmasTree/capture.mjs --measure`) | A handful of draw calls for tree + ornaments + lights (instanced/batched); point-light count constant; nothing that holds a light hidden or culled; LOD close/medium/far (baked impostor) switching with hysteresis (unit test); triangle budget proposed from measurements |
| RIT-13 | Space at the spring and trail | V (terrain integration) | Reflection spot and seating rocks do not obstruct the explorers' bridge or trail; the trail stays quiet (no stage music) and softly lit |
| RIT-14 | Hands-on journey | M + E (scripted keys/mouse) | Walk with WASD/arrows (Shift to run), click or tap the ground to walk there, touch joystick on phones, drag to look, wheel to zoom; the spring is 25–40 m from the fir along a path; at the spring the camera settles to show your reflection and "Press E to write a wish" appears; the ribbon is visible in hand on the walk back; clear hints at every step; the dev panel only holds dev toggles and collapses |
<!-- END wishing-ritual tests -->

## 13. Results log

Add newest entries first. One row per test run.

| Date | Test ID | Environment | Command / procedure | Result | Evidence |
|---|---|---|---|---|---|
| 2026-12-04 | VEG-R1b (round-1 realism pass after the coordinator's review) | DEV-2 Dell, Iris Xe, headless Chrome 1600x900; the user's own Chrome and other sessions were using the GPU (up to 73 %) | `node tools/vegetation/review.mjs --round 1 --quick` (dusk + lantern-lit evening, close versions, close-ups, grove in mist, eye level, low profile), re-runs `--scene-only` / `--only <species>` | **Pass (renders).** Grove bug: the empty pink frame was a stale-scene race in the capture (the line-up's field was still on screen); fixed by comparing the requested scene key in `ready()`. Grove now shows all 15 trees and the 289-tree fir wall fading into the mist. Two environment faults found and handled: compositor screenshots hung after state changes (renders now read the WebGL canvas, `__veg.capture()`), and a GPU device reset ("context lost") when the camera sat inside a deodar crown; the cause was dozens of large layered cards filling the screen, fixed in the product by a near-camera foliage fade (dither 1.5 m, discard < 0.3 m) and in the tool by reload-and-retry. Grove high profile (shadows only within 25 m): 98 FPS in a contended run (earlier uncontended run of the same build: 325), 42 draw calls, 239k vegetation triangles (12 close / 14 medium / 289 billboards); low profile with blob shadows 157 FPS, 29 calls, 86k triangles. Overdraw 7.3 layers per covered pixel (max 61), up from 6.1 with the denser deodar. GPU: geometry 7.5 MB, atlas 5.3 MB, billboards 1.7 MB (lazy baking; was 13.2 MB), bark 6.7 MB. Round-1 files: deodar 1.51 MB (budget 1.54), fir 1.09 MB, pine 0.81 MB, cherry 0.30 MB | `docs/renders/trees/round1/` (`review-quick.json`) |
| 2026-12-04 | VEG-R3 (vegetation round 3: sweet box, frosted fern, dry golden grass, moss on stone, fallen cones / leaves / petals, small bare shrubs) | as VEG-R1 | `node tools/vegetation/review.mjs --round 3`, then `--only fern` (ferns re-shaped) and `--scene-only` (first run captured the previous line-up: readiness race, fixed in the playground) | **Pass (renders), FPS noisy.** 123 screenshots, 0 console errors. Forest-floor scene (58 ground plants + 3 trees): 72 draw calls, 28k vegetation triangles, 55k with shadows; FPS high 112, shadows off 83, alpha-to-coverage 72, wind 69, low profile 180, low + CPU 4x 38 (single passes; see VEG-PERF for paired numbers). Overdraw 4.9 layers per covered pixel (max 23). Ground items: 8–180 triangles close; not drawn beyond 25–45 m (no billboard) | `docs/renders/trees/round3/` |
| 2026-12-04 | VEG-PERF (paired benchmark, round-1 grove) | DEV-2 Dell, Iris Xe, headless Chrome 1600x900, frame cap off; other sessions active | `node tools/vegetation/perf.mjs --view grove --passes 3` (configurations alternate; median of 3 passes of 5 one-second samples after 4 s settle) | Median FPS (all passes): **high with shadows 54 (24, 54, 165); shadows off 349 (434, 349, 256)**; alpha-to-coverage 20 (20, 107, 17); wind 24 (16, 24, 29); low profile 59 (116, 44, 59); low + CPU 4x slower 49 (45, 60, 49). 51 draw calls / 273k triangles with shadows, 33 / 162k without, 29 / 63k low. **Conclusion:** the shadow pass (alpha-tested foliage cards rendered again into a 2048 shadow map over ±45 m) is the main cost by far, so it is the first lever for phones. Alpha-to-coverage is slower and not clearly prettier at 4x MSAA, so alpha test stays the default. Wind is cheap in principle, but this run is too noisy to say; it stays off by default. The CPU-throttled run barely changes FPS, so the scene is GPU-bound. **No phone was measured:** the low profile (DPR 1, no shadows, LOD distances x0.6, 256 px billboards) is only a stand-in | `docs/renders/trees/perf-grove.json` |
| 2026-12-04 | VEG-R2 (vegetation round 2: chinar, Lombardy poplar, willow, viburnum, cotoneaster, wild rose, harsingar) | as VEG-R1 | `node tools/vegetation/review.mjs --round 2` | **Pass (renders), FPS noisy.** 163 screenshots, 0 console errors. Stream scene (willows, poplars, shrubs, chinar corner, harsingar garden; 29 plants): 68 draw calls, 37k vegetation triangles, 60k drawn with shadows; FPS high 32 (min 23), shadows off 172, alpha-to-coverage 69, wind 47, low profile 144, low + CPU 4x slower 19. Overdraw 4.6 layers per covered pixel (max 35). GPU: geometry 1.6 MB, atlas 5.3 MB, billboards 12.2 MB (baked for every tree item loaded, although none is far in this scene), bark 7.3 MB | `docs/renders/trees/round2/` |
| 2026-12-04 | VEG-R1 (vegetation library round 1: deodar, blue pine, silver fir, wild cherry) | DEV-2 Dell, Iris Xe, headless Chrome (ANGLE D3D11, frame cap off), 1600x900; other sessions were running Blender and texture jobs on the same laptop | `node tools/vegetation/review.mjs --round 1` | **Pass (renders), FPS noisy.** 111 screenshots, 0 console errors. Grove (15 mixed trees + 210-tree misty fir wall): 51 draw calls, 162k vegetation triangles (12 close / 13 medium / 210 billboards), 273k drawn with shadows. FPS (5 one-second samples after 5 s warm-up): high profile 48 (min 25), shadows off 43, alpha-to-coverage 62, wind 39, low profile (mobile stand-in) 153 (min 82), low + CPU 4x slower 24. The first run of the same scene gave shadows on 68 / off 243: the numbers are not comparable between runs on this shared machine (see the paired benchmark row). Overdraw (every rasterised vegetation fragment, before alpha discard): grove 6.1 layers per covered pixel, 3.3 per screen pixel, max 41; blue pine is the densest single tree (7.4, max 50). GPU memory: geometry 5.6 MB, foliage atlas 5.3 MB (BC7/ETC transcode), billboards 13.2 MB (512 px) / 3.3 MB (256 px, low), bark 6.7 MB | `docs/renders/trees/round1/` (git-ignored), `review.json` |
| 2026-12-04 | VEG-R1 unit | DEV-2 Dell, Vitest 5.1.2, Python 3.10 | `npm test`, `npm run test:vegetation`, `npm run test:audit`, `npm run test:materials` | Pass: vitest suite incl. 12 new vegetation tests (LOD choice and hysteresis, overdraw statistics, catalogue, review scenes); generator 11/11 (tubes, frames, atlas cells, every variant of all 3 rounds builds with valid data, determinism, snow catch, medium lighter than close, GLB round trip); audit 18/18; materials 10/10 | `tests/unit/vegetation.test.ts`, `tools/vegetation/test_vegetation.py` |
| 2026-12-04 | ASSET-01..05 (vegetation) | DEV-2 Dell | `python tools/vegetation/manifest.py`, `python tools/audit/check_assets.py --write-attribution` | Pass: 0 problems. New budget `vegetation-species` (1.5 MB, 120k triangles per species file holding every variant x close + medium). The atlas ships as KTX2 only (its 5.4 MB PNG source stays in `assets-src/`) | `public/assets/assets.manifest.json` |
<!-- square trees results (5 Dec 2026, worktree-xmas-tree) -->
| 2026-12-05 | XT-01, RIT-16 (the square's two trees: Christmas fir + separate wishing cherry, preview `?tree=1`) | DEV-2 Dell, Iris Xe (ANGLE D3D11), Chrome headless 1600×900; dev server :5206 | `node tools/xmasTree/capture.mjs --sign --shots` (25 views + make-a-wish drift/bloom; renders read from the WebGL canvas) | **Renders done, user's visual review pending.** 27 renders, 0 console errors: Christmas fir at dusk / twilight / night / closing glow, eye level from the square's edge, ornament close-ups, topper, base, sign, far impostor; wishing cherry at dusk / twilight / night (50, 200, 500 wishes), closing wave at 500, ribbons, board, eye level; both trees together (dusk, twilight, night, ceremony, eye level); "Make a wish" drift and bloom. Signs baked from Kalam (OFL) on carved deodar: "Christmas Tree" and "Wishing Tree · मन्नत का पेड़" (conjuncts correct). Seen and fixed during the round: fairy lights floating off the fir's leaning top (now spiral round the crown's own centre, capped at the dense foliage edge), the topper's glow disc showing round the star, the cherry's reachable limbs only on one side (seed and limb spread changed until the tie ring covers every side; unit test) | `docs/renders/xmas-tree/*.jpg` (local, git-ignored) |
| 2026-12-05 | XT-02, RIT-07, RIT-08 (performance, both trees in the square) | same; backdrop forest and figures off (`&backdrop=0&figures=0`): trees + ground + paving + stage block | `node tools/xmasTree/capture.mjs --measure` (night, "both" wide view, eye level, far; 3 s settle, 5 one-second samples) | **Pass on the laptop (high tier); phone not tested.** Draw calls (whole scene incl. shadow pass): 37 with 0 wishes → **40 with 200 and 500** (constant; wish layer); far view 19 (fir impostor + glow layer + cherry billboard + wishes). **Lights 3 at every count and view** (hemisphere, sun, the one optional pool light; none on either tree). Triangles (incl. shadow pass): 166k / 194k / 235k at 0 / 200 / 500 wishes; far 3.9k–73k (wishes stay live). Own parts: fir close 39.3k (medium 9.3k), ornament batch ~50k at "normal" (220 ornaments + 9 gifts + 6 lanterns + topper; 1 draw call; small ornaments hidden from 45 m), cherry close 7.8k (medium 1.2k), ~140 per wish. FPS median high tier: 0 / 200 / 500 wishes = 122 / 124 / 116 (wide), 86 / 82 / 78 (eye level), ceremony 122 / 115, far 224–279; low tier 139 / 206 (min drops to 4–38 during loads). GPU estimate ~100 MB is the whole scene incl. the shared texture library and vegetation atlas, not the trees alone. Low tier only lowers the fairy-light count (300 vs 460) so far. **Low tier at 500 wishes not measured:** the first run was cut by a dev-server reload, and the re-run met a heavily loaded machine (low tier 200 wishes then read 4–57 fps, i.e. machine noise), so it was stopped; to repeat on a quiet machine and on a phone | `docs/renders/xmas-tree/measurements*.json` (local) |
| 2026-12-05 | RIT-16, XT-02, REG-03, ASSET-01..05 (unit, build, lint, audit) | DEV-2 Dell; Vitest 5.1.2; Python 3.10 | `npm test`, `npm run build`, `npm run lint`, `npm run test:vegetation`, `python tools/audit/check_assets.py --write-attribution` | Pass: unit 150/150 incl. 19 new (`tests/unit/square-trees.test.ts`: flowers on the real cherry at 0/50/200/500 with no overlaps, all 8 directions and 3 height thirds; ribbons in the reach band on the cherry's low limbs, ≥ 0.20 m apart up to 200, ≥ 0.12 m at 500; tie ring all round; named anchors; wish layer 4 objects at any count; LOD switching with hysteresis for both trees; fir 14–18 m with the 6 m ring clear; no wish system on the fir; ornaments sparse, spaced, all 7 kinds; fairy lights inside the crown, slow twinkle, one glow object; no real light in either tree; events incl. the `ceremony.glow` alias and `ritual.tieHere`); ritual tests 27/27 unchanged; vegetation generator 12/12 (hero trees inherit their species); build ✅ (preview not in `dist`); lint exit 0 (warnings only); asset audit 0 problems (new: `xmasfir.glb` 816 KB, `wishcherry.glb` 157 KB, two sign JPEGs 1024×512) | session output |
<!-- wishing-ritual results, final round (4 Dec 2026) -->
| 2026-12-04 | RIT-06, RIT-15, RIT-14 (final round: visible bloom, carved board; build ✅, lint exit 0, unit 118/118, production gate e2e 2/2, asset audit 0) | DEV-2 Dell, Iris Xe (ANGLE D3D11), Chrome headless 1600×900; dev server :5196 | `node tools/ritual/capture.mjs` (journey + 6-frame bloom sequence held at exact ages, since screenshots stall the headless renderer) + `npm test` | Pass, user's visual review pending. Bloom: glowing closed bud drifts up 3.2 s, then opens over 4.5 s with petals unfurling one by one (unit test: each petal lags the previous; the last is closed while the first opens), the light swells, sparkles rise near the end (one Points draw), the flower grows to 1.25×; the camera eases in (1.5 m while drifting, 0.88 m while opening), holds, then eases out to the whole fir; "Replay bloom (close-up)" works (also makes a demo wish if none). Board: carved deodar with slate roof and snow cap, carved header, 4 pinned paper/cloth slips (EN/HI) cycling every 3.5 s with fade and flutter, glow-only lantern; readable at the board-view distance (~4 m). Journey 8/8. Measurements (noisy headless; final run): draw calls high 69 → 75, low 41 → 44 (board +12, sparkles +1; flat with wish count); lights 4 at every count. High tier 42–68 fps, low 138–197 fps, low + 4× CPU 21–105 fps (very noisy; min drops to 0–17 during loads). GPU memory estimate ~13.8 MB high, ~7.6 MB low. The final run's last page load timed out after the measurements (machine under load), so `measurements.json` was not rewritten: numbers are in `measurements-final.log`. Not tested on a real phone | `docs/renders/ritual/bloom-0…5-*.png`, `bloom-replay-opening.png`, `board-dusk.png`, `board-night.png`, `measurements-final.log` (local) |
<!-- wishing-ritual results, review round (4 Dec 2026) -->
| 2026-12-04 | RIT-14, RIT-03, RIT-05, RIT-11 (review round: walkable scene, reach + drift, visible privacy; build ✅, lint exit 0, unit 115/115, production gate e2e 2/2, asset audit 0) | DEV-2 Dell, Iris Xe (ANGLE D3D11), Chrome headless 1600×900; dev server :5196 | `node tools/ritual/capture.mjs` (journey with real key presses, mouse drag, wheel and click; screenshots) + `npm test` | Pass 8/8 scripted journey checks: W walks (7.8 m in 2 s), click on the ground walks there, spring zone detected, E opens the wish card, ribbon carried, fir zone shows the tie-here marker, tie zone reached, wish tied (flower drifts up and blooms). Ritual unit tests 27/27: flowers cover every tier and favour outer tips, ribbons stay in the reach band without overlap (≥ 0.15 m at 500), nearest free ribbon, drift curve, world layout (spring ~30.8 m from the fir), collisions, and the visibility rules (private: folded to others, tag "Only you can read this"; shared: "Waiting for moderation" then readable to anyone near after approval, no name; board shows only approved shared wishes + 13 seeded samples). Diagnosis of "only the side panel works": in Chrome the View/Light/Tier/Camera buttons and mouse orbit did work (scripted clicks + drag); the page was a viewer with no walking, which is what felt broken. Not tested: real phone touch joystick (only shown on coarse pointers), real keyboard on a phone | `docs/renders/ritual/` (local): `walk-*`, `spring-*`, `carry-*`, `tie-*`, `privacy-1…6`, `square-*`, `ceremony-*` |
| 2026-12-04 | RIT-01, RIT-02, RIT-07, RIT-08, RIT-10 (review round, whole walkable scene) | same | `node tools/ritual/capture.mjs` (night; square view 15 m from the fir; spring view) | **Laptop pass; throttled low tier fails.** Draw calls: high 45 → 51 (0 → 50…500 wishes; the spring's reflection pass is included when the pool is in view), low 29 → 32; lights 5 at every count (sun, sky, 3 lantern lights; none per wish). High tier: 0/50/200/500 = 76/77/62/95 fps, ceremony 96, spring 65. Low tier: 211/209/224/232, ceremony 207, spring 185. **Low + 4× CPU throttle: 4–24 fps (fails the 30 fps target)**; the first POC scene reached 40–68. The walkable scene has many more objects (34 background firs, a 57k-triangle ground, two avatars, board): per-frame three.js work dominates when the CPU is throttled. Next: merge static scenery, lower ground detail on the low tier, test on a real phone. Triangles 87k–309k. GPU memory estimate ~12.4 MB high (reflection target), ~6.2 MB low. Headless FPS is noisy (min drops to 1–10 during loads/screenshots) | `docs/renders/ritual/measurements.json` (local) |
<!-- wishing-ritual results (4 Dec 2026) -->
| 2026-12-04 | RIT-01, RIT-02, RIT-07, RIT-08, RIT-10 (wishing ritual POC, dev page `?ritual=1`) | DEV-2 Dell, Intel Iris Xe (ANGLE D3D11), Chrome headless 1600×900, vsync off; dev server :5196 | `node tools/ritual/capture.mjs` (night, wide tree view, 5 s per row) | **Pass on the laptop; phone not tested.** Draw calls 31 with 0 wishes → **34 with 50, 200 and 500** (ribbons, flowers, glow = 3 instanced calls); **lights 8 at every count** (sun, hemisphere, 6 lanterns; none per wish). High tier: 0 / 50 / 200 / 500 wishes = 216 / 260 / 289 / 349 fps; ceremony at 500 = 330 fps. Low tier: 524 / 489 / 435 / 571; ceremony 495. Low tier + 4× CPU throttle: 40 / 48 / 55 / 54 fps, ceremony 68 (min 9–23: throttling spikes). Headless FPS is noisy (GPU clocks; more wishes did not lower FPS), so read it only as "far above 60". Triangles 11k → 80k at 500 (~140 per flower). GPU memory estimate (buffers + textures + reflection target, excludes framebuffer and shaders): tree ~1.0 MB at any count; spring high tier ~6.8 MB (reflection target), low ~0.7 MB. Spring view: high 88 fps / 106 calls (reflection pass doubles the calls), low 386 fps / 55 calls; low + 4× CPU 32 fps. Not tested: a real phone, GPU throttling (Chrome cannot throttle the GPU), multiplayer, real town terrain | `docs/renders/ritual/measurements.json` and screenshots (local, git-ignored) |
| 2026-12-04 | RIT-03, RIT-04, RIT-05, RIT-06, RIT-09 (POC visual + unit) | DEV-2 Dell; Vitest 5.1.2; Chrome headless | `npm test` (`tests/unit/ritual-logic.test.ts`, 14 tests), capture script ritual shots | Pass (POC level; user's visual review pending). Placement: 50/200/500 wishes with no pair closer than the spacing (0.42 m; ≥ 0.30 m at 500), all on the fir surface, deterministic; crowded bands shrink spacing instead of overlapping. Bloom 2.6 s: bud swells (0–25%, petals closed) then opens monotonically, sparkle peaks at 90%. Ceremony: base-to-crown wave, all together after 6 s. Visitor spots: 40 people ≥ 1.2 m apart on rings from 6 m. Tier choice: SwiftShader/< 4 GB/weak phones → low; Iris Xe laptop → high. Wish text: private by default, 80 chars, Latin + Devanagari rendered in Kalam (OFL) on the ribbon and preview; nothing sent over the network (no network code). Ribbon visible in the stand-in avatar's hand, then flies to a free reachable bough and the light flower blooms beside it. RIT-11, RIT-12, RIT-13 not in POC scope | `docs/renders/ritual/ritual-*.png`, `ribbon-preview.png`, `ceremony-*.png`, `reflection-*.png` (local) |
| 2026-12-04 | REG-03, ASSET-01..05 (ritual branch) | DEV-2 Dell | `npm run build`, `npx oxlint`, `npm test`, `python tools/audit/check_assets.py --write-attribution`, `npx playwright test ritual-gate playground-gate` | Build pass (ritual code not in `dist`); lint exit 0 (warnings only, React-compiler style as in the playground); unit 102/102; asset audit 0 problems (new entry `font-kalam-regular`, OFL-1.1, 427 KB ≤ 512 KB font budget); production gate e2e 2/2 (`?ritual=1` and `?playground=1` ignored, no ritual or Kalam request; run with a temporary config because `testIgnore: **/.claude/**` matches every test inside a worktree) | session output |
| 2026-12-03 | ASSET-05, ASSET-06, VIS-05, REG-02 (V03b slope-ready: foundation skirt, footings, garden_slope) | DEV-2 Dell, Blender 5.2.5; Chrome headless; dev server :5181 | rebuild of all 7 variants + `farmhouse_garden_slope20`, `compress.py --models-only`, validator, Blender tests, `npm run check`, `pg_types.cjs`, `pg_picker.cjs`, slope demo renders | Pass. Every type continues its plinth 1.5 m below the ground line (plain textured courses; medium/distant: one box); stone steps, stairs, landings, stair feet, bench legs and ground props have hidden footings; `garden_slope` 0.2 steps the terraces down a hill. Gallery house geometry changed on purpose: new pinned geometry hash LOD0 `5093d8bfd32bb90c`, lod 1 `860e28ca6625ada4`; GLB sha256 `house_2f_a_lod0.glb` `42ad50063eb934ac…`, `house_2f_a_far.glb` `3cc29e508c263c87…`. Triangles (close): house 24,417, cottage 11,625, farmhouse 21,141 / garden 23,967 / harvest 36,620, granary 6,191, tower 31,989 (26–156 of them below ground). Compressed close-up: granary 160,892 B, cottage 284,616 B, farmhouse 479,460 / 712,444 / 879,728 B, tower 732,100 B, house 560,432 B: all within budget. Validator 0 errors (29 files); Blender tests 13/13; `npm run check` pass (65/65, 18/18, audit 0, bundle unchanged); playground 18/18; picker 19/19. Found and fixed: skirt corners rendered dark (coplanar box ends): now one outward face per wall and course; the haystack's sunk straw base looked like a second tier on a slope: now a round dry-stone stand | `docs/renders/v03b/slope/` (local) |
| 2026-12-02 | ASSET-05, VIS-05, LOD-02, PERF-02 (kitchen garden: picture cards) | DEV-2 Dell, Blender 5.2.5; Chrome headless (D3D11); dev server :5181 | build, `compress.py --models-only --model farmhouse_garden`, validator, Blender tests, `pg_types.cjs`, `pg_picker.cjs`, `npm run check`, before/after renders | Pass. Garden alone 2,876 triangles (vegetables + soil 2,018 in one `produce` mesh = one draw call; stone 516; crates 312; earth 30). Leafy crops as 2–3 crossed alpha cut-out cards (alphaTest, both sides), cabbages low-poly heads with a cabbage texture and cut-out leaves, soil cards with ridges and seedlings. Produce atlas 1024 px, own work (painted by `kathkuni/produce_paint.py`; no CC0 crop cut-outs found: Poly Haven has none, ambientCG only grass blades and tree leaf sets), KTX2 ETC1S inside the close-up file. Farmhouse with garden: 23,807 / 4,986 / 436 triangles; compressed close-up 709,500 B (≤ 1 MB, was 787,372 B). Medium/distant: beds drawn as planted-earth tops, no cards. Haystack moved to the right front, so the terraces show in the front three-quarter view. Validator 0 errors; `npm run check` pass (65/65, 18/18, 13/13, audit 0, bundle unchanged); playground 6/6, picker 19/19. Review renders needed Cycles transparent bounces raised to 64 (render.py only) | `docs/renders/v03b/garden/before/`, `.../after/`, `.../after_app/` (local) |
| 2026-12-02 | ASSET-05, ASSET-06, VIS-05, LOD-02 (V03b farm variants: `farmhouse_garden`, `farmhouse_harvest`) | DEV-2 Dell, Blender 5.2.5; Chrome headless; dev server :5181 | build, `compress.py --models-only`, validator, `test_types.py`, `pg_types.cjs`, `pg_picker.cjs`, review renders + close-ups | Pass. Compressed close-up: garden 787,372 B, harvest 849,400 B (≤ 1 MB each); `farmhouse_a` 478,620 B. glTF triangles close / medium / distant: garden 33,183 / 6,482 / 466; harvest 36,528 / 6,803 / 442. Validator 0 errors (12 farmhouse files). Blender tests 13/13 (both variants deterministic). Playground 8/8 for the two variants (all three levels load, per-house snow); picker 19/19 with all seven types and their `?type=` URLs. Vertex-coloured produce shows in the app close up and as palette swatches in the medium version. `ANIMALS_01` anchor present in all three farmhouses. Found and fixed: the dev-server watcher still failed with EBUSY on `assets-src` files being rewritten; `assets-src` is now not watched | `docs/renders/v03b/geometry/farmhouse_garden*/`, `.../farmhouse_harvest/`, `docs/renders/v03b/playground/farmhouse_{garden,harvest}/` (local) |
| 2026-12-02 | REG-02, REG-03 (farm variants) | DEV-2 Dell | `npm run check` | Pass: 65/65 unit (material test allows `produce` as the 8th shared material, approved by the user 2 Dec 2026), 18/18 audit, 13/13 Blender tests, asset audit 0 problems, main bundle unchanged (`index-DPPKRzmd.js`) | session output |
| 2026-12-02 | REG-02, REG-03, ASSET-01..05 (V03b review round) | DEV-2 Dell | `npm run check` | Pass: build, lint (exit 0, the same 8 older warnings), 65/65 unit (the material test now allows hay as the approved 7th shared material), 18/18 audit, 13/13 Blender tests, asset audit 0 problems (72 texture entries; 6 new `straw` entries, other entries unchanged). Main bundle unchanged (`index-DPPKRzmd.js`) | session output |
| 2026-12-02 | (playground picker, V03b.10 review) | DEV-2 Dell, Google Chrome headless (Playwright `channel: chrome`), dev server :5181 restarted after the watch fix | `pg_picker.cjs` (15 checks) + `pg_types.cjs` (14 checks) | Pass 15/15 + 14/14: "House type" is the first control at open (folder *Choose house*, open), choosing each of the five types loads it, the picker follows a script change, each `?type=` URL opens its type with the picker on it, no page errors. Found and fixed: `vite.config.ts` watch ignore `**/.claude/**` matched every file of a dev server started inside a worktree, so that server kept serving the code from its start (now ignored relative to the project root) | `docs/renders/v03b/picker/` (local) |
| 2026-12-02 | ASSET-01, ASSET-02, ASSET-04 (straw texture) | DEV-2 Dell | `fetch.py --only straw --snapshots`; `process.py -- straw`; `compress.py --textures-only straw`; `manifest.py`; `check_assets.py --write-attribution` | Pass: Poly Haven `reed_roof_04` by Rob Tuytel, CC0 (licence page checked), snapshot `assets-src/licences/2026-12-02_straw.pdf`; 1K colour/normal/ORM JPEG + KTX2 (857,010 B KTX2 in all); 6 manifest entries; attribution written | session output |
| 2026-12-02 | VIS-05, ASSET-05, ASSET-06 (hay, V03b review) | DEV-2 Dell, Blender 5.2.5; system Python | renders before/after; budgets; `test_types.py`; house rebuild + `sha256sum` | Hay: crates replaced by a haystack round a pole (lumpy dome, slumped skirt) and 7 tied sheaves (splayed foot, straw band, ragged fanned heads) leaning on the byre wall, in the new `hay` material (smooth normals, world box projection so the straw runs on across faces; distant swatch = the tinted texture's average). Farmhouse compressed close-up 478,556 B (≤ 1 MB), 21,065 tris; other types unchanged. Gallery house still byte-identical (GLBs + atlases). Validator 0 errors | `docs/renders/v03b/hay/before/`, `docs/renders/v03b/hay/after/` (local) |
| 2026-12-02 | REG-02, REG-03 (V03b) | DEV-2 Dell, Playwright Chromium (SwiftShader), worktree `v03b-house-types` | `npm run check`; `npx playwright test` (temporary copy of the config on port 4183, because another session held 4173; `testIgnore` cleared because the worktree path contains `.claude`) | Pass: build, lint (exit 0, only the 8 older warnings), 65/65 unit, 18/18 audit, 13/13 Blender tests, audit 0 problems; e2e 11/11, 8/8 town views within 1% (baselines not updated); production ignores `?playground=1`. Main bundle unchanged: `index-DPPKRzmd.js` 1,308,925 B, the same file as `main` at 60aa0a5 built in a scratch copy | session output |
| 2026-12-02 | (playground, V03b.10, LOD-02, VIS-04) | DEV-2 Dell, Chrome headless (Playwright, D3D11), dev server :5181, compressed assets | scripted checks + captures | Pass 14/14: opens with `?type=granary_a`; type switch from the store and from the panel's "House type" select; every type loads all three levels; per-house snow override (house 2 heavy 0.45, others town 0.22) for all five types; no page errors. Captures: 5 types × 3 looks × 3 levels × front ¾ / back ¾ / above = 135 images + 5 street-snow images; looks and snow read the same at all three levels. Known: the select does not follow a change made by a script (user choices are fine) | `docs/renders/v03b/playground/` (local) |
| 2026-12-02 | ASSET-05, PERF-05 (V03b.9 budgets, compressed LOD0, meshopt + textures shared) | DEV-2 Dell | `python tools/textures/compress.py --models-only`; sizes | Pass: granary 160,512 B (≤ 0.3 MB), cottage 284,564 B (≤ 0.8 MB), farmhouse 460,032 B (≤ 1 MB), tower 735,064 B (≤ 1.5 MB). Triangles detailed / medium / distant: granary 6,167 / 1,216 / 210; cottage 11,585 / 1,782 / 292; farmhouse 19,890 / 3,920 / 406; tower 31,965 / 7,230 / 484 (gallery house 24,385 / 4,407 / 580, unchanged). Far files (KTX2 atlas): granary 216,684 B (512 px atlas), cottage 633,704 B, farmhouse 697,680 B, tower 887,132 B; weights KTX2 68–266 KB | session output |
| 2026-12-02 | ASSET-06 (V03b.2, byte-identical gallery house) | DEV-2 Dell, Blender 5.2.5 | `build_all.py --only house_2f_a` before (HEAD code) and after the split, into scratch folders; `sha256sum` | Pass: `house_2f_a_lod0.glb` `cf7f6cf76f951723…`, `house_2f_a_far.glb` `d985a9437f6db6da…`, and `atlas_colour/glow/weights.png` identical before and after. Compressed copies unchanged too (560,504 / 735,624 B, as in V03.6). `test_types.py` pins the house's geometry hash (`bcce02ca53cb2daa` LOD0, `3d583c6f60a2e383` lod 1) | session output |
| 2026-12-02 | ASSET-06 (V03b determinism, every type) | DEV-2 Dell, system Python | `python -m unittest discover -s tools/blender -p "test_*.py"` | Pass 13/13: each of the 17 variants in `buildings.json` + `variations.json` builds twice with the same geometry hash (e.g. cottage_a `f437fab45f63d6b8`, farmhouse_a `677571a4665750b5`, granary_a `95cf107ed8a71d3c`, tower_a `c26aa94916ad5ceb`), within its triangle ceiling, has `DOOR_01`, sinks ≤ 2 cm into the ground; different seeds give different sizes; bad parameters rejected. UVs: flat faces ≤ 0.54% stretch for all types; uneven stones ≤ 34% (a few 2–4 cm split stones) | session output |
| 2026-12-02 | (glTF validator, V03b) | DEV-2 Dell | `node tools/blender/validate.mjs` | Pass: 0 errors on all 10 building GLBs, 12 variation GLBs and 10 compressed GLBs (the compressed far files keep the known `image/ktx2` warning) | session output |
| 2026-12-02 | VIS-05 (V03b.3–V03b.7 geometry review) | DEV-2 Dell, Blender 5.2.5 Cycles | `render.py --textured --views review` (front ¾, back ¾, above, both sides, under the eaves) for the four types and 12 variations | Reviewed by Claude for floating parts: every gallery stands on joists with brackets and corner struts; galleries stop at walls without one (closed end bays); stairs are solid stone blocks on the ground; roof overhangs carried by rafters, wall plates and purlins. Fixed during review: hay bundles 3.5 cm below ground; distant cottage/granary lost their front steps. Open: hay reads as wooden crates (no straw material in the kit) | `docs/renders/v03b/geometry/`, `docs/renders/v03b/variations/` (local) |
| 2026-12-03 | REG-02, REG-03 (ML1.10 + ML2) | DEV-2 Dell, worktree `material-library` | `npm run check` | Pass: build, lint (warnings only), unit 88/88, audit tests 18/18, UV tests 7/7, material tool tests 10/10, asset audit 0 problems (160 entries). Main bundle 1,308,969 B (unchanged since ML1; the library and gallery are not in it) | session output |
| 2026-12-03 | ML1.10 review fixes + ML2 textiles, gallery headless check | DEV-2 Dell, Chrome headless, Iris Xe (ANGLE D3D11), 1600×900, dev server :5183, frame-rate cap off | `node tools/materials/gallery_check.mjs` | Pass: 0 console/page errors, 0 catalogue errors, ready in 16.4 s; 51 views (13 stations + 31 materials + 6 emissive + overview) × day/dusk/twilight, side by side for every station, night for the window glow = 171 screenshots. Library textures 64 maps = **54.8 MB GPU** (57,498,624 B measured; estimate 54.8). FPS (mean of 5 s; two rounds): town 36–91 single view, 26–54 side by side; rich variant 32–74. Minimums fell to 4–15 fps while other sessions loaded the laptop, so these readings are **inconclusive** for comparing variants; draw calls 213–298 single view incl. shadow pass (textile stations add about 50) | `docs/renders/materials/` (local), `gallery-check.json` |
| 2026-12-03 | ML1.10 + ML2 unit and tool tests | Vitest, Python | `npm test -- tests/unit/material-library.test.ts`; `python -m unittest discover -s tools/materials` | Pass 23/23 and 10/10: window glow amber after ACES tone mapping at dusk, twilight and night (hue 25–42°, saturation ≥ 0.55; the kit value measures < 0.35); fire saturation > 0.6; deodar woods on the new deodar set; 9 textiles with valid blocks, in-band colourways (a neon colourway is rejected), pattern-scale and fit checks; every KTX2 tagged with its role's transfer function; textile weaves and Kullu band tile; `fft_noise` anisotropy runs along the named axis | session output |
| 2026-12-03 | ML2 download and GPU per venue; ASSET-01..05 | Python; DEV-2 Dell, Blender 5.2, toktx 4.4.2 | `report.py`; `textiles.py`, `procedural.py`, `compress.py --textures-only …`, `measure.py`, both manifest scripts, `check_assets.py --write-attribution` | All 28 library sets: 71 maps, 8.70 MB KTX2, 63.2 MB GPU (estimate). Per venue (download / GPU): houses 2.94 / 19.4 MB, café 3.64 / 27.3, Mountain Table 5.14 / 37.6, Chitthi Ghar 1.63 / 13.4, Kashmiri hall 2.56 / 21.9, gallery 7.44 / 54.8. 10 new own-work sets (deodar + 9 textile); 160 manifest entries; audit 0 problems. `compress.py` now deletes the old output first (toktx exit 2 when overwriting) | `docs/materials/CATALOGUE.md` |
| 2026-12-03 | REG-02, REG-03 (ML1) | DEV-2 Dell, worktree `material-library` | `npm run check` | Pass: build, lint (warnings only, same kinds as the playground), unit 87/87 (8 files; new `material-library.test.ts` 22/22), audit tests 18/18, UV tests 7/7, material tool tests 6/6, asset audit 0 problems (120 manifest entries). Main bundle 1,308,969 B (was 1,308,819: +150 B for the dev-only route switch in `main.tsx`); the gallery and library are not in the production bundle | session output |
| 2026-12-03 | ML1 catalogue (schema, colour spaces, resolution, chroma band) | Vitest (node) | `npm test -- tests/unit/material-library.test.ts` | Pass 22/22: catalogue valid; broken entries rejected (unknown set, missing map, duplicate, missing notes, scale without note, metallic non-metal, anti-tiling limits); every KTX2 file's DFD transfer function matches its role (colour sRGB, normal/ORM linear); every JPEG and KTX2 is its declared square size within the 1024/512/256 budget; every material and venue override in its OKLCH band; the venues' pre-ML1 walnut and honey tints (C 0.079–0.083) fail the band as intended; window glow equals the kit's `WINDOW_GLOW` | session output |
| 2026-12-03 | ML1 gallery headless check, VIS-05 | DEV-2 Dell, Chrome headless, Iris Xe (ANGLE D3D11), 1600×900, dev server :5183, frame-rate cap off | `node tools/materials/gallery_check.mjs` | Pass: 0 console/page errors, 0 catalogue errors, ready in 15.5 s; 37 views (8 stations + 22 materials + 6 emissive + overview) × day/dusk/twilight + 9 side-by-side = 120 screenshots. Library textures 48 maps = **42.5 MB GPU** (44,565,760 B, measured from transcoded mips; estimate 42.5). FPS (mean of 5 s, two rounds): town 48–67 single view (165–233 draw calls incl. shadow pass, 67–89k triangles), 33–34 side by side (3 passes, 508 calls); rich playground variant 45–55 on the same views. Other sessions were loading the laptop: differences < 10 fps are noise; the gallery does not reproduce the Mountain Table's 14 fps case. Headless, not a full-screen benchmark | `docs/renders/materials/` (local, git-ignored), `gallery-check.json` |
| 2026-12-03 | ML1 download and GPU per venue | Python | `python tools/materials/report.py` | All 19 library sets: 51 maps, 6.80 MB KTX2, 46.5 MB GPU (estimate). Per venue (download / GPU): houses 2.66 / 16.1 MB, café 3.36 / 25.3, Mountain Table 4.39 / 28.9, Chitthi Ghar 1.25 / 10.1, Kashmiri hall 1.78 / 14.9, gallery 6.05 / 42.5. New sets added 1.43 MB KTX2 | `docs/materials/CATALOGUE.md` |
| 2026-12-02/03 | ASSET-01..05 (ML1 textures) | DEV-2 Dell, Blender 5.2, toktx 4.4.2 | `fetch.py --only floor-boards leather-brown --snapshots`, `process.py`, `procedural.py`, `compress.py --textures-only …`, both manifest scripts, `check_assets.py --write-attribution` | Pass: 2 Poly Haven CC0 sets (old_wood_floor 1K, brown_leather 512) with licence PDFs (floor 2 Dec, leather 3 Dec after a snapshot timeout on 2 Dec, now non-fatal); 8 own-work procedural sets (lime plaster 1K colour; worn metal, aged copper, ceramic glaze, parchment 512; candle wax, old glass, macro variation 256), all seamless (unit test); 24 KTX2 files 1,433,918 B; 48 new manifest entries; audit 0 problems | `assets-src/licences/` (local) |
| 2026-12-01 | REG-02, REG-03 (after V03.14) | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npm run check`; `npx playwright test` | Pass: 63/63 unit, 18/18 audit, 7/7 UV tests, audit 0 problems; main bundle unchanged (1,308,819 B). e2e 11/11, 8/8 views within 1%. A first e2e run overlapped GPU captures and timed out on the tour view (90 s); run alone it passed | session output |
| 2026-12-01 | (playground, LOD-02, after V03.14) | DEV-2 Dell, Chrome headless, Iris Xe | `interact2.cjs`, `lod.cjs` | Pass 14/14. Switch changes unchanged: 25 m 4.0–5.3% (heavy snow 2.7%), 55 m 0.27–0.34%. A run during the e2e suite showed 10.2% for one case; re-run alone: 4.04% (load timing) | session output |
| 2026-12-01 | ASSET-05, ASSET-06, PERF-05 (V03.14) | DEV-2 Dell, Blender 5.2.5 | build twice, `stats.py`, `check_budget`, `validate:glb` | Pass: identical hashes (LOD0 `cf7f6cf76f951723`, far `d985a9437f6db6da`, weights atlas identical). LOD0 24,385 tris (was 24,597), 1,638 KB raw / 560,504 B compressed; far 4,987 tris, 735,624 B compressed; LOD1 4,407 / LOD2 580 tris. Validator: 0 errors (compressed far: 4 `image/ktx2` warnings as before) | session output |
| 2026-12-01 | VIS-05 (V03.14, V02 gallery fix) | DEV-2 Dell, Chrome headless, Iris Xe; Python geometry checks | before/after captures (back three-quarter, elevated back, from above, back corner, front corner from below) at all three detail levels; section-by-section comparison with V02 | **Before:** side galleries ran 0.98 m past the back wall with no support. **After:** at most 0.045 m (beam profile), closed ends; diagonal joists under both front corners; roof eaves still cover; plinth, walls, openings, upper storey, roof, stair and details identical to V02. Pending user review | `docs/renders/v03-gallery-fix/` (local) |
| 2026-12-01 | REG-02, REG-03 (V03 round 2) | DEV-2 Dell, Playwright Chromium (SwiftShader), worktree `v03-materials` | `npm run check`; `npx playwright test` | Pass: build, lint (warnings only), 63/63 unit, 18/18 audit, 7/7 UV tests, audit 0 problems; e2e 11/11, 8/8 views within 1% (baselines not updated), production ignores `?playground=1`. Main bundle unchanged: `index-DCIa7oD_.js` 1,308,819 B | session output |
| 2026-12-01 | PERF-02, PERF-05 (playground) | DEV-2 Dell, Chrome headless, Iris Xe (D3D11), 1600×900 | `perf.cjs`: one house close, street of 3 at ≈30 m and ≈65 m, A/B split; original vs compressed | 58–60 fps in all single views for both; split A/B (frame drawn twice) 41 fps original vs 57 compressed. 15 draw calls (one house, close), 7 (street, medium/distant). Texture GPU memory 80.0 → 20.0 MB. Headless; not a full-screen benchmark | `docs/renders/v03-compression/perf.json` (local) |
| 2026-12-01 | VIS-08, ASSET-04, ASSET-05 (V03.5) | same | `compare.cjs`: 6 variants, fresh page ×2 each, close/medium/distant pixel difference vs original | Chosen meshopt + KTX2 ETC1S: 0.11% / 0.02% / 0.01% of pixels change (mean 1.43 / 0.22 / 0.05); download per house 5.91 → 4.60 MB (gzip models + Heritage textures); LOD0 decode 159 ms vs 165; textures ready 775 vs 589 ms. UASTC normals: +3.9 MB download for no measurable gain. **User approval still needed before the town adopts it** | `docs/benchmarks/v03-compression-report.md` |
| 2026-12-01 | ASSET-05, PERF-05 (V03.6) | DEV-2 Dell | `check_budget` (house-detailed / building), `validate:glb` | **Pass:** LOD0 564,820 B (limit 1,048,576), 24,597 tris; far 740,260 B, 4,995 tris; no embedded PNG/JPEG. Validator: LOD0 0 errors 0 warnings; far 0 errors, 4 warnings (validator does not know `image/ktx2`) | session output |
| 2026-12-01 | ASSET-06 (V03.13 re-bake) | DEV-2 Dell, Blender 5.2.5 | build twice, `stats.py`, byte compare of the weights atlas | Pass: far `97654cf1e89a8194` both times (changed from V02 by the weights bake and the world UVs), LOD0 `cd949d37c61c4b2d` unchanged, weights atlas identical | session output |
| 2026-12-01 | LOD-02 (V03.13) | DEV-2 Dell, Chrome headless, Iris Xe | `lod.cjs`: each look at 25 m (LOD0↔LOD1) and 55 m (LOD1↔LOD2), original and compressed | 55 m: 0.28–0.36% of pixels change. 25 m: Heritage 5.0%, Warm 5.2%, Winter 4.0%, Winter + heavy snow 2.6% (V02 plain colours: 2.7%); the rest is roof snow on modelled slates vs a flat roof, and railing detail. Compressed gives the same numbers | `docs/renders/v03-lod/`, `v03-lod-compressed/` (local) |
| 2026-12-01 | VIS-01, VIS-04 (V03.11, V03.12) | same | `looks.cjs` captures | Dusk, twilight, night (stars, warm windows) and daylight render; snow none/light/moderate/heavy; street with town light snow, left house heavy, right none. Pending user review | `docs/renders/v03-lighting/`, `v03-snow/`, `v03-looks/` (local) |
| 2026-12-01 | (playground round 2) | same | `interact2.cjs` (14 checks) | Pass 14/14: opens with Heritage (stone-grey, roof snow 0.22), user presets present, per-control and full reset to the loaded look, load look with its snow, split view, per-house snow override and clear, compressed assets (BC7), save/export with snow, kept after reload, import of the user's file, broken import rejected, no page errors. Found and fixed: clearing an override re-created it (Leva echoed code updates) | session output |
| 2026-12-01 | (unit, V03.10–V03.11) | DEV-2 Dell, Vitest | `npm test` | Pass 63/63. The three looks equal `presets/user-current.json` value for value (minus slate snow, carried to snow coverage 0.22 / 0.18 / 0.18); user presets kept; seed 0 unchanged, other seeds within ±5% brightness, ±0.07 ageing; snow overrides and sanitising | `tests/unit/house-looks.test.ts` |
| 2026-12-01 | REG-02, REG-03 (V03 branch) | DEV-2 Dell, Playwright Chromium (SwiftShader), worktree `v03-materials` | `npm run check`; `npx playwright test` | Pass: build, lint (warnings only), 43/43 unit, 18/18 audit, 7/7 UV tests, audit 0 problems; e2e 11/11, 8/8 views within 1% (baselines not updated). New test: production build ignores `?playground=1` | session output |
| 2026-12-01 | (bundle check, V03.9) | DEV-2 Dell, Vite 8.4 | `npm run build` before and after Leva + playground | Main bundle unchanged: `index-DCIa7oD_.js`, 1,308,819 bytes (369.19 kB gzip), same hash. No Leva or playground code in `dist/` | session output |
| 2026-12-01 | (playground, V03.9) | DEV-2 Dell, Chrome headless with Iris Xe (D3D11), dev server | scripted FPS reading, single and A/B split | 60 fps (vsync cap) in both; 15 / 30 draw calls; model 24,597 triangles (49,196 / 98,392 drawn incl. shadow pass); 12 textures ≈ 64 MB GPU uncompressed. Headless, not a full-screen benchmark | session output |
| 2026-12-01 | (playground, V03.9) | DEV-2 Dell, Playwright Chromium (SwiftShader), dev server | scripted interactions (14 checks) | Pass 14/14: per-control reset, A/B kept separate, split view, save preset, export JSON, reset all, preset kept after reload, load preset, broken JSON rejected, hostile preset sanitised (bad texture, colour, out-of-range number, unknown slot, HTML name shown as text), no page errors | session screenshots |
| 2026-12-01 | (unit, V03.7) | DEV-2 Dell, Vitest | `npm test` | Pass 43/43, 21 new: kind validation, registry, value/preset sanitising, reset, storage failures, ≤ 6 shared materials | `tests/unit/playground-materials.test.ts` |
| 2026-12-01 | ASSET-05, PERF-05 (V03.6) | DEV-2 Dell, Blender 5.2.5 | `check_budget` (house-detailed), `validate:glb` | **Fail:** LOD0 with UVs 1,692,272 bytes vs 1,048,576 (24,597 tris pass). Blender's built-in Draco copy 254,656 bytes passes (reference only, not adopted). Meshopt result waits on V03.5 approval. Validator 0 errors, 0 warnings | `docs/benchmarks/v03-compression-tools.md` |
| 2026-12-01 | ASSET-06 (V03.3) | DEV-2 Dell, Blender 5.2.5 | build twice, `stats.py` | Pass: identical hashes (`cd949d37c61c4b2d`). Far file unchanged from V02 (`3f85de881b8d883f`); LOD0 hash changed only because UVs were added (geometry and 24,597 tris unchanged) | session output |
| 2026-12-01 | VIS-05 (V03.3, V03.4) | Blender Cycles, 16 samples, six views | `render.py` without and with `--textured` | Timber grain runs along the beams; no stretching seen. First textured render: the stacked-stone wall texture doubled the joints inside each modelled stone, so stone and slate now use a plain rock surface; stone brightened to keep the light-stone/dark-timber contrast. Pending user review | `docs/renders/v03-before/`, `docs/renders/v03-after/` |
| 2026-12-01 | VIS-05 support (V03.3) | DEV-2 Dell, Python 3.10 | `npm run test:blender` | Pass 7/7: flat faces worst stretch 0.18%; 1,873 deliberately uneven stone faces shorten an edge by up to 11.8% (depth cannot show in a flat texture) | `tools/blender/test_uv.py` |
| 2026-12-01 | ASSET-01, ASSET-02, ASSET-04 (V03.1, V03.2) | DEV-2 Dell, Python 3.10 | `fetch.py --snapshots`, `process.py`, `manifest.py`, `check_assets.py --write-attribution` | Pass: 33 textures (11 sets × colour/normal/ORM), all 1024×1024 JPEG, largest 801 KB; CC0-1.0; licence PDFs saved; asset pages state "CC0 1.0 Universal". Colour means unchanged after processing (0.417 → 0.418) | `public/assets/assets.manifest.json` |
| 2026-12-01 | VEG-01 | DEV-2 Dell, Chrome 158 (Iris Xe) | `node tools/bench/run.mjs trees` (visual part) + `npx playwright test` | Pass: 0.0000–0.0013% of pixels visibly changed in 4 views (largest single-pixel change at edges); 8/8 baselines pass without updating; 24/24 unit tests including exact matrix match | `docs/benchmarks/trees-results.json` |
| 2026-12-01 | PERF-02, PERF-03 (trees) | DEV-2 Dell, mains for the first 18 runs, **battery for the last 6** (all slowed 2–3×) | 24 runs, old and instanced trees alternating, two rounds | Draw calls: tour view 935 → 529, walking 230 → 104. Render-call time lower in 12/12 pairs; frame time lower in 10/12 (one outlier, one tie). 60 Hz tour view late frames 14.7% → 1.9% and 11.7% → 3.4%. **PERF-02 still fails** (529 calls > 300) | `docs/benchmarks/house-lod-report.md` |
| 2026-11-30 | LOD-02 (after fix) | DEV-2 Dell, Chrome | `node tools/bench/run.mjs visual`, glowing-pixel count in each half | 25 m switch: window glow area 1,073 vs 1,089 px (was about 1.8×). 55 m switch: distant windows 2.4× the glowing area by a strict threshold, same average colour; 2.3% of pixels change. Fixed by window bars, frames and pillars as shapes; LOD0 hash unchanged | `docs/benchmarks/images/` (local) |
| 2026-11-30 | PERF-02, PERF-03 (houses), PERF-05 | DEV-2 Dell, Chrome 158 visible, Iris Xe, mains, Balanced, 33 other Chrome processes | `node tools/bench/run.mjs bench` (28 runs) | 40 houses with LOD alone: 325 / 302 fps uncapped, 60 fps capped, 37–42 draw calls. Town today: 145 / 79 fps, 938 draw calls in the tour view, 29.5% late frames at 60 Hz (fails PERF-02 ≤ 250 calls, not caused by houses). Tour-view repeat varied 47 vs 63 fps. Phone not tested | `docs/benchmarks/house-lod-report.md` |
| 2026-11-30 | LOD-01 | DEV-2 Dell, Vitest | `npm test` | Pass: 22/22, including frame-by-frame match with `THREE.LOD` | `tests/unit/bench-logic.test.ts` |
| 2026-11-30 | LOD-02 | DEV-2 Dell, Chrome | `node tools/bench/run.mjs visual` | 2.8% (25 m) and 2.3% (55 m) of pixels change in town light; LOD1 windows visibly brighter. Still images only | `docs/benchmarks/images/` |
| 2026-11-30 | ASSET-05, ASSET-06 (house_2f_a, option A) | DEV-2 Dell, Blender 5.2.5 | `check_budget` on both GLBs, build twice, validator, `npm run test:audit` | LOD0: 24,597 tris pass (limit 25,000); **1,307,124 bytes fail** the 1,048,576 target, to be rechecked after compression (V03.6). LOD1: 7,664 tris and 397 KB, within the standard building budget. Identical hashes; 0 errors, 0 warnings; 18/18 audit tests | `tools/audit/budgets.json` |
| 2026-11-30 | VIS-05 (LOD1) | Blender Cycles, 8 samples | six views | First render showed black strips at the base corners (overlapping surfaces); fixed, rear view rechecked; LOD0 hash unchanged. Distance appearance and version switching not tested | `docs/renders/v02-lod1/` |
| 2026-11-30 | ASSET-05, ASSET-06 (house_2f_a v2) | DEV-2 Dell, Blender 5.2.5 | build twice, stats, validator | **Fail on budget:** LOD0 24,597 tris (limit 12,000), 1,276 KB (limit 1,048 KB) untextured. LOD1 7,664. Pass: identical hashes; 0 errors, 0 warnings | `docs/renders/v02/` |
| 2026-11-30 | ASSET-05, ASSET-06 (house_2f_a) | DEV-2 Dell, Blender 5.2.5 | build twice, `stats.py`, `validate:glb` | Pass: LOD0 11,994 tris (limit 12,000), 639 KB untextured; LOD1 4,356 (36%); identical hashes; 0 errors, 0 warnings | `tools/blender/` |
| 2026-11-30 | VIS-05 | Blender Cycles renders | six views | Pending user review. First render had holes in the rear walls (face-culling bug), fixed and confirmed in the new rear view | `docs/renders/v02/` |
| 2026-11-30 | ASSET-05 (format check, test cube) | DEV-2 Dell, gltf-validator 2.0.0-dev.3.10 | `npm run validate:glb` on the cube and on a truncated copy | Pass: cube 0 errors, 0 warnings; broken copy rejected (exit 1). `npm run check` passes | session output |
| 2026-11-30 | ASSET-06 (test cube) | DEV-2 Dell, Blender 5.2.5 LTS | `tools/blender/run.py hello.py` twice, SHA-256 compare | Pass: identical files; our reader finds 12 triangles; a crashing script exits 1. Official glTF validator not run yet | session output |
| 2026-11-30 | G1 gate (REG-01…03, ASSET-01…03) | DEV-2 Dell | `git clone` → `npm ci` → `npm run check`; `npx playwright test` in the working copy | Pass: clean-clone check exit 0; 10/10 browser tests, 8/8 views within 1%. FPS not part of G1 baseline (no measurement yet) | session output |
| 2026-11-30 | ASSET-01, ASSET-02, ASSET-03 | DEV-2 Dell, Python 3.10 | `npm run test:audit` and `npm run audit:assets` | Pass: 17/17 fixture tests; real manifest (0 assets) has 0 problems | `tools/audit/` |
| 2026-11-30 | PERF-05, ASSET-04, ASSET-05 (checker only) | same | fixture tests | The checker rejects over-budget fixtures. No real assets exist yet, so asset compliance is untested | same |
| 2026-11-30 | F04.6 | DEV-2 Dell, fresh venv | `pip install -r tools/requirements.txt`, then the audit | Pass | session output |
| 2026-11-30 | LOC-01, LOC-02, LOC-03 | DEV-2 Dell, Vitest | `npm run check` (build, lint, tests) | Pass: 17/17 unit tests | `tests/unit/locations.test.ts` |
| 2026-11-30 | REG-02 | DEV-2 Dell, Playwright (SwiftShader) | `npx playwright test` after F03 | Pass: 8/8 views within 1% (baselines not updated), 10/10 browser tests | `tests/e2e/` |
| 2026-11-30 | A11Y-01 (settings only), A11Y-03 (setting only) | DEV-2 Dell, Playwright | `tests/e2e/settings.spec.ts` | Partial pass: keyboard use and persistence work. No axe scan; tour stop and OS preference not automatically tested | same |
| 2026-11-30 | F03.7 | DEV-2 Dell | Dev server screenshot; searched `dist/` for the overlay | Pass: overlay shows in dev; not in the production build | session screenshot |
| 2026-11-30 | REG-03 | DEV-2 Dell, clean copy of the working tree in a temp dir | `npm ci && npm run build && npm test` | Pass | session output |
| 2026-11-30 | REG-02 | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npm run test:e2e` after the `App.tsx` split | First run: Fail, 6–10% of pixels shifted because `index.css` had been removed. Fixed by restoring it. Re-run: **Pass, 8/8 views within 1%** | `tests/baseline/*.png` |
| 2026-11-30 | REG-01 | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npx playwright test --update-snapshots` + verification run | Pass: 8 views captured, non-blank (variance > 15), reproducible | `tests/baseline/` |
| 2026-11-30 | (unit) | DEV-2 Dell, Vitest 5.1.2 | `npm test` | Pass: 6/6 (seeded random, collision) | `tests/unit/collision.test.ts` |
| 2026-11-30 | REG-04, REG-05 | DEV-2 Dell, `npm run dev` | Manual tour and walk, checked by the user | Accepted: the user approved F02 after being asked to run this check (no itemised results; phone touch not covered, see INP-02) | user approval in session |
| 2026-11-30 | REG-03 (partial) | DEV-2 Dell, Node 26.13 | `npm run build` (in-place, not a clean clone) | Pass, exit 0 | session output |
| 2026-11-30 | REG-01 | DEV-2 Dell, headless Chrome | `chrome --headless=new --screenshot` against `vite preview` | Blocked: overlay OK, 3D canvas blank | `tests/baseline/README.md` |
| 2026-11-30 | (baseline, not a book test) | DEV-1, Node 26.13 | `npx tsc -b` / `npx oxlint` / `npx vite build` | All exit 0; bundle 1,299 KB (366 KB gzip); >500 KB chunk warning | Console output in session of 30 Nov 2026 |

## 14. Open performance uncertainties

Keep this list current; each item names how it will be resolved.

- **Phones:** nothing has run on a phone yet. Phone budgets are unknown (first test V07.7; full matrix D03).
- **Other browsers:** Safari and Firefox are untested; all results are from Chrome 158.
- **Battery power and heat:** during the tree benchmark the laptop switched to battery, which slowed everything 2–3 times. Long sessions (20–30 min) and battery use are untested.
- **Noise:** the tour view varies by up to a third between identical runs. The user's own Chrome (29–33 processes) was open. Only paired, alternating runs are reliable comparisons.
- **Camera paths:** "town + N houses" runs see more of the town for bigger villages, so they mix house cost with town cost.
- **Benchmark page, not the town app:** the houses and LOD switching have not been put into the real town yet (V04). Switching was checked in still images, not while moving.
- **Missing features:** shadows, bloom, the V03 textures, terrain, more vegetation, avatars, sound and multiplayer will all add cost.
- **Compression and adaptive resolution:** only file sizes were measured; their visual impact is unverified (VIS-08 before adoption).
- **Remaining draw calls:** the tour view still makes 529 calls (budget 300), mostly from the placeholder houses and shops (one call per part), ornaments, string-light bulbs, labels and mountains.
