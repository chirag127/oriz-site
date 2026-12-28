// Offline only: node .playwright-cli/static-info-proof.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../site/package.json', import.meta.url));
const { chromium } = require('playwright');
const root = new URL('../', import.meta.url);
const { staticDirs } = JSON.parse(await readFile(new URL('editorial-targets.json', import.meta.url), 'utf8'));
assert.equal(staticDirs.length, 16);
const mounted = new Map([
  ['subs/oriz-apps/subs/oriz-apps-chat/muse/gh-info', '/apps/chat/muse/'],
  ['subs/oriz-apps/subs/oriz-apps-chat/persona/gh-info', '/apps/chat/persona/'],
  ['subs/oriz-apps/subs/oriz-apps-chat/site/gh-info', '/apps/chat/'],
]);
const browser = await chromium.launch({ headless: true });
const rows = [];
async function expectTheme(page, expected) {
  await page.waitForFunction(value => document.documentElement.classList.contains('dark') === (value === 'dark') && document.documentElement.style.colorScheme === value, expected, { timeout: 2000 });
}
try {
  for (const dir of staticDirs) {
    assert.match(dir, /^subs\/oriz-(apps|tools|play|learn)\//);
    const html = await readFile(new URL(`${dir}/index.html`, root), 'utf8');
    const css = await readFile(new URL(`${dir}/oriz-design.css`, root), 'utf8');
    const errors = [];
    const context = await browser.newContext({ colorScheme: 'light', serviceWorkers: 'block' });
    try {
      // Every request is fulfilled from an allowlisted local file or aborted.
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === 'https://oriz.in' && url.pathname === '/__static-info/index.html') return route.fulfill({ contentType: 'text/html', body: html });
        if (url.origin === 'https://oriz.in' && url.pathname === '/__static-info/oriz-design.css') return route.fulfill({ contentType: 'text/css', body: css });
        errors.push(`Unexpected request: ${url.href}`);
        return route.abort();
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('https://oriz.in/__static-info/index.html');
      await expectTheme(page, 'light');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expectTheme(page, 'dark');
      const writer = await context.newPage();
      await writer.goto('https://oriz.in/__static-info/index.html');
      for (const [choice, expected] of [['light', 'light'], ['dark', 'dark'], ['system', 'dark'], ['invalid', 'dark'], [null, 'dark']]) {
        await writer.evaluate(value => value === null ? localStorage.removeItem('theme') : localStorage.setItem('theme', value), choice);
        await expectTheme(page, expected);
        await page.reload();
        await expectTheme(page, expected);
      }
      await writer.evaluate(() => localStorage.setItem('theme', 'light'));
      await expectTheme(page, 'light');
      await page.emulateMedia({ colorScheme: 'light' });
      await page.emulateMedia({ colorScheme: 'dark' });
      await expectTheme(page, 'light');
      await writer.evaluate(() => localStorage.clear());
      await expectTheme(page, 'dark');
      await page.emulateMedia({ colorScheme: 'light' });
      await expectTheme(page, 'light');
      const destination = mounted.get(dir);
      if (destination) {
        const links = await page.locator('a[href]').evaluateAll(anchors => anchors.map(a => a.href));
        assert.ok(links.includes(`https://oriz.in${destination}`), `${dir}: mounted app link missing`);
        assert.ok(links.includes(`https://oriz.in${destination}llms.txt`), `${dir}: mounted llms link missing`);
        assert.ok(!links.some(link => /^https:\/\/(muse|persona)\.oriz\.in/.test(link)), `${dir}: obsolete app link`);
      }
      const canonical = await page.evaluate(() => document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null);
      if (canonical) assert.match(canonical, /^https:\/\/chirag127\.github\.io\//);
      await page.evaluate(() => {
        Storage.prototype.getItem = () => { throw new DOMException('Blocked read', 'SecurityError'); };
        dispatchEvent(new StorageEvent('storage', { key: 'theme' }));
      });
      await expectTheme(page, 'light');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expectTheme(page, 'dark');
      await page.emulateMedia({ colorScheme: 'light' });
      await expectTheme(page, 'light');
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked storage', 'SecurityError'); } });
      });
      await page.reload();
      await expectTheme(page, 'light');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expectTheme(page, 'dark');
      await page.evaluate(() => dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'light' })));
      await expectTheme(page, 'dark');
      await page.emulateMedia({ colorScheme: 'light' });
      await expectTheme(page, 'light');
      assert.deepEqual(errors, [], dir);
      rows.push({ file: `${dir}/index.html`, theme: 'PASS: OS light/dark; stored light/dark/system/invalid/removal; reload; OS updates; cross-tab storage and clear; storage exception', destination: destination ? `https://oriz.in${destination} (offline link assertion only)` : 'UNKNOWN mounted destination: owning config retains subdomain; category catalogue alone is not a mount' });
    } catch (error) {
      rows.push({ file: `${dir}/index.html`, status: 'FAIL', error: error.message });
      process.exitCode = 1;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ mode: 'isolated offline actual source files; no live activation claim', rows }, null, 2));
