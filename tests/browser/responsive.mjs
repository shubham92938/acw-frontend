// Optional real-Chromium responsive regression checks. See README for setup.
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const routes = [
  '/', '/about', '/services', '/services/construction', '/projects', '/designs',
  '/materials', '/contact', '/quote', '/erp', '/erp/enquiries', '/erp/customers',
  '/erp/customers/sample-customer-1', '/erp/projects', '/erp/designs', '/erp/materials',
  '/erp/site', '/erp/labour', '/erp/estimates', '/erp/expenses', '/erp/invoices',
  '/erp/payments', '/erp/communications', '/erp/team', '/erp/reports',
  '/erp/documents', '/erp/notifications', '/erp/settings'
];
const widths = [240, 280, 320, 375, 768, 1024, 1440, 1920, 2560];
const probe = net.createServer();
await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
server.stdout.on('data', data => { logs += data; });
server.stderr.on('data', data => { logs += data; });
let browser;
try {
  const deadline = Date.now() + 20000;
  let ready = false;
  while (Date.now() < deadline && server.exitCode === null) {
    try { if ((await fetch(base)).ok) { ready = true; break; } } catch { /* server starting */ }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  assert.ok(ready, `Vite did not start. ${logs}`);
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
    args: process.env.RESPONSIVE_NO_SANDBOX === '1' ? ['--no-sandbox'] : []
  });
  const check = async (page, name, width) => {
    const result = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    assert.ok(result.document <= result.viewport + 1 && result.body <= result.viewport + 1,
      `${name} at ${width}px overflows the page: ${JSON.stringify(result)}`);
  };
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const path of routes) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.locator('#root .erp, #root main').first().waitFor();
      await check(page, path, width);
    }
    assert.deepEqual(errors, [], `Browser errors at ${width}px`);
    await page.close();
    console.log(`Passed page overflow checks at ${width}px`);
  }
  for (const width of [240, 320, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/');
    if (width <= 900) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await check(page, 'public navigation', width);
      assert.ok(await page.getByRole('navigation', { name: 'Mobile navigation' }).isVisible());
      await page.getByRole('button', { name: 'Close menu' }).click();
      const cta = await page.getByRole('link', { name: 'Explore Projects', exact: true }).boundingBox();
      const cue = await page.getByRole('link', { name: 'Scroll to our approach' }).boundingBox();
      assert.ok(!cta || !cue || cta.y + cta.height <= cue.y || cue.x + cue.width <= cta.x || cue.y + cue.height <= cta.y || cta.x + cta.width <= cue.x, 'Hero scroll cue must not overlap its CTA');
    }
    await page.goto(base + '/erp');
    if (width <= 760) {
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await check(page, 'workspace navigation', width);
      await page.getByRole('button', { name: 'Close navigation' }).first().click();
    }
    const search = page.getByRole('button', { name: 'Search workspace' });
    assert.ok(await search.isVisible());
    assert.ok(await search.locator('svg').isVisible(), 'Search icon must remain visible on mobile');
    await search.click();
    await check(page, 'workspace search', width);
    await page.keyboard.press('Escape');
    await page.goto(base + '/erp/materials');
    await page.getByRole('button', { name: 'Add material', exact: true }).click();
    await check(page, 'material form', width);
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Project plans' }).click();
    await page.getByRole('button', { name: 'Record delivery for Cement' }).click();
    await check(page, 'delivery form', width);
    await page.keyboard.press('Escape');
    await page.goto(base + '/erp/site');
    await page.getByRole('tab', { name: 'Site visits' }).click();
    await check(page, 'site visit calendar', width);
    const calendar = await page.locator('.svc-calendar').boundingBox();
    const projectFilter = await page.getByLabel('Filter visit calendar by project').boundingBox();
    assert.ok(projectFilter.x >= calendar.x && projectFilter.x + projectFilter.width <= calendar.x + calendar.width + 1, 'Calendar project filter should fit within its panel');
    await page.getByRole('button', { name: 'Add site visit' }).click();
    await check(page, 'site visit form', width);
    await page.keyboard.press('Escape');
    await page.goto(base + '/erp/estimates');
    await page.getByRole('button', { name: 'Open estimate builder' }).click();
    await page.getByRole('button', { name: 'Add manual line' }).click();
    await check(page, 'estimate builder', width);
    await page.goto(base + '/erp/customers/sample-customer-1');
    for (const name of ['House designs', 'Materials', 'Site work', 'Charges & documents', 'Project files', 'Work report']) {
      await page.getByRole('button', { name, exact: true }).click();
      await check(page, `customer ${name}`, width);
    }
    assert.deepEqual(errors, [], `Browser errors at ${width}px`);
    await page.close();
    console.log(`Passed navigation and workflow checks at ${width}px`);
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
