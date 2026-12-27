import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
const require = createRequire(new URL('../site/package.json', import.meta.url));
const { chromium } = require('playwright');
const { default: AxeBuilder } = require('@axe-core/playwright');
const catalog = require('./src/data/catalog.json');
const distinctLive = new Set(catalog.entries.flatMap(entry => entry.items.filter(item => item.status === 'live' && item.reachable !== false).map(item => item.path))).size;
const base = 'http://127.0.0.1:4340';
const out = resolve(import.meta.dirname, 'oriz-upgrade-proof');
mkdirSync(out, { recursive: true });
const result = { checks: [], errors: [], blocked: [], screenshots: [], variants: [] };
const check = (name, pass, evidence) => { result.checks.push({ name, pass, evidence }); if (!pass) result.errors.push(name); };
const proxy = await startCaptureProxy();
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true, proxy: { server: proxy.url, bypass: '<-loopback>' } });
  for (const width of [1280, 390]) for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: true });
    const tag = `${width}-${scheme}`, variant = { tag, axe: [], errors: [] };
    result.variants.push(variant);
    context.on('page', page => {
      page.on('pageerror', error => variant.errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') variant.errors.push(message.text()); });
      page.on('response', response => { if (response.status() >= 400) variant.errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`); });
      page.on('requestfailed', request => variant.errors.push(`Request failed: ${new URL(request.url()).pathname}: ${request.failure()?.errorText}`));
    });
    await context.routeWebSocket('**/*', ws => { result.blocked.push({ tag, type: 'websocket' }); return ws.close({ code: 1008, reason: 'Isolated static check' }); });
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== base || url.username || url.password || !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) {
        result.blocked.push({ tag, origin: url.origin, method: req.method() }); return route.abort('blockedbyclient');
      }
      const response = await fetch(url, { method: req.method(), redirect: 'manual', signal: AbortSignal.timeout(10000) });
      if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
        result.blocked.push({ tag, type: 'redirect' }); await response.body?.cancel(); await route.abort('blockedbyclient');
      } else {
        const headers = Object.fromEntries(response.headers);
        delete headers['content-encoding']; delete headers['content-length']; delete headers['transfer-encoding'];
        await route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
      }
    });
    const page = await context.newPage(); page.setDefaultTimeout(8000);
    for (const path of ['/', '/settings/', '/notes/', '/help/', '/data/']) {
      await page.goto(base + path, { waitUntil: 'networkidle' });
      check(`${tag} ${path} heading`, (await page.locator('h1').count()) === 1);
      const geometry = await page.evaluate(() => ({ width: innerWidth, scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), scheme: getComputedStyle(document.documentElement).colorScheme }));
      check(`${tag} ${path} reflow/theme`, geometry.scroll <= width + 1 && geometry.scheme === scheme, geometry);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      variant.axe.push({ path, violations: axe.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })), incomplete: axe.incomplete.map(v => v.id) });
      check(`${tag} ${path} axe`, axe.violations.length === 0, axe.violations.map(v => v.id));
      if (path === '/') {
        check(`${tag} heading word separation`, /free tools and guides\s+for everyday life/.test(await page.locator('h1').innerText()));
        check(`${tag} distinct live count`, await page.locator('.home-numbers dd').first().innerText() === distinctLive.toLocaleString('en-IN'));
        const screenshot = resolve(out, `home-${tag}.png`); await page.screenshot({ path: screenshot }); result.screenshots.push(screenshot);
        await page.keyboard.press('Tab');
        check(`${tag} skip focus`, await page.evaluate(() => document.activeElement.getAttribute('href') === '#main' && document.activeElement.matches(':focus-visible')));
        await page.keyboard.press('Enter');
        check(`${tag} skip destination`, await page.evaluate(() => document.activeElement.id === 'main'));
        await page.locator('[data-oriz-palette-open]').click();
        check(`${tag} search opens`, await page.getByRole('dialog').isVisible());
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement?.matches('[data-oriz-palette-open]'));
        check(`${tag} search returns focus`, await page.locator('[data-oriz-palette-open]').evaluate(el => el === document.activeElement));
        if (width === 390) {
          const opener = page.locator('summary[aria-label="Open menu"]');
          await opener.focus(); await page.keyboard.press('Enter');
          const menu = page.getByRole('navigation', { name: 'Sections (menu)', exact: true });
          check(`${tag} keyboard menu opens`, await menu.isVisible());
          await page.keyboard.press('Escape');
          check(`${tag} keyboard menu closes and returns focus`, !await menu.isVisible() && await opener.evaluate(el => el === document.activeElement));
        }
        const firstCard = page.locator('a[class~="group/card"]').first();
        await firstCard.hover();
        check(`${tag} reduced-motion card`, await firstCard.evaluate(el => [...el.querySelectorAll('svg')].every(svg => getComputedStyle(svg).transform === 'none')));
      }
    }
    await page.goto(base + '/settings/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Large', exact: true }).click();
    await page.reload({ waitUntil: 'networkidle' });
    check(`${tag} text size persists`, await page.evaluate(() => document.documentElement.style.fontSize === '115%'));
    const settingsDownload = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export settings and notes' }).click();
    check(`${tag} settings export`, (await settingsDownload).suggestedFilename() === 'oriz-settings.json');
    await page.goto(base + '/notes/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'New note' }).click();
    await page.getByLabel('Title', { exact: true }).fill('Synthetic local check');
    await page.getByLabel('Note', { exact: true }).fill('Public UI acceptance fixture only.');
    await page.reload({ waitUntil: 'networkidle' });
    check(`${tag} notes persist`, await page.getByLabel('Title', { exact: true }).inputValue() === 'Synthetic local check');
    const notesDownload = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export JSON' }).click();
    check(`${tag} notes export`, (await notesDownload).suggestedFilename() === 'oriz-notes.json');
    const peer = await context.newPage();
    await peer.goto(base + '/notes/', { waitUntil: 'networkidle' });
    await peer.getByLabel('Title', { exact: true }).fill('Newer synthetic edit');
    await peer.waitForFunction(() => JSON.parse(localStorage.getItem('oriz-notes') ?? '[]').some(note => note.title === 'Newer synthetic edit'));
    await page.getByRole('button', { name: 'Load latest saved notes', exact: true }).waitFor();
    check(`${tag} stale tab blocks edits`, await page.getByLabel('Title', { exact: true }).isDisabled());
    await page.getByRole('button', { name: 'Load latest saved notes', exact: true }).click();
    check(`${tag} stale tab loads newer data`, await page.getByLabel('Title', { exact: true }).inputValue() === 'Newer synthetic edit');
    await peer.goto(base + '/settings/', { waitUntil: 'networkidle' });
    peer.once('dialog', dialog => dialog.accept());
    await peer.getByRole('button', { name: 'Clear everything', exact: true }).click();
    await peer.waitForFunction(() => localStorage.getItem('oriz-notes') === null);
    await page.getByRole('button', { name: 'Load latest saved notes', exact: true }).waitFor();
    check(`${tag} cleared tab blocks resurrection`, await page.getByLabel('Title', { exact: true }).isDisabled());
    await page.getByRole('button', { name: 'Load latest saved notes', exact: true }).click();
    check(`${tag} clear recovery loads empty notes`, await page.getByLabel('Title', { exact: true }).count() === 0);
    await page.getByRole('button', { name: 'New note', exact: true }).click();
    await page.getByLabel('Title', { exact: true }).fill('Deletion fixture');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('oriz-notes') ?? '[]').some(note => note.title === 'Deletion fixture'));
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Delete note', exact: true }).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('oriz-notes') ?? '[]').some(note => note.deleted));
    await page.reload({ waitUntil: 'networkidle' });
    check(`${tag} deleted note stays hidden`, await page.getByLabel('Title', { exact: true }).count() === 0);
    await peer.close();
    await page.goto(base + '/settings/', { waitUntil: 'networkidle' });
    const beforeInvalid = await page.evaluate(() => localStorage.getItem('oriz-notes'));
    await page.locator('input[type="file"]').setInputFiles({ name: 'invalid-notes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ notes: [{ id: 'broken' }] })) });
    await page.waitForFunction(() => document.querySelector('main p[role="status"]')?.textContent?.trim());
    check(`${tag} malformed import preserves notes`, await page.evaluate(() => localStorage.getItem('oriz-notes')) === beforeInvalid);
    const locker = await context.newPage();
    await locker.goto(base + '/', { waitUntil: 'networkidle' });
    await locker.evaluate(() => {
      window.__testLockHeld = false;
      void navigator.locks.request('oriz-notes-write', async () => {
        window.__testLockHeld = true;
        await new Promise(resolve => { window.__releaseTestLock = resolve; });
      });
    });
    await locker.waitForFunction(() => window.__testLockHeld);
    const beforeLockedTheme = await page.evaluate(() => localStorage.getItem('theme'));
    const blockedChoice = beforeLockedTheme === 'dark' ? 'light' : 'dark';
    await page.locator('summary[aria-label="Theme"]').click();
    await page.locator(`[data-theme-choice="${blockedChoice}"]`).click();
    await page.waitForFunction(() => !document.querySelector('details[data-oriz-menu][open]'));
    check(`${tag} header preserves theme under held lock`, await page.evaluate(() => localStorage.getItem('theme')) === beforeLockedTheme);
    await locker.evaluate(() => window.__releaseTestLock());
    await locker.close();
    await page.locator('summary[aria-label="Theme"]').click();
    await page.locator(`[data-theme-choice="${scheme}"]`).click();
    await page.waitForFunction(choice => localStorage.getItem('theme') === choice, scheme);
    check(`${tag} header persists after lock release`, await page.evaluate(choice => localStorage.getItem('theme') === choice, scheme));
    await page.goto(base + '/help/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Do I need an account?' }).click();
    check(`${tag} guest FAQ`, await page.getByText('Every tool works without signing in.').isVisible());
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce', forcedColors: 'active' });
    let focused = false;
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab'); focused = await page.locator('.home-action-primary').evaluate(el => el === document.activeElement); if (focused) break;
    }
    check(`${tag} forced-color keyboard focus`, focused && await page.locator('.home-action-primary').evaluate(el => { const s = getComputedStyle(el); return el.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 3; }));
    const forcedShot = resolve(out, `forced-${tag}.png`); await page.screenshot({ path: forcedShot }); result.screenshots.push(forcedShot);
    const footerLink = page.locator('footer a').last();
    await footerLink.focus();
    check(`${tag} forced-color footer focus`, await footerLink.evaluate(el => { const style = getComputedStyle(el); return el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2; }));
    await page.goto(base + '/settings/', { waitUntil: 'networkidle' });
    const breadcrumb = page.getByRole('navigation', { name: /breadcrumb/i }).getByRole('link').first();
    await breadcrumb.focus();
    check(`${tag} forced-color breadcrumb focus`, await breadcrumb.evaluate(el => { const style = getComputedStyle(el); return el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2; }));
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce', forcedColors: 'none' });
    await page.getByRole('button', { name: 'Large', exact: true }).click();
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    check(`${tag} enlarged text is active`, await page.evaluate(() => document.documentElement.style.fontSize === '115%'));
    await page.setViewportSize({ width: 320, height: 900 });
    check(`${tag} 320px enlarged-text reflow`, await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= innerWidth + 1));
    await context.close(); check(`${tag} runtime errors`, variant.errors.length === 0, variant.errors);
  }
} catch (error) { result.errors.push(error.stack); }
finally {
  if (browser) await browser.close(); result.proxyDenials = proxy.denials; await proxy.close();
  result.sitePassed = result.errors.length === 0 && result.blocked.length === 0;
  result.cleanNetworkRun = result.sitePassed && proxy.denials.length === 0;
  writeFileSync(resolve(out, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ checks: result.checks.length, failed: result.errors, sitePassed: result.sitePassed, cleanNetworkRun: result.cleanNetworkRun, proxyDenials: result.proxyDenials, output: out }));
}
process.exitCode = result.sitePassed ? 0 : 1;
