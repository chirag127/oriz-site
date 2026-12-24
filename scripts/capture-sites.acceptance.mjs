// Synthetic/public local HTTP fixtures only; never capture a live profile or call providers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { manifestAt, captureSite, finishCaptureRun } from './capture-sites.mjs';
import { startCaptureProxy } from './capture-proxy.mjs';
import { EventEmitter } from 'node:events';

const scripts = dirname(fileURLToPath(import.meta.url));
const artifacts = resolve(scripts, '../.playwright-cli', `capture-regression-${Date.now()}`);
mkdirSync(artifacts, { recursive: true });
writeFileSync(join(artifacts, '.gitignore'), '*\n');
const json = path => JSON.parse(readFileSync(path, 'utf8'));

await test('manifest rejects reserved receipt IDs before any browser launch', () => {
  const path = join(artifacts, 'reserved.json');
  for (const id of ['summary', 'con', 'prn', 'aux', 'nul', ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`), ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`)]) {
    writeFileSync(path, JSON.stringify([{ id, url: 'http://127.0.0.1:1/' }]));
    assert.throws(() => manifestAt(path), /reserved/i, id);
  }
});

for (const failure of ['teardown', 'websocket setup']) await test(`${failure} failure releases all resources before the next site`, async () => {
  // Fault doubles exercise teardown control flow only; these are not screenshot/visual evidence.
  const proxy = await startCaptureProxy();
  const context = new EventEmitter();
  let routes = 0;
  let nextFailure = true;
  let closedPages = 0;
  context.route = async () => { routes++; };
  context.unroute = async () => { routes--; };
  context.newPage = async () => {
    const faulty = nextFailure;
    nextFailure = false;
    const page = new EventEmitter();
    page.setDefaultTimeout = page.setDefaultNavigationTimeout = () => {};
    page.routeWebSocket = async () => { if (faulty && failure === 'websocket setup') throw new Error('synthetic websocket setup failure'); };
    page.setViewportSize = page.emulateMedia = page.waitForFunction = page.waitForLoadState = async () => {};
    page.goto = async url => {
      if (faulty && url === 'about:blank') throw new Error('synthetic teardown navigation failure');
      return { status: () => 200, ok: () => true };
    };
    page.url = () => 'http://127.0.0.1:1/';
    page.title = async () => 'Synthetic cleanup double';
    page.getByRole = () => ({ count: async () => 1 });
    page.ariaSnapshot = async () => '- main';
    page.evaluate = async () => ({ horizontalOverflow: false, meaningful: true, focusVisible: true, inViewport: true, unobscuredAtCenter: true });
    page.screenshot = async () => {};
    page.keyboard = { press: async () => {} };
    page.close = async () => {
      closedPages++;
      if (faulty && failure === 'teardown') throw new Error('synthetic page close failure');
    };
    return page;
  };
  try {
    const failed = await captureSite({ context: () => context }, { id: 'exceptional', url: 'http://127.0.0.1:1/' }, artifacts, proxy).catch(error => ({ status: 'threw', error: error.message }));
    assert.equal(failed.status, 'fail');
    assert.match(failed.error, failure === 'teardown' ? /synthetic teardown navigation failure/ : /synthetic websocket setup failure/);
    if (failure === 'teardown') assert(failed.cleanupErrors.some(error => /synthetic page close failure/.test(error)));
    assert.equal(closedPages, 1);
    assert.equal(routes, 0);
    assert.equal(context.listenerCount('request'), 0);
    const clean = await captureSite({ context: () => context }, { id: 'after-exception', url: 'http://127.0.0.1:1/' }, artifacts, proxy);
    assert.equal(clean.status, 'pass');
    assert.equal(clean.variants.length, 4);
    assert.equal(routes, 0);
    assert.equal(context.listenerCount('request'), 0);
  } finally { await proxy.close(); }
});

await test('run diagnostics retain initiating failure and both cleanup failures', async () => {
  const summary = { error: 'synthetic initiating failure' };
  await finishCaptureRun(summary, async () => { throw new Error('synthetic browser close failure'); }, {
    denials: [{ owner: null, category: 'connect', method: 'CONNECT', count: 1 }],
    close: async () => { throw new Error('synthetic proxy close failure'); }
  });
  assert.equal(summary.error, 'synthetic initiating failure');
  assert.deepEqual(summary.cleanupErrors, [
    { resource: 'browser', error: 'synthetic browser close failure' },
    { resource: 'proxy', error: 'synthetic proxy close failure' }
  ]);
  assert(summary.runFindings.some(message => /Unattributed/.test(message)));
});

