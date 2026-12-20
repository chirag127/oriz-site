process.env.ORIZ_GUIDES_DIR ||= '../subs/oriz-read/subs/oriz-read-guides/site';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// CI passes the beacon token as NEXT_PUBLIC_CF_BEACON_TOKEN. Map it to PUBLIC_CF_BEACON, which the kit Analytics reads.
// Only the cookieless Cloudflare beacon runs: no GA4 and no consent banner (owner, 2026-12-20).
// astro.config runs before import.meta.env exists, so set process.env here.
const env = process.env;
for (const [to, from] of [
  ['PUBLIC_CF_BEACON', 'NEXT_PUBLIC_CF_BEACON_TOKEN'],
]) {
  if (!env[to] && env[from]) env[to] = env[from];
}

export default defineConfig({
  site: 'https://oriz.in',
  base: '/',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
});
