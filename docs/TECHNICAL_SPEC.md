# Technical Specification — Himalayan Virtual Town

Version 0.1 (draft for review) • 30 November 2026 • Status: **Stack approved for Phase A (30 Nov 2026); each new dependency validated before install.**

This document covers *how* we build what `docs/PRODUCT_SPEC.md` describes. Status labels:
- **Adopted**: already in the project.
- **Proposed**: the recommendation, pending your approval.
- **Deferred**: needed in a later phase.
- **Validate**: decide only after the named test or spike.

Constraint summary:
- Zero spend on software, assets and services.
- Free and commercially usable assets only.
- Custom Himalayan architecture built in Blender + Python.
- Textures from Poly Haven and ambientCG.
- Avatars evaluated between MakeHuman and Mixamo.
- Adrak-kutna (ginger-crushing) sound in the café, tested for naturalness, frequency and volume.

---

## 1. Starting point: the existing prototype

| Item | Current state (inspected 30 Nov 2026) |
|---|---|
| Location | `himalayan-town/`, a Vite React-TS template. **Not a git repository.** |
| Code | One file, `src/App.tsx` (866 lines): Kath-Kuni houses, open-front shops, tree, stage, two bonfires, spring, ~170 deodars, mountains, CPU-animated snow and Harsingar petals, billboard labels, tour/walk modes, keyboard and touch joystick, AABB + circle collision, "You are at" location readout. |
| Dependencies | `three@0.187`, `@react-three/fiber@9.8`, `@react-three/drei@10.7`, `react@19.3`, `vite@8.4`, `typescript@~7.0`, `oxlint`. Node 26.13, npm 11.20. |
| Health | `tsc -b` passes. `oxlint` exits 0. `vite build` passes, with a 1.30 MB JS bundle (366 KB gzip) and a >500 KB chunk warning. |
| Missing vs Phase A | Terrain is flat (no slopes, elevated bonfire or stargazing height). No data-driven registry or route graph. No camera collision. No time-of-day arc. No audio. No asset pipeline, manifest or tests. The README is still the Vite template. |
| Leftovers | `src/App.css`, `src/assets/{hero.png,react.svg,vite.svg}` are unused. (`src/index.css` is NOT a leftover: it sets full-height, zero-margin layout.) The page title is "himalayan-town". |
| Tools on machine | Python 3.10.8 and Git 2.47 are installed. **Blender is not installed.** |

**Preservation rule.** The prototype is the regression baseline. The first engineering step is `git init` plus a baseline commit, then baseline screenshots (TESTING_BOOK `REG-01`). After that comes a behaviour-preserving split of `App.tsx` into modules (§4). Feature work starts only after that.

---

## 2. Engineering principles

1. **Walkable world first.** Do not add backend complexity before Phase C.
2. **Data-driven world.** Locations, routes, sound zones, colliders and asset references come from config, and components render that config.
3. **Pure logic, thin rendering.** Collision, terrain height, routing, audio mixing and sound scheduling are pure TypeScript functions that can be unit-tested in Node without WebGL or Web Audio.
4. **Per-frame state lives outside React.** Player and input state stay in mutable refs or module objects. React re-renders only for UI.
5. **Every asset has provenance.** No file is added without a manifest entry, and an automated audit enforces this.
6. **Measure, don't claim.** Performance numbers come from real devices, as described in the TESTING_BOOK.

---

## 3. Technology choices by function

Every item below is free. Licences were checked against each project's published licence; re-check at the moment of adoption.

| Function | Choice | Licence | Status | Notes / alternatives considered |
|---|---|---|---|---|
| Language / build | TypeScript + Vite | Apache-2 / MIT | Adopted | — |
| UI framework | React 19 | MIT | Adopted | — |
| 3D engine | Three.js | MIT | Adopted | Babylon.js is capable but would mean a rewrite. Not justified. |
| React ↔ Three | @react-three/fiber | MIT | Adopted | — |
| 3D helpers | @react-three/drei (Sky, Text, Billboard, Instances, useGLTF, KTX2, Detailed/LOD, AdaptiveDpr) | MIT | Adopted | — |
| App/UI state | zustand | MIT | Proposed | Same ecosystem (pmndrs). Holds settings, mode, quality tier, audio volumes. Not used for per-frame data. |
| Collision / movement | Custom kinematic controller: 2D (XZ) colliders + `heightAt(x,z)` terrain sampling + spatial-hash broadphase | own | Proposed | Extends the current code. @react-three/rapier (MIT, Rapier Apache-2) is **Deferred / Validate** in Phase B, when sitting, stairs, interiors or physics props need it. |
| Terrain noise | `simplex-noise` | MIT | Proposed | Or a 30-line value-noise function. Either works. |
| Route guidance | Own A* over a route graph | own | Proposed | Around 60 lines, so no dependency is needed. `ngraph.path` (MIT) is the fallback. |
| Post-processing | @react-three/postprocessing (bloom for windows, lanterns and fire) | MIT | Proposed, High tier only | Turned off on Low/Medium. |
| 3D text / signs | drei `<Text>` (troika) with **self-hosted** fonts | MIT + OFL | Proposed change | By default troika fetches a font over the network, so we self-host instead. Fonts: **Kalam** (Latin + Devanagari handwriting, OFL) for shop signs; **Noto Sans / Noto Sans Devanagari** (OFL) for UI. |
| Audio | Native **Web Audio API** + own `AudioEngine` (buses, zones, PannerNode sources, schedulers) | browser | Proposed | Howler.js (MIT) was considered but isn't needed: we need bus routing, zone mixing and spatial panning, which Web Audio provides directly. |
| Model loading | `GLTFLoader` + Meshopt/Draco decoders + `KTX2Loader` (Basis transcoder self-hosted under `public/decoders/`) | MIT / Apache-2 | Proposed | Self-hosting avoids CDN dependencies. |
| Asset optimisation (CLI) | `@gltf-transform/cli` 4.5.1 (meshopt, KTX2) + **KTX-Software 4.4.2 `toktx`** | MIT / Apache-2 | Adopted 1 Dec 2026 (user approval; devDependency) | toktx extracted to a per-user folder (the installer needs admin). Settings in `src/world/config/compression.json`; choice in `docs/benchmarks/v03-compression-report.md`. |
| Architecture authoring | **Blender** (latest LTS, headless) + Python generator scripts | GPL (tool only; our outputs are ours) | Proposed | Install needed. See §7. |
| Textures | **Poly Haven, ambientCG** | CC0 | Proposed | See §10. |
| Avatars | **MakeHuman (MPFB2 for Blender) + Mixamo** hybrid | CC0 assets / Adobe terms | **Validate** (spike AV-1) | See §8. |
| Audio editing | Audacity | GPL (tool only) | Proposed | Trimming, noise reduction, fades. |
| Audio transcoding | ffmpeg | LGPL/GPL (tool only) | Proposed | WAV → Opus (`.webm`) + MP3 fallback. |
| Audio analysis | Python: `numpy`, `scipy`, `soundfile`, `pyloudnorm` | BSD/MIT | Proposed | Loudness (LUFS), peak and spectrum checks. Plays to your Python strengths. |
| Asset audit | Python: `Pillow`, `pygltflib` + own `check_assets.py` | HPND/MIT | Proposed | Checks the manifest, licence allowlist, sizes and triangle counts. |
| Unit tests | Vitest | MIT | Proposed | Shares Vite config. |
| Browser tests | Playwright (Chromium/Firefox/WebKit) | Apache-2 | Proposed | Smoke tests, screenshots, scripted walks, FPS sampling. |
| Perf overlay (dev) | `r3f-perf` or `stats-gl` | MIT | Proposed | Dev builds only. |
| Material Playground GUI (dev) | **Leva** 0.10.1 | MIT | Adopted 1 Dec 2026 (user approval) | ~677 KB unpacked; peer React 18/19; brings zustand v3, @stitches/react, Radix. Loaded only by the lazy `/?playground=1` route on the dev server; production builds drop it. Bound through a schema adapter (`src/playground/gui/`), so it can be swapped. |
| Lint | oxlint | MIT | Adopted | — |
| Version control | Git (local; GitHub free optional) | — | **Proposed, first step** | — |
| Static hosting (later) | GitHub Pages / Cloudflare Pages / Netlify free tier | free tier | Deferred | Not needed for local Phase A. |
| Multiplayer (Phase C) | Colyseus (self-hosted) | MIT | Deferred | Server-authoritative rooms. |
| Voice / live audio (Phase C) | LiveKit (self-hosted server, or LiveKit Cloud free tier) | Apache-2 | Deferred | Free-tier limits must be checked against pilot size (T17). |
| Auth / DB (Phase C–D) | Supabase (free tier or self-host) | Apache-2 | Deferred | Free tier pauses idle projects. Fine for pilots. |
| Payments (Phase D) | Razorpay / Stripe (no fixed fee; per-transaction fees) | — | Deferred | Only after fulfilment is validated (spec §6). |

