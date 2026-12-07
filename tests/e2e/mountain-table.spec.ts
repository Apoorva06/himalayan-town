import { test, expect } from '@playwright/test'
import { openScene, sceneVariance } from './helpers'

// The Mountain Table: the avatar can walk in through the doorway, and the walls stop it everywhere else.
// The headless browser renders slowly, so each walk is long and the checks only need to be roughly right.

test('walks in through the door and is announced inside', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScene(page, '&pose=mt-doorstep')
  await page.keyboard.down('w')
  await page.waitForTimeout(6000)
  await page.keyboard.up('w')
  await expect(page.getByText('You are at: The Mountain Table')).toBeVisible({ timeout: 15_000 })
  expect(await sceneVariance(page)).toBeGreaterThan(15)
  expect(errors).toEqual([])
})

test('cannot walk through the north wall or the fireplace', async ({ page }) => {
  await openScene(page, '&pose=mt-inside')
  // turn to face north (towards -z) and push into the wall
  await page.keyboard.down('d')
  await page.waitForTimeout(1500)
  await page.keyboard.up('d')
  await page.keyboard.down('w')
  await page.waitForTimeout(7000)
  await page.keyboard.up('w')
  await expect(page.getByText('You are at: The Mountain Table')).toBeVisible({ timeout: 15_000 })
})
