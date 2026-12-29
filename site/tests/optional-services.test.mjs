import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

// Execute production functions; replace only Astro's build-time environment binding.
const source = await readFile(new URL('../src/lib/optional-services.ts', import.meta.url), 'utf8');
const javascript = stripTypeScriptTypes(source.replaceAll('import.meta.env.', '({}).'), { mode: 'strip' });
const { optionalRouteClass, optionalServices } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);
for (const pathname of ['/', '/about/', '/legal/privacy/', '/legal/cookies/', '/blog/', '/reviews/', '/ABOUT', '/%61bout/?q=private#secret']) {
  test(`public informational route: ${pathname}`, () => assert.equal(optionalRouteClass(pathname), 'public'));
}
for (const pathname of ['/unknown/', '/blog/new/', '/account/', '/settings/', '/notes/', '/data/', '/auth/', '/money/', '/tools/', '/apps/', '/legal/account/', '/%ZZ/', '/upload/', '/financial-input/']) {
  test(`sensitive or unknown route: ${pathname}`, () => assert.equal(optionalRouteClass(pathname), 'sensitive'));
}
for (const pathname of ['/children/', '/kids/story/', '/learn/', '/play/', '/about/child/', '/%6bids/', '/account/children/']) {
  test(`children route takes precedence: ${pathname}`, () => assert.equal(optionalRouteClass(pathname), 'children'));
}
test('missing configuration offers no optional purpose', () => {
  assert.deepEqual(optionalServices({}), { ga4Id: undefined, clarityId: undefined, clarityEligible: false, enabledPurposes: [] });
});
for (const id of ['', ' ', 'G-', 'G-ABC', `G-${'A'.repeat(33)}`, 'g-ABC', 'UA-123', 'G-ABC<script>', 'G-A B', 'https://example.invalid']) {
  test(`invalid GA4 ID: ${JSON.stringify(id)}`, () => assert.equal(optionalServices({ PUBLIC_GA4_ID: id }).ga4Id, undefined));
}
for (const id of ['', ' ', 'abc', 'a'.repeat(33), 'ABCD', 'abc-def', 'abc/def', '<script>', 'a b']) {
  test(`invalid Clarity ID: ${JSON.stringify(id)}`, () => assert.equal(optionalServices({ PUBLIC_CLARITY_ID: id, PUBLIC_CLARITY_ELIGIBLE: 'true' }).clarityId, undefined));
}
for (const eligibility of [undefined, '', 'false', 'TRUE', '1', ' true ']) {
  test(`Clarity requires explicit eligibility: ${JSON.stringify(eligibility)}`, () => {
    const result = optionalServices({ PUBLIC_CLARITY_ID: 'abc123', PUBLIC_CLARITY_ELIGIBLE: eligibility });
    assert.equal(result.clarityEligible, false);
    assert.equal(result.clarityId, undefined);
    assert.deepEqual(result.enabledPurposes, []);
  });
}
for (const length of [4, 32]) {
  test(`provider IDs accept the ${length}-character boundary`, () => {
    const ga4Id = `G-${'A'.repeat(length)}`;
    const clarityId = 'a'.repeat(length);
    assert.deepEqual(optionalServices({ PUBLIC_GA4_ID: ga4Id, PUBLIC_CLARITY_ID: clarityId, PUBLIC_CLARITY_ELIGIBLE: 'true' }), {
      ga4Id, clarityId, clarityEligible: true, enabledPurposes: ['analytics', 'recording'],
    });
  });
}
test('configured purposes remain separate and never enable advertising', () => {
  assert.deepEqual(optionalServices({ PUBLIC_GA4_ID: ' G-ABC123 ' }).enabledPurposes, ['analytics']);
  assert.deepEqual(optionalServices({ PUBLIC_CLARITY_ID: ' abc123 ', PUBLIC_CLARITY_ELIGIBLE: 'true' }).enabledPurposes, ['recording']);
  assert.deepEqual(optionalServices({ PUBLIC_GA4_ID: ' G-ABC123 ', PUBLIC_CLARITY_ID: ' abc123 ', PUBLIC_CLARITY_ELIGIBLE: 'true' }), {
    ga4Id: 'G-ABC123', clarityId: 'abc123', clarityEligible: true, enabledPurposes: ['analytics', 'recording'],
  });
  assert.deepEqual(optionalServices({ PUBLIC_GA4_ID: 'bad', PUBLIC_CLARITY_ID: 'abc123', PUBLIC_CLARITY_ELIGIBLE: 'true' }).enabledPurposes, ['recording']);
});
