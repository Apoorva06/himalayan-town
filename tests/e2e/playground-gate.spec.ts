import { test, expect } from '@playwright/test'

// The Material Playground is developer-only: the production build (which these tests run against)
// must ignore ?playground=1 and show the normal town, with no Leva panel and no playground request.
test('production build ignores ?playground=1', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('/?test=1&playground=1')
  await page.locator('canvas').waitFor()
  await expect(page.getByText('An Indian winter evening')).toBeVisible()
  await expect(page.getByText('Material Playground')).toHaveCount(0)
  expect(requests.filter((u) => /playground|leva|assets-src/i.test(new URL(u).pathname))).toEqual([])
})
