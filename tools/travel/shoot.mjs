// Quick travel review shots and checks (dev server on :5210 with ?town=new&travel=1). Run from himalayan-town/: node tools/travel/shoot.mjs
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('@playwright/test');
const OUT = 'docs/renders/travel/';
const URL = 'http://127.0.0.1:5210/?town=new&travel=1&pose=entrance&light=dusk';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const report = {};
async function open(viewport, mobile = false) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__town && window.__travel, null, { timeout: 120000 });
  await page.evaluate(() => window.__town.ready());
  await page.waitForTimeout(1500);
  return page;
}
const mode = process.argv[2] ?? 'all';
// desktop
const page = await open({ width: 1366, height: 768 });
// arrivals: every destination resolves and lands on a free spot
report.arrivals = await page.evaluate(() => Object.fromEntries(window.__travel.DESTINATIONS.map((d) => { const a = window.__travel.arrivalFor(d.id); return [d.id, a ? { x: +a.x.toFixed(2), z: +a.z.toFixed(2), h: +a.heading.toFixed(2), free: !window.__travel.blocked(a.x, a.z) } : null]; })));
await page.keyboard.press('m');
await page.waitForTimeout(500);
await page.screenshot({ path: OUT + 'panel-desktop.png' });
report.listed = await page.$$eval('[data-testid^="travel-"].tv-item', (b) => b.map((x) => x.dataset.testid));
await page.keyboard.press('Escape');
report.closedByEsc = (await page.$('[data-testid="travel-panel"]')) === null;
// mid-fade
await page.keyboard.press('g');
await page.click('[data-testid="travel-temple"]');
await page.waitForFunction(() => +getComputedStyle(document.querySelector('[data-testid="travel-mist"]')).opacity > 0.5, null, { timeout: 5000, polling: 'raf' });
await page.screenshot({ path: OUT + 'transition-mid-fade.png' });
await page.waitForFunction(() => !window.__travel.useTravel.getState().busy, null, { timeout: 10000 });
await page.waitForTimeout(800);
await page.screenshot({ path: OUT + 'arrival-temple.png' });
report.atTemple = await page.evaluate(() => ({ x: window.__travel.player.x, z: window.__travel.player.z }));
// wishing ritual
await page.keyboard.press('m');
await page.click('[data-testid="travel-make-wish"]');
await page.waitForTimeout(400);
await page.screenshot({ path: OUT + 'ritual-1-begin.png' });
await page.click('[data-testid="ritual-go-spring"]');
await page.waitForFunction(() => window.__travel.useTravel.getState().ritual.step === 'reflecting', null, { timeout: 15000 });
await page.waitForTimeout(900);
await page.screenshot({ path: OUT + 'ritual-1-reflection.png' });
await page.waitForFunction(() => window.__travel.useTravel.getState().ritual.step === 'writing', null, { timeout: 15000 });
await page.fill('[data-testid="ritual-wish-text"]', 'May my grandmother see the snow again');
await page.waitForTimeout(300);
await page.screenshot({ path: OUT + 'ritual-2-write.png' });
await page.click('[data-testid="ritual-write"]');
await page.waitForTimeout(400);
await page.screenshot({ path: OUT + 'ritual-3-carry.png' });
report.springDiscoveredByTravel = await page.evaluate(() => window.__travel.useTravel.getState().discovered.has('secret_spring'));
await page.click('[data-testid="ritual-go-tree"]');
await page.waitForFunction(() => window.__travel.useTravel.getState().ritual.step === 'atTree', null, { timeout: 15000 });
await page.waitForTimeout(900);
await page.screenshot({ path: OUT + 'ritual-4-arrival-wishing-tree.png' });
await page.click('[data-testid="ritual-tie"]');
await page.waitForFunction(() => window.__travel.useTravel.getState().ritual.step === 'bloomed', null, { timeout: 15000 });
await page.screenshot({ path: OUT + 'ritual-4-bloomed.png' });
report.wishStep = await page.evaluate(() => window.__travel.useTravel.getState().ritual);
await page.click('[data-testid="ritual-done"]');
await page.waitForTimeout(600);
report.hintNearTree = (await page.$('[data-testid="wish-hint"]')) !== null;
await page.screenshot({ path: OUT + 'wish-hint.png' });
// walking discovery: step towards the spring on foot (small steps)
report.walkDiscovery = await page.evaluate(async () => {
  const t = window.__travel; const a = t.arrivalFor('secret_spring');
  const p = t.player; p.x = a.x + 9; p.z = a.z; await new Promise((r) => setTimeout(r, 600));
  for (let i = 0; i < 10; i++) { p.x -= 1; await new Promise((r) => setTimeout(r, 300)); if (t.useTravel.getState().discovered.has('secret_spring')) return { found: true, step: i }; }
  return { found: false };
});
await page.keyboard.press('m');
await page.waitForTimeout(400);
await page.screenshot({ path: OUT + 'panel-after-discovery.png' });
await page.close();
// mobile
const m = await open({ width: 390, height: 844 }, true);
await m.click('[data-testid="travel-open"]');
await m.waitForTimeout(500);
await m.screenshot({ path: OUT + 'panel-mobile.png' });
report.mobilePanelTop = await m.$eval('[data-testid="travel-panel"]', (e) => e.getBoundingClientRect().top / innerHeight);
report.mobileButton = await m.$eval('[data-testid="travel-open"]', (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
await m.close();
console.log(JSON.stringify(report, null, 1));
await browser.close();
