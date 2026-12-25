#!/usr/bin/env node
// Local built-preview capture only. Owns a deny proxy, never preview servers or app-state writes.
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { startCaptureProxy } from './capture-proxy.mjs';

const execute = promisify(execFile);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const help = `Usage: node scripts/capture-sites.mjs <manifest.json>
Manifest: [{"id":"home","url":"http://127.0.0.1:4340/"}]
URLs must be explicit HTTP(S) loopback previews, without credentials, query, or fragment.
Start/build previews separately. This runner owns only its browser and deny-only loopback proxy.
Uses installed playwright-cli 0.1.27 and one fresh headless Edge session.
Captures 1280x900 desktop and 390x844 mobile VIEWPORTS, each light/dark system preference.
No touch/user-agent emulation, theme-state injection, or accessibility certification.
Output: unique ignored .playwright-cli/theme-capture-*/ directory; summary.json,
<id>.json receipts, four full-page PNGs and four first-Tab focus PNGs per site.
Exit: 0 all checks passed; 1 capture/site findings; 2 invalid input/prerequisite.
All sites run sequentially. Console/page errors, HTTP failures, overflow, missing
main/navigation, and missing keyboard-focus evidence fail rather than being skipped.
Synthetic/public previews only: arbitrary console/error text and CLI logs are retained;
URL filtering is not a secret-redaction guarantee. Never supply private/authenticated pages.
`;

function cliCommand() {
  for (const dir of (process.env.PATH || '').split(delimiter)) {
    const executable = join(dir, process.platform === 'win32' ? 'playwright-cli.cmd' : 'playwright-cli');
    if (!existsSync(executable)) continue;
    if (process.platform !== 'win32') return [executable, []];
    // Invoke the installed npm entry with Node, not a shell interpreting manifest/path text.
    const entry = join(dir, 'node_modules', '@playwright', 'cli', 'playwright-cli.js');
    if (existsSync(entry)) return [process.execPath, [entry]];
  }
  throw new Error('Installed playwright-cli is missing from PATH (Windows requires its standard npm shim). No installation attempted.');
}

