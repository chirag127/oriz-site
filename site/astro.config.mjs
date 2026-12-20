process.env.ORIZ_GUIDES_DIR ||= '../subs/oriz-read/subs/oriz-read-guides/site';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// CI passes the fleet keys as NEXT_PUBLIC_*. Map them to the PUBLIC_* names the kit Analytics and ConsentBanner read.
// astro.config runs before import.meta.env exists, so set process.env here.
const env = process.env;
for (const [to, from] of [
  ['PUBLIC_CF_BEACON', 'NEXT_PUBLIC_CF_BEACON_TOKEN'],
  ['PUBLIC_GA_ID', 'NEXT_PUBLIC_GA_ID'],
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