await test('isolated Edge capture contains redirects and grades teardown and quiet WebSockets', { timeout: 90000 }, async t => {
  let escapedRequests = 0;
  let deniedPostRequests = 0;
  let websocketUpgrades = 0;
  const destination = createServer((_request, response) => { escapedRequests++; response.end('unexpected second-origin request'); });
  const listen = server => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
  const escapedOrigin = await listen(destination);
  const markup = script => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Synthetic capture regression</title><style>body{margin:16px;font:16px system-ui;background:white;color:black}a:focus-visible{outline:3px solid blue}@media(prefers-color-scheme:dark){body{background:#111;color:white}}</style><nav aria-label="Test navigation"><a href="#main">Synthetic test link</a></nav><main id="main"><h1>Synthetic capture regression</h1><p>Not a website/theme acceptance fixture.</p></main>${script}</html>`;
  const source = createServer((request, response) => {
    if (request.url === '/jump') { response.writeHead(302, { Location: `${escapedOrigin}/must-not-be-contacted` }); response.end(); return; }
    if (request.method === 'POST') deniedPostRequests++;
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (request.url === '/redirect') response.end(markup('<img alt="Redirect probe" src="/jump">'));
    else if (request.url === '/unload') response.end(markup('<script>addEventListener("pagehide",()=>{navigator.sendBeacon("/write", "synthetic")})</script>'));
    else if (request.url === '/quiet-ws') response.end(markup('<script>const ws=new WebSocket(`ws://${location.host}/quiet`);ws.onerror=()=>{};ws.onclose=()=>{};</script>'));
    else response.end(markup(''));
  });
  source.on('upgrade', (_request, socket) => { websocketUpgrades++; socket.destroy(); });
  const sourceOrigin = await listen(source);
  try {
    const manifest = join(artifacts, 'sites.json');
    const sites = ['redirect', 'unload', 'quiet-ws', 'clean'].map(id => ({ id, url: `${sourceOrigin}/${id}` }));
    writeFileSync(manifest, JSON.stringify(sites));
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [join(scripts, 'capture-sites.mjs'), manifest], { cwd: scripts, stdio: ['ignore', 'pipe', 'pipe'], timeout: 80000 });
      let stdout = ''; let stderr = '';
      child.stdout.on('data', data => { stdout += data; });
      child.stderr.on('data', data => { stderr += data; });
      child.once('error', reject);
      child.once('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
    });
    writeFileSync(join(artifacts, 'runner.json'), JSON.stringify(result, null, 2));
    assert.equal(result.signal, null, result.stderr);
    const output = JSON.parse(result.stdout);
    const summary = json(output.summary);
    const receipts = Object.fromEntries(summary.sites.map(site => [site.id, json(site.receipt)]));
    writeFileSync(join(artifacts, 'observations.json'), JSON.stringify({ summary: output.summary, escapedRequests, deniedPostRequests, websocketUpgrades }, null, 2));
    console.log(`Capture regression artifacts: ${artifacts}; runner summary: ${output.summary}`);
    await t.test('redirect response never reaches a second loopback origin', () => {
      assert.equal(escapedRequests, 0, 'browser followed a Location redirect outside the approved origin');
      assert.equal(receipts.redirect.status, 'fail');
      assert(receipts.redirect.variants.every(v => v.findings.some(message => /redirect/i.test(message))));
    });
    await t.test('unload-time denied POST fails the originating variant', () => {
      assert.equal(deniedPostRequests, 0);
      assert(receipts.unload.variants.every(v => v.blockedRequests.some(request => request.method === 'POST')), 'pagehide denial absent from receipt');
      assert(receipts.unload.variants.every(v => v.status === 'fail'), 'teardown request arrived after a passing grade');
      assert.equal(receipts.unload.status, 'fail');
      assert(receipts.unload.variants.every(v => v.proxyDenials.some(item => item.category === 'http' && item.method === 'POST' && item.count > 0)), 'browser-side pagehide beacon must be denied beneath routing');
    });
    await t.test('quietly handled WebSocket denial is explicit and fails', () => {
      assert.equal(websocketUpgrades, 0);
      assert(receipts['quiet-ws'].variants.every(v => v.blockedWebSockets?.length > 0), 'WebSocket denials not recorded');
      assert(receipts['quiet-ws'].variants.every(v => v.status === 'fail'));
    });
    await t.test('following clean site has no inherited findings and complete screenshots', () => {
      assert.equal(receipts.clean.status, 'pass');
      assert.equal(receipts.clean.variants.length, 4);
      for (const variant of receipts.clean.variants) {
        assert.equal(variant.mainCount, 1);
        assert(variant.navigationCount > 0);
        assert.equal(variant.layout.horizontalOverflow, false);
        assert.equal(variant.screenshots.length, 2);
        for (const path of variant.screenshots) assert(statSync(path).size > 0);
      }
      assert.match(summary.cleanup, /closed/);
      assert.equal(summary.proxyCleanup, 'closed', 'owned deny proxy must close in finally');
      assert.equal(result.code, 1, 'unsafe fixtures must produce a failing process exit');
    });
  } finally {
    source.closeAllConnections(); destination.closeAllConnections();
    await Promise.all([source, destination].map(server => new Promise(resolve => server.close(resolve))));
  }
});