export function manifestAt(path) {
  const entries = JSON.parse(readFileSync(resolve(path), 'utf8'));
  if (!Array.isArray(entries) || !entries.length) throw new Error('Manifest must be a non-empty array of {id,url}.');
  const ids = new Set();
  return entries.map((entry, index) => {
    if (!entry || Object.keys(entry).some(key => !['id', 'url'].includes(key)) ||
        typeof entry.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(entry.id) || ids.has(entry.id)) {
      throw new Error(`Manifest entry ${index + 1}: unique lowercase slug id required; only id/url fields allowed.`);
    }
    if (/^(?:summary|con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(entry.id)) {
      throw new Error(`Manifest entry ${index + 1}: reserved receipt id.`);
    }
    ids.add(entry.id);
    let url;
    try { url = new URL(entry.url); } catch { throw new Error(`Manifest entry ${index + 1}: invalid URL.`); }
    if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        url.username || url.password || url.search || url.hash || /[?#]/.test(entry.url)) {
      throw new Error(`Manifest entry ${index + 1}: only credential/query/fragment-free loopback HTTP(S) previews allowed.`);
    }
    return { id: entry.id, url: url.href };
  });
}

// Serialized into playwright-cli run-code; only Playwright APIs and read-only DOM observation.
export async function captureSite(page, site, directory, proxy) {
  const receipt = { id: site.id, url: site.url, observedAt: new Date().toISOString(), variants: [], status: 'pass' };
  const context = page.context();
  // A site-owned page keeps its WebSocket route and delayed callbacks out of later sites.
  page = await context.newPage();
  const origin = new URL(site.url).origin;
  const safeUrl = value => { try { const u = new URL(value); return `${u.origin}${u.pathname}`; } catch { return '[non-URL]'; } };
  const safeText = value => String(value).replace(/(?:https?|wss?):\/\/[^\s"'<>]+/g, safeUrl);
  let active;
  let acquiredOwner = null;
  const proxyControl = async action => {
    const owner = acquiredOwner ?? `${site.id}/${active.viewport.name}-${active.scheme}`;
    const response = await fetch(`${proxy.url}/control/${owner}`, {
      method: 'POST', headers: { authorization: `Bearer ${proxy.token}`, 'x-capture-action': action },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Capture proxy control failed.');
    return response.json();
  };
  const owners = new WeakMap();
  const pending = new Set();
  const track = promise => {
    pending.add(promise);
    promise.then(() => pending.delete(promise), () => pending.delete(promise));
    return promise;
  };
  const onRequest = request => { owners.set(request, active); };
  const route = route => {
    const request = route.request();
    const owner = owners.get(request) ?? active;
    owners.set(request, owner);
    return track((async () => {
      const url = new URL(request.url());
      if (url.origin === origin && !url.username && !url.password && ['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        try {
          const response = await route.fetch({ maxRedirects: 0, maxRetries: 0, timeout: 12000 });
          try {
            // Routing may skip subsequent redirect hops. Never give the browser a Location redirect.
            if (response.status() >= 300 && response.status() < 400 && response.headers().location !== undefined) {
              owner?.findings.push(`Denied redirect response (${response.status()}).`);
              await route.abort('blockedbyclient');
            } else {
              await route.fulfill({ response });
            }
          } finally { await response.dispose(); }
        } catch (error) {
          owner?.findings.push(`Local request failed: ${safeText(error.message)}`);
          await route.abort('failed');
        }
      } else {
        owner?.blockedRequests.push({ origin: url.origin, method: request.method(), type: request.resourceType() });
        await route.abort('blockedbyclient');
      }
    })());
  };
  let routeAcquired = false;
  const onConsole = message => {
    if (['error', 'warning'].includes(message.type())) active?.console.push({ type: message.type(), text: safeText(message.text()) });
  };
  const onError = error => active?.pageErrors.push(safeText(error.message));
  const onResponse = response => {
    if (response.status() >= 400) owners.get(response.request())?.httpErrors.push({ url: safeUrl(response.url()), status: response.status() });
  };
  const onFailed = request => owners.get(request)?.failedRequests.push({ url: safeUrl(request.url()), error: request.failure()?.errorText });
  try {
    await context.route('**/*', route);
    routeAcquired = true;
    await page.routeWebSocket('**/*', ws => {
      const owner = active;
      owner?.blockedWebSockets.push({ origin: new URL(ws.url()).origin });
      return track(ws.close({ code: 1008, reason: 'Static-preview capture blocks WebSockets' }));
    });
    context.on('request', onRequest);
    page.on('console', onConsole);
    page.on('pageerror', onError);
    page.on('response', onResponse);
    page.on('requestfailed', onFailed);
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(12000);
    for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
      for (const scheme of ['light', 'dark']) {
        active = { viewport, scheme, console: [], pageErrors: [], httpErrors: [], failedRequests: [], blockedRequests: [], blockedWebSockets: [], focus: [], findings: [], screenshots: [] };
        receipt.variants.push(active);
        // Track even an ambiguous begin failure so finally can release a server-side acquisition.
        acquiredOwner = `${site.id}/${active.viewport.name}-${active.scheme}`;
        await proxyControl('begin');
        try {
          await page.setViewportSize({ width: viewport.width, height: viewport.height });
          await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
          const response = await page.goto(site.url, { waitUntil: 'load' });
          active.httpStatus = response?.status() ?? null;
          active.finalUrl = safeUrl(page.url());
          if (new URL(page.url()).origin !== origin) throw new Error('Navigation left the explicitly supplied preview origin.');
          if (!response || !response.ok()) active.findings.push('Document did not return a successful HTTP response.');
          await page.waitForLoadState('networkidle', { timeout: 8000 });
          await page.waitForFunction(() => document.fonts.status === 'loaded');
          active.title = await page.title();
          active.mainCount = await page.getByRole('main').count();
          active.navigationCount = await page.getByRole('navigation').count();
          active.accessibilitySnapshot = await page.ariaSnapshot({ depth: 5 });
          active.layout = await page.evaluate(() => {
            const root = document.documentElement;
            const body = document.body;
            return {
              innerWidth, clientWidth: root.clientWidth, scrollWidth: Math.max(root.scrollWidth, body?.scrollWidth || 0),
              horizontalOverflow: Math.max(root.scrollWidth, body?.scrollWidth || 0) > innerWidth + 1,
              htmlClass: root.className, colorScheme: getComputedStyle(root).colorScheme,
              bodyBackground: body ? getComputedStyle(body).backgroundColor : null,
              prefersDark: matchMedia('(prefers-color-scheme: dark)').matches,
              overflowingElements: Array.from(document.querySelectorAll('body *')).filter(el => {
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && (rect.right > innerWidth + 1 || rect.left < -1) && getComputedStyle(el).visibility !== 'hidden';
              }).slice(0, 12).map(el => ({ tag: el.tagName.toLowerCase(), id: el.id, class: String(el.className).slice(0, 160) }))
            };
          });
          const prefix = `${directory}/${site.id}-${viewport.name}-${scheme}`;
          await page.screenshot({ path: `${prefix}.png`, fullPage: true });
          active.screenshots.push(`${prefix}.png`);
          for (let step = 0; step < 4; step++) {
            await page.keyboard.press('Tab');
            active.focus.push(await page.evaluate(() => {
              const el = document.activeElement;
              if (!el || el === document.body || el === document.documentElement) return { meaningful: false };
              const rect = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              const x = Math.max(0, Math.min(innerWidth - 1, rect.x + rect.width / 2));
              const y = Math.max(0, Math.min(innerHeight - 1, rect.y + rect.height / 2));
              const top = document.elementFromPoint(x, y);
              return {
                meaningful: true, tag: el.tagName.toLowerCase(), id: el.id,
                label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 160),
                focusVisible: el.matches(':focus-visible'), outlineStyle: style.outlineStyle,
                outlineWidth: style.outlineWidth, outlineColor: style.outlineColor, boxShadow: style.boxShadow,
                rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
                inViewport: rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth,
                unobscuredAtCenter: top === el || el.contains(top)
              };
            }));
            if (step === 0) {
              await page.screenshot({ path: `${prefix}-focus.png` });
              active.screenshots.push(`${prefix}-focus.png`);
            }
          }
          if (active.mainCount !== 1) active.findings.push(`Expected one accessible main; found ${active.mainCount}.`);
          if (!active.navigationCount) active.findings.push('No accessible navigation landmark.');
          if (active.layout.horizontalOverflow) active.findings.push('Horizontal document overflow.');
          if (!active.focus.some(item => item.meaningful && item.focusVisible && item.inViewport && item.unobscuredAtCenter)) active.findings.push('No unobscured :focus-visible target in the first four Tabs; inspect focus styling in the evidence.');
        } catch (error) {
          active.findings.push(safeText(error.message));
        }
        // Let local prefetches finish before navigation cancels them. A timeout remains a capture failure.
        await page.waitForLoadState('networkidle', { timeout: 8000 });
        // Keep interception and attribution active through pagehide/beacons and route completion.
        await page.goto('about:blank');
        await page.waitForLoadState('networkidle', { timeout: 8000 });
        while (pending.size) await Promise.all([...pending]);
        active.proxyDenials = await proxyControl('finish');
        acquiredOwner = null;
        for (const denial of active.proxyDenials) active.blockedRequests.push({ method: denial.method, type: `proxy-${denial.category}`, count: denial.count });
      }
    }
  } catch (error) {
    receipt.error = safeText(error.message);
    active?.findings.push(receipt.error);
  } finally {
    const cleanupFailure = error => (receipt.cleanupErrors ??= []).push(safeText(error.message));
    try {
      try { await page.close(); } catch (error) { cleanupFailure(error); }
      try {
        while (pending.size) {
          for (const result of await Promise.allSettled([...pending])) {
            if (result.status === 'rejected') cleanupFailure(result.reason);
          }
        }
      } finally {
        if (acquiredOwner !== null) {
          try {
            active.proxyDenials = await proxyControl('release');
            for (const denial of active.proxyDenials) active.blockedRequests.push({ method: denial.method, type: `proxy-${denial.category}`, count: denial.count });
            acquiredOwner = null;
          } catch (error) { cleanupFailure(error); }
        }
      }
    } finally {
      context.removeListener('request', onRequest);
      page.removeListener('console', onConsole);
      page.removeListener('pageerror', onError);
      page.removeListener('response', onResponse);
      page.removeListener('requestfailed', onFailed);
      if (routeAcquired) try { await context.unroute('**/*', route); } catch (error) { cleanupFailure(error); }
    }
  }
  // Grade only after teardown; late callbacks keep their originating request's owner.
  for (const variant of receipt.variants) {
    if (variant.console.some(item => item.type === 'error') || variant.pageErrors.length || variant.httpErrors.length || variant.failedRequests.length || variant.blockedRequests.length || variant.blockedWebSockets.length) variant.findings.push('Console/page/network errors or denied requests recorded; inspect receipt.');
    variant.status = variant.findings.length ? 'fail' : 'pass';
    if (variant.status === 'fail') receipt.status = 'fail';
  }
  if (receipt.error || receipt.cleanupErrors?.length) receipt.status = 'fail';
  return receipt;
}

export async function finishCaptureRun(summary, closeBrowser, proxy) {
  const cleanupFailure = (resource, error) => (summary.cleanupErrors ??= []).push({ resource, error: error.message });
  if (closeBrowser) try { summary.cleanup = await closeBrowser(); } catch (error) { cleanupFailure('browser', error); }
  if (proxy) {
    summary.proxyDenials = proxy.denials;
    try { await proxy.close(); summary.proxyCleanup = 'closed'; } catch (error) { cleanupFailure('proxy', error); }
    if (proxy.denials.some(item => item.owner === null)) (summary.runFindings ??= []).push('Unattributed browser proxy denial; inspect structured proxyDenials.');
  }
}

async function main() {
  if (process.argv.length === 3 && ['--help', '-h'].includes(process.argv[2])) { console.log(help); return; }
  if (process.argv.length !== 3) throw new Error(help);
  const sites = manifestAt(process.argv[2]);
  const [executable, prefix] = cliCommand();
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:PLAYWRIGHT_|PWTEST_)/i.test(key)));
  // The installed CLI otherwise checks npm during open; capture must stay offline.
  Object.assign(environment, { NO_UPDATE_NOTIFIER: '1', CI: '1' });
  const version = spawnSync(executable, [...prefix, '--version'], { encoding: 'utf8', env: environment, timeout: 10000 });
  if (version.status !== 0 || version.stdout.trim() !== '0.1.27') throw new Error('Requires the approved installed playwright-cli 0.1.27. No installation attempted.');
  const session = `oriz-capture-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const directory = join(root, '.playwright-cli', session.replace('oriz-capture-', 'theme-capture-'));
  mkdirSync(directory, { recursive: true });
  // Ignore only this disposable run, without modifying repository/global ignore settings.
  writeFileSync(join(directory, '.gitignore'), '*\n');
  const ignored = spawnSync('git', ['check-ignore', '--quiet', join(directory, 'probe.png')], { cwd: root });
  if (ignored.status !== 0) throw new Error('Cannot confirm task-owned output is git-ignored under .playwright-cli.');
  // CLI 0.1.27 supports an isolated global-config root. Preserve the OS profile:
  // redirecting USERPROFILE also redirects Edge's Windows initialization/cache paths.
  Object.assign(environment, { PWTEST_CLI_GLOBAL_CONFIG: directory });
  const save = (name, value) => writeFileSync(join(directory, name), JSON.stringify(value, null, 2) + '\n');
  const config = join(directory, 'cli.config.json');
  let proxy;
  const configure = () => save('cli.config.json', {
    browser: { browserName: 'chromium', isolated: true, initPage: [], initScript: [],
      // Browser-only flags leave route.fetch's APIRequestContext direct. No generic browser bypass.
      launchOptions: { channel: 'msedge', headless: true, args: [`--proxy-server=${proxy.url}`, '--proxy-bypass-list=<-loopback>', '--disable-quic'] },
      contextOptions: { serviceWorkers: 'block', acceptDownloads: false, storageState: { cookies: [], origins: [] } } },
    extension: false, webmcp: false, saveSession: false, outputDir: directory,
    network: { allowedOrigins: [...new Set(sites.map(site => new URL(site.url).origin))] },
    timeouts: { action: 8000, navigation: 12000 }
  });
  let callIndex = 0;
  const cli = async (...args) => {
    let result;
    try {
      result = await execute(executable, [...prefix, `-s=${session}`, '--raw', ...args], {
        cwd: directory, env: environment, encoding: 'utf8', timeout: args[0] === 'run-code' ? 120000 : 20000, maxBuffer: 16 * 1024 * 1024
      });
      result.status = 0;
    } catch (error) {
      result = { stdout: error.stdout, stderr: error.stderr, error, status: error.code };
    }
    writeFileSync(join(directory, `cli-${String(++callIndex).padStart(3, '0')}.log`), (result.stdout || '') + (result.stderr || ''));
    if (result.error || result.status !== 0 || /(?:^|\n)### Error\b/.test(result.stdout)) {
      throw new Error(`playwright-cli ${args[0]} failed; inspect cli-${String(callIndex).padStart(3, '0')}.log (${result.error?.code || result.status}).`);
    }
    return result.stdout.trim();
  };
  const summary = { schemaVersion: 1, session, cliVersion: '0.1.27', startedAt: new Date().toISOString(), directory, sites: [], status: 'pass', limitations: ['Mobile viewport only, not touch/device emulation.', 'System color preference, not injected application theme.', 'Landmark/focus evidence is not a full accessibility audit.', 'Only checked read-only route.fetch calls reach previews; a deny-only browser proxy also blocks raw HTTP, CONNECT and unload traffic. Service workers, Location redirects and WebSockets are blocked.', 'Synthetic/public previews only: retained console/error text and CLI logs are not guaranteed secret-redacted.', 'Raw proxy CONNECT/malformed traffic has no page identity; it is recorded as an unattributed run failure, not assigned to the active variant.'] };
  let started = false;
  try {
    proxy = await startCaptureProxy();
    configure();
    started = true;
    await cli('open', 'about:blank', '--browser=msedge', `--config=${config}`, '--idle-timeout=60000');
    for (const site of sites) {
      let receipt;
      try {
        const script = join(directory, `${site.id}.capture.js`);
        writeFileSync(script, `async page => JSON.stringify(await (${captureSite.toString()})(page, ${JSON.stringify(site)}, ${JSON.stringify(directory.replaceAll('\\', '/'))}, ${JSON.stringify({ url: proxy.url, token: proxy.token })}))\n`);
        const output = await cli('run-code', `--filename=${script}`);
        receipt = JSON.parse(output);
        if (typeof receipt === 'string') receipt = JSON.parse(receipt);
        if (receipt.id !== site.id || !Array.isArray(receipt.variants) || (!receipt.error && receipt.variants.length !== 4)) throw new Error('Incomplete or unexpected capture result.');
        for (const variant of receipt.variants) for (const path of variant.screenshots) if (!statSync(path).size) throw new Error('Empty screenshot artifact.');
      } catch (error) {
        receipt = { id: site.id, url: site.url, status: 'fail', error: error.message };
      }
      save(`${site.id}.json`, receipt);
      summary.sites.push({ id: site.id, status: receipt.status, receipt: join(directory, `${site.id}.json`) });
    }
  } catch (error) {
    summary.error = error.message;
    for (const site of sites.filter(site => !summary.sites.some(done => done.id === site.id))) {
      save(`${site.id}.json`, { ...site, status: 'fail', error: summary.error });
      summary.sites.push({ id: site.id, status: 'fail', receipt: join(directory, `${site.id}.json`) });
    }
  } finally {
    await finishCaptureRun(summary, started ? () => cli('close') : null, proxy);
    summary.status = summary.error || summary.cleanupErrors?.length || summary.runFindings?.length || summary.sites.some(site => site.status !== 'pass') ? 'fail' : 'pass';
    summary.finishedAt = new Date().toISOString();
    save('summary.json', summary);
    console.log(JSON.stringify({ status: summary.status, summary: join(directory, 'summary.json'), sites: summary.sites }, null, 2));
    if (summary.status !== 'pass') process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
