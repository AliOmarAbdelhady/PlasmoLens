// Screenshots of the live site at 3x density, using the hero (training) cell.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const A = fileURLToPath(new URL('../assets/', import.meta.url)), U = 'https://plasmolens.pages.dev';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 3, colorScheme: 'light', reducedMotion: 'reduce' })).newPage();
const skip = async () => { const s = p.getByRole('button', { name: /skip tips/i }); if (await s.count()) { await s.first().click(); await p.waitForTimeout(300); } };
await p.goto(U + '/analyse', { waitUntil: 'networkidle' }); await skip();
await p.locator('input[type=file]').first().setInputFiles({ name: 'cell.png', mimeType: 'image/png', buffer: (await import('fs')).readFileSync(process.argv[2] ?? A + 'cells/hero.png') });
await p.waitForTimeout(1500);
if (!/result/.test(p.url())) { const go = p.getByRole('button', { name: /analyse/i }); if (await go.count()) await go.last().click(); }
await p.waitForURL(/\/result\//, { timeout: 60000 }); await skip(); await p.waitForTimeout(800);
const id = p.url().split('/').pop(); await p.screenshot({ path: A + 'screens/raw_result.png', fullPage: true });
await p.goto(U + '/studio?tool=microscope&id=' + id, { waitUntil: 'networkidle' }); await skip(); await p.waitForTimeout(1500);
await p.screenshot({ path: A + 'screens/raw_microscope.png', fullPage: true });
await p.getByRole('button', { name: 'Lens', exact: true }).click(); await p.waitForTimeout(800);
await p.screenshot({ path: A + 'screens/raw_microscope_lens.png', fullPage: true });
await p.goto(U + '/studio?tool=replay&id=' + id, { waitUntil: 'networkidle' }); await skip();
const s = p.locator('input[type=range]').first();
for (const v of [3, 11, 19.5]) {
  await s.evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  await p.waitForTimeout(400); await p.screenshot({ path: A + `screens/raw_rewind_${Math.floor(v)}.png`, fullPage: true });
}
await b.close();
