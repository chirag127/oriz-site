// Stage separate assets Workers; --dry is entirely offline and credential-free.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITES } from './sites.mjs';
import { selectSites, stageSite } from './stage-sites.mjs';

function deploymentEnvironment() {
  const env = { ...process.env };
  for (const line of readFileSync('C:/ws/.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^(CLOUDFLARE_ACCOUNT_ID|CLOUDFLARE_API_TOKEN)=(.*)$/);
    if (match) env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
  }
  delete env.CF_WEB_ANALYTICS_TOKEN_ORIZ_IN;
  delete env.CLOUDFLARE_API_KEY;
  delete env.CLOUDFLARE_EMAIL;
  return env;
}

export async function deployMain(args = process.argv.slice(2), { root = path.resolve(import.meta.dirname, '..'), sites = SITES } = {}) {
  const unknown = args.filter((arg) => arg.startsWith('--') && arg !== '--dry');
  if (unknown.length) throw new Error(`Unknown options: ${unknown.join(', ')}`);
  const dry = args.includes('--dry');
  const todo = selectSites(sites, args.filter((arg) => arg !== '--dry'));
  const env = dry ? undefined : deploymentEnvironment();
  const wrangler = path.join(root, 'site/node_modules/wrangler/bin/wrangler.js');
  const run = async (site) => {
    try {
      const sd = stageSite(site, { root });
      if (dry) return { site, ok: true, why: 'staged' };
      return await new Promise((resolve) => {
        const child = spawn(process.execPath, [wrangler, 'deploy', '--config', path.join(sd, 'wrangler.jsonc')], { cwd: sd, env });
        let tail = '';
        child.stdout.on('data', (data) => { tail = (tail + data).slice(-800); });
        child.stderr.on('data', (data) => { tail = (tail + data).slice(-800); });
        const timer = setTimeout(() => child.kill(), 300000);
        child.on('error', (error) => { clearTimeout(timer); resolve({ site, ok: false, why: error.message }); });
        child.on('close', (code) => { clearTimeout(timer); resolve({ site, ok: code === 0, why: code === 0 ? '' : tail.replace(/\x1b\[[0-9;]*m/g, '') }); });
      });
    } catch (error) { return { site, ok: false, why: error.message }; }
  };
  const queue = [...todo];
  const results = [];
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const result = await run(queue.shift());
      results.push(result);
      console.log(result.ok ? 'OK  ' : 'FAIL', result.site.name, result.why.replace(/\s+/g, ' ').slice(0, 400));
    }
  }));
  console.log(`${dry ? 'staged' : 'deployed'} ${results.filter((result) => result.ok).length}/${results.length}`);
  return results.every((result) => result.ok) ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  deployMain().then((code) => { process.exitCode = code; }).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
