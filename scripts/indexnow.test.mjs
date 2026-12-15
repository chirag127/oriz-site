import test from 'node:test';
import assert from 'node:assert/strict';
import { locs, buildPayload } from './indexnow.mjs';

test('locs unescapes and reads every loc', () => {
  assert.deepEqual(locs('<urlset><url><loc>https://oriz.in/a?x=1&amp;y=2</loc></url><url><loc> https://oriz.in/b/ </loc></url></urlset>'), ['https://oriz.in/a?x=1&y=2', 'https://oriz.in/b/']);
});

test('payload dedupes, drops foreign hosts and sets keyLocation', () => {
  const k = 'a'.repeat(32);
  const p = buildPayload(k, ['https://oriz.in/a/', 'https://oriz.in/a/', 'https://evil.test/x']);
  assert.deepEqual(p.urlList, ['https://oriz.in/a/']);
  assert.equal(p.keyLocation, `https://oriz.in/${k}.txt`);
  assert.equal(p.host, 'oriz.in');
});
