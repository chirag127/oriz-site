// Rebuild every site in sites.mjs (concurrency 4). A failed build keeps the old output and is reported.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { SITES } from './sites.mjs';
const root = path.resolve(import.meta.dirname, '..');
const only = process.argv.slice(2);
const todo = SITES.filter((s) => !s.noBuild && s.dir !== 'site' && (!only.length || only.includes(s.name)));
if (todo.length) {
  const preparation = spawnSync(process.execPath, [
    path.join(root, 'scripts/sync-kit.mjs'), '--apply',
    ...todo.flatMap((site) => ['--target', site.dir]),
  ], { cwd: root, stdio: 'inherit' });
  if (preparation.error || preparation.status !== 0) {
    console.error('Shared Kit preparation failed; consumer builds were not started.');
    process.exit(1);
  }
}
const run = (s) => new Promise((res) => {
  const cwd = path.join(root, s.dir);
  if (!existsSync(path.join(cwd, 'package.json'))) return res({ s, ok: false, why: 'no package.json' });
  const cmd = s.baseArg ? `pnpm exec astro build --base ${s.baseArg}` : 'pnpm build';
  const p = spawn(cmd, { cwd, shell: true, env: { ...process.env, MSYS_NO_PATHCONV: '1', ORIZ_PATH_PREFIX: s.prefix } });
  let tail = '';
  p.stdout.on('data', (d) => (tail = (tail + d).slice(-600)));
  p.stderr.on('data', (d) => (tail = (tail + d).slice(-600)));
  const t = setTimeout(() => p.kill(), 420000);
  p.on('close', (c) => { clearTimeout(t); res({ s, ok: c === 0, why: c === 0 ? '' : tail.replace(/\x1b\[[0-9;]*m/g, '').slice(-300) }); });
});
const q = [...todo]; const out = [];
await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const r = await run(q.shift()); out.push(r); console.log(r.ok ? 'OK  ' : 'FAIL', r.s.name, r.why.replace(/\s+/g, ' ')); } }));
console.log(`built ${out.filter((r) => r.ok).length}/${out.length}`);
if (out.some((result) => !result.ok)) process.exitCode = 1;
