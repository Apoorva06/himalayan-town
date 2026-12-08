# Himalayan Virtual Town

A browser-based 3D social town: an imaginary Himalayan Indian town for "an Indian cultural evening for people across the world". The current stage is **Phase A, a single-player walkable prototype** for internal exploration only.

## Requirements

- Node.js 22+ (developed on Node 26) and npm.
- No accounts, paid services or credentials are needed.

## Run it

```bash
npm install            # first time only
npm run dev            # open http://localhost:5173
```

Click **Enter the town** to walk:
- **W/S** or the arrow keys move; **A/D** turn; **Shift** runs.
- On touch screens, use the on-screen joystick.

The **Settings** button saves your choices in this browser. In `npm run dev` only, the **`** key (left of 1) shows collision walls, location boundaries and coordinates.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Typecheck and production build (must pass) |
| `npm run lint` | Lint (oxlint) |
| `npm test` | Unit tests (Vitest) |
| `npx playwright install chromium` | One-off browser download for the browser tests |
| `npm run test:e2e` | Browser tests: scene renders, and 8 screenshots compared with `tests/baseline/` (≤ 1% difference) |
| `npx playwright test --update-snapshots` | Re-capture the baselines. Only after an approved visual change. |
| `npm run check` | Build + lint + unit tests + asset audit and its tests |

Test-only mode: `?test=1` freezes snow, flames and auto-rotation. `?test=1&pose=square-tree` (also `entrance`, `square-stage`, `lane`, `cafe`, `spring`, `bonfire`) starts walking at a fixed viewpoint.

## Asset pipeline

Raw files go in `assets-src/` (not in git); served files go in `public/assets/`. See `tools/README.md` for how to add an asset. `npm run check` also runs the asset audit and its tests (needs Python 3.10+).

## Code layout

```text
src/app/        App shell, tour camera, test mode
src/world/      Town scene: buildings, landmarks, terrain, vegetation, weather, labels
src/world/config/  Town data (shops, houses, places, trees, colours)
src/physics/    Collision (pure functions, unit tested)
src/player/     Avatar, movement, keyboard and joystick input
tests/unit/     Vitest    tests/e2e/  Playwright    tests/baseline/  approved screenshots
docs/           Product spec, technical spec, testing book, development map, progress
```

## Assets and licences

Everything is currently procedural geometry made in code, so there are no third-party assets. Future assets must be free and commercially usable (CC0, CC-BY with attribution, OFL, or own work) and recorded in `public/assets/assets.manifest.json` (see `docs/TECHNICAL_SPEC.md` §9–10).

## Known limitations

This list is from week 1 of the prototype and was out of date (flat terrain, camera through walls, CPU snow, a CDN
font); the town has since grown real terrain, a collision-aware camera, GPU snow and local fonts. Current, measured
state: `docs/stabilisation/PERF_BUDGET.md` (frame budgets, draw calls, triangles, GPU memory per area and quality
tier) and `docs/PROGRESS.md` (session-by-session status). Real open items, as of the 8 Dec 2026 stabilisation round:

- Total asset size is about 97 MB against the provisional 40 MB budget (texture compression is the fix: KTX2 for
  the remaining uncompressed library textures, next in the device-optimisation pass, not yet done).
- Load time (first visit) is in the 60–100 s range on the dev server on a shared machine, dominated by lazy shader
  compilation on first sight of each venue; a returning visit (cache warm) is faster but still compile-bound. A
  dedicated load-time pass (parallel venue loading, a Phone quality tier) is planned, not yet done.
- Fonts are bundled locally (`public/assets/fonts/`), not loaded from a CDN — the town works offline.

## Progress

- Status: `docs/PROGRESS.md`
- Roadmap: `docs/DEVELOPMENT_MAP.md`
- Test results: `docs/TESTING_BOOK.md` §13
