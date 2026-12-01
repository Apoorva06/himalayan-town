import { expect, test } from '@playwright/test'

type MpWindow = { __mp: { netInfo: { selfId: string; rttMs: number }; remotes: Map<string, { x: number; z: number }[]>; player: { x: number; z: number } } }

// MP-08 / T17: two browsers see each other walk (S01.3, S01.4).
// Software rendering in the test browser makes the pages slow, hence the long waits.
test('two guests see each other walk', async ({ browser }) => {
  test.setTimeout(300_000)
  const slow = { timeout: 120_000 }
  const ctxA = await browser.newContext()
  const ctxB = await browser.newContext()
  const a = await ctxA.newPage()
  const b = await ctxB.newPage()
  for (const [page, name] of [[a, 'Asha'], [b, 'Ben']] as const) {
    await page.goto(`/?mp=1&name=${name}`)
    await page.getByRole('button', { name: 'Enter the town' }).click()
  }
  for (const page of [a, b]) {
    await expect(page.getByTestId('mp-status')).toHaveAttribute('data-status', 'connected', slow)
    await expect(page.getByTestId('mp-status')).toHaveAttribute('data-count', '2', slow)
  }
  const idA = await a.evaluate(() => (window as unknown as MpWindow).__mp.netInfo.selfId)
  const seenByB = () => b.evaluate((id) => {
    const buf = (window as unknown as MpWindow).__mp.remotes.get(id)
    return buf?.length ? buf[buf.length - 1] : null
  }, idA)
  await expect.poll(seenByB, slow).not.toBeNull()
  const before = (await seenByB())!

  // move A along the street in walking-sized steps (keyboard walking is covered by the other tests;
  // the test browser renders in software at only a few frames per second)
  for (let i = 0; i < 8; i++) {
    await a.evaluate(() => { (window as unknown as MpWindow).__mp.player.z -= 1 })
    await a.waitForTimeout(300)
  }
  const self = await a.evaluate(() => ({ ...(window as unknown as MpWindow).__mp.player }))
  expect(Math.hypot(self.x - before.x, self.z - before.z)).toBeGreaterThan(7)
  await expect.poll(async () => {
    const now = await seenByB()
    return now ? Math.hypot(now.x - self.x, now.z - self.z) : 99
  }, slow).toBeLessThan(0.05)

  // the other guest is drawn with a name tag
  await b.waitForTimeout(1500)
  await b.screenshot({ path: 'test-results/mp-two-guests.png' })
  const rtt = await b.evaluate(() => (window as unknown as MpWindow).__mp.netInfo.rttMs)
  console.log(`round trip on this machine: ${rtt.toFixed(1)} ms`)

  await ctxA.close()
  await expect(b.getByTestId('mp-status')).toHaveAttribute('data-count', '1', slow)
  await ctxB.close()
})