---

## 4. System architecture

### 4.1 Module layout (target)

This follows spec §7 and is filled in by the refactor in step A1.

```text
src/
  app/            App.tsx (shell), main.tsx, settings store, quality tiers, mode (tour/walk)
  world/
    World.tsx     composes terrain, buildings, vegetation, landmarks, lighting, weather
    terrain/      heightAt(), terrain mesh, path splat texture
    buildings/    House, Shop (procedural, current), GLB building loader (later)
    landmarks/    ChristmasTree, Stage, Bonfire, Spring, Entrance, StringLights
    vegetation/   instanced deodars, pines, rocks, ferns
    lighting/     time-of-day controller (dusk → twilight → night), sky, fog
    weather/      GPU snow, Harsingar petals
    config/       locations.ts, routes.ts, soundZones.ts, colliders.ts, assets.ts, timeOfDay.ts
  player/         avatar, controller (pure step fn), camera rig, input (keyboard/touch)
  physics/        collision.ts (pure), spatialHash.ts
  navigation/     routeGraph.ts, astar.ts, guidance overlay
  audio/          AudioEngine, buses, zones mixer (pure), sources, schedulers (pure), settings UI
  activities/     (Phase B) directory, mock queue adapters (labelled demo)
  social/         (Phase C) placeholder
  marketplace/    (Phase D) placeholder
  ui/             HUD, location readout, map/minimap, settings panel, accessible buttons
  dev/            perf overlay, location debug labels, collider/route visualisers (dev-only)
public/
  assets/         models/, textures/, audio/, fonts/, assets.manifest.json, ATTRIBUTION.md
  decoders/       draco/, basis/ (self-hosted)
assets-src/       raw sources (WAV, .blend, full-res textures). Not served. Large binaries are git-ignored or kept in Git LFS (free quota).
tools/
  blender/        Kath-Kuni generator (Python, runs inside Blender)
  audio/          analysis + normalisation scripts (Python)
  audit/          check_assets.py, budgets.json
tests/
  unit/ (Vitest)  e2e/ (Playwright)
```

### 4.2 Runtime data flow

```text
config/*.ts ──► World (renders) ──► colliders + heightAt ──► Player controller (pure step)
     │                                                           │ position, heading
     │                                                           ▼
     ├──► routeGraph ──► Guidance overlay ◄── user picks destination
     │                                                           │
     └──► soundZones ──► Audio mixer (pure: listener pos → gains) ──► AudioEngine (Web Audio graph)
                                                                 ▲
                         timeOfDay controller ──► sky/fog/lights + ambience variants
                         settings store (zustand) ──► quality tier, volumes, reduced motion
```

### 4.3 Core data models

These are proposed TypeScript shapes, written from spec §7.

