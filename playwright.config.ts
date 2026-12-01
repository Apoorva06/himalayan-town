import { defineConfig } from '@playwright/test'

// Browser tests run against the production build (vite preview).
// E2E_PORT lets a second working copy (git worktree) test its own build while another preview runs.
const PORT = Number(process.env.E2E_PORT ?? 4173)
export default defineConfig({
  testDir: 'tests/e2e',
  // tests are only collected from tests/e2e, so other worktrees (under .claude/worktrees) are never picked up;
  // a broader '**/.claude/**' ignore also matched a worktree's own path and found no tests there
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  snapshotPathTemplate: 'tests/baseline/{arg}{ext}',
  expect: { timeout: 30_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1366, height: 768 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: [
    {
      command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: true,
      timeout: 180_000,
    },
    // multiplayer room server (S01); the preview server forwards /mp to it
    { command: 'npm run mp:server', port: 2567, reuseExistingServer: true, timeout: 30_000 },
  ],
})
