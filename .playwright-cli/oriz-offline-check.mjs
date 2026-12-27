import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
const require = createRequire(new URL('../site/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:4340';
const output = resolve(import.meta.dirname, 'oriz-offline-proof');
mkdirSync(output, { recursive: true });
const result = { checks: [], errors: [], blocked: [] };
const proxy = await startCaptureProxy();
let browser;
const check = (name, pass, evidence) => { result.checks.push({ name, pass, evidence }); if (!pass) result.errors.push(name); };
try {
  // Local SW requests reach only this loopback preview. All other browser traffic uses the deny proxy.
  browser = await chromium.launch({ channel: 'msedge', headless: true, proxy: { server: proxy.url, bypass: '127.0.0.1:4340' } });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'allow', colorScheme: 'light' });
  await context.routeWebSocket('**/*', socket => { result.blocked.push('websocket'); return socket.close({ code: 1008, reason: 'Local offline acceptance' }); });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base || url.username || url.password || !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      result.blocked.push({ origin: url.origin, method: request.method() }); return route.abort('blockedbyclient');
    }
    // The runner fetches only the exact loopback origin. Browser/worker traffic
    // still uses the deny proxy; APIRequestContext proxy bypass is not assumed.
    const response = await fetch(url, { method: request.method(), redirect: 'manual', signal: AbortSignal.timeout(10000) });
    if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
      result.blocked.push('redirect'); await response.body?.cancel(); await route.abort('blockedbyclient');
    } else {
      const headers = Object.fromEntries(response.headers);
      delete headers['content-encoding']; delete headers['content-length']; delete headers['transfer-encoding'];
      await route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000); page.setDefaultNavigationTimeout(15000);
  page.on('pageerror', error => result.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  check('worker controls homepage', await page.evaluate(() => navigator.serviceWorker.controller.scriptURL === location.origin + '/sw.js'));
  await page.reload({ waitUntil: 'networkidle' });
  check('online upgraded headline', /free tools and guides\s+for everyday life/.test(await page.locator('h1').innerText()));
  const online = await page.locator('.home-hero').evaluate(element => ({ background: getComputedStyle(element).backgroundImage, heading: element.querySelector('h1').textContent }));
  const manifest = await page.evaluate(async () => { const response = await fetch('/manifest.webmanifest'); return response.json(); });
  check('PWA uses canonical light colors', manifest.background_color === '#f7f9fc' && manifest.theme_color === '#0f766e', manifest);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  const offline = await page.locator('.home-hero').evaluate(element => ({ background: getComputedStyle(element).backgroundImage, heading: element.querySelector('h1').textContent }));
  check('offline updated document and styling', JSON.stringify(online) === JSON.stringify(offline), offline);
  await page.screenshot({ path: resolve(output, 'offline-home.png') });
  await context.close();
} catch (error) { result.errors.push(error.stack); }
finally {
  if (browser) await browser.close();
  result.proxyDenials = proxy.denials; await proxy.close();
  result.sitePassed = result.errors.length === 0 && result.blocked.length === 0;
  result.cleanNetworkRun = result.sitePassed && result.proxyDenials.length === 0;
  writeFileSync(resolve(output, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}
process.exitCode = result.sitePassed ? 0 : 1;