```ts
type Phase = 'A' | 'B' | 'C' | 'D';
type Vec2 = { x: number; z: number };

interface Location {
  id: string;                 // stable: 'square', 'cafe_main', 'spring', ...
  name: string;
  position: Vec2;
  elevation: number;          // plateau height (m); terrain is flattened here
  orientation: number;        // radians, facing direction of entrance/front
  bounds: { kind: 'circle'; r: number } | { kind: 'polygon'; points: Vec2[] };
  pathNodes: string[];        // route graph node ids that serve this location
  activityIds: string[];      // Phase B+
  soundZone: string;          // id in soundZones
  visibility: 'public' | 'hidden';    // hidden = discovery (spring, trail secrets)
  phase: Phase;
  status: 'built' | 'placeholder' | 'reserved';
}

interface RouteNode { id: string; position: Vec2; locationId?: string }
interface RouteEdge { a: string; b: string; kind: 'main' | 'secondary' | 'trail'; stepFree: boolean }

interface SoundZone {
  id: string;
  bounds: Location['bounds'];
  beds: string[];             // looping ambience asset ids
  musicAllowance: number;     // 0..1 multiplier on stage music (spring = 0)
  priority: number;           // overlapping zones: higher wins
  quiet: boolean;             // quiet zones (spring/reading/stars)
}

interface Activity {          // Phase B (mock), Phase C (server)
  id: string; venueId: string; type: string;
  status: 'scheduled' | 'open' | 'live' | 'full' | 'closed';
  capacity?: number; participationMode: 'watch' | 'join' | 'queue';
  host?: string; start?: string; end?: string; demo: boolean;
}

interface AssetEntry {        // public/assets/assets.manifest.json
  id: string; file: string; kind: 'model' | 'texture' | 'audio' | 'font' | 'hdri';
  source: string;             // URL or 'own-work'
  author: string; license: 'CC0-1.0' | 'CC-BY-4.0' | 'OFL-1.1' | 'own-work' | 'mixamo-adobe-terms' | 'pixabay-content-license';
  attributionText?: string; modifications?: string; addedOn: string;
}
```

---

## 5. World systems

### 5.1 Terrain (Phase A gap)

- **Analytic height function** `heightAt(x, z)` is the single source of truth for the terrain mesh, the player's Y position, prop placement and tests.
  - Base: a gentle rise toward the north (forest and mountains).
  - Plus **plateaus**: each location has an `elevation` and a flat radius, blended with smoothstep falloff.
  - Plus **route corridors**: flattened across their width, with the gradient along them capped.
  - Plus low-amplitude noise outside the playable corridors.
- **Final elevations (C-final, 2 Dec 2026).** Datum: the gate = 0 m (the café and venue designs use the same datum); the square is +1.8 m. Side views: `docs/layout/review/C-final-elevation.png`.

  | Place | Above the gate | Above the square |
  |---|---|---|
  | Gate / arrival portal | 0.0 | −1.8 |
  | Welcome garden | +0.3 | −1.5 |
  | Chitthi Ghar (street) | +0.6 | −1.2 |
  | Naula pocket, Fortune cabin | +1.0 | −0.8 |
  | Side lane courtyard | +1.3 | −0.5 |
  | Scenic lane viewpoint | +1.0 | −0.8 |
  | Christmas square, main stage, The Mountain Table | +1.8 | 0 |
  | Art studio | +2.0 | +0.2 |
  | International café floor | +2.5 | +0.7 |
  | Secret spring (water in a hollow) | +1.5 | −0.3 |
  | Bookshop & reading room | +2.6 | +0.8 |
  | Harsingar garden | +3.0 | +1.2 |
  | Kashmiri hall (forecourt entrance +3.5) | +3.8 | +2.0 |
  | Forest bonfire | +5.0 | +3.2 |
  | Stargazing terrace | +8.0 | +6.2 |
  | Hidden scenic trail (highest point) | +9.0 | +7.2 |

  Source of truth: `HEIGHTS` in `tools/layout/review.py` (W00.1 copies it into `src/world/config/`). Every main route's average grade is ≤ 8.3% (steepest: the lane up to the Kashmiri hall, 7.4%). The café's rear path to the spring is 10.1% straight, so it uses the café design's switchback (8%).
- **Step-free rule:** the gradient on `main` route edges is ≤ 1:12 (8.3%), the common accessibility ramp limit. Gathering plateaus are ≤ 2%. Both are enforced by unit test `NAV-03`.
- Mesh: a 220 × 220 m `PlaneGeometry` at ~1 m resolution, displaced on the CPU at load. Beyond it, a low-poly skirt reaches the mountain ring.
- Ground material: `MeshStandardMaterial` with a small shader extension (`onBeforeCompile`). It blends **snow / packed-earth path / stone paving** using a splat texture generated at startup from the route graph, so paths always match the routes.

### 5.2 Location registry and routes

- `config/locations.ts` holds every location in the spec §3 table, including reserved ones (`community`, `cafes`, `art`, `poetry`, `books`, `gifts`, `flowers`, `trail`, `stars`), with `status: 'reserved'`. Labels and the minimap render from it.
- `config/routes.ts` defines nodes and edges for the main loop, the market loop, the lanes and the forest trail. A* finds the shortest path. The guidance overlay draws a soft glowing path (lantern dots) along it. Following is optional.
- Spec checks become tests:
  - The main bonfire is 40–60 m from the square and visible from it (C-final: 58 m) — `NAV-05`.
  - The spring is reachable only via the path behind the café — `NAV-06`.
  - Every non-reserved location is reachable from the entrance — `NAV-02`.

### 5.3 Collision

- Colliders come from config: buildings as **oriented boxes** (the current code only handles 90° rotations), trees and rocks as circles, and the world boundary.
- A uniform spatial hash (4 m cells) is used for the broadphase.
- A pure `step(state, input, dt, world) → state` function provides wall sliding (already present) and Y from `heightAt`.
- The camera pulls in toward the player when a ray hits a building box, so the camera never ends up inside walls (T08).

### 5.4 Buildings

- **Phase A, short term:** keep the current procedural `House` / `Shop` components, now driven by config.
- **After the A1 visual experiment passes (step A3):** swap in GLB buildings from the Blender generator (§7) one type at a time behind a `buildingSource: 'procedural' | 'glb'` flag, so rollback is a single line.
- Night behaviour: window materials named `WINDOW_GLOW` have their emissive intensity driven by time of day. `SIGN_ANCHOR` empties in the GLB receive the in-app `<Text>` sign, so shop names stay data-driven and translatable.

### 5.5 Vegetation

- Deodar, blue pine and fir use `InstancedMesh` (drei `<Instances>`).
  - Today: ~170 trees × 4 meshes ≈ 680 draw calls. Target: under 10 draw calls for all trees.
- Two LODs: near is a GLB tree, far is a crossed-quad billboard. Rocks, ferns and moss patches are also instanced.
- The chinar appears only near sheltered courtyards. Flowers (Bergenia, primula, Buransh, camellia, Harsingar) are sparse, hidden discoveries.

