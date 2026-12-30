// Checks /settings/, /help/, /data/ and /notes/ in a real browser. Run: URL=http://127.0.0.1:4340 node tests/root-pages.mjs
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = (process.env.URL ?? 'http://127.0.0.1:4340').replace(/\/$/, '');
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const ctx = await b.newContext({ acceptDownloads: true });
const p = await ctx.newPage();
let fail = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) fail++;
};

for (const w of [390, 1280]) {
  await p.setViewportSize({ width: w, height: 900 });
  for (const path of ['/settings/', '/help/', '/data/', '/notes/']) {
    await p.goto(base + path, { waitUntil: 'networkidle' });
    check((await p.textContent('h1')).length > 0, `${path} has h1 at ${w}`);
    const axe = await new AxeBuilder({ page: p }).analyze();
    const bad = axe.violations.filter(v => ['serious', 'critical'].includes(v.impact));
    check(bad.length === 0, `${path} axe serious/critical at ${w}: ${bad.map(v => v.id).join(',') || 'none'}`);
  }
}
await p.setViewportSize({ width: 1280, height: 900 });

const blockedCtx = await b.newContext({ colorScheme: 'dark' });
await blockedCtx.addInitScript(() => {
  const getItem = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) {
    if (key === 'theme') throw new Error('Storage blocked');
    return getItem.call(this, key);
  };
});
const blockedPage = await blockedCtx.newPage();
await blockedPage.goto(`${base}/settings/`, { waitUntil: 'networkidle' });
check(await blockedPage.getByRole('button', { name: 'Light', exact: true }).getAttribute('aria-pressed') === 'true', 'blocked theme storage selects light');
check(!await blockedPage.evaluate(() => document.documentElement.classList.contains('dark')), 'blocked theme storage stays light on dark OS');
await blockedCtx.close();

