// Checks /settings/, /help/, /data/ and /notes/ in a real browser. Run: URL=http://127.0.0.1:4340 node tests/root-pages.mjs
import AxeBuilder from '@axe-core/playwright';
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

await p.goto(`${base}/settings/`, { waitUntil: 'networkidle' });
await p.getByRole('button', { name: 'Dark', exact: true }).click();
check(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'theme dark applies');
await p.getByRole('button', { name: 'Large', exact: true }).click();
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
