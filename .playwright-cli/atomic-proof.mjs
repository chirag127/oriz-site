import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
const root = 'C:/ws/repos/own/public/oriz-site';
const dest = root + '/.playwright-cli/researched-proof';
await mkdir(dest, { recursive: true });
const require = createRequire(root + '/site/package.json');
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const proxy = await startCaptureProxy();
const results = [];
let browser;
try {
  browser = await chromium.launch({ proxy: { server: proxy.url, bypass: '127.0.0.1' }, args: ['--disable-background-networking'] });
  for (const width of [1280, 390, 320]) for (const colorScheme of ['light', 'dark']) {
    const origin = 'http://127.0.0.1:4340';
    const row = { width, colorScheme, blocked: [], errors: [] };
    results.push(row);
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.route('**/*', route => {
      const requestedOrigin = new URL(route.request().url()).origin;
      if (requestedOrigin === origin) return route.continue();
      row.blocked.push(requestedOrigin);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => row.errors.push(error.message));
    try {
      assert.equal((await page.goto(origin + '/', { waitUntil: 'networkidle' })).status(), 200);
      assert.equal(await page.locator('main h1').count(), 1);
      assert.match(await page.locator('main h1').innerText(), /Everyday tasks\./);
      row.surface = await page.evaluate(() => ({ theme: document.documentElement.className, width: innerWidth, scroll: document.documentElement.scrollWidth, background: getComputedStyle(document.body).getPropertyValue('--background').trim(), primary: getComputedStyle(document.body).getPropertyValue('--primary').trim(), meta: document.querySelector('meta[name="theme-color"]').content }));
      assert.equal(row.surface.background, colorScheme === 'dark' ? '#171122' : '#fffaf5');
      assert.equal(row.surface.primary, colorScheme === 'dark' ? '#c4a1ff' : '#6d28d9');
      assert.equal(row.surface.meta, row.surface.background);
      assert.ok(row.surface.scroll <= width, JSON.stringify(row.surface));
      row.headings = await page.locator('main h1,main h2').allTextContents();
      row.eyebrow = await page.locator('.oriz-landing-eyebrow').first().evaluate(element => ({ transform: getComputedStyle(element).textTransform, size: getComputedStyle(element).fontSize }));
      assert.equal(row.eyebrow.transform, 'none');
      row.footer = await page.locator('footer').evaluate(element => ({ height: element.getBoundingClientRect().height, columns: getComputedStyle(element.firstElementChild).gridTemplateColumns, links: [...element.querySelectorAll('nav a')].map(link => ({ href: link.getAttribute('href'), width: link.getBoundingClientRect().width, height: link.getBoundingClientRect().height, right: link.getBoundingClientRect().right, scroll: link.scrollWidth, client: link.clientWidth })) }));
      if (width < 640) {
        assert.equal(row.footer.columns.split(' ').length, 2);
        assert.ok(row.footer.links.every(link => link.height >= 44 && link.width >= 24 && link.right <= width && link.scroll <= link.client), JSON.stringify(row.footer));
      }
      row.axe = (await new AxeBuilder({ page }).analyze()).violations;
      assert.deepEqual(row.axe, []);
      await page.screenshot({ path: `${dest}/${width}-${colorScheme}.png`, fullPage: true });
      await page.keyboard.press('Tab');
      row.skip = await page.evaluate(() => ({ text: document.activeElement.textContent.trim(), outline: getComputedStyle(document.activeElement).outlineStyle, shadow: getComputedStyle(document.activeElement).boxShadow }));
      assert.equal(row.skip.text, 'Skip to main content');
      assert.ok(row.skip.outline !== 'none' || row.skip.shadow !== 'none');
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
      const primary = page.getByRole('link', { name: /^Find a tool/ });
      assert.equal(await primary.getAttribute('href'), '/tools/');
      await primary.focus();
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '/blog/');
      const search = page.locator('[data-oriz-palette-open]').first();
      await search.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await dialog.waitFor({ state: 'visible' });
      const input = dialog.getByRole('combobox');
      await input.waitFor({ state: 'visible' });
      assert.equal(await input.evaluate(element => element === document.activeElement), true);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.hasAttribute('data-oriz-palette-open'));
      row.searchFocusRestored = true;
      const categories = page.locator('ul[aria-label="Live categories"]');
      assert.ok(await categories.getByRole('link').count() > 0);
      row.categoryLinks = await categories.getByRole('link').evaluateAll(elements => elements.map(element => ({ href: element.getAttribute('href'), tone: [...element.classList].find(name => name.startsWith('oriz-tone-')), iconColor: element.querySelector('[data-oriz-card-icon]') ? getComputedStyle(element.querySelector('[data-oriz-card-icon]')).color : null })));
      assert.equal(new Set(row.categoryLinks.map(link => link.tone)).size, 5);
      assert.equal(new Set(row.categoryLinks.map(link => link.iconColor)).size, 5);
      await page.emulateMedia({ forcedColors: 'active' });
      row.forced = await primary.evaluate(element => ({ border: getComputedStyle(element).borderTopStyle, heroBackground: getComputedStyle(document.querySelector('main section')).backgroundImage }));
      assert.equal(row.forced.heroBackground, 'none');
      assert.equal(row.forced.border, 'solid');
      assert.deepEqual(row.errors, []);
      assert.deepEqual(row.blocked, []);
    } catch (error) { row.failure = error.stack; }
    finally { await context.close(); }
    console.log(width, colorScheme, row.failure ?? 'PASS');
  }
} finally {
  if (browser) await browser.close();
  await proxy.close();
  await writeFile(dest + '/results.json', JSON.stringify({ results, proxyDenials: proxy.denials, cleanup: true }, null, 2));
}
if (results.some(row => row.failure)) process.exitCode = 1;
