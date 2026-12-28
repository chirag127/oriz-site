import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
import { SITES } from '../scripts/sites.mjs';
const root = 'C:/ws/repos/own/public/oriz-site';
const dest = `${root}/.playwright-cli/editorial-theme-proof`;
await mkdir(dest, { recursive: true });
const require = createRequire(`${root}/site/package.json`);
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const origin = 'http://127.0.0.1:4341';
const taskDestinations = ['/apps/', '/money/', '/blog/', '/travel/'];
const themeBackground = { light: '#f7f5f0', dark: '#111820' };
const results = [];
const destinationHttp = [];
let destinationsChecked = false;
let browser;
let browserClosed = false;
let proxyClosed = false;

const nextPaint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const readSurface = page => page.evaluate(() => ({
  dark: document.documentElement.classList.contains('dark'),
  colorScheme: document.documentElement.style.colorScheme,
  background: getComputedStyle(document.body).getPropertyValue('--background').trim(),
  meta: [...document.querySelectorAll('meta[name="theme-color"]')].map(element => element.content),
  storedChoice: localStorage.getItem('theme'),
}));
const readTask = link => link.evaluate(element => {
  const rect = node => {
    const box = node.getBoundingClientRect();
    return { x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height };
  };
  const style = getComputedStyle(element);
  return {
    box: rect(element),
    siblings: [...element.closest('ul').querySelectorAll('li > a')].map(rect),
    background: style.backgroundColor,
    borderColor: style.borderTopColor,
    borderWidths: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
    borderStyle: style.borderTopStyle,
    arrowTransform: getComputedStyle(element.querySelector(':scope > svg')).transform,
  };
});
function unchangedBox(before, after, label) {
  for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(before[key] - after[key]) <= 0.5, `${label}: ${key} changed from ${before[key]} to ${after[key]}`);
}
function unchangedTasks(before, after, label) {
  unchangedBox(before.box, after.box, label);
  assert.equal(before.siblings.length, after.siblings.length);
  before.siblings.forEach((box, index) => unchangedBox(box, after.siblings[index], `${label}, row ${index + 1}`));
}
async function assertNoOverflow(page, row, phase) {
  const measurement = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  (row.overflow ??= []).push({ phase, ...measurement });
  assert.ok(Math.max(measurement.document, measurement.body) <= measurement.viewport, `No horizontal overflow during ${phase}`);
}
async function observeNavigation(page) {
  await page.addInitScript(() => {
    const entries = [];
    const supported = PerformanceObserver.supportedEntryTypes.includes('layout-shift');
    const record = batch => {
      for (const entry of batch) entries.push({
        value: entry.value, startTime: entry.startTime, hadRecentInput: entry.hadRecentInput,
        sources: [...(entry.sources ?? [])].map(source => ({
          node: source.node ? `${source.node.nodeName.toLowerCase()}${source.node.id ? `#${source.node.id}` : ''}` : null,
          previousRect: source.previousRect.toJSON(), currentRect: source.currentRect.toJSON(),
        })),
      });
    };
    const observer = supported ? new PerformanceObserver(list => record(list.getEntries())) : null;
    observer?.observe({ type: 'layout-shift', buffered: true });
    window.__orizLayoutShiftSnapshot = () => {
      if (observer) record(observer.takeRecords());
      const eligible = entries.filter(entry => !entry.hadRecentInput);
      let maxSessionWindow = 0, sessionValue = 0, sessionStart = 0, previous = 0;
      for (const entry of eligible) {
        if (sessionValue === 0 || entry.startTime - previous > 1000 || entry.startTime - sessionStart > 5000) {
          sessionStart = entry.startTime;
          sessionValue = 0;
        }
        sessionValue += entry.value;
        previous = entry.startTime;
        maxSessionWindow = Math.max(maxSessionWindow, sessionValue);
      }
      return { supported, observedUntilMs: performance.now(), entries: [...entries], maxSessionWindow };
    };
  });
}
async function checkDisclosure(page, navigation, label, expectedHref, row) {
  const group = navigation.locator('details[data-oriz-nav-group]').filter({ has: page.locator('summary').filter({ hasText: new RegExp(`^${label}$`) }) });
  assert.equal(await group.count(), 1, `${label} disclosure exists`);
  const summary = group.locator(':scope > summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  const links = group.locator('a');
  await links.first().waitFor({ state: 'visible' });
  const destinations = await links.evaluateAll(elements => elements.map(element => ({ text: element.textContent.trim(), href: element.getAttribute('href') })));
  assert.ok(destinations.some(link => link.href === expectedHref), `${label} retains ${expectedHref}`);
  assert.ok(destinations.every(link => link.text && link.href?.startsWith('/')), `${label} exposes named destination links`);
  await assertNoOverflow(page, row, `${label} disclosure`);
  await page.keyboard.press('Tab');
  assert.ok(await links.first().evaluate(element => element === document.activeElement), `${label} first link receives keyboard focus`);
  await page.screenshot({ path: `${dest}/${row.width}-${row.colorScheme}-${label.toLowerCase()}-menu.png` });
  await page.keyboard.press('Escape');
  assert.equal(await group.evaluate(element => element.open), false, `${label} closes on Escape`);
  assert.ok(await summary.evaluate(element => element === document.activeElement), `${label} restores summary focus`);
  return { label, destinations, keyboardFocusAndEscape: true };
}
async function chooseTheme(page, choice, scheme) {
  const summary = page.locator('summary[aria-label="Theme"]');
  await summary.click();
  const button = page.locator(`[data-theme-choice="${choice}"]`);
  await button.click();
  await page.waitForFunction(({ choice, scheme, background }) => {
    const root = document.documentElement;
    return root.classList.contains('dark') === (scheme === 'dark') && root.style.colorScheme === scheme
      && getComputedStyle(document.body).getPropertyValue('--background').trim() === background
      && [...document.querySelectorAll('meta[name="theme-color"]')].every(meta => meta.content === background)
      && localStorage.getItem('theme') === (choice === 'system' ? null : choice);
  }, { choice, scheme, background: themeBackground[scheme] });
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  assert.ok(await summary.evaluate(element => element === document.activeElement && !element.closest('details').open), 'Theme chooser closes and restores summary focus');
  const surface = await readSurface(page);
  assert.ok(surface.meta.length > 0, 'Theme-color metadata exists');
  return surface;
}
async function checkDestinations(page, hrefs) {
  const unique = [...new Set(hrefs)];
  assert.ok(unique.length <= 24, 'HTTP proof is bounded to homepage hero/primary/category destinations, not a crawl');
  for (const href of unique) {
    const url = new URL(href, `${origin}/`);
    assert.equal(url.origin, origin, `Only the local origin may be requested: ${href}`);
    if (url.hash && url.pathname === '/') {
      assert.equal(await page.locator(url.hash).count(), 1, `Local anchor ${href} exists`);
      destinationHttp.push({ href, scope: 'homepage anchor', found: true });
      continue;
    }
    const output = `${root}/site/dist${url.pathname}${url.pathname.endsWith('/') ? 'index.html' : ''}`;
    if (!existsSync(output)) {
      const route = url.pathname.replace(/^\/+|\/+$/g, '');
      const owner = SITES.find(site => !site.host && site.dir !== 'site'
        && (site.prefix === route || site.patterns?.includes(route)));
      assert.ok(owner, `${href}: missing homepage output and no declared child Worker route`);
      destinationHttp.push({ href, scope: 'separate Worker route; not mounted by homepage preview', worker: owner.name, httpVerification: 'UNTESTED' });
      continue;
    }
    // GET only this loopback URL; never follow a redirect to an integrated/public subsite.
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    destinationHttp.push({ href, status: response.status, location: response.headers.get('location'), scope: 'built homepage destination' });
    await response.body?.cancel();
    assert.ok(response.status >= 200 && response.status < 400, `${href}: local HTTP ${response.status}`);
  }
  destinationsChecked = true;
}

const proxy = await startCaptureProxy();
try {
  browser = await chromium.launch({ proxy: { server: proxy.url, bypass: '127.0.0.1' }, args: ['--disable-background-networking'] });
  for (const width of [1440, 1280, 390, 320]) for (const colorScheme of ['light', 'dark']) {
    const row = { width, colorScheme, blocked: [], errors: [], screenshots: [] };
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
      await observeNavigation(page);
      assert.equal((await page.goto(`${origin}/`, { waitUntil: 'load', timeout: 15000 })).status(), 200);
      await page.waitForFunction(() => document.fonts.status === 'loaded' && getComputedStyle(document.body).getPropertyValue('--background').trim() !== '');
      await page.locator('astro-island[component-url*="command-palette"]:not([ssr])').waitFor({ state: 'attached', timeout: 15000 });
      await nextPaint(page);
      row.navigationLayoutShift = await page.evaluate(() => window.__orizLayoutShiftSnapshot());
      assert.equal(row.navigationLayoutShift.supported, true, 'Layout-shift observation is available');
      assert.ok(row.navigationLayoutShift.maxSessionWindow <= 0.1, 'Bounded homepage navigation observation has CLS <= 0.1; not a whole-site guarantee');
      assert.equal(await page.locator('main h1').count(), 1);
      assert.match(await page.locator('main h1').innerText(), /Many interests\.\s*One place to start\./);
      assert.equal(await page.title(), 'Oriz: apps, ideas and everyday life');
      assert.equal(await page.locator('nav[aria-label="Oriz sections"]').count(), 0, 'No duplicate homepage sidebar');
      const hero = page.locator('.oriz-landing-hero-directory');
      assert.equal(await hero.count(), 1, 'Homepage opts into the canonical directory variant');
      row.hero = await hero.evaluate(element => {
        const title = getComputedStyle(element.querySelector('h1'));
        return { background: getComputedStyle(element).backgroundImage, links: [...element.querySelectorAll('a')].map(a => ({ text: a.textContent.trim(), href: a.getAttribute('href'), height: a.getBoundingClientRect().height })), stats: element.querySelectorAll('.oriz-stat-panel').length, titleColors: [...element.querySelectorAll('h1,h1 span')].map(e => getComputedStyle(e).color), titleLineHeight: parseFloat(title.lineHeight) / parseFloat(title.fontSize) };
      });
      assert.equal(row.hero.background, 'none');
      assert.equal(row.hero.stats, 0);
      assert.ok(row.hero.titleLineHeight >= 1.2, 'Directory title has readable line height');
      assert.equal(new Set(row.hero.titleColors).size, 1, 'Heading has one foreground color');
      assert.equal(await page.locator('#start').count(), 0, 'No duplicate start section');
      assert.deepEqual(row.hero.links.slice(0, 2).map(({ text, href }) => ({ text, href })), [{ text: 'Explore Oriz', href: '#cats' }, { text: 'Find a tool', href: '/tools/' }]);
      const tasks = hero.getByRole('navigation', { name: 'Where will you start?', exact: true }).locator('ul li > a');
      assert.deepEqual(await tasks.evaluateAll(elements => elements.map(element => element.getAttribute('href'))), taskDestinations, 'All four task rows retain their real destinations');
      for (const [index, title] of ['Browse apps', 'Make sense of your money', 'Follow your curiosity', 'Plan your next trip'].entries()) assert.ok((await tasks.nth(index).innerText()).includes(title));
      const categories = page.locator('section[aria-labelledby="cats"]');
      assert.equal(await categories.getByRole('link', { name: /Home & living/ }).count(), 1);
      assert.equal(await page.locator('[data-oriz-card-badge]').filter({ hasText: /\blive\b/ }).count(), 0);
      assert.equal(await categories.locator('[data-oriz-card-badge]').filter({ hasText: /^2 resources$/ }).count(), 0, 'No low-value 2 resources badge');
      row.categoryBadges = await categories.locator('[data-oriz-card-badge]').evaluateAll(elements => elements.map(element => element.textContent.trim()));
      for (const badge of row.categoryBadges) {
        const count = badge.match(/^([\d,]+)\s+(?:resources?|guides?|sections?)$/);
        if (count) assert.ok(Number(count[1].replaceAll(',', '')) >= 10, `Small category count is omitted: ${badge}`);
      }
      const categoryDescription = categories.getByText('Choose a subject. Find your next useful thing.', { exact: true });
      row.categoryHeading = await categoryDescription.evaluate(description => {
        const title = document.getElementById('cats').getBoundingClientRect();
        const subtitle = description.getBoundingClientRect();
        return { title: { x: title.x, bottom: title.bottom }, subtitle: { x: subtitle.x, top: subtitle.top }, textAlign: getComputedStyle(description).textAlign };
      });
      assert.ok(row.categoryHeading.subtitle.top >= row.categoryHeading.title.bottom - 0.5, 'Category subtitle is beneath its heading');
      assert.ok(Math.abs(row.categoryHeading.subtitle.x - row.categoryHeading.title.x) <= 1, 'Category subtitle aligns with the left edge of its heading');
      assert.ok(['left', 'start'].includes(row.categoryHeading.textAlign), 'Category subtitle text is left-aligned');
      const cards = categories.getByRole('list', { name: 'Live categories', exact: true }).locator('li > a');
      row.categoryCards = await cards.evaluateAll(elements => elements.map(element => ({ href: element.getAttribute('href'), height: element.getBoundingClientRect().height, padding: getComputedStyle(element).paddingTop })));
      assert.ok(row.categoryCards.length > 0);
      row.categoryColors = await cards.evaluateAll(elements => elements.map(element => {
        const icon = element.querySelector('[data-oriz-card-icon]');
        const badge = element.querySelector('[data-oriz-card-badge]');
        return {
          href: element.getAttribute('href'),
          tone: [...element.classList].find(name => /^oriz-tone-/.test(name)) ?? null,
          iconColor: icon ? getComputedStyle(icon).color : null,
          badge: badge ? { color: getComputedStyle(badge).color, background: getComputedStyle(badge).backgroundColor } : null,
        };
      }));
      const expectedTones = { '/blog/': 'oriz-tone-violet', '/tools/': 'oriz-tone-blue', '/tech/': 'oriz-tone-blue', '/money/': 'oriz-tone-emerald' };
      for (const card of row.categoryColors) assert.equal(card.tone, expectedTones[card.href] ?? null, `Only key pillars have colored icons: ${card.href}`);
      const badgeColors = row.categoryColors.filter(card => card.badge).map(card => JSON.stringify(card.badge));
      assert.equal(new Set(badgeColors).size, 1, 'All category counts use the same neutral metadata colors');
      if (width >= 1024) {
        const heights = row.categoryCards.map(card => card.height);
        assert.ok(Math.max(...heights) - Math.min(...heights) <= 1, 'Desktop category cards have consistent heights across grid rows');
        assert.ok(Math.min(...heights) >= 104, 'Desktop cards keep readable content space');
      }
      assert.equal(await page.evaluate(() => document.querySelector('#cats').compareDocumentPosition(document.querySelector('#popular')) & Node.DOCUMENT_POSITION_FOLLOWING), 4);
      row.surface = await readSurface(page);
      assert.equal(row.surface.dark, colorScheme === 'dark');
      assert.equal(row.surface.colorScheme, colorScheme);
      assert.equal(row.surface.background, themeBackground[colorScheme]);
      assert.ok(row.surface.meta.length > 0);
      assert.ok(row.surface.meta.every(meta => meta === row.surface.background));
      await assertNoOverflow(page, row, 'initial homepage');
      row.axe = (await new AxeBuilder({ page }).analyze()).violations;
      assert.deepEqual(row.axe, []);
      for (const [suffix, fullPage] of [['top', false], ['full', true]]) {
        const path = `${dest}/${width}-${colorScheme}-${suffix}.png`;
        await page.screenshot({ path, fullPage });
        row.screenshots.push(path);
      }
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Skip to main content');
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
      await hero.getByRole('link').first().focus();
      row.taskKeyboardFocus = [];
      for (let i = 1; i < row.hero.links.length; i++) {
        await page.keyboard.press('Tab');
        const focused = await page.evaluate(() => ({ href: document.activeElement.getAttribute('href'), focusVisible: document.activeElement.matches(':focus-visible') }));
        assert.equal(focused.href, row.hero.links[i].href);
        if (taskDestinations.includes(focused.href)) {
          assert.equal(focused.focusVisible, true, `Keyboard focus is visible for ${focused.href}`);
          row.taskKeyboardFocus.push(focused);
        }
      }
      assert.equal(row.taskKeyboardFocus.length, 4);
      row.heroTabOrder = true;
      const search = page.locator('[data-oriz-palette-open]').first();
      await search.focus();
      row.taskHover = [];
      for (let index = 0; index < 4; index++) {
        const link = tasks.nth(index);
        await page.mouse.move(0, 0);
        await nextPaint(page);
        const before = await readTask(link);
        assert.equal(before.borderStyle, 'solid');
        assert.ok(before.borderWidths.every(value => parseFloat(value) > 0), 'Task borders reserve space before hover');
        assert.match(before.borderColor, /^transparent$|^rgba\(.+,\s*0\)$/, 'Resting task border is transparent');
        await link.hover();
        await page.waitForFunction(({ href, background, border }) => {
          const element = document.querySelector(`.oriz-landing-hero-directory nav ul a[href="${href}"]`);
          const style = getComputedStyle(element);
          return style.backgroundColor !== background && style.borderTopColor !== border;
        }, { href: taskDestinations[index], background: before.background, border: before.borderColor });
        await nextPaint(page);
        const after = await readTask(link);
        unchangedTasks(before, after, `Task ${index + 1} hover`);
        assert.deepEqual(after.borderWidths, before.borderWidths);
        assert.notEqual(after.background, before.background, 'Hover adds a visible task surface');
        assert.notEqual(after.borderColor, before.borderColor, 'Hover highlights the fixed border');
        assert.equal(after.arrowTransform, before.arrowTransform, 'Reduced motion does not move task arrows');
        row.taskHover.push({ href: taskDestinations[index], before, after });
        if (index === 0) await page.screenshot({ path: `${dest}/${width}-${colorScheme}-task-hover.png` });
      }
      await assertNoOverflow(page, row, 'task hover');
      if (width >= 1024) {
        await page.mouse.move(0, 0);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await nextPaint(page);
        const before = await readTask(tasks.first());
        await tasks.first().hover();
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.oriz-landing-hero-directory nav ul a > svg')).transform !== 'none');
        const after = await readTask(tasks.first());
        unchangedTasks(before, after, 'Animated task arrow hover');
        assert.notEqual(after.arrowTransform, before.arrowTransform);
        row.motionAllowedHover = { before, after };
        await page.emulateMedia({ reducedMotion: 'reduce' });
      }
      await page.mouse.move(0, 0);
      row.disclosures = [];
      if (width < 768) {
        const opener = page.locator('summary[aria-label="Open menu"]');
        await opener.focus();
        await page.keyboard.press('Enter');
        const mobile = page.getByRole('navigation', { name: 'Sections (menu)', exact: true });
        await mobile.waitFor({ state: 'visible' });
        for (const href of ['/settings/', '/notes/', '/data/']) assert.equal(await mobile.locator(`a[href="${href}"]`).count(), 1, `Phone navigation preserves ${href}`);
        for (const [label, href] of [['Tools', '/tools/'], ['Guides', '/blog/'], ['Explore', '/apps/']]) row.disclosures.push(await checkDisclosure(page, mobile, label, href, row));
        await opener.focus();
        await page.keyboard.press('Escape');
        await mobile.waitFor({ state: 'hidden' });
        assert.ok(await opener.evaluate(element => element === document.activeElement), 'Mobile menu restores opener focus');
        row.mobileDestinations = true;
      } else {
        const desktop = page.getByRole('navigation', { name: 'Sections', exact: true });
        for (const [label, href] of [['Tools', '/tools/'], ['Guides', '/blog/'], ['Explore', '/apps/']]) row.disclosures.push(await checkDisclosure(page, desktop, label, href, row));
      }
      row.search = [];
      for (const [activation, opener, key] of [['button', search, 'Enter'], ['Ctrl+K', tasks.first(), 'Control+k']]) {
        await opener.focus();
        await page.keyboard.press(key);
        const dialog = page.getByRole('dialog');
        await dialog.waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox');
        await assertNoOverflow(page, row, `${activation} search dialog`);
        if (activation === 'Ctrl+K') await page.screenshot({ path: `${dest}/${width}-${colorScheme}-search.png` });
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(() => document.activeElement?.getAttribute('role') !== 'combobox');
        assert.ok(await opener.evaluate(element => element === document.activeElement), `${activation} restores the actual prior focus`);
        row.search.push({ activation, openedDialog: true, focusedCombobox: true, focusRestored: true });
      }
      const original = await readSurface(page);
      const originalChoice = original.storedChoice ?? 'system';
      const opposite = colorScheme === 'light' ? 'dark' : 'light';
      try {
        row.themeSwitched = await chooseTheme(page, opposite, opposite);
        await assertNoOverflow(page, row, 'theme switched');
        await page.screenshot({ path: `${dest}/${width}-${colorScheme}-switched-${opposite}.png` });
      } finally {
        row.themeRestored = await chooseTheme(page, originalChoice, colorScheme);
        assert.deepEqual(row.themeRestored, original, 'Actual theme chooser restores the original DOM, metadata and stored scheme');
      }
      if (!destinationsChecked) await checkDestinations(page, [...row.hero.links.map(link => link.href), ...row.categoryCards.map(card => card.href)]);
      await page.emulateMedia({ forcedColors: 'active' });
      row.forced = await hero.evaluate(element => ({ background: getComputedStyle(element).backgroundImage, actionBorder: getComputedStyle(element.querySelector('a')).borderTopStyle }));
      assert.equal(row.forced.background, 'none');
      assert.equal(row.forced.actionBorder, 'solid');
      await assertNoOverflow(page, row, 'forced colors');
      assert.deepEqual(row.errors, []);
      assert.deepEqual(row.blocked, []);
    } catch (error) {
      row.failure = error.stack;
      try { await page.screenshot({ path: `${dest}/${width}-${colorScheme}-failure.png`, fullPage: true }); }
      catch (captureError) { row.failureScreenshotError = captureError.message; }
    } finally {
      try { row.completeObservationLayoutShift = await page.evaluate(() => window.__orizLayoutShiftSnapshot?.()); }
      catch (observationError) { row.layoutShiftObservationError = observationError.message; }
      await context.close();
      row.contextClosed = true;
    }
    console.log(width, colorScheme, row.failure ?? 'PASS');
  }
} finally {
  try {
    if (browser) await browser.close();
    browserClosed = true;
  } finally {
    try { await proxy.close(); proxyClosed = true; }
    finally {
      await writeFile(`${dest}/results.json`, JSON.stringify({
        scope: 'Isolated local homepage matrix only. Layout-shift observations cover each recorded navigation and interaction window, not the entire site. HTTP checks cover built homepage destinations. Separate Worker roots are checked against the deployment table, with HTTP integration explicitly UNTESTED. External network is blocked, not validated.',
        results, destinationHttp, destinationsChecked, proxyDenials: proxy.denials,
        cleanup: { browserClosed, proxyClosed, contextsClosed: results.every(row => row.contextClosed) },
      }, null, 2));
    }
  }
}
if (results.some(row => row.failure) || !destinationsChecked) process.exitCode = 1;
