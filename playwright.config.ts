import { defineConfig } from '@playwright/test'

// Browser tests run against the production build (vite preview).
export default defineConfig({
  testDir: 'tests/e2e',
  testIgnore: ['**/.claude/**'],
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  snapshotPathTemplate: 'tests/baseline/{arg}{ext}',
  expect: { timeout: 30_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1366, height: 768 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
