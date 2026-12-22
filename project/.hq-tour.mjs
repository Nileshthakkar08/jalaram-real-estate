import { chromium } from '@playwright/test';
const out = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !m.text().includes('500') && errors.push(m.type() + ': ' + m.text().slice(0, 300)));
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('http://localhost:3005/home-quest', { waitUntil: 'networkidle', timeout: 240000 });
await page.evaluate(() => window.scrollTo(0, 330));
await page.waitForSelector('.hq-stage[data-scene="ready"]', { timeout: 180000 });
await page.locator('.hq-zone-chips button', { hasText: 'Science City' }).click({ timeout: 120000 });
await page.getByRole('button', { name: 'Explore inside a sample home' }).click({ timeout: 120000 });
await page.waitForSelector('.hq-tour-stage[data-ready="true"]', { timeout: 300000 }).catch(() => errors.push('tour not ready'));
const shot = async (name, wait = 9000) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/tour-${name}.png`, timeout: 240000, animations: 'allow' }); };
await shot('overview', 12000);
for (const room of (process.argv[3] || 'Living & dining,Kitchen,Master bedroom,Bathroom,Balcony').split(',')) {
  await page.locator('.hq-tour-rooms button', { hasText: room }).click({ timeout: 120000 });
  await shot(room.split(' ')[0].toLowerCase().replace('&', ''));
}
console.log(errors.slice(0, 15).join('\n') || 'no console errors');
await browser.close();
