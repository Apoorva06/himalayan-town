import { test, expect } from '@playwright/test'
import { openScene, sceneVariance } from './helpers'

test('3D scene renders (canvas is not blank)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScene(page, '')
  expect(await sceneVariance(page)).toBeGreaterThan(15)
  expect(errors).toEqual([])
})
