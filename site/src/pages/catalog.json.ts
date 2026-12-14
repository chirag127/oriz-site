// The catalog as a public file, so child sites and other tools can read the same counts.
import type { APIRoute } from 'astro';
import { CATALOG } from '../lib/catalog';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(CATALOG, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
