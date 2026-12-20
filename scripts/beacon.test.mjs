import { test } from 'node:test';
import assert from 'node:assert/strict';
import { injectBeacon, beaconTag } from './beacon.mjs';

const TOKEN = 'abcdef1234567890';

test('injects the beacon once, before </head>', () => {
  const out = injectBeacon('<html><head><title>x</title></head><body></body></html>', TOKEN);
  assert.equal((out.match(/beacon\.min\.js/g) ?? []).length, 1);
  assert.ok(out.indexOf('beacon.min.js') < out.indexOf('</head>'));
  assert.ok(out.includes(`"token":"${TOKEN}"`));
});

test('leaves a page that already has a beacon unchanged', () => {
  const html = `<html><head>${beaconTag('other12345678')}</head></html>`;
  assert.equal(injectBeacon(html, TOKEN), html);
});

test('leaves a page with no </head> unchanged', () => {
  assert.equal(injectBeacon('<p>fragment</p>', TOKEN), '<p>fragment</p>');
});

test('an empty or bad token injects nothing', () => {
  const html = '<html><head></head></html>';
  assert.equal(injectBeacon(html, ''), html);
  assert.equal(injectBeacon(html, 'bad"token<'), html);
});
