process.env.ORIZ_GUIDES_DIR ||= '../subs/oriz-read/subs/oriz-read-guides/site';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  site: 'https://oriz.in',
  base: '/',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // Astro hydrates the linked Kit island from its absolute dist path in development.
    server: {
      fs: {
        allow: [
          fileURLToPath(new URL('.', import.meta.url)),
          fileURLToPath(new URL('../subs/oriz-misc/subs/oriz-kit/packages/oriz-shell/dist/', import.meta.url)),
        ],
      },
    },
    // Linked Kit components must share the site's React instance during development SSR.
    resolve: { dedupe: ['react', 'react-dom', 'lucide-react'] },
    ssr: {
      noExternal: [
        'lucide-react', 'radix-ui', 'cmdk', /^@radix-ui\//,
        'react-remove-scroll', 'react-remove-scroll-bar', 'react-style-singleton',
        'use-callback-ref', 'use-sidecar',
      ],
    },
  },
});
