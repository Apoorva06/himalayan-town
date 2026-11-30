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

- The terrain is flat, with no slopes or elevated bonfire yet.
- The camera can pass through buildings.
- Collision only handles buildings rotated in 90° steps.
- About 700 draw calls, and snow is animated on the CPU. Performance hasn't been measured on the Dell yet.
- 3D text loads its font from a CDN, so it doesn't work offline.
- The JS bundle is 1.3 MB (366 KB gzip).

## Progress

- Status: `docs/PROGRESS.md`
- Roadmap: `docs/DEVELOPMENT_MAP.md`
- Test results: `docs/TESTING_BOOK.md` §13
