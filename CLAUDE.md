# CLAUDE.md — Himalayan Virtual Town

A browser-based 3D social town (an imaginary Himalayan Indian town) built with React + TypeScript + Vite + React Three Fiber. **Current phase: Phase A (single-player walkable prototype).**

## Documents: read only the sections the task needs

- `docs/PRODUCT_SPEC.md`: *what* to build (§3 layout, §4 interactions, §5 sound, §7 phases).
- `docs/TECHNICAL_SPEC.md`: *how* (§3 libraries, §4 architecture, §5 world, §6 audio, §7 Blender, §8 avatars, §9 assets, §12 roadmap).
- `docs/TESTING_BOOK.md`: test IDs and pass criteria. Record results in §13.
- `docs/PROGRESS.md`: current status. Read the top and §3 at the start of each session; update it at the end.

If documents conflict, ask.

## Rules

1. **Zero spend.** Use free and open-source tools only, and mention any free-tier limits.
2. **Licences:** CC0, CC-BY 4.0 (with attribution), OFL, own work, or Mixamo terms only. No NC/ND/unknown licences. Every file in `public/assets/` gets an entry in `assets.manifest.json`.
3. **No new dependency without validation:** check licence, size and need, and get the user's approval before installing.
4. Change app code only for approved implementation tasks. Keep `npm run build` passing. Refactors must not change behaviour (compare against the screenshots in `tests/baseline/`).
5. Never claim an untested result. Log results with dates.
6. Don't reverse agreed creative decisions: Kath-Kuni architecture; tree in the square with **no bonfire there**; main stage beside the tree; a separate community stage; main bonfire in a nearby, slightly elevated deodar clearing; **hidden spring behind the café**; no stage music in quiet zones; dusk → twilight → night; gentle snow; step-free main routes.
7. Keep the world data-driven (`src/world/config/`). Keep per-frame state out of React. Write logic as pure, testable functions.
8. The user is a Python/data engineer. Briefly explain unfamiliar frontend, 3D and audio concepts, and prefer Python for tooling.

## Commands (run in `himalayan-town/`)

`npm run dev` · `npm run build` (typecheck + build) · `npm run lint` · `npm run preview`

## Skills (manual only)

`/build-feature` · `/create-asset` · `/test-feature` · `/save-progress`
