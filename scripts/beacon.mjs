// Cloudflare Web Analytics beacon, added at deploy time to every staged HTML page (owner 2026-12-20:
// beacon only, no GA4, no banner). The beacon sets no cookies. Pages that already load it are left alone.
const URL = 'https://static.cloudflareinsights.com/beacon.min.js';

export const beaconTag = (token) => `<script defer src="${URL}" data-cf-beacon='{"token":"${token}"}'></script>`;

export function injectBeacon(html, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{8,}$/.test(token)) return html;
  if (html.includes('beacon.min.js')) return html;
  const i = html.search(/<\/head>/i);
  if (i < 0) return html;
  return html.slice(0, i) + beaconTag(token) + html.slice(i);
}
