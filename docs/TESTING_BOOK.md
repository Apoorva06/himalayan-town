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
| CAFE-01 | International café: at most 12 × 9 m; 19 seats inside and 10 on the balcony; no table seats more than 4; five two-seat balcony tables with every seat at the rail; every seat reachable from the lane with the app's collision; the balcony entered only by its door | U | All assertions pass |
| CAFE-02 | The stream only flows downhill; its hole in the ground is a simple polygon; water seen (≥ 0.7 m of its width) from every bay seat (45 cm sill) and balcony seat, with and without snow; the path reaches the spring over the bridge | U | All assertions pass |
| CAFE-03 | The hidden spring's pool is not visible (flat top view, shrubs, rocks and the building blocking) from the bay, glass and balcony seats, the bridge, the rear door and the approaches; nobody can walk through the screen | U | 0% visible |
| CAFE-04 | No tree on the stream, its banks, the bridge path or the view corridor east | U | Pass |
| CAFE-05 | Host control: only listed areas close (the piano never); with the balcony closed the gate blocks, its seats cannot be reached and every indoor seat still can; prop spots sit on furniture | U + E | Pass |
| CAFE-06 | Material Playground café finishes: a control for every default, defaults inside their ranges, bad values clamped or rejected, export/import round trip | U | Pass |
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
| 2026-12-04 | COL-04, PERF-02 (International café: layout circulation, doorway walks, loading stalls) | DEV-2 Dell; Vitest; Python 3.10 + numpy; installed Chrome headless with GPU (D3D11), production build; **machine heavily loaded** (another session's Blender jobs at 100% CPU) | `python tools/cafe/circulation.py`; `AUDIT=1 npm test -- tests/unit/cafe-access-audit.test.ts`; `npm test -- tests/unit/move.test.ts`; `node scripts/profile-stalls.mjs` (interleaved A/B); `node scripts/diag/transmission-ab.mjs`; `node scripts/diag/program-keys.mjs`; `node scripts/diag/cpu-profile-load.mjs`; `node scripts/identify-meshes.mjs` | Layout (4 table moves, approved): with every chair occupied, the counter, fireside and centre are 1.37–1.58 m; the piano corner 1.20 m; the balcony and rear doors 1.17–1.18 m (3 cm under 1.2); every seat at least 0.93 m except 2 bay-bar stools (0.80 m between occupied stools). Front door: 18/18 walks, 0 stalled frames (was 1 stuck, 370). Stalls: shader compilation is about 65–75% of stall time (CPU profile: 81% of main-thread time waiting for shaders; React 13 ms; model decoding 8 ms on the main thread; textures about 1 s). One transmissive lantern material doubles calls and triangles (1,063 → 565, 823k → 426k). Shader warm-up: 0 new programs while turning (52 → 52); after the town appears, shader time in frames 2.3–2.4 s → 0–0.4 s, worst frame 1.2–2.2 s → 0.15–0.28 s. True cold-cache numbers are not reliable: the Windows driver keeps its own shader cache across browser profiles | `docs/cafe/v7/`, `docs/perf/LOADING_STALLS.md`, `docs/perf/stalls/`, `docs/perf/UNNAMED_MESHES.md` |
| 2026-12-04 | (full suite) | DEV-2 Dell, Node 26.13 | `npm test`; `npm run build`; `npm run lint`; `python tools/audit/check_assets.py` | Unit 220/220 ✅, build ✅, lint 0 errors (37 warnings, mostly other sessions' preview tools) ✅, asset audit 0 ✅ | session output |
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

## 13. Results log

Add newest entries first. One row per test run.

| Date | Test ID | Environment | Command / procedure | Result | Evidence |
|---|---|---|---|---|---|
| 2026-12-05 | VIS-05, PERF-02, COL-04 (Letter House, fabric and chair correction; approved) | DEV-2 Dell, Playwright Chromium (SwiftShader), Blender 5.2 | `export_fabrics.py` (cloth simulation), `shoot.mjs`, `walk_check.mjs`, `npm test -- tests/unit/chitthiGhar.test.ts`, `check_assets.py` | Unit 9/9, walk 3/3, build pass, audit 0 problems. Interior from the door 152 calls, about 322k triangles. User approved 5 Dec 2026 | `docs/chitti_ghar/renders/pass5-after/` |
| 2026-12-04 | PERF-02, COL-04, VIS-05 (Letter House, fourth pass) | DEV-2 Dell, Playwright Chromium (SwiftShader), `tools/chitthi-preview` | `shoot.mjs` before/after (dusk, day, twilight), `stats.mjs`, `walk_check.mjs`, `chitti_ghar_plan.py`, `npm test -- tests/unit/chitthiGhar.test.ts` | Unit 8/8 (2 new), plan 16/16, walk 3/3, build pass. Draw calls flat (interior 134 → 136), triangles +10–20% (interior 209k → 233k). Pending user review | `docs/chitti_ghar/renders/pass4-before/`, `pass4-after/` |
| 2026-12-04 | PERF-02, COL-04, VIS-05 (Letter House, third pass) | DEV-2 Dell, Playwright Chromium (SwiftShader), `tools/chitthi-preview`; machine heavily loaded (Blender at 100% CPU) | `stats.mjs` (waits until numbers settle; full / house / surroundings), `walk_check.mjs`, `shoot.mjs` (town, twilight, day), `chitti_ghar_plan.py`, `chitthiGhar.test.ts` | From the market 555 → 179 calls, 586k → 131k triangles; close exterior 414 → 153, 550k → 231k; interior 310 → 122, 560k → 200k (main cause: transmission glass on the shared lantern model, which re-renders all opaque objects). Walk routes 3/3, plan 16/16, unit 6/6. Build time in code about 6.6 s under load (to measure idle) | `docs/chitti_ghar/renders/stats-*.json`, `docs/chitti_ghar/BUILD_REPORT.md` |
| 2026-12-02 | VIS-05, COL-04 (Letter House refinement; human scale) | DEV-2 Dell, Vitest 5.1.2, Playwright Chromium (SwiftShader), `tools/chitthi-preview` | `npm test`; `walk_check.mjs`; `shoot.mjs` (town light and `light=twilight`) | Pass: 157/157 unit, including the new 1.75 m standing-adult check (door 2.30 m, beams about 2.46 m, porch lantern raised to 1.97 m, desk 0.76 m, seat 0.46 m); walk check unchanged (stops at the visitor chairs at x = 0.18); renders with no page errors. Merged geometry now about 204k triangles (was 125k) | `docs/chitti_ghar/BUILD_REPORT.md`, `docs/chitti_ghar/renders/` |
| 2026-12-02 | LOC-01, COL-04, VIS-05 (The Letter House — Chitthi Ghar) | DEV-2 Dell, Python 3.10, Vitest 5.1.2, Playwright Chromium (SwiftShader), preview server `tools/chitthi-preview` | `python tools/chitti_ghar/chitti_ghar_plan.py`; `npm test`; `node tools/chitthi-preview/walk_check.mjs`; `node tools/chitthi-preview/shoot.mjs` | Pass: plan 14/14; unit 142/142 (6 new in `chitthiGhar.test.ts`: seats reachable with the real colliders, entrance faces the tree, writing corner faces north, board faces the street mouth, exact Hindi/English texts); walk check from 9 m outside goes through the door and stops at the visitor chairs; 13 renders with no page errors. Writer is a placeholder; frame rates not measured (headless SwiftShader) | `docs/chitti_ghar/BUILD_REPORT.md`, `docs/chitti_ghar/renders/` |
| 2026-12-03 | CAM-01, PERF-02, VIS-05 (Mountain Table completion check) | DEV-2 Dell; Vitest; Python; Chrome with GPU (D3D11); Playwright Chromium | `npm test` (camera, avatar share, build); `python tools/cafe/mountain_table_plan.py`; `node scripts/walkthrough-mountain-table.mjs`; `node scripts/fps-mountain-table.mjs` (now counts draw calls and triangles); `npx playwright test` mountain-table, settings, smoke | Pass. Camera keeps clear of 5 lamps, 2 name boards, dresser, shelves, chimney (tested against the built lamps). Avatar 8.6% of the screen median indoors (was 11.5%), hidden in 3% of views. Plan checks 9/9 (PLAYER_R 0.3, changed jointly with the International café session). Walkthrough 71 frames: 0 over 60% dark, 0 clipped, no page errors. Browser 4/4. Light: saturation −9 to −13%, warm cast −8 to −15%. Draw calls 142–706 in the café views, 1,564 for the tour; **frame rate not reliable** (CPU 97–100% from other sessions) | `docs/cafe/MOUNTAIN_TABLE_VISUALS.md` (completion check), `docs/cafe/screenshots/review-3/`, `docs/cafe/walkthrough-after/` |
| 2026-12-03 | CAM-01 (town camera: close, first person, overhead), PERF-02 (camera cost) | DEV-2 Dell, Vitest | `npm test` (new `tests/unit/camera-rig.test.ts`) | Pass 168/168 unit. Camera rig: the roof is hidden only in the overhead view indoors; first-person eye at 1.63 m; from every free spot inside The Mountain Table (0.4 m grid, 8 headings) the close and first-person cameras stay inside the room under the beams; walking in and out of the door and round all four outside walls in all three views never puts the camera inside a wall, roof or ceiling; turning on the spot against each outside wall stays outside. Cost under 0.1 ms per frame | `tests/unit/camera-rig.test.ts` |
| 2026-12-03 | CAM-01 (walkthrough, before/after) | DEV-2 Dell, installed Chrome headless with GPU (D3D11), 1280×720 | `node scripts/walkthrough-mountain-table.mjs docs/cafe/walkthrough-after` (steers by position in test mode) | **Pass.** Before: 2 frames 93–97% dark at 66–67 s (camera inside the side wall). After: 0 of 67 frames at that level over the whole route (in, fireside, first person, look up, overhead, close, out, along the front and the north wall, round the back corner); 7 frames 60–66% dark, each saved and checked by eye: ordinary dim doorway views. Found and fixed during the run: one frame from inside the roof on switching to overhead (roof hidden a frame late; player and camera now update first). No page errors | `docs/cafe/walkthrough-after/`, `docs/cafe/walkthrough-before/` |
| 2026-12-03 | Mountain Table, settings, smoke | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npx playwright test` on those three files | Pass 4/4 with the new camera | session output |
| 2026-12-04 | CAM-01, CAM-02 (T1 smooth camera) | DEV-2 Dell, Vitest | `npm test` on the camera, avatar-share, follow-camera, venue-detail and Mountain Table build files | **Pass 50/50.** New `tests/unit/camera-transitions.test.ts`: every door of both cafés, straight and ±20°, in and out at 30 fps: ≤ 0.78 m camera-distance change per ¼ s, 0 falls into the head, 0 flicker, move-out eased < 0.2 m/frame. Turning on the spot beside doors: ≤ 1.07 m per ¼ s; wedged against a door post: up to 6 frames at the eyes (avatar hidden), reported. Avatar share 8.1 % median, 13.9 % p90. (Full suite: one International café light-map test timed out under 100 % CPU and passes alone) | `tests/unit/camera-transitions.test.ts` |
| 2026-12-04 | CAM-01 (walkthroughs on the T1+T2 build) | DEV-2 Dell, installed Chrome headless, GPU (D3D11) | `node scripts/walkthrough-mountain-table.mjs docs/cafe/walkthrough-t1`; International café: fd session's `walkthrough-international-cafe.mjs` (docs/cafe/v7/walkthrough) | **Pass.** Mountain Table: 98 frames, 0 clipped; 2 flagged at 61–62 % dark, checked by eye: the dark timber room on the way out (false alarm). International café: 0 falls into the head (was 3.41 → 0 m on every entry); distance changes > 0.6 m per sample 26 → 22; 5 flagged frames all false alarms; stuck 0 | `docs/cafe/walkthrough-t1/`, `docs/cafe/v7/walkthrough/` |
| 2026-12-04 | PERF-03, VIS-06 (T2 far-away interior detail) | DEV-2 Dell, Iris Xe, Chrome D3D11, 1600×900 | Vitest `venue-detail.test.ts`; `node scripts/perf-venue-detail.mjs`; `node scripts/calibrate-window-cards.mjs` | **Pass 7/7 unit** (dead band never flips at 18–21 m, interior hidden only once cards opaque, always full inside, data consistent). Same spots before → after: 886–1,102 → 377–491 draw calls, 748–831k → 190–232k triangles, 10–16 → 60 fps (vsync cap; machine loaded during before); glass fix alone 471–585 calls. Walk between cafés: worst frame 548 → 49 ms, p95 29.6 → 18.8 ms. Shader programs 76 → 52. Card colour within a few levels of the interior average | `docs/perf/venue-detail/` |
| 2026-12-04 | MOV-01, VIS-02 (International café: balcony re-entry judder and chair flicker, reported by the user) | DEV-2 Dell, installed Chrome headless, GPU (D3D11); Vitest | `node scripts/diag/balcony-return.mjs` (frame trace walking in from the balcony); `npm test` (move, access audit with `AUDIT=1`); `python tools/audit/zfight_scan.py --app-only --app <export> --self` on `window.__meshTriangles('international-cafe')` | **Pass.** Judder: was stopped 29 + 12 frames at the balcony door post with W held (1 mm sideways creep into the corner); now 0 stalls, 7–8 cm per frame through the door. `move.test.ts` 7/7 (2 new); front door 18/18 walks, 0 stalled frames (the audit now fails on any stuck walk; it caught a first fix that broke one diagonal). Chair flicker: 111 flush same-plane overlaps on the chairs (back posts flush with the back panel and legs) → 0; remaining scan entries 3–5 mm apart. Unit 222/222, build, lint 0 errors, asset audit 0 | `docs/cafe/v6/UX_AUDIT.md` M10, F8 |
| 2026-12-04 | VIS-05, PERF-02 (International café: sitting-room prototype, round 1) | DEV-2 Dell, Iris Xe, installed Chrome headless (D3D11), 1600×900; isolated preview `tools/cafe-preview` | `node tools/cafe-preview/shoot.mjs docs/cafe/v8/round1`; `python tools/audit/check_assets.py`; `npm test`; `npm run lint` | **Visual: for the user's review (not a pass).** Six fixed eye-level views rendered and set against the reference images (`docs/cafe/v8/round1/index.html`). Measured whole frame: 86–153 draw calls, 221k–397k triangles (over the proposed 120k: shared library props), 105–123 textures, 34–41 shader programs; median frame 16.7 ms (60 Hz cap) in all six; 95th percentile 17–136 ms and worst frames up to 0.86 s depending on CPU load from other sessions (43–97%). Asset audit 0 problems (5 over-budget models simplified or replaced); unit 231/231; lint 0 errors | `docs/cafe/v8/round1/`, `docs/cafe/v8/ASSET_TABLE.md` |
| 2026-12-05 | VIS-05, PERF-02 (International café prototype: coffee counter, Sketchfab models) | DEV-2 Dell, Iris Xe, installed Chrome headless (D3D11), 1600×900; `tools/cafe-preview`; other sessions loading the CPU | `node tools/cafe-preview/shoot.mjs docs/cafe/v8/round1`; `npx vitest run` (café tests); `python tools/audit/check_assets.py` | **Visual: for the user's review (user: "looks better", 5 Dec).** 83–159 draw calls, 223k–392k triangles; median 16.7–28 ms under load, worst frames 1–8 s on first sight of new models (no shader warm-up in the preview). Café tests 61/61; café assets pass the audit (4 failures are another session's curtains) | `docs/cafe/v8/round1/` |
| 2026-12-02 | LOC-01, COL-04, A11Y (Mountain Table, second review) | DEV-2 Dell, Vitest; Python; Playwright Chromium (SwiftShader) | `npm test`; `python tools/cafe/mountain_table_plan.py`; `npx playwright test mountain-table settings smoke` | Pass: 157/157 unit, plan checks 9/9, e2e 4/4. New: every seat reachable with 22 seated adults and 1.1 m aisles to every area (first fireside circle failed: 9 of 22 seats cut off; fixed by a layout search), door 2.38 m and beams 2.65 m clear a 1.9 m adult, low lamps only over tables or the counter, table heights, conversation circle, Nearby line (3 tests), settings default. Other sessions' tests timed out once under load and passed alone (57/57) | `tests/unit/mountainTable*.test.ts`, `tests/unit/places-nearby.test.ts`, `docs/cafe/screenshots/review-2/` |
| 2026-12-02 | PERF-02 (Mountain Table, second review) | DEV-2 Dell, Chrome headless, Iris Xe, 1600×900; other sessions loading the machine | `scripts/fps-mountain-table.mjs` twice per view | **Not reliable:** interior 13.5 / 20.7 fps, entrance 20.6 / 30.5, town overview 19.0 / 34.9 (the overview barely changed, so the swing is the machine). Measured cost added this round: procedural 112,886 triangles (+about 3,000), models 205,302 (+13,000), 7 more small textures | `docs/cafe/MOUNTAIN_TABLE_VISUALS.md` |
| 2026-12-02 | ASSET-01, ASSET-02, ASSET-05 (Mountain Table models) | DEV-2 Dell, Python 3.10, Node 26 | `tools/models/fetch.py --snapshots`, `process.mjs`, `manifest.py`, `check_assets.py --write-attribution` | Pass: 18 Poly Haven models (CC0) downloaded with MD5 checks, 19 licence snapshots saved; 1.8 MB shipped; one model (wicker basket, 16,716 triangles) failed the 12,000-triangle prop budget at first and was reduced to 2,862; audit 0 problems. World map texture registered as own work (public-domain Natural Earth data) | `tools/models/stats.json`, `public/assets/assets.manifest.json` |
| 2026-12-02 | LOC-01, COL-04, PERF-02 (Mountain Table refinement) | DEV-2 Dell, Vitest; Python | `npm test`; `python tools/cafe/mountain_table_plan.py` | Pass 134/134 unit (new: model files and manifest, a model on every model seat, fit scaling, cost budgets); plan checks 7/7 with the new firewood stack and log basket; procedural 2,550 pieces → 93 meshes, about 110,000 triangles; models 38 placed, 192,060 triangles. Soft roof snow: a missing coordinate put every vertex on one line (bare roof, grey sheet under the sign); fixed, with `tests/unit/mountainTable-shapes.test.ts`. Two other sessions' tests (forest, International café) timed out once under load and passed when re-run (51/51) | `tests/unit/mountainTable*.test.ts` |
| 2026-12-02 | PERF-02 (Mountain Table, frame rate) | DEV-2 Dell, Chrome headless with Iris Xe (D3D11), 1600×900; **other sessions rendering on the same GPU at the same time** | `scripts/fps-mountain-table.mjs`, paired A/B runs | **Not reliable.** Same view swung 9–54 fps; the unchanged town overview swung 5–24 fps. Held up in direct comparisons: the playground surface shader held the interior at 14 fps vs 56 fps with standard materials (café switched to standard materials); full café interior 52–54 fps when the machine was quieter. Needs a quiet-machine run | `docs/cafe/MOUNTAIN_TABLE_VISUALS.md` |
| 2026-12-02 | CAFE-01 … CAFE-06, COL-04, NAV-06 (International café) | DEV-2 Dell, Vitest 5.1.2 | `npm test` | Pass 130/130 (76 before; 54 new in `internationalCafe.test.ts` and `cafe-extras.test.ts`). Found and fixed on the way: the bridge lane was only 0.38 m between the rails (widened to 1.8 m); the old spring test position was inside the new screen (moved); shrubs had no collision (added) | `tests/unit/` |
| 2026-12-02 | CAFE-05 (browser), smoke (International café) | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npx playwright test tests/e2e/international-cafe.spec.ts` | Pass 3/3: walks in through the open door and is announced inside; balcony view renders; host switch in Settings, no piano switch | `tests/e2e/international-cafe.spec.ts` |
| 2026-12-02 | REG-02 (after the International café) | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npm run test:e2e` | 10 pass, 6 differ. `cafe` (12%) and `spring` (39%) changed because of the approved café: re-captured with `--update-snapshots` and reviewed. `tour` 3%, `entrance` 2%, `lane` 2%, `square-stage` 6%: the differences sit on The Mountain Table and its labels (W05b, separate work in progress), so **not re-captured** | `test-results/`, `tests/baseline/cafe.png`, `spring.png` |
| 2026-12-02 | playground gate, settings, smoke, The Mountain Table | DEV-2 Dell, Playwright | `npx playwright test` on those four files | Pass 5/5 (the production build still ignores `?playground=1`) | session output |
| 2026-12-02 | W05.10 mountain view, VIS (International café) | DEV-2 Dell, `vite preview` + fixed cameras | `node scripts/shoot-international-cafe.mjs` | Peaks visible from a balcony seat over the cleared corridor (placeholder cone mountains, flat ground). 11 fixed views and 4 walking views reviewed | `docs/cafe/screenshots/international-cafe/` |
| 2026-12-02 | CAFE-06 (browser) | DEV-2 Dell, `vite` dev server | `node scripts/shoot-playground-cafe.mjs` | Café subject renders in the Material Playground; edits to glass glow, water colour and floor colour show live; hide-roof works; no page errors | `docs/cafe/screenshots/playground/` |
| 2026-12-02 | LOC-01, COL-04 (The Mountain Table) | DEV-2 Dell, Vitest | `npm test` | Pass 76/76 (65 before; 11 new). From the doorstep, using the app's own `blocked()`, the avatar reaches within 1.0 m of all 22 seats with every seat taken; 8 anchors present; half-circle armchairs (radius 1.35 m, 116°, facing error 0°); open floor inside the entrance has no furniture and 4.4 m² walkable; walls block, doorway passes; the building overlaps no other collider; location `cafes` is The Mountain Table at (14, 10) facing west | `tests/unit/mountainTable.test.ts` |
| 2026-12-02 | PERF-02 (structure pass, The Mountain Table) | DEV-2 Dell, Vitest (geometry only, no GPU) | `tests/unit/mountainTable-build.test.ts` | 605 pieces merge into 51 meshes (+ 3 boards, 5 rugs, 2 lantern sprites, 2 real lights), about 14,000 triangles. Provisional limit raised from my guess of 45 to 60 meshes because each of the four walls stays separate for the indoor cutaway. **No frame-rate or phone measurement yet** | `tests/unit/mountainTable-build.test.ts` |
| 2026-12-02 | CAM-01 (indoor), COL-04 | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npx playwright test mountain-table smoke settings` | Pass 4/4: walking from the doorstep inside is announced as "The Mountain Table"; pushing into the north wall keeps the avatar inside; scene not blank, no page errors. Indoor camera and roof hiding checked in screenshots, not by an automated assertion | `tests/e2e/mountain-table.spec.ts`, `docs/cafe/screenshots/` |
| 2026-12-02 | REG-02 (after adding the café) | DEV-2 Dell, Playwright Chromium (SwiftShader) | `npx playwright test` | 10 of 13 pass. **3 baseline views differ by about 2% of pixels: entrance, lane, square-stage**, because the café is now in view. With the café switched off, entrance and lane pass again, so the café is the only cause. Baselines **not** updated; waiting for the user's approval of the look | `test-results/` |
| 2026-12-02 | VIS-05 (The Mountain Table, structure pass) | DEV-2 Dell, Chromium (SwiftShader), fixed cameras and walking camera | `node scripts/shoot-mountain-table.mjs` | 11 screenshots (front, corner, porch, from above, fireside, table, counter, door, three walking views). Pending user review | `docs/cafe/screenshots/` |
| 2026-12-02 | (plan checks, The Mountain Table) | DEV-2 Dell, Python 3.10 | `python tools/cafe/mountain_table_plan.py` | Pass 7/7, read from `src/world/config/mountainTable.json` | `docs/cafe/MOUNTAIN_TABLE_PLAN.md` |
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
