import { test, expect } from '@playwright/test'
import { openScene, sceneVariance } from './helpers'

// REG-01 / REG-02: fixed views of the town. Snow, flames and auto-rotate are frozen by ?test=1.
const VIEWS: Record<string, string> = {
  tour: '',
  entrance: '&pose=entrance',
  'square-tree': '&pose=square-tree',
  'square-stage': '&pose=square-stage',
  lane: '&pose=lane',
  cafe: '&pose=cafe',
  spring: '&pose=spring',
  bonfire: '&pose=bonfire',
}

for (const [name, query] of Object.entries(VIEWS)) {
  test(`view: ${name}`, async ({ page }) => {
    await openScene(page, query)
    expect(await sceneVariance(page)).toBeGreaterThan(15)
    await expect(page).toHaveScreenshot(`${name}.png`)
  })
}
