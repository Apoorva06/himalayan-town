import { test, expect } from '@playwright/test'
import { openScene, sceneVariance } from './helpers'

// The International café: the avatar walks in through the open door; the host's switch is in Settings.
// The headless browser renders slowly, so each walk is long and the checks only need to be roughly right.

test('walks in through the door and is announced inside', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScene(page, '&pose=ic-doorstep')
  await page.keyboard.down('w')
  await page.waitForTimeout(6000)
  await page.keyboard.up('w')
  await expect(page.getByText('You are at: International café')).toBeVisible({ timeout: 15_000 })
  expect(await sceneVariance(page)).toBeGreaterThan(15)
  expect(errors).toEqual([])
})

test('the balcony view from a fixed camera renders (water, lanterns, mountains)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScene(page, '&shot=ic-mountains')
  expect(await sceneVariance(page)).toBeGreaterThan(15)
  expect(errors).toEqual([])
})

test('the host switch is in Settings, and the piano is never offered for closing', async ({ page }) => {
  await openScene(page, '')
  await page.getByRole('button', { name: 'Settings' }).click()
  const toggle = page.getByLabel(/close the café balcony/i)
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await expect(toggle).toBeChecked()
  await expect(page.getByText(/piano is never closed/i)).toBeVisible()
  await expect(page.getByLabel(/piano/i)).toHaveCount(0)
})
