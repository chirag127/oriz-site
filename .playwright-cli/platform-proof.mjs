// Normal preview: node .playwright-cli/platform-proof.mjs http://127.0.0.1:4340
// Synthetic configured preview: append --configured (never use a deployed URL).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
const require = createRequire(new URL('../site/package.json', import.meta.url));
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const target = new URL(process.argv[2]);
assert.ok(target.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Explicit HTTP loopback preview required');
assert.equal(target.pathname, '/');
assert.equal(target.search + target.hash + target.username + target.password, '');
assert.ok(process.argv.slice(3).every(arg => arg === '--configured'), 'Unknown argument');
const configured = process.argv.includes('--configured');
const origin = target.origin;
const dest = new URL(`./platform-proof/${configured ? 'configured-fixture' : 'normal-root'}/`, import.meta.url);
await mkdir(dest, { recursive: true });
const results = [];
const proxy = await startCaptureProxy();
let browser;
const paint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function accessible(page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  assert.deepEqual(result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], 'WCAG violations');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');
}
async function keyboardClick(page, locator) {
  await locator.focus();
  assert.ok(await locator.evaluate(element => element === document.activeElement), 'Control accepts focus');
  await page.keyboard.press('Enter');
}
async function preferences(page) {
  await keyboardClick(page, page.getByRole('button', { name: 'Cookie preferences', exact: true }));
  await page.getByRole('button', { name: 'Save choices', exact: true }).waitFor();
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), 'Preferences captures focus');
}
function vendor(url) {
  if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js' && url.searchParams.get('id') === 'G-ORIZTEST') return 'analytics';
  if (url.hostname === 'www.clarity.ms' && url.pathname === '/tag/oriztest') return 'recording';
}
async function isolatedContext(width, colorScheme, attempts, allowDouble = false) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    attempts.push(url.origin + url.pathname);
    if (allowDouble && vendor(url)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* Isolated inert vendor double; no controller replacement or outbound network. */' });
    return route.abort();
  });
  return context;
}
try {
  browser = await chromium.launch({ proxy: { server: proxy.url, bypass: target.hostname }, args: ['--disable-background-networking'] });
  for (const width of [390, 1280]) for (const colorScheme of ['light', 'dark']) {
    const row = { scope: configured ? 'configured synthetic fixture; real package/UI' : 'normal root; unconfigured', width, colorScheme, requests: [], errors: [] };
    results.push(row);
    const context = await isolatedContext(width, colorScheme, row.requests);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => row.errors.push(error.message));
    try {
      await page.goto(origin, { waitUntil: 'networkidle' });
      if (configured) {
        await page.getByRole('button', { name: 'Reject optional', exact: true }).waitFor();
        assert.deepEqual(row.requests, [], 'Initial choice sends no external requests');
        await accessible(page);
        await keyboardClick(page, page.getByRole('button', { name: 'Reject optional', exact: true }));
        await paint(page);
        assert.deepEqual(row.requests, [], 'Reject sends no external requests');
        await preferences(page);
        for (const purpose of ['analytics', 'recording']) assert.equal(await page.locator(`input[data-category="${purpose}"]`).isChecked(), false, 'No prechecked optional purposes');
        await accessible(page);
        await page.getByRole('button', { name: 'Close preferences', exact: true }).click();
        await paint(page);
        assert.ok(await page.getByRole('button', { name: 'Cookie preferences', exact: true }).evaluate(el => el === document.activeElement), 'Closing restores preferences focus');
      } else {
        assert.equal(await page.getByRole('button', { name: 'Allow optional', exact: true }).count(), 0, 'Unconfigured root offers no fake tracking');
      }
      await keyboardClick(page, page.locator('summary[aria-label="Theme"]'));
      await keyboardClick(page, page.locator(`[data-theme-choice="${colorScheme}"]`));
      await page.waitForFunction(scheme => document.documentElement.classList.contains('dark') === (scheme === 'dark') && localStorage.getItem('theme') === scheme, colorScheme);
      await accessible(page);
      for (const path of ['/account/', '/settings/', '/legal/privacy/', '/legal/cookies/']) {
        await page.goto(origin + path, { waitUntil: 'networkidle' });
        if (path === '/account/') {
          await page.getByRole('heading', { name: 'Account sign-in is unavailable' }).waitFor();
          assert.match(await page.locator('main').innerText(), /Authentication is not configured/);
          assert.equal(await page.getByRole('button', { name: /sign in/i }).count(), 0);
        } else if (path === '/settings/') {
          await page.locator('[data-oriz-privacy-status]').waitFor();
          assert.match(await page.locator('[data-oriz-privacy-status]').innerText(), configured ? /do not run on Settings/ : /unavailable/);
          await page.getByRole('link', { name: 'Manage your optional account' }).waitFor();
        } else {
          const text = await page.locator('main').innerText();
          assert.match(text, /separate/i);
          assert.match(text, /under-18s/);
          assert.match(text, /cannot undo|does not undo/);
          assert.match(text, /configuration/);
        }
        await accessible(page);
        await page.screenshot({ path: fileURLToPath(new URL(`${width}-${colorScheme}-${path.split('/').filter(Boolean).join('-')}.png`, dest)) });
      }
      assert.deepEqual(row.requests, [], 'No Firebase, tracker, or other external requests on unconsented pages');
      assert.deepEqual(row.errors, [], 'No browser errors');
    } catch (error) { row.failure = error.stack; process.exitCode = 1; }
    finally { await context.close(); }
    if (!configured) continue;
    for (const purpose of ['analytics', 'recording']) {
      const proof = { scope: 'configured fixture', width, colorScheme, purpose, attempts: [], errors: [] };
      results.push(proof);
      const isolated = await isolatedContext(width, colorScheme, proof.attempts, true);
      const fixture = await isolated.newPage();
      fixture.setDefaultTimeout(5000);
      fixture.on('pageerror', error => proof.errors.push(error.message));
      try {
        await fixture.goto(origin, { waitUntil: 'networkidle' });
        await fixture.getByRole('button', { name: 'Choose purposes', exact: true }).click();
        assert.deepEqual(proof.attempts, [], 'Opening choices sends nothing');
        await fixture.locator(`input[data-category="${purpose}"]`).check();
        await fixture.getByRole('button', { name: 'Save choices', exact: true }).click();
        await fixture.waitForFunction(p => p === 'analytics' ? !!window.dataLayer?.some(item => item[0] === 'config') : !!window.clarity?.q?.length, purpose);
        // Wait for the actual script response as Clarity queues its command before loading.
        await fixture.waitForLoadState('networkidle');
        assert.deepEqual(proof.attempts, [purpose === 'analytics' ? 'https://www.googletagmanager.com/gtag/js' : 'https://www.clarity.ms/tag/oriztest'], 'Only selected purpose loads');
        if (purpose === 'analytics') {
          const commands = await fixture.evaluate(() => window.dataLayer.map(item => Array.from(item)));
          const configuration = commands.find(args => args[0] === 'config')[2];
          assert.equal(configuration.send_page_view, false);
          assert.equal(configuration.allow_google_signals, false);
          for (const command of commands.filter(args => args[0] === 'consent')) {
            for (const key of ['ad_storage', 'ad_user_data', 'ad_personalization']) assert.equal(command[2][key], 'denied');
          }
        } else {
          assert.equal(await fixture.locator('html').getAttribute('data-clarity-mask'), 'true');
          const commands = await fixture.evaluate(() => window.clarity.q);
          assert.ok(commands.some(args => args[0] === 'consentv2' && args[1]?.analytics_Storage === 'granted' && args[1]?.ad_Storage === 'denied'));
        }
        await preferences(fixture);
        await fixture.getByRole('button', { name: 'Reject optional', exact: true }).click();
        await fixture.waitForFunction(p => p === 'analytics' ? window['ga-disable-G-ORIZTEST'] === true : window.clarity?.q?.some(args => args[0] === 'consentv2' && args[1]?.analytics_Storage === 'denied'), purpose);
        const count = proof.attempts.length;
        await preferences(fixture);
        assert.equal(await fixture.locator(`input[data-category="${purpose}"]`).isChecked(), false);
        await fixture.getByRole('button', { name: 'Close preferences', exact: true }).click();
        await fixture.reload({ waitUntil: 'networkidle' });
        assert.equal(proof.attempts.length, count, 'Persisted withdrawal does not reload provider');
        await accessible(fixture);
        // Grant through the actual UI on a sensitive route; configuration alone
        // must never override route gating, even with affirmative consent.
        for (const path of ['/settings/', '/account/']) {
          await fixture.goto(origin + path, { waitUntil: 'networkidle' });
          await preferences(fixture);
          await fixture.getByRole('button', { name: 'Allow optional', exact: true }).click();
          await fixture.waitForLoadState('networkidle');
          assert.equal(proof.attempts.length, count, `${path}: consent cannot activate trackers or Firebase`);
        }
        assert.deepEqual(proof.errors, []);
      } catch (error) { proof.failure = error.stack; process.exitCode = 1; }
      finally { await isolated.close(); }
    }
  }
} finally {
  await browser?.close();
  await proxy.close();
  await writeFile(new URL('results.json', dest), JSON.stringify({ configured, origin, results, proxyDenials: proxy.denials }, null, 2));
}
