import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
const root = 'C:/ws/repos/own/public/oriz-site';
const require = createRequire(`${root}/site/package.json`);
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:4341';
const moduleUrl = `${origin}/@fs/${root}/subs/oriz-misc/subs/oriz-kit/packages/oriz-shell/dist/ui/command-palette.js`;
const inspect = process.argv.includes('--inspect');
const results = { inspect, console: [], errors: [], requests: [], blocked: [], httpErrors: [] };
const response = await fetch(moduleUrl);
results.module = { url: moduleUrl, status: response.status, contentType: response.headers.get('content-type') };
const body = await response.text();
if (!response.ok) results.module.body = body;
const boundaryUrl = `${origin}/@fs/${root}/scripts/capture-proxy.mjs`;
const boundaryResponse = await fetch(boundaryUrl);
results.boundary = { url: boundaryUrl, status: boundaryResponse.status };
await boundaryResponse.text();
const proxy = await startCaptureProxy();
let browser;
try {
  browser = await chromium.launch({ proxy: { server: proxy.url, bypass: '127.0.0.1' }, args: ['--disable-background-networking'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    results.blocked.push(new URL(route.request().url()).origin);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) results.console.push({ type: message.type(), text: message.text() }); });
  page.on('pageerror', error => results.errors.push(error.message));
  page.on('requestfailed', request => results.requests.push({ url: request.url(), failure: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) results.httpErrors.push({ url: response.url(), status: response.status() }); });
  results.homepageStatus = (await page.goto(origin, { waitUntil: 'networkidle' })).status();
  results.storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
  if (!inspect) {
    assert.equal(results.module.status, 200);
    assert.equal(results.homepageStatus, 200);
    assert.equal(results.boundary.status, 403, 'Unrelated root scripts remain outside the filesystem allow list');
    const opener = page.locator('[data-oriz-header] [data-oriz-palette-open]').first();
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Search', exact: true });
    await dialog.waitFor({ state: 'visible' });
    const input = dialog.getByRole('combobox');
    const options = dialog.getByRole('option');
    const before = await options.allTextContents();
    assert.ok(before.length > 1, 'Search offers canonical entries');
    const candidate = before.find(text => /tools/i.test(text));
    assert.ok(candidate, 'Tools entry is available');
    await input.fill('tools');
    await page.waitForFunction(() => {
      const options = [...document.querySelectorAll('[role="dialog"] [role="option"]')];
      return options.some(option => option.textContent === 'All tools') && !options.some(option => option.textContent === 'Home');
    });
    const filtered = await options.allTextContents();
    assert.ok(filtered.length < before.length, 'Query filters entries');
    results.search = { before, filtered };
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());
    results.focusReturned = true;
    await page.keyboard.press('Control+k');
    await dialog.waitFor({ state: 'visible' });
    await input.fill('no-match-for-live-proof');
    await dialog.getByText('No results.', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await options.count(), 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(element => document.activeElement === element, await opener.elementHandle());
    results.shortcut = { opened: true, emptyQuery: true, focusReturned: true };
    assert.deepEqual(results.errors, []);
    assert.deepEqual(results.blocked, []);
    assert.deepEqual(results.storage, { local: 0, session: 0 });
    const toolbarUrl = `${origin}/@id/astro/runtime/client/dev-toolbar/entrypoint.js`;
    results.devToolbar = { httpErrors: results.httpErrors.filter(response => response.url === toolbarUrl), requests: results.requests.filter(request => request.url === toolbarUrl) };
    assert.deepEqual(results.httpErrors.filter(response => response.url !== toolbarUrl), [], 'No search or homepage HTTP errors');
    assert.deepEqual(results.requests.filter(request => request.url !== toolbarUrl), [], 'No search or homepage failed requests');
    const consoleErrors = results.console.filter(message => message.type === 'error');
    if (results.devToolbar.httpErrors.length) {
      assert.ok(results.devToolbar.httpErrors.every(response => response.status === 504), 'Only the separately reported toolbar 504 is permitted');
      assert.ok(consoleErrors.every(message => message.text === 'Failed to load resource: the server responded with a status of 504 (Outdated Optimize Dep)'));
      results.devToolbar.status = 'FAIL: independent Astro dev-toolbar 504; not changed or suppressed';
    } else {
      assert.deepEqual(consoleErrors, []);
      results.devToolbar.status = 'PASS';
    }
    results.searchAcceptance = 'PASS: module, click, filtering, Ctrl+K, empty result, Escape, exact opener focus and filesystem boundary';
  }
  await context.close();
} catch (error) {
  results.failure = error.stack;
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await proxy.close();
  results.proxyDenials = proxy.denials;
  if (proxy.denials.length) {
    results.failure = 'Unexpected proxy denials';
    process.exitCode = 1;
  }
  await writeFile(`${root}/.playwright-cli/live-search-${inspect ? 'before' : 'after'}.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
}
