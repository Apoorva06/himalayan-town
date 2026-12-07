import { chromium } from '@playwright/test';
import { pathToFileURL } from 'url';
const [,, svg, png] = process.argv;
const b = await chromium.launch({ args: ['--disable-gpu', '--use-angle=swiftshader'] });
const p = await b.newPage({ viewport: { width: 900, height: 620 } });
await p.goto(pathToFileURL(svg).href); await p.screenshot({ path: png, timeout: 90000, animations: 'disabled' }); await b.close();
