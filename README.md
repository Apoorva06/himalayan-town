# Himalayan Virtual Town

A browser-based 3D social town: an imaginary Himalayan Indian town for "an Indian cultural evening for people across the world," built with React, TypeScript, Vite and React Three Fiber.

## Where the current build lives

`main` holds the project's history and the pieces that have landed here so far. The actively developed, most complete version of the town — with the integrated venues, roads, town-wide vegetation, both bonfires, the wish ritual, assisted walking and the shared performance/quality system — lives on the branch **`worktree-stabilise`**. Check it out to run the current town:

```bash
git checkout worktree-stabilise
npm install            # first time only
npm run dev            # open http://localhost:5220 (or the port Vite prints)
```

Then open `http://localhost:<port>/?town=new&layout=suggested&anim=town` and click **Enter the town**.

Other feature branches (`worktree-terrain`, `worktree-bonfire`, `worktree-animation`, `worktree-xmas-tree`, `worktree-garden`, `worktree-travel`, and others) hold work in progress or already-merged history for individual pieces; see `docs/PROGRESS.md` for what has merged where.

## Requirements

- Node.js 22+ (developed on Node 26) and npm.
- No accounts, paid services or credentials are needed to run the town itself.

## Run it (on `main`)

```bash
npm install            # first time only
npm run dev            # open http://localhost:5173
```

Click **Enter the town** to walk:
- **W/S** or the arrow keys move; **A/D** turn; **Shift** runs.
- Click or tap the ground to walk there; holding forward on a road gently follows its curve.
- On touch screens, use the on-screen joystick.

The **Settings** button saves your choices in this browser. In `npm run dev` only, the **`** key (left of 1) shows collision walls, location boundaries and coordinates.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Typecheck and production build (must pass) |
| `npm run lint` | Lint (oxlint) |
| `npm test` | Unit tests (Vitest) |
| `npx playwright install chromium` | One-off browser download for the browser tests |
| `npm run test:e2e` | Browser tests: scene renders, and screenshots compared with `tests/baseline/` |
| `npx playwright test --update-snapshots` | Re-capture the baselines. Only after an approved visual change. |
| `npm run check` | Build + lint + unit tests + asset audit and its tests |

Test-only mode: `?test=1` freezes snow, flames and auto-rotation. `?test=1&pose=<name>` starts walking at a fixed viewpoint (see `src/app/App.tsx` for the current pose list).

## Asset pipeline

Raw files go in `assets-src/` (not in git); served files go in `public/assets/`. See `tools/README.md` for how to add an asset. `npm run check` also runs the asset audit and its tests (needs Python 3.10+).

## Code layout

```text
src/app/        App shell, tour camera, test mode, quality settings
src/world/      Town scene: buildings, landmarks, terrain, vegetation, weather, bonfires, travel, labels
src/world/config/  Town data (shops, houses, places, trees, colours, layout)
src/physics/    Collision, ground height, the walkable-nav grid (pure functions, unit tested)
src/player/     Avatar, movement, keyboard/joystick/click-to-walk input, seats
src/nav/        Pathfinding and road-following for assisted walking
src/anim/       Venue life, Mithu's fortune, animation clip library
src/audio/      Shared sound engine
tests/unit/     Vitest    tests/e2e/  Playwright    tests/baseline/  approved screenshots
docs/           Product spec, technical spec, testing book, development map, progress, stabilisation reports
```

(Structure shown here is current on `worktree-stabilise`; `main` may have fewer of these directories until the next merge.)

## Assets and licences

Assets must be free and commercially usable (CC0, CC-BY with attribution, CC BY 2.0, OFL, Mixamo terms, or own work) and recorded in `public/assets/assets.manifest.json` (see `docs/TECHNICAL_SPEC.md` §9–10 and `docs/assets/LIBRARY.md` for the shared asset library).

## Current status and known work

Status, open issues and performance numbers change as the town grows, so they're kept in living documents rather than a fixed list here:

- **Status and what's merged where:** `docs/PROGRESS.md`
- **Roadmap:** `docs/DEVELOPMENT_MAP.md`
- **Test results:** `docs/TESTING_BOOK.md` §13
- **Performance budget and open optimisation work** (load time, texture compression, device-capability quality tiers): `docs/stabilisation/PERF_BUDGET.md`

As of this writing, the known open items are: first-visit load time (needs shortening, especially on phones), total asset download size is over its target budget (texture compression pending), and a dedicated device-capability-based quality pass has not yet shipped. None of these affect how the town looks on a capable machine today; they affect how fast it starts and how well it adapts to weaker devices, and are being worked on as a dedicated pass — see `PERF_BUDGET.md` for the live numbers.
