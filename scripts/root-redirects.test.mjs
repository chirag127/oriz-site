import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const text = readFileSync(new URL('../site/public/_redirects', import.meta.url), 'utf8');
const rules = text.split(/\r?\n/).flatMap((line, index) => {
  const declaration = line.replace(/\s+#.*$/, '').trim();
  if (!declaration || declaration.startsWith('#')) return [];
  const fields = declaration.split(/\s+/);
  assert.ok(fields.length === 2 || fields.length === 3, `invalid declaration on line ${index + 1}`);
  const [from, to, status = '302'] = fields;
  return [{ from, to, status: Number(status) }];
});

const isDynamic = (from) => /\*|:[A-Za-z]\w*/.test(from);

// Wrangler classifies every rule after the first splat/placeholder as dynamic.
function classify(rulesToClassify) {
  let dynamic = false;
  let staticCount = 0;
  let dynamicCount = 0;
  for (const { from } of rulesToClassify) {
    dynamic ||= isDynamic(from);
    if (dynamic) dynamicCount++;
    else staticCount++;
  }
  return { staticCount, dynamicCount };
}

// A deliberately small file-rule model: ordered exact paths and trailing splats,
// with the original query retained. It does not exercise Cloudflare's runtime,
// asset routing, URL normalization, or the rest of Wrangler's validation.
function redirect(input) {
  const request = new URL(input, 'https://oriz.in');
  for (const { from, to, status } of rules) {
    let splat;
    if (isDynamic(from)) {
      assert.ok(from.endsWith('*') && !isDynamic(from.slice(0, -1)), `unsupported pattern: ${from}`);
      const prefix = from.slice(0, -1);
      if (!request.pathname.startsWith(prefix)) continue;
      splat = request.pathname.slice(prefix.length);
    } else if (request.pathname !== from) continue;

    assert.ok(!to.includes('?'), `unsupported destination query: ${to}`);
    const location = new URL(to.replace(':splat', splat ?? ''), request);
    location.search = request.search;
    return { status, location: location.href };
  }
  return null;
}

function expectRedirect(path, destination) {
  assert.deepEqual(redirect(path), { status: 301, location: destination }, path);
}

test('Wrangler-style classification keeps exact rules in the static quota', () => {
  assert.deepEqual(classify([{ from: '/exact' }, { from: '/wild/*' }, { from: '/later' }]), {
    staticCount: 1, dynamicCount: 2,
  });
  assert.deepEqual(classify([{ from: '/:name' }, { from: '/later' }]), {
    staticCount: 0, dynamicCount: 2,
  });

  const { staticCount, dynamicCount } = classify(rules);
  assert.equal(staticCount, rules.filter(({ from }) => !isDynamic(from)).length,
    'an exact rule appears after a dynamic rule and consumes dynamic quota');
  assert.ok(staticCount <= 2000, `static quota exceeded: ${staticCount}`);
  assert.ok(dynamicCount <= 100, `dynamic quota exceeded: ${dynamicCount}`);
});

test('exact exceptions precede their broader splat rules', () => {
  expectRedirect('/learning/quiz/', 'https://oriz.in/learn/mock-tests/');
  expectRedirect('/learning/other/', 'https://oriz.in/learn/other/');
  expectRedirect('/tools/converters/convert/word-counter/', 'https://oriz.in/tools/text/word-counter/');
  expectRedirect('/tools/converters/other/', 'https://oriz.in/tools/dev/convert/');
  expectRedirect('/apps/text/text-to-speech/', 'https://oriz.in/tools/media/tts/');
  expectRedirect('/apps/text/other/', 'https://oriz.in/tools/text/other/');
});

test('legacy image pages redirect exactly without intercepting descendants', () => {
  const pages = {
    qr: '/tools/images/qr/',
    'alt-text': '/tools/ai/alt-text/',
    'ai-generate': '/tools/ai/image-generate/',
    compress: '/tools/images/compress/',
  };
  for (const [slug, destination] of Object.entries(pages)) {
    for (const suffix of ['', '/']) {
      expectRedirect(`/apps/images/${slug}${suffix}`, `https://oriz.in${destination}`);
    }
    assert.equal(redirect(`/apps/images/${slug}/asset.js`), null);
  }
  assert.equal(redirect('/apps/images/other/'), null);
});

test('specific dynamic patterns precede broader dynamic patterns', () => {
  expectRedirect('/tools/web-dev/json/file', 'https://oriz.in/tools/dev/json/');
  expectRedirect('/tools/web-dev/other', 'https://oriz.in/tools/dev/');
  expectRedirect('/learn/study-aids/learning/chapter/', 'https://oriz.in/learn/chapter/');
  expectRedirect('/learn/study-aids/chapter/', 'https://oriz.in/learn/chapter/');
});

test('the file-rule model retains queries for exact, splat and external redirects', () => {
  const query = '?x=1&x=2&encoded=%2F&space=+';
  expectRedirect(`/learning/quiz/${query}`, `https://oriz.in/learn/mock-tests/${query}`);
  expectRedirect(`/learning/other/${query}`, `https://oriz.in/learn/other/${query}`);
  expectRedirect(`/me${query}`, `https://chirag127.com/${query}`);
  expectRedirect(`/me/about/${query}`, `https://chirag127.com/about/${query}`);
});