### 5.6 Lighting and time of day

- `config/timeOfDay.ts` keyframes:
  - **Golden dusk:** low warm sun, peach fog.
  - **Blue twilight:** sun below the horizon, blue hemisphere light, windows brighter.
  - **Starry night:** star field, moon rim light, windows, lanterns and fires dominant.
- Interpolated values: sun position, `Sky` parameters, fog colour/near/far, hemisphere and directional colours and intensities, window emissive level, star opacity.
- Phase A provides a dev slider and an optional auto-cycle over a configurable length (default 90 min, matching the proposed event).
- Lights: one directional light (shadows only on High tier, small shadow-map region around the player), hemisphere light, and a **budget of ≤ 8 dynamic point lights** (tree, stage, fires, café). Lanterns and string lights are emissive meshes plus bloom, not real lights.

### 5.7 Weather and effects

- **Snow moves to the GPU:** a vertex shader computes fall and drift from time and per-particle seed. The current CPU loop updates 3,500 particles every frame.
- Tier counts: Low 800, Medium 2,000, High 4,000. Harsingar petals use the same system, limited to the courtyard.
- Chimney smoke uses a few soft sprite particles. Fire uses an animated shader cone plus flicker on its light (as now). Spring water uses a scrolling normal map from a CC0 water texture.
- **Reduced effects** setting: Low tier, plus less snow and no bloom. **Reduced motion** setting: no camera bob, slower snow, no auto-rotate on the tour camera.

### 5.8 Quality tiers

| Setting | Low (reduced effects) | Medium (default) | High |
|---|---|---|---|
| Pixel ratio cap | 1.0 | 1.5 | 2.0 |
| Shadows | off | off | player-local |
| Bloom | off | off | on |
| Snow particles | 800 | 2,000 | 4,000 |
| Tree LOD distance | 25 m | 45 m | 70 m |
| Fog far / draw distance | 160 m | 220 m | 300 m |
| Texture max size | 512 | 1K | 2K |

Auto-detect: start on Medium. If the median FPS over 5 s is under 28, drop a tier (drei `PerformanceMonitor`). The user can always override.

---

## 6. Audio system

### 6.1 Graph

```text
sources (PannerNode/HRTF or equalpower) ─┐
ambience beds (zone-mixed, looping)  ────┼─► ambient bus ─┐
stage music (positional + zone allowance)─► music bus ────┼─► master ─► destination
voice (Phase C, LiveKit tracks)  ────────► voice bus ─────┤      ▲
UI clicks ───────────────────────────────► ui bus ────────┘   mute all
```

- Independent sliders for **Music / Ambient / Voice** (spec §5), plus **Mute all**. Settings persist in `localStorage`.
- **Unlock on user gesture:** the AudioContext resumes on "Enter the town". Until then the scene is silent and shows a visible "Sound on" control.
- **Zone mixer (pure function):** `mix(listenerPos, zones, sources) → { bedGains, musicGain, sourceGains }`. Beds crossfade over 1.5 s.
  - Stage music gain = distance attenuation × `musicAllowance` of the listener's zone. Allowances: square 1.0, lanes 0.5, main bonfire 0.15, café 0.2, community hall 0.1, **spring / reading / stars 0**.
  - Because the mixer is pure, audio-bleed requirement T01 is unit-testable in numbers.
- **Ducking hook** (Phase C): `music` and `ambient` dip −6 dB while someone you can hear is speaking (voice rules in §6.4).
- **Formats:** Opus in `.webm` as primary, MP3 fallback, chosen by `canPlayType`. Loops are trimmed to sample-accurate loop points (`loopStart` / `loopEnd`) so encoder padding causes no clicks. Validate Safari playback (`AUD-08`).
- **Captions (accessibility, T19):** optional small sound captions for notable sounds, e.g. "[ginger being crushed]", "[kettle whistling]".

### 6.2 Café soundscape, including *adrak kutne ki awaaz*

The café (`cafe_main`) layers these sounds:

| Layer | Type | Placement | Behaviour |
|---|---|---|---|
| Room tone + soft murmur | looping bed | zone | Always on inside the café, −12 dB plus a low-pass when heard from just outside. |
| Cups / saucers / spoon stir | one-shot pool | counter + tables | Random, every 4–15 s. |
| Kettle / chai boil + pour | sequence | counter stove | Part of the chai cycle (below). |
| **Adrak kutna** (ginger crushed in a khal-batta / imam-dasta mortar) | **one-shot pool, scheduled in bouts** | **chai counter** | See below. |
| Soft background music | positional | café speaker | Low level, on the music bus. |

**Why bouts, not a loop:** a looped clip of ginger-crushing sounds mechanical within one or two repetitions. Real crushing happens in short rhythmic bursts as part of making chai, followed by silence.

**Chai cycle scheduler** (pure, seeded, unit-testable):
1. Wait: random gap with mean 150 s, clamped to **[60 s, 300 s]**. These are starting values, tuned in test ADK-F4.
2. **Adrak bout:**
   - **6–14 strikes**, inter-strike interval **0.45–0.75 s** (≈1.3–2.2 strikes per second) with ±40 ms jitter.
   - A slight speed-up mid-bout and a softer final strike.
   - 50% chance of a short scrape/grind tail at the end.
3. After 10–30 s: kettle boil → bubbling → pour → cup set down.
4. Repeat.

Later (Phase C), the gap can shrink as more people sit in the café.

**Per-strike variation:**
- Pick from a pool of **at least 8 strike samples plus 3 scrape samples**, never the same sample twice in a row.
- Gain jitter ±2 dB, playback-rate jitter ±4%.
- Rotate between two to three mortar "characters" (steel, brass, stone) per session so the sound doesn't become one recognisable clip.

**Spatial and level design (starting values, to be tuned):**
- PannerNode at the counter: `distanceModel: 'inverse'`, `refDistance: 2 m`, `rolloffFactor: 1.5`, `maxDistance: 20 m`.
- Outside the café walls, the café zone adds −12 dB and a ~1.5 kHz low-pass, standing in for wall occlusion.
- **Level target:** at 2 m from the counter, strike peaks sit **4–8 dB above the café bed**. They are never louder than conversation or voice, and they add **< 1 LU** to the café zone's integrated loudness.
- **Must be inaudible** (below −60 dBFS contribution) at the hidden spring behind the café, since that is a quiet zone.
- **Spectral treatment:**
  - High-pass at 70–90 Hz to remove handling rumble.
  - Keep the "thud" body (≈150–400 Hz) and the "crunch/click" (≈2–6 kHz).
  - Make sure there is enough energy above 300 Hz to be recognisable on phone and laptop speakers, which reproduce little below that.
  - Tame any harsh peak at 3–4 kHz, the ear's most sensitive band.
