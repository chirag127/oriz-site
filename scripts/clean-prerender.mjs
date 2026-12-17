// Remove a stale dist/.prerender dir before the Astro build. A leftover dir or a
// brief Windows file lock (scanner, preview server) makes the build fail with EPERM.
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

const target = resolve(process.cwd(), 'dist', '.prerender');
try {
  rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
} catch (err) {
  console.error(`clean-prerender: cannot remove ${target}: ${err.code || err.message}`);
  console.error('Stop any process using site/dist (preview server, editor) and retry.');
  process.exit(1);
}
