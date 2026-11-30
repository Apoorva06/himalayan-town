# Baseline screenshots (REG-01 / REG-02)

These are the approved reference views of the town, captured by Playwright (`tests/e2e/baseline.spec.ts`) using `?test=1`, which freezes snow, flames and auto-rotation. Viewport 1366×768; Chromium with the SwiftShader software renderer, which is deterministic.

The views are `tour`, `entrance`, `square-tree`, `square-stage`, `lane`, `cafe`, `spring` and `bonfire`. `npm run test:e2e` fails if any view differs by more than 1% of pixels.

Re-capture only after an approved visual change: `npx playwright test --update-snapshots`.

History: on 30 Nov 2026, a single-shot headless Chrome capture gave a blank canvas. Playwright with real waits works.