- The sound sits on the **ambient bus**, so the Ambient slider, Mute all and ducking all apply to it.

**Sourcing (zero cost, best authenticity):**
1. **Preferred: record it ourselves.** This is our own work with no licence risk, and it's the most authentic option.
   - Phone or any mic, quiet room, 48 kHz / 24-bit WAV, ~30 cm away.
   - Real fresh ginger in a steel, brass and stone mortar.
   - 40+ strikes and a few scrapes per mortar, across 2–3 takes.
   - Edit in Audacity: trim, 5 ms fades, gentle noise reduction.
   - Normalise each one-shot with `tools/audio/normalise.py` (pyloudnorm) to a common short-term loudness, then mix with in-engine gains.
2. **Fallback:** Freesound search terms "mortar pestle", "pounding spices", "crushing ginger", "pestle". Accept **CC0 or CC-BY 4.0 only** (record the attribution). Reject any NC licence. Pixabay sound effects (Pixabay Content License) are a secondary fallback.
3. Store raw files in `assets-src/audio/cafe/adrak/` and processed ones in `public/assets/audio/cafe/adrak/`. Each file gets a manifest entry.

The tests for naturalness, frequency (both occurrence rate and spectral content) and volume are in TESTING_BOOK §7.2 (`ADK-N*`, `ADK-F*`, `ADK-S*`, `ADK-V*`, `ADK-P*`).

### 6.3 Other ambience to source

Fire crackle (bonfires, two sizes), wind through deodars (gusting, layered), chimes, snow footsteps (player only, surface-aware: snow, stone or wood), distant market chatter, spring water and trickle, night insects (**none**, since it's winter; occasional owl instead), clock-tower chime (proposed). Sources: own recordings first, then Freesound CC0/CC-BY, Sonniss GDC free bundles (royalty-free, commercial use allowed: confirm the bundle's licence text on download), then Pixabay.

Music: only original, public-domain or properly licensed tracks (spec §5). For the prototype, use silence or a CC0 instrumental placeholder clearly labelled as such.

---

### 6.4 Voice (Phase C; agreed 2 Dec 2026)

Voice has four rules. Each venue in `src/world/config/` declares which one applies.

| Situation | What you hear | Who hears you |
|---|---|---|
| **Walking around** (open town) | People within about **8–10 m**: louder when closer, fading to silence by 10 m. Soft background music keeps playing underneath, each place with its own, heard locally. | People within the same 8–10 m |
| **At a game table** (The Mountain Table Khel Khilona's game tables; also the Fortune cabin's one-to-one) | **Only your table**, at a steady level wherever you sit | Only your table. People walking past hear nothing, and the table hears nothing from them |
| **During a performance** (Kashmiri hall open mic; main stage audience area) | **The performer**, clearly, everywhere inside the venue, **including the hall's forecourt courtyard** (agreed 2 Dec 2026: the performer is heard across the courtyard; whether people standing in the courtyard are muted during a performance is still to be decided) | Nobody: the **audience is muted** while the performance runs. Applause and Wah are sound effects, not microphones |
| **Microphone** | — | The mic **starts off**. One tap turns it on or off, with a clear on/off indicator. It is off again after a reload or a rejoin, so there's no accidental noise from someone's kitchen |

Implementation notes:
- **Soft local background music (agreed 2 Dec 2026):** each venue and area plays its own quiet background music on the music bus, audible only near it, and it ducks −6 dB while someone you can hear is speaking. It is separate from the main stage music.
- **Routing as a pure function:** `voiceGain(listener, speaker, venues) → 0…1` decides who hears whom, so the rules are unit-tested in numbers (VOI-01…VOI-05). Proximity uses a smooth falloff that is full volume up to about 2 m and reaches 0 at 10 m.
- **Privacy is enforced on the server, not only by volume.** Table isolation and audience muting are applied as LiveKit subscription and publish permissions, so a muted or isolated track never reaches other people's browsers.
- **Background music under voice** plays on the music bus and ducks −6 dB while someone you can hear is speaking (AUD-04).
- **Venue boundaries** come from the venue bounds in the config, with a little hysteresis (about 1 m) so stepping on the edge doesn't flicker between rules.
- **Hosts** can broadcast announcements town-wide (spec §5); that is the only exception to the rules above.

## 7. Custom Himalayan architecture: Blender + Python pipeline

### 7.1 Goal

Produce a small **parametric kit** of Kath-Kuni / Kashmiri buildings as optimised GLB files from Python scripts, so variants are cheap to make, look consistent, and are fully our own IP (built from CC0 textures).

### 7.2 Architectural rules encoded in the generator

- **Plinth:** dry-stone base, 0.5–0.9 m, slightly wider than the walls.
- **Kath-Kuni walls:** alternating courses of stone (0.30–0.50 m) and deodar timber (0.12–0.20 m) with no visible mortar. **Timbers interlock at corners and stick out 5–12 cm** (the "kuni" corner joint), which is the main visual signature.
- **Upper storey:** often all timber, with a **projecting wooden gallery/balcony** (carved railing) on one to three sides.
- **Roof:** pitched slate (gable, or hipped on larger buildings), 0.6–0.9 m overhang, wooden ridge, optional snow cap mesh.
- **Openings:** small windows with deep reveals. Selected Kashmiri elements are used on special buildings only: a **carved wooden door**, **pinjrakari (lattice) screens**, and a carved balcony (the café, boutique and poetry shop).
  - **Exception: the International café (agreed 2 Dec 2026).** One tall glass gable on the east end, facing the stream and mountains, with the balcony door inside it; a stream-bay window with a 45 cm sill. Its other openings follow the small-window rule.
