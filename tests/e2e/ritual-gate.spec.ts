import { test, expect } from '@playwright/test'

// The wishing-ritual proof of concept is developer-only: the production build must ignore ?ritual=1,
// show the normal town and never request the ritual code or its font.
test('production build ignores ?ritual=1', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('/?test=1&ritual=1')
  await page.locator('canvas').waitFor()
  await expect(page.getByText('An Indian winter evening')).toBeVisible()
  await expect(page.getByText('Wishing ritual')).toHaveCount(0)
  expect(requests.filter((u) => /ritual|kalam/i.test(new URL(u).pathname))).toEqual([])
})