await p.goto(`${base}/settings/`, { waitUntil: 'networkidle' });
await p.evaluate(() => localStorage.removeItem('theme'));
await p.emulateMedia({ colorScheme: 'dark' });
await p.reload({ waitUntil: 'networkidle' });
check(await p.getByRole('button', { name: 'Light', exact: true }).getAttribute('aria-pressed') === 'true', 'unset theme selects light');
check(!await p.evaluate(() => document.documentElement.classList.contains('dark')), 'unset theme stays light on dark OS');
check(await p.evaluate(() => localStorage.getItem('theme')) === null, 'page load does not persist a theme');
const themeMenu = p.locator('header summary[aria-label="Theme"]');
const headerTheme = p.locator('header [role="group"][aria-label="Theme"]');
const settingsTheme = p.locator('main [role="group"][aria-label="Theme"]');
await themeMenu.click();
await headerTheme.getByRole('button', { name: 'Dark', exact: true }).click();
await settingsTheme.getByRole('button', { name: 'Dark', exact: true, pressed: true }).waitFor();
await p.waitForFunction(() => localStorage.getItem('theme') === 'dark');
check(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'header choice updates settings and theme');
await settingsTheme.getByRole('button', { name: 'Light', exact: true }).click();
await p.waitForFunction(() => localStorage.getItem('theme') === 'light');
await themeMenu.click();
check(await headerTheme.getByRole('button', { name: 'Light', exact: true }).getAttribute('aria-pressed') === 'true', 'settings choice updates header');
await themeMenu.click();
await p.evaluate(() => localStorage.setItem('theme', 'invalid'));
await p.reload({ waitUntil: 'networkidle' });
check(await p.getByRole('button', { name: 'Light', exact: true }).getAttribute('aria-pressed') === 'true', 'invalid theme selects light');
check(!await p.evaluate(() => document.documentElement.classList.contains('dark')), 'invalid theme stays light on dark OS');
check(await p.evaluate(() => localStorage.getItem('theme')) === 'invalid', 'page load does not replace invalid storage');
await p.getByRole('button', { name: 'System', exact: true }).click();
await p.waitForFunction(() => localStorage.getItem('theme') === 'system');
await p.emulateMedia({ colorScheme: 'light' });
await p.waitForFunction(() => !document.documentElement.classList.contains('dark'));
await p.emulateMedia({ colorScheme: 'dark' });
await p.waitForFunction(() => document.documentElement.classList.contains('dark'));
check(true, 'settings system follows OS changes without reload');
await p.reload({ waitUntil: 'networkidle' });
check(await p.getByRole('button', { name: 'System', exact: true }).getAttribute('aria-pressed') === 'true', 'system choice survives reload');
check(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'system follows dark OS');
await p.emulateMedia({ colorScheme: 'light' });
await p.waitForFunction(() => !document.documentElement.classList.contains('dark'));
check(true, 'system follows OS changes');
await p.emulateMedia({ colorScheme: 'dark' });
await p.waitForFunction(() => document.documentElement.classList.contains('dark'));
const systemDownload = p.waitForEvent('download');
await p.getByRole('button', { name: 'Export settings and notes' }).click();
const systemExport = await readFile(await (await systemDownload).path());
check(JSON.parse(systemExport).settings.theme === 'system', 'export preserves explicit system');
await p.getByRole('button', { name: 'Light', exact: true }).click();
await p.waitForFunction(() => localStorage.getItem('theme') === 'light');
await p.locator('input[type="file"]').setInputFiles({ name: 'oriz-settings.json', mimeType: 'application/json', buffer: systemExport });
await p.waitForFunction(() => localStorage.getItem('theme') === 'system');
await settingsTheme.getByRole('button', { name: 'System', exact: true, pressed: true }).waitFor();
await p.emulateMedia({ colorScheme: 'light' });
await p.waitForFunction(() => !document.documentElement.classList.contains('dark'));
await p.emulateMedia({ colorScheme: 'dark' });
await p.waitForFunction(() => document.documentElement.classList.contains('dark'));
check(true, 'imported system follows OS changes without reload');
await p.reload({ waitUntil: 'networkidle' });
check(await p.getByRole('button', { name: 'System', exact: true }).getAttribute('aria-pressed') === 'true', 'imported system survives reload');
check(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'imported system follows OS');
p.once('dialog', dialog => dialog.accept());
await p.getByRole('button', { name: 'Clear everything' }).click();
await p.waitForFunction(() => localStorage.getItem('theme') === null);
await p.getByRole('button', { name: 'Light', exact: true, pressed: true }).waitFor();
check(await p.getByRole('button', { name: 'Light', exact: true }).getAttribute('aria-pressed') === 'true', 'reset selects light');
check(!await p.evaluate(() => document.documentElement.classList.contains('dark')), 'reset applies light on dark OS');
await p.reload({ waitUntil: 'networkidle' });
check(await p.getByRole('button', { name: 'Light', exact: true }).getAttribute('aria-pressed') === 'true', 'reset remains light after reload');
check(await p.evaluate(() => localStorage.getItem('theme')) === null, 'reset and reload do not persist a theme');
await p.getByRole('button', { name: 'Dark', exact: true }).click();
await p.waitForFunction(() => localStorage.getItem('theme') === 'dark');
await p.getByRole('button', { name: 'Dark', exact: true, pressed: true }).waitFor();
check(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'theme dark applies');
const locked = await p.evaluate(() => new Promise(resolve => {
  void navigator.locks.request('oriz-notes-write', { ifAvailable: true }, lock => {
    if (!lock) { resolve(false); return; }
    return new Promise(release => { window.releaseResetTestLock = release; resolve(true); });
  });
}));
check(locked, 'reset test holds local data lock');
p.once('dialog', dialog => dialog.accept());
await p.getByRole('button', { name: 'Clear everything' }).click();
await p.getByRole('status').filter({ hasText: 'another tab' }).waitFor();
check(await p.evaluate(() => localStorage.getItem('theme')) === 'dark', 'blocked reset preserves stored theme');
check(await p.getByRole('button', { name: 'Dark', exact: true }).getAttribute('aria-pressed') === 'true', 'blocked reset keeps selected theme');
check(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'blocked reset keeps applied theme');
await p.evaluate(() => window.releaseResetTestLock?.());
await p.getByRole('button', { name: 'Large', exact: true }).click();
await p.waitForFunction(() => document.documentElement.style.fontSize === '115%');
check((await p.evaluate(() => document.documentElement.style.fontSize)) === '115%', 'text size large applies');
await p.reload({ waitUntil: 'networkidle' });
check((await p.evaluate(() => document.documentElement.style.fontSize)) === '115%', 'text size persists after reload');
const dl = p.waitForEvent('download');
await p.getByRole('button', { name: 'Export settings and notes' }).click();
check((await dl).suggestedFilename() === 'oriz-settings.json', 'settings export downloads');

await p.goto(`${base}/notes/`, { waitUntil: 'networkidle' });
await p.getByRole('button', { name: 'New note' }).click();
await p.getByLabel('Title').fill('Test');
await p.getByLabel('Note', { exact: true }).fill('hello');
await p.reload({ waitUntil: 'networkidle' });
check((await p.getByLabel('Title').inputValue()) === 'Test', 'note persists after reload');
const dl2 = p.waitForEvent('download');
await p.getByRole('button', { name: 'Export JSON' }).click();
check((await dl2).suggestedFilename() === 'oriz-notes.json', 'notes export downloads');

await p.goto(`${base}/help/`, { waitUntil: 'networkidle' });
await p.getByRole('button', { name: 'Do I need an account?' }).click();
check(await p.getByText('Every tool works without signing in.').isVisible(), 'FAQ opens');

for (const w of [390, 1280]) {
  await p.setViewportSize({ width: w, height: 900 });
  for (const path of ['/settings/', '/help/', '/data/', '/notes/']) {
    await p.goto(base + path, { waitUntil: 'networkidle' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(!over, `${path} no horizontal scroll at ${w}`);
  }
}
await b.close();
console.log(fail ? 'FAIL' : 'PASS');
process.exit(fail ? 1 : 0);