- **Details:** stacked firewood, a chimney with a smoke anchor, a lantern bracket, a hanging-textile rail on the textile stall.
- **Anchors** (empty objects exported in the GLB): `SIGN_ANCHOR`, `LANTERN_*`, `SMOKE_*`, `SEAT_*` (for sitting in Phase B), `DOOR_*`.
  - The café's anchors live in its data file (`src/world/config/internationalCafe.json`): `SEAT_IC_*` (29 seats), cups, books and shawls (props on furniture, never blocking a route), `barista` and `attendant` standing spots (the café serves coffee: 5 Dec 2026), the balcony gate and sign, and audio anchors for the chai counter and the stream.
- **Closable areas (agreed 2 Dec 2026):** a venue lists areas a host may close (`host.closable`; first and only: `cafe_balcony`; `host.notClosable`: the piano). Closing puts a gate across the area's door (collision), shows a small sign (`signText`, decided later), makes its seats unavailable, dims its lanterns and hides its props. State lives in `src/world/areas.ts`, outside React; collision and drawing read it each frame. In Phase A it is a demo switch in Settings; only authorised hosts may use it once accounts exist (E02.3, S07).
- **Materials:** a shared set of tiling materials (stone wall, deodar timber, slate, carved wood, plaster, snow) so all buildings batch together. `WINDOW_GLOW` is a separate emissive material.

### 7.3 Building types (kit)

`house_1f`, `house_2f`, `shop_open_front`, `boutique_carved` (enclosed), `textile_stall` (covered), `artisan_studio`, `cafe_international`, `stage_main` (open wooden stage), `stage_community`, `footbridge`, plus props: `log_bench`, `bench_wood`, `chai_counter`, `lantern`, `woodpile`, `sign_board`.

The International café is built procedurally in the app (`src/world/buildings/internationalCafe/`, from its data file), like The Mountain Table, rather than by the Blender generator: 12 × 9 m, east–west ridge with a glass gable on the east end, timber gallery on the south, a balcony on stilts along the east wall over the stream, and the stream cut as a trench into the ground.

### 7.4 Pipeline

```text
tools/blender/
  kathkuni/            # Python package imported inside Blender (bpy)
    params.py          # dataclasses: width, depth, floors, roof, gallery_sides, door_style, window_style, seed
    walls.py roof.py gallery.py openings.py props.py materials.py anchors.py lod.py export.py
  buildings.json       # list of variants (type + params + seed)
  build_all.py         # entry point
  README.md            # Blender version pin, install + run instructions
```

Run:
```bash
blender --background --factory-startup --python tools/blender/build_all.py -- \
  --config tools/blender/buildings.json --out assets-src/models/buildings/
npx gltf-transform optimize assets-src/models/buildings/house_2f_a.glb \
  public/assets/models/buildings/house_2f_a.glb --compress meshopt --texture-compress ktx2
python tools/audit/check_assets.py
```

- **Deterministic:** the same params and seed give byte-identical geometry. This is checked by a hash test (`ASSET-06`).
- **LODs:** LOD0 has full detail. LOD1 drops the corner-tie extrusions and gallery spindles (detail moves into the texture), aiming for ~40% of LOD0's triangles.
- **UVs:** world-scale box projection, so tiling textures keep a consistent texel density (target ~512 px/m at 1K).
- **Textures:** Poly Haven / ambientCG maps (albedo, normal, roughness, AO packed as ORM) are downloaded into `assets-src/textures/` and referenced by the generator. The pinjrakari lattice is **generated procedurally in Python (Pillow)** as an alpha mask, so it is our own asset.
- **Blender version:** install the current LTS and pin the exact version in `tools/blender/README.md`. Scripts run on Blender's bundled Python, which is separate from your system Python 3.10.

---

## 8. Avatars: MakeHuman vs Mixamo evaluation

The two are **complementary rather than competing**. MakeHuman *creates bodies*. Mixamo *rigs bodies and supplies animation*.

| Criterion | MakeHuman (desktop 1.x or **MPFB2** extension for Blender) | Mixamo (Adobe, web) |
|---|---|---|
| Cost | Free | Free (needs a free Adobe account) |
| Licence | Software is AGPL/GPL (tool only). Models exported with **stock assets are CC0**. Community clothes/hair have per-asset licences: check each one, accept CC0/CC-BY only. | Adobe's FAQ allows royalty-free use of characters and animations in personal, commercial and non-profit projects including games. Raw files may not be redistributed standalone. **Validate:** a web GLB is technically extractable by users; re-read the current terms, record a snapshot date in the manifest, and keep animations embedded in game assets. |
| Body diversity | Strong: continuous sliders for proportions, age, weight, muscle, height, and ethnicity blend (African/Asian/Caucasian). South-Asian faces need careful tuning plus **review by Indian testers** for respectful representation. | Weak: a fixed catalogue of mostly Western-styled characters with no body customisation. |
| Indian winter clothing (pheran, shawl, kurta, woollen saree, Himachali topi) | Not included. **Must be modelled in Blender** (as MakeHuman clothes, MHCLO, or meshes fitted to presets). | Not available. |
| Rigging | Built-in skeletons (e.g. "game engine" rig). | Excellent automatic humanoid auto-rigger (upload FBX/OBJ in T-pose or A-pose). |
| Animation | None useful built in. | Large mocap library: idle, walk, run, sit-down / sit-idle / stand-up, wave, clap, several dances, warming hands (search). **Missing:** namaste, Nati, holding chai. Those must be hand-keyed in Blender (namaste and holding chai are simple poses). |
| Web performance | Base mesh ~13k vertices; proxies (lower-poly topology) available. Needs decimation and texture atlasing. | Characters are often 10–30k triangles with multiple materials. Optimisation needed. |
| Runtime customisation | Options: pre-bake N presets (proposed for Phase B), or export shape keys/morph targets (heavier; later). | None. |
| Vendor risk | Open source, offline, no account. | Account-gated, no API or SLA, terms can change. Mitigation: download everything during the spike and archive raw files in `assets-src/` (never served). |

**Proposed pipeline (hybrid, pending spike AV-1):**
1. MPFB2 in Blender creates a diverse base set (e.g. 8–12 bodies: skin tones, faces, body types, ages).
2. Model Indian winter wear and contemporary coats in Blender, fitted to the bodies.
3. Rig: preferably MakeHuman's game-engine rig with Mixamo animations retargeted to it in Blender. Alternative: upload a body to Mixamo's auto-rigger. Either way, **all presets share one skeleton**.
4. Mixamo animations plus hand-keyed namaste and holding-chai go into one **shared animation GLB**, loaded once and applied to every avatar.
5. Optimise to budget (§9) and export GLB. In the app, use drei `useGLTF` + `useAnimations`.

