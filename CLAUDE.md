# CLAUDE.md — Himalayan Virtual Town

A browser-based 3D social town (an imaginary Himalayan Indian town) built with React + TypeScript + Vite + React Three Fiber. **Current phase: Phase A (single-player walkable prototype).**

## Documents: read only the sections the task needs

- `docs/PRODUCT_SPEC.md`: *what* to build (§3 layout, §4 interactions, §5 sound, §7 phases).
- `docs/TECHNICAL_SPEC.md`: *how* (§3 libraries, §4 architecture, §5 world, §6 audio, §7 Blender, §8 avatars, §9 assets, §12 roadmap).
- `docs/TESTING_BOOK.md`: test IDs and pass criteria. Record results in §13.
- `docs/DEVELOPMENT_MAP.md`: 73 milestones with numbered subtasks and layer gates (G1–G10). Read only the milestone you're working on.
- `docs/PROGRESS.md`: current status. Read the top and §3 at the start of each session; update it at the end.

If documents conflict, ask.

## Mandatory development protocol

1. Work on only one approved feature at a time.
2. Don't start the next feature automatically.
3. Before implementing, check the feature's dependencies and acceptance criteria in `DEVELOPMENT_MAP.md`.
4. Implement the feature and run the relevant tests. Every subtask needs a recorded result before the milestone is `READY_FOR_REVIEW`. After a layer's last milestone, run its gate before starting the next layer.
5. Report the actual results and mark the feature `READY_FOR_REVIEW`.
6. Stop and wait for the user's review.
7. Fix any issues the user reports (`NEEDS_FIX`) and repeat the tests.
8. Only after the user's explicit approval: mark it `COMPLETED`, update the docs and make a git commit.
9. Stop again and wait for permission to begin the next feature.
10. Keep token usage low: read only the relevant files and document sections.

## Visual quality principles

The goal is a **mesmerising** town: immersive visuals, authentic craftsmanship and emotional warmth.

1. **No generic, cartoonish or mechanically repetitive designs.** Prefer hand-made variation: natural imperfections, worn edges, uneven stones and timber, lived-in details.
2. **Realism comes from craft, not polygon count.** Beautiful textures, natural imperfections, thoughtful lighting and shadows can transform a relatively simple model. Spend effort there before adding geometry.
3. **Optimise before sacrificing beauty,** in this order: LOD, instancing, texture compression, baked detail, adaptive quality settings. Reduce visible quality only after these.
4. **Budgets are provisional.** Polygon and asset-size budgets get revised from real measurements (Dell laptop, then a phone), not treated as fixed.
5. **Never noticeably downgrade visual quality without the user's approval.** Show before/after images and the measured gain, then ask.

## Rules

1. **Zero spend.** Use free and open-source tools only, and mention any free-tier limits.
2. **Licences:** CC0, CC-BY 4.0 (with attribution), OFL, own work, or Mixamo terms only. No NC/ND/unknown licences. Every file in `public/assets/` gets an entry in `assets.manifest.json`.
3. **No new dependency without validation:** check licence, size and need, and get the user's approval before installing.
4. Change app code only for approved implementation tasks. Keep `npm run build` passing. Refactors must not change behaviour (compare against the screenshots in `tests/baseline/`).
5. Never claim an untested result. Log results with dates.
6. Don't reverse agreed creative decisions: Kath-Kuni architecture (the International café is the one agreed exception: Himalayan + European, with a tall glass gable); tree in the square with **no bonfire there**; main stage beside the tree; a separate community stage; main bonfire in a nearby, slightly elevated deodar clearing; **hidden spring behind the café**; no stage music in quiet zones; dusk → twilight → night; gentle snow; step-free main routes.
7. Keep the world data-driven (`src/world/config/`). Keep per-frame state out of React. Write logic as pure, testable functions.
8. The user is a Python/data engineer. Briefly explain unfamiliar frontend, 3D and audio concepts, and prefer Python for tooling.
9. **Shared asset library (2 Dec 2026):** before downloading or modelling any asset, check `docs/assets/LIBRARY.md`. Load shared files by path (`public/assets/models/props/`, `public/assets/textures/<set>/`); never copy them into a venue folder. Add reusable assets there (textures through `tools/textures/`, with `TEXTURE_SETS=` for new sets only), then run `python tools/audit/library_catalogue.py`.

## Commands (run in `himalayan-town/`)

`npm run dev` · `npm run build` (typecheck + build) · `npm run lint` · `npm run preview`

## Skills (manual only)

`/build-feature` · `/create-asset` · `/test-feature` · `/save-progress`
