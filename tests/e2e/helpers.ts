import type { Page } from '@playwright/test'

/** Waits for the 3D scene to render, then returns the pixel standard deviation of the page (0 = blank). */
export async function sceneVariance(page: Page): Promise<number> {
  const png = (await page.screenshot()).toString('base64')
  return page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let sum = 0, sq = 0, n = 0
    for (let i = 0; i < d.length; i += 16) {
      const v = (d[i] + d[i + 1] + d[i + 2]) / 3
      sum += v; sq += v * v; n++
    }
    const mean = sum / n
    return Math.sqrt(sq / n - mean * mean)
  }, png)
}

export async function openScene(page: Page, query: string) {
  await page.goto(`/?test=1${query}`)
  await page.locator('canvas').waitFor()
  await page.waitForTimeout(6000) // fonts, shaders and camera settle
}