**Spike AV-1 (≈2 days) deliverables and pass criteria:**
- 3 avatars covering different skin tones and body types, with one pheran, one kurta + shawl and one coat.
- Each has idle, walk, run, sit, wave and clap on a shared skeleton.
- Measured and recorded:
  - Triangles: ≤ 15k each at LOD0.
  - GLB size: ≤ 1.5 MB each without animations.
  - FPS with 30 avatars on the low-end target device.
  - Sit alignment error on a bench: ≤ 5 cm.
  - Visible clothing clipping during walk and sit: none at normal camera distance.
  - A completed licence checklist.

**Fallbacks** if the spike fails:
- Quaternius / Kenney CC0 rigged characters (stylised low-poly, clearly a step down from "stylised-realistic").
- Keep the current procedural avatar for Phase A. Phase A only needs a "basic human avatar".
- VRoid (free) was rejected: its anime style conflicts with the spec.

---

## 9. Asset pipeline, provenance and budgets

### 9.1 Flow

```text
download/record/generate ─► assets-src/<kind>/... (raw, not served)
     │ process: Blender export, gltf-transform optimise, toktx KTX2, ffmpeg Opus/MP3, pyloudnorm
     ▼
public/assets/<kind>/...  +  assets.manifest.json entry  +  ATTRIBUTION.md (generated from manifest)
     │
python tools/audit/check_assets.py   # fails on: file without entry, entry without file,
                                     # licence not in allowlist, over-budget size/tris/texture dims
```

Licence allowlist: `CC0-1.0`, `CC-BY-4.0` (attribution text required), `OFL-1.1`, `own-work`, `mixamo-adobe-terms` (embedded in a model only), `pixabay-content-license`. **Blocked:** any NC, ND, "editorial", "personal use only", or unknown licence.

### 9.2 Budgets (provisionally approved 30 Nov 2026, pending mobile testing)

Measured on the Dell (Intel Iris Xe), see `docs/benchmarks/house-lod-report.md`. Phone limits will be added after the first real-phone test (V07.7). Budgets are revised from measurements, never used as a reason to reduce visible quality without the user's approval (CLAUDE.md, Visual quality principles).

| Budget | Target |
|---|---|
| Frame time, Dell, full screen | median ≤ 12 ms; 95% of frames ≤ 16.7 ms (60 fps) |
| Draw calls in any view | ≤ 300 |
| Visible triangles | ≤ 1,000,000 on the Dell (phone limit: to be measured) |
| Detailed building, nearby (LOD0) | ≤ 25k tris (`house-detailed`); up to 40k for a few landmarks such as the café and community hall (`landmark-detailed`); always with LOD |
| Medium (LOD1) / distant (LOD2) | ≤ 5,000 / ≤ 600 tris, 1 draw call each; switch at 25 m / 55 m with 8% hysteresis |
| **Exception (provisional, 4 Dec 2026): House of Fortune** | close ≤ 75k tris (round 4: ~70k outdoors incl. the preview ground, 61k of building geometry + 254 instanced books in 1 draw call; ~100 / ~60 draw calls), far ≤ 15k tris beyond 28 m (measured 1.6k, 28 draw calls with the preview surroundings; 8% hysteresis; shell, roof, signs and lantern glows only; interior hidden beyond 30 m). A hero venue whose detail is the attraction; per CLAUDE.md "budgets are provisional", to be re-checked in the town measurement and on a phone. Numbers: `docs/fortune/README.md` §5 |
| Graphics memory per building design | ≤ 15 MB (≤ 5 MB once KTX2 textures are adopted); copies share memory |
| Download per building design | ≤ 400 KB compressed |
| Initial download before "Enter the town" | ≤ 15 MB (compressed) |
| Avatar GLB | ≤ 1.5 MB, ≤ 15k tris, ≤ 2 materials, 1K atlas |
| Audio one-shot | ≤ 60 KB each (Opus); bed loops ≤ 600 KB each, ≤ 45 s |
| Load to interactive | ≤ 8 s on a 10 Mbps connection (to validate) |

**Compression and adaptive resolution stay configurable** (on/off and quality level), and each is adopted only after a side-by-side visual check shows no noticeable loss.

---

## 10. Free asset sources

Verify the licence on each asset page at download time. Licences can change and record the date in the manifest.

| Need | Source | Licence | Use for |
|---|---|---|---|
| PBR textures | **Poly Haven** (polyhaven.com/textures) | CC0 | Stone walls, rough rock, wood planks/beams, slate/roof tiles, snow, forest ground, moss. Search: "stone wall", "rock", "wood planks", "bark", "roof slates", "snow", "forest ground". |
| PBR textures | **ambientCG** (ambientcg.com) | CC0 | Same categories plus fabric (shawl/textile stalls), paving stones, ground with gravel and footprints. Search: "Rock", "Wood", "Roofing", "Snow", "PavingStones", "Fabric". |
| HDRI skies | Poly Haven HDRIs | CC0 | Dusk/twilight reference lighting for look development (the in-app sky stays procedural for performance). |
| 3D models | Poly Haven models | CC0 | Rocks, logs, props. |
| 3D models | Quaternius, Kenney | CC0 | Placeholder trees, props, fallback characters. |
| 3D models | Sketchfab (filter: downloadable + CC0 or CC-BY) | per asset | Use sparingly. Record the CC-BY attribution. Avoid NC. |
| Human bodies | MakeHuman / MPFB2 | CC0 (stock assets) | Avatar bases. |
| Rig + animations | Mixamo | Adobe terms | Animations, auto-rig. |
| Sound effects | **Own recordings** | own-work | Adrak kutna, kettle, cups, footsteps on snow. |
| Sound effects | Freesound | per file: CC0 / CC-BY only | Fire, wind, water, chatter. |
| Sound effects | Sonniss GDC Game Audio Bundles | royalty-free (check bundle licence) | Ambience beds. |
| Sound effects | Pixabay sound effects | Pixabay Content License | Fallback. |
| Fonts | Google Fonts: Kalam, Noto Sans, Noto Sans Devanagari | OFL | Handwritten signs, UI. Self-hosted. |
| Botanical reference | Wikimedia Commons (reference only, not shipped unless licence-compatible) | various | Deodar, chinar, Bergenia, Buransh, Harsingar look development. |

