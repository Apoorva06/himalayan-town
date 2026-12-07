import { test, expect } from '@playwright/test'

// Mithu's fortune as a visitor gets it (?anim=town): click-to-walk to his station, press E, he runs his sequence and
// lays the slip on the table, the paper slip opens; a second ask the same day is politely refused and the slip can be
// re-opened. Frames of each step go to test-results/mithu/ (the report uses them).
const SHOTS = process.env.MITHU_SHOTS ?? 'test-results/mithu'

test('walk to Mithu, ask (E), slip shown, second ask refused', async ({ page }) => {
  test.setTimeout(420_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?test=1&town=new&layout=suggested&anim=town&mute=1&light=twilight', { timeout: 240_000 })
  await page.evaluate(() => localStorage.removeItem('town.mithu.visit'))
  await page.waitForFunction(() => (window as unknown as { __townLife?: { getState: () => { status: Record<string, { s: string }> } } }).__townLife?.getState().status['fortune_cabin/mithu']?.s === 'bound', null, { timeout: 240_000 })
  await page.getByRole('button', { name: 'hide' }).click().catch(() => {})
  await page.getByRole('button', { name: 'Enter the town' }).click()
  await page.waitForFunction(() => typeof (window as unknown as { __walkTo?: unknown }).__walkTo === 'function', null, { timeout: 60_000 })

  // click-to-walk to the visitor's spot in front of Mithu (the station prompt carried to the venue's town spot)
  const station = await page.evaluate(() => (window as unknown as { __promptsNow: () => { id: string; x: number; z: number }[] }).__promptsNow().find((p) => p.id.endsWith(':mithu_station'))!)
  expect(station).toBeTruthy()
  // the exact spot may sit on a blocked nav cell (the table's edge): try points inside the prompt's radius, nearest first;
  // the nav grid can still be baking just after entering, so retry for a while
  const ok = await page.evaluate(async ([x, z]) => {
    const walk = (window as unknown as { __walkTo: (x: number, z: number) => boolean }).__walkTo
    for (let tries = 0; tries < 20; tries++) {
      for (const r of [0, 0.3, 0.55, 0.8]) for (let a = 0; a < 8; a++) if (walk(x + r * Math.sin((a * Math.PI) / 4), z + r * Math.cos((a * Math.PI) / 4))) return true
      await new Promise((res) => setTimeout(res, 1500))
    }
    return false
  }, [station.x, station.z])
  expect(ok).toBe(true)
  const action = page.getByTestId('prompt-action')
  await expect(action).toBeVisible({ timeout: 120_000 })
  await expect(action).toContainText('Ask Mithu for your fortune (E / tap)')
  await page.screenshot({ path: `${SHOTS}/1-prompt.png` })

  // E: Mithu picks a slip and lays it down; the slip opens with his card.place (before the 11 s fallback)
  const t0 = Date.now()
  await page.keyboard.press('e')
  await expect(page.getByTestId('mithu-note')).toBeVisible()
  for (const t of [1.5, 3.5, 5.5]) { await page.waitForTimeout(Math.max(0, t * 1000 - (Date.now() - t0))); await page.screenshot({ path: `${SHOTS}/2-sequence-${t}s.png` }) }
  const slip = page.getByTestId('mithu-slip')
  await expect(slip).toBeVisible({ timeout: 15_000 })
  expect(Date.now() - t0).toBeLessThan(10_500)
  const rec = await page.evaluate(() => (window as unknown as { __mithuVisit: { record: { cardId: string; eventId: string } } }).__mithuVisit.record)
  expect(rec.eventId).toMatch(/^mithu-/)
  await page.screenshot({ path: `${SHOTS}/3-slip.png` })

  // the slip lies on the table in the 3D scene too
  expect(await page.evaluate(() => { let v = false; (window as unknown as { __town: { scene: { traverse: (f: (o: { name: string; visible: boolean }) => void) => void } } }).__town.scene.traverse((o) => { if (o.name === 'mithu-slip' && o.visible) v = true }); return v })).toBe(true)

  // close, ask again: refused politely, and the visitor can re-open the same slip
  await page.getByRole('button', { name: 'Close the slip' }).click()
  await expect(slip).toBeHidden()
  await page.keyboard.press('e')
  const note = page.getByTestId('mithu-note')
  await expect(note).toContainText('Mithu has already chosen for you today')
  await page.screenshot({ path: `${SHOTS}/4-again.png` })
  await note.getByRole('button').click()
  await expect(slip).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __mithuVisit: { slip: string } }).__mithuVisit.slip)).toBe(rec.cardId)
  expect(errors).toEqual([])
})
