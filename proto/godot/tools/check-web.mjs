// CI check for the Godot web export: opens build/ in Chromium (software WebGL2),
// waits for the meadow, taps a tile twice to walk, and fails on script errors.
// Usage: node tools/check-web.mjs http://localhost:8060/index.html
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const url = process.argv[2];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
mkdirSync('shots', { recursive: true });
await page.goto(url);
await page.waitForTimeout(12000);
await page.screenshot({ path: 'shots/1-start.png' });
const tap = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(600); };
await tap(195 + 96, 272 - 48);
await page.screenshot({ path: 'shots/2-plan.png' });
await tap(195 + 96, 272 - 48);
await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/3-walked.png' });
await page.mouse.click(390 - 70, 844 - 80); // Rest
await page.waitForTimeout(2000);
await page.screenshot({ path: 'shots/4-rest.png' });
await browser.close();
writeFileSync('shots/console.txt', logs.join('\n'));
console.log(logs.join('\n'));
const bad = logs.filter((l) => /SCRIPT ERROR|pageerror|Parse Error|USER ERROR/.test(l));
if (bad.length) { console.error('Errors:\n' + bad.join('\n')); process.exit(1); }