---

## 11. Later-phase design notes (Deferred)

- **Phase B:** zustand-driven activity directory with **mock adapters** (`activities/mockAdapter.ts`, every item `demo: true`, visible "Demo data" badge); guided walking; sitting via GLB `SEAT_*` anchors; garland collection; wishes wall; photo capture with `canvas.toBlob`; audio sound zones and controls; mobile control refinement.
- **Phase C:** Colyseus authoritative rooms (movement validated server-side, ~10–15 Hz state sync, client interpolation); reconnect tokens; LiveKit voice following §6.4: proximity voice in the open town, private rooms per game table and the Fortune cabin, performer-only broadcast in the hall and stage area; mic off by default; mute/block/report; host roles; server-side queues/tokens. Separate the public profile from the private account (Supabase RLS).
- **Phase D:** catalogue, delivery eligibility rules, checkout through a payment provider, orders. **No real checkout before fulfilment is validated** (spec §6).

---

## 12. Implementation plan (once this design is approved)

| Step | Work | Verification |
|---|---|---|
| A0 | `git init`, baseline commit, baseline screenshots of the current prototype | REG-01, REG-03 |
| **A1** | **Blender architecture experiment (visual-quality gate).** Install Blender LTS; generator v1 for `house_2f`, `shop_open_front`, `cafe_international` with Poly Haven/ambientCG textures; dusk renders in Blender and a GLB check (size, tris). No app code changes. | VIS-05 review, ASSET-05/06; **go/no-go on the visual direction** |
| A2 | Add Vitest + Playwright (after dependency check); behaviour-preserving split of `App.tsx` into §4.1 modules; template clean-up; real README | REG-02…05 |
| A3 | Integrate the A1 GLBs behind the `buildingSource` flag; in-app visual review at dusk/night | VIS-05, PERF-02 on Dell laptop |
| A4 | Location registry + route graph + debug overlays | LOC-*, NAV-01/02/05/06 |
| A5 | Terrain `heightAt`, plateaus, splat paths; elevated bonfire/stars | NAV-03/04/08/09 |
| A6 | Collision upgrade (OBB, spatial hash) + camera collision | COL-*, CAM-* |
| A7 | Performance: instanced trees, GPU snow, quality tiers, self-hosted fonts | PERF-*, ASSET-07 |
| A8 | Time-of-day arc + dev slider | VIS-01/06 |
| A9 | Audio engine, zones, café soundscape + **adrak kutna**, volume controls | AUD-*, ADK-* |
| A10 | Avatar spike AV-1 (MakeHuman + Mixamo); decide | AV-* |
| A11 | Phase A acceptance pass | TESTING_BOOK §3 |

The Blender experiment comes first so that the visual quality is validated before other systems are built (decision of 30 Nov 2026). Every new dependency is checked (licence, size, need) before it is installed.

---|---|---|
| A0 | `git init`, `.gitattributes`, baseline commit; add Vitest + Playwright; capture baseline screenshots of the current prototype | REG-01 screenshots saved; build passes |
| A1 | **Behaviour-preserving refactor:** split `App.tsx` into §4.1 modules; move data into `world/config/`; delete unused template files; real README | REG-02 screenshot diff within tolerance; build + lint pass; manual walk |
| A2 | Location registry (all spec locations incl. reserved) + route graph + debug overlays | NAV-01/02/05/06 unit tests |
| A3 | Terrain `heightAt` + plateaus + splat paths; player/camera follow terrain; elevated bonfire/stars | NAV-03/04 tests; scripted walk e2e |
| A4 | Collision upgrade (OBB, spatial hash) + camera collision | COL-* tests |
| A5 | Performance: instanced trees, GPU snow, quality tiers, self-hosted fonts, perf overlay | PERF-* measurements recorded |
| A6 | Time-of-day arc + dev slider | VIS-* screenshots |
| A7 | Audio engine + zones + café soundscape + **adrak kutna** (own recordings) + volume controls | AUD-* tests, AUD-ADRAK listening tests |
| A8 | Blender install + Kath-Kuni generator v1 (`house_1f`, `house_2f`, `shop_open_front`, `cafe_international`) + Poly Haven/ambientCG textures; swap behind flag | ASSET-* audits; visual review |
| A9 | Avatar spike AV-1 (MakeHuman + Mixamo); decide | Spike report in PROGRESS |
| A10 | Phase A acceptance pass (spec §7 criteria) | TESTING_BOOK §3 checklist |

Audio (A7) is technically Phase B in the spec. It comes before the Blender and avatar work here because you asked for the adrak soundscape, and the audio engine is independent of the art pipeline. A7 and A8 can swap order.

---

## 13. Risks and open decisions

| # | Item | Proposed handling |
|---|---|---|
| R1 | No version control yet, so the prototype could be lost during the refactor | Step A0 runs first. Needs your OK to `git init`. |
| R2 | Mixamo terms or availability change | Archive raw downloads during the spike; Quaternius CC0 fallback. |
| R3 | Avatar realism vs performance (30+ avatars on mobile) | Hard budgets, LODs, shared skeleton; spike AV-1 measures before committing. |
| R4 | Representation of Indian faces and clothing | Review by Indian testers (T16) before any public use. |
| R5 | Blender learning curve | The generator is pure Python (your strength); scripts run headless and the GUI is optional. |
| R6 | Audio autoplay rules and Safari Opus support | Gesture unlock; MP3 fallback; AUD-08 cross-browser test. |
| R7 | Free-tier limits (LiveKit/Supabase/hosting) in Phase C | Measure in the pilot; self-host option kept open. |
| D1 | Stack approved for Phase A on 30 Nov 2026, subject to validation before each new dependency | Resolved |
| D2 | Initial performance device: Dell Inspiron 15 3511 (i5-1135G7, Intel Iris Xe, 16 GB RAM) | Resolved |
| D3 | Spec renamed to `docs/PRODUCT_SPEC.md` | Resolved |
