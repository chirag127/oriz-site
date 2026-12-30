// Deterministic offline tests of the real modules; no browser or Google requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const source = name => stripTypeScriptTypes(readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8'));
const prefsSource = source('prefs').replace(/^export /gm, '');
const driveSource = source('drive-sync').replace(/^import .*;\r?\n/m, '').replace(/^export /gm, '')
  .replace('import.meta.env.PUBLIC_GOOGLE_CLIENT_ID', 'clientId');
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const NOTES = 'oriz-notes';
const SYNC = 'oriz-sync';
const note = (id, updated = '2026-01-01T00:00:00.000Z') => ({ id, title: 'Offline fixture', body: 'Synthetic note', updated });
const json = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
const validGrant = () => ({ access_token: 'offline-test-token', expires_in: 3600, scope: SCOPE });

function fixture({ clientId = 'offline-client', origin = 'https://example.invalid', gis = true, storage = new Map(), locks = { request: async (_name, _options, callback) => callback({ name: 'oriz-notes-write' }) } } = {}) {
  const calls = [];
  const scripts = [];
  const tokens = [];
  const timers = new Map();
  let timerId = 0;
  const f = {
    storage, calls, scripts, tokens, timers, now: Date.parse('2026-01-01T00:00:00Z'),
    blockedWrite: false, blockedRead: false, grants: true, revocations: 0,
    handler: (_url, init) => json(init.method ? { id: 'new-snapshot' } : { files: [] }),
  };
  const oauth = {
    initTokenClient(config) {
      return { requestAccessToken(options) { tokens.push({ config, options }); } };
    },
    hasGrantedAllScopes: () => f.grants,
    revoke(_token, callback) {
      f.revocations++;
      if (f.revokeHandler) f.revokeHandler(callback);
      else callback({ successful: true });
    },
  };
  f.installGis = () => { context.window.google = { accounts: { oauth2: oauth } }; };
  const context = vm.createContext({
    clientId, URL, URLSearchParams, Headers, Response, Blob, FormData, AbortController, TextEncoder, TextDecoder, crypto: webcrypto,
    navigator: { locks },
    Date: class extends Date { static now() { return f.now; } },
    setTimeout(callback, ms) { const id = ++timerId; timers.set(id, { callback, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    localStorage: {
      getItem(key) { if (f.blockedRead) throw new Error('Storage blocked'); return storage.get(key) ?? null; },
      setItem(key, value) {
        if (f.blockedWrite === true || f.blockedWrite === key) throw new Error('Storage blocked');
        storage.set(key, value);
      },
      removeItem(key) {
        if (f.blockedWrite === true || f.blockedWrite === key) throw new Error('Storage blocked');
        storage.delete(key);
      },
    },
    window: { location: new URL(origin) },
    document: {
      createElement() { return { remove() { this.removed = true; } }; },
      head: { appendChild(script) { scripts.push(script); } },
    },
    fetch(url, init) {
      calls.push({ url, init });
      assert.equal(new URL(url).origin, 'https://www.googleapis.com');
      assert.equal(init.redirect, 'error');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.equal(init.headers.get('Authorization'), 'Bearer offline-test-token');
      return Promise.resolve(f.handler(url, init));
    },
  });
  if (gis) f.installGis();
  vm.runInContext(`${prefsSource}\n${driveSource}\nglobalThis.driveExports = { syncNow, signIn, signOut, syncAvailable, syncAuthorized, importPreferences, readNotes, createNotesEditor, parseNotes, saveNotes, clearPreferences, savePreference };`, context);
  f.api = context.driveExports;
  f.grant = (value = validGrant(), index = tokens.length - 1) => tokens[index].config.callback(value);
  f.sync = () => f.api.syncNow({ consent: true });
  return f;
}

async function authorize(f) {
  const pending = f.api.signIn();
  f.grant();
  await pending;
}

for (const [label, options, message] of [
  ['missing client', { clientId: '' }, /not set up/],
  ['whitespace client', { clientId: '  ' }, /not set up/],
  ['insecure public host', { origin: 'http://example.invalid' }, /HTTPS/],
  ['loopback-lookalike host', { origin: 'http://localhost.example.invalid' }, /HTTPS/],
  ['file origin', { origin: 'file:///offline.html' }, /HTTPS/],
]) {
  test(`${label} rejects before loading or calling Google`, async () => {
    const f = fixture({ ...options, gis: false });
    await assert.rejects(f.sync(), message);
    assert.equal(f.scripts.length + f.calls.length + f.tokens.length, 0);
  });
}

test('page load and imported sync flag never request access or enable sync', async () => {
  const f = fixture({ gis: false });
  await f.api.importPreferences(JSON.stringify({ settings: { sync: true, theme: 'dark' }, notes: [note('local')] }));
  assert.equal(f.storage.get(SYNC), undefined);
  assert.equal(f.api.syncAuthorized(), false);
  assert.equal(f.storage.get('theme'), 'dark');
  assert.equal(f.api.readNotes()[0].id, 'local');
  await assert.rejects(f.api.syncNow(), /consent/);
  assert.equal(f.scripts.length + f.calls.length + f.tokens.length, 0);
});

test('GIS loading and sync are single-flight; a fresh click is required after load', async () => {
  const f = fixture({ gis: false });
  const first = f.sync();
  assert.equal(f.sync(), first);
  assert.equal(f.scripts.length, 1);
  assert.equal(f.scripts[0].src, 'https://accounts.google.com/gsi/client');
  f.installGis();
  f.scripts[0].onload();
  await assert.rejects(first, /ready.*again/);
  assert.equal(f.tokens.length, 0);
  const next = f.sync();
  assert.equal(f.tokens.length, 1);
  f.grant();
  await next;
  assert.equal(f.calls.length, 2);
});

test('failed GIS load is retryable only by another explicit click', async () => {
  const f = fixture({ gis: false });
  const pending = f.sync();
  f.scripts[0].onerror();
  await assert.rejects(pending, /Could not load/);
  assert.equal(f.scripts[0].removed, true);
  const retry = f.sync();
  assert.equal(f.scripts.length, 2);
  const rejection = assert.rejects(retry, /cancelled/);
  await f.api.signOut();
  await rejection;
});

test('popup error and timeout release busy work without accepting late grants', async () => {
  for (const timedOut of [false, true]) {
    const f = fixture();
    const pending = f.sync();
    if (timedOut) [...f.timers.values()].find(timer => timer.ms === 120000).callback();
    else f.tokens[0].config.error_callback();
    await assert.rejects(pending, timedOut ? /timed out/ : /closed/);
    f.grant();
    assert.equal(f.api.syncAuthorized(), false);
    assert.equal(f.calls.length, 0);
  }
});

test('concurrent authorization and sync clicks use one popup and one upload', async () => {
  const f = fixture();
  const signIn = f.api.signIn();
  assert.equal(f.api.signIn(), signIn);
  const sync = f.sync();
  assert.equal(f.sync(), sync);
  assert.equal(f.tokens.length, 1);
  assert.equal(f.tokens[0].options.prompt, 'consent');
  assert.equal(f.tokens[0].config.include_granted_scopes, false);
  f.grant();
  await Promise.all([signIn, sync]);
  assert.equal(f.calls.filter(call => call.init.method === 'POST').length, 1);
  assert.equal(f.api.syncAuthorized(), true);
  assert.equal(f.storage.get(SYNC), 'on');
  assert.ok(![...f.storage.values()].some(value => value.includes('offline-test-token')));
});

for (const [label, grant, expected, granted = true] of [
  ['denied grant', { error: 'access_denied' }, /not granted/],
  ['empty response', null, /not granted/],
  ['missing scope', { ...validGrant(), scope: undefined }, /permission/],
  ['wrong scope', { ...validGrant(), scope: 'openid' }, /permission/],
  ['malformed scope', { ...validGrant(), scope: 42 }, /permission/],
  ['scope check denied', validGrant(), /permission/, false],
  ['missing token', { ...validGrant(), access_token: undefined }, /access token/],
  ['empty token', { ...validGrant(), access_token: ' ' }, /access token/],
  ['missing lifetime', { ...validGrant(), expires_in: undefined }, /lifetime/],
  ['zero lifetime', { ...validGrant(), expires_in: 0 }, /lifetime/],
  ['nonfinite lifetime', { ...validGrant(), expires_in: Infinity }, /lifetime/],
]) {
  test(`${label} rejects without a Drive request`, async () => {
    const f = fixture();
    f.grants = granted;
    const pending = f.sync();
    f.grant(grant);
    await assert.rejects(pending, expected);
    assert.equal(f.api.syncAuthorized(), false);
    assert.equal(f.calls.length, 0);
    assert.equal(f.storage.get(SYNC), undefined);
  });
}

for (const origin of ['http://localhost:4340', 'http://127.0.0.1:4340', 'http://[::1]:4340']) {
  test(`allows explicit authorization on ${origin}`, async () => {
    const f = fixture({ origin });
    await authorize(f);
    assert.equal(f.api.syncAuthorized(), true);
  });
}

test('expiry requires a fresh manual authorization, never background renewal', async () => {
  const f = fixture();
  await authorize(f);
  f.now += 3600_000;
  assert.equal(f.api.syncAuthorized(), false);
  assert.equal(f.tokens.length, 1);
  const pending = f.sync();
  assert.equal(f.tokens.length, 2);
  f.grant();
  await pending;
});

test('expiry during a read stops before upload', async () => {
  const f = fixture();
  await authorize(f);
  f.storage.set(NOTES, JSON.stringify([note('local')]));
  f.handler = () => { f.now += 3600_000; return json({ files: [] }); };
  await assert.rejects(f.sync(), /expired/);
  assert.equal(f.calls.length, 1);
  assert.equal(f.api.readNotes()[0].id, 'local');
});

test('disconnect during token request rejects promptly and ignores late callbacks', async () => {
  const f = fixture();
  const pending = f.sync();
  const rejection = assert.rejects(pending, /cancelled/);
  await f.api.signOut();
  await rejection;
  f.grant();
  assert.equal(f.api.syncAuthorized(), false);
  assert.equal(f.calls.length, 0);
  const retry = f.api.signIn();
  f.grant(validGrant(), 0);
  assert.equal(f.api.syncAuthorized(), false);
  f.grant();
  await retry;
  assert.equal(f.api.syncAuthorized(), true);
});

test('disconnect during script load removes it and ignores its late onload', async () => {
  const f = fixture({ gis: false });
  const pending = f.sync();
  const rejection = assert.rejects(pending, /cancelled/);
  const onload = f.scripts[0].onload;
  await f.api.signOut();
  await rejection;
  f.installGis();
  onload();
  assert.equal(f.scripts[0].removed, true);
  assert.equal(f.tokens.length, 0);
});

for (const phase of ['read', 'body', 'write', 'clear']) {
  test(`disconnect during ${phase} preserves local notes and ignores late completion`, async () => {
    const f = fixture();
    await authorize(f);
    const original = JSON.stringify([note('local')]);
    f.storage.set(NOTES, original);
    const entered = Promise.withResolvers();
    const late = Promise.withResolvers();
    f.handler = (_url, init) => {
      if (phase === 'read' || phase === 'clear' || (phase === 'write' && init.method === 'POST')) {
        entered.resolve(init.signal);
        return late.promise;
      }
      if (phase === 'body') {
        return new Response(new ReadableStream({ start(controller) {
          entered.resolve(init.signal);
          late.promise.then(value => { if (!init.signal.aborted) { controller.enqueue(new TextEncoder().encode(JSON.stringify(value))); controller.close(); } });
        } }));
      }
      return json({ files: [] });
    };
    const pending = f.sync();
    const rejection = assert.rejects(pending, /cancelled/);
    const signal = await entered.promise;
    const stopped = f.api.signOut();
    if (phase === 'clear') f.storage.clear();
    await stopped;
    await rejection;
    assert.equal(signal.aborted, true);
    late.resolve(phase === 'body' ? { files: [] } : json({ files: [] }));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.storage.get(NOTES), phase === 'clear' ? undefined : original);
    assert.equal(f.storage.get(SYNC), undefined);
    assert.equal(f.api.syncAuthorized(), false);
  });
}

test('repeated disconnects share revocation and prevent racing reauthorization', async () => {
  const f = fixture();
  await authorize(f);
  const revoke = Promise.withResolvers();
  f.revokeHandler = callback => { revoke.promise.then(callback); };
  const stopped = f.api.signOut();
  assert.equal(f.api.signOut(), stopped);
  await assert.rejects(f.api.signIn(), /disconnected/);
  assert.equal(f.revocations, 1);
  revoke.resolve({ successful: false });
  assert.match(await stopped, /not confirmed/);
});

for (const write of [false, true]) {
  test(`401 on ${write ? 'write' : 'read'} invalidates access without replay`, async () => {
    const f = fixture();
    await authorize(f);
    const original = JSON.stringify([note('local')]);
    f.storage.set(NOTES, original);
    f.storage.set(SYNC, 'on');
    f.handler = (_url, init) => !write || init.method ? new Response(null, { status: 401 }) : json({ files: [] });
    await assert.rejects(f.sync(), /not retried/);
    assert.equal(f.api.syncAuthorized(), false);
    assert.equal(f.storage.get(SYNC), undefined);
    assert.equal(f.storage.get(NOTES), original);
    assert.equal(f.tokens.length, 1);
    assert.equal(f.calls.length, write ? 2 : 1);
  });
}

for (const response of [
  { status: 302, ok: false },
  { status: 200, ok: true, redirected: true },
  { status: 0, ok: false, type: 'opaqueredirect' },
  { status: 200, ok: true, url: 'https://evil.invalid/drive/v3/files' },
]) {
  test(`rejects redirect response ${JSON.stringify(response)}`, async () => {
    const f = fixture();
    await authorize(f);
    f.handler = () => response;
    await assert.rejects(f.sync(), /redirects/);
    assert.equal(f.calls.length, 1);
    assert.equal(f.storage.get(SYNC), undefined);
  });
}

for (const id of ['../escape', 'https://evil.invalid', '//evil.invalid', 'a?alt=media', '%2f', '', null]) {
  test(`rejects unsafe file ID ${JSON.stringify(id)} before using it`, async () => {
    const f = fixture();
    await authorize(f);
    f.handler = () => json({ files: [{ id }] });
    await assert.rejects(f.sync(), /file ID/);
    assert.equal(f.calls.length, 1);
  });
}

test('merges valid IDs after a successful upload and uses only pinned Drive paths', async () => {
  const f = fixture();
  await authorize(f);
  f.storage.set(NOTES, JSON.stringify([note('shared'), note('local')]));
  const newer = { ...note('shared', '2026-02-01T00:00:00.000Z'), body: 'New synthetic remote edit' };
  f.handler = (url, init) => {
    if (init.method) return json({ id: 'safe-ID_123' });
    if (url.includes('alt=media')) return json({ notes: [newer, note('remote')] });
    return json({ files: [{ id: 'safe-ID_123' }] });
  };
  assert.match(await f.sync(), /Synced 3 notes/);
  assert.equal(f.calls[1].url, 'https://www.googleapis.com/drive/v3/files/safe-ID_123?alt=media');
  assert.equal(f.calls[2].url, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id');
  assert.equal(f.calls[2].init.method, 'POST');
  assert.match(f.calls[2].init.headers.get('Content-Type'), /^multipart\/related; boundary=/);
  assert.equal(f.api.readNotes().find(n => n.id === 'shared').body, newer.body);
  const uploaded = JSON.parse(f.calls[2].init.body.split('Content-Type: application/json\r\n\r\n')[1].split('\r\n--')[0]);
  assert.equal(uploaded.notes.length, 3);
});

test('failed upload preserves the exact stored notes', async () => {
  const f = fixture();
  await authorize(f);
  const original = JSON.stringify([note('local')]);
  f.storage.set(NOTES, original);
  f.handler = (_url, init) => init.method ? new Response(null, { status: 503 }) : json({ files: [] });
  await assert.rejects(f.sync(), /503/);
  assert.equal(f.storage.get(NOTES), original);
  assert.equal(f.storage.get(SYNC), undefined);
});

test('local read and persistence failures stop before a Drive request', async () => {
  for (const kind of ['read', 'write']) {
    const f = fixture();
    await authorize(f);
    f.storage.set(NOTES, JSON.stringify([note('local')]));
    if (kind === 'read') f.blockedRead = true;
    else f.blockedWrite = true;
    await assert.rejects(f.sync(), kind === 'read' ? /Storage blocked/ : /blocked saving/);
    assert.equal(f.calls.length, 0);
    assert.equal(JSON.parse(f.storage.get(NOTES))[0].id, 'local');
  }
});

test('persistence failure after upload reports partial success and keeps original notes', async () => {
  const f = fixture();
  await authorize(f);
  const original = JSON.stringify([note('local')]);
  f.storage.set(NOTES, original);
  f.handler = (_url, init) => {
    if (init.method) f.blockedWrite = NOTES;
    return json(init.method ? { id: 'new-snapshot' } : { files: [] });
  };
  await assert.rejects(f.sync(), /Drive received.*could not save/);
  assert.equal(f.storage.get(NOTES), original);
  assert.equal(f.storage.get(SYNC), undefined);
});

test('sync preference persistence failure is reported without undoing saved notes', async () => {
  const f = fixture();
  await authorize(f);
  f.storage.set(NOTES, JSON.stringify([note('local')]));
  f.blockedWrite = SYNC;
  assert.match(await f.sync(), /could not remember/);
  assert.equal(f.storage.get(SYNC), undefined);
  assert.equal(f.api.readNotes()[0].id, 'local');
});

test('edits made during upload are not overwritten by the older merged snapshot', async () => {
  const f = fixture();
  await authorize(f);
  const changed = JSON.stringify([note('new-local')]);
  f.handler = (_url, init) => {
    if (init.method) f.storage.set(NOTES, changed);
    return json(init.method ? { id: 'new-snapshot' } : { files: [] });
  };
  await assert.rejects(f.sync(), /changed during upload/);
  assert.equal(f.storage.get(NOTES), changed);
});

test('import reports blocked storage and leaves existing local notes intact', async () => {
  const f = fixture();
  const original = JSON.stringify([note('local')]);
  f.storage.set(NOTES, original);
  f.blockedWrite = true;
  await assert.rejects(f.api.importPreferences(JSON.stringify({ notes: [note('imported')], settings: { sync: true } })), /blocked saving/);
  assert.equal(f.storage.get(NOTES), original);
  assert.equal(f.storage.get(SYNC), undefined);
});

for (const bad of [
  [note('ok'), null], [note('same'), note('same')],
  [{ ...note('bad'), updated: 'yesterday' }], [{ ...note('bad'), extra: 'unsupported' }],
  [{ ...note('bad'), body: 'x'.repeat(65537) }],
  [{ ...note('bad'), deleted: true }],
]) {
  test('invalid complete imported and remote note arrays preserve originals', async () => {
    const f = fixture();
    const original = JSON.stringify([note('local')]);
    f.storage.set(NOTES, original);
    await assert.rejects(f.api.importPreferences(JSON.stringify({ notes: bad, settings: { theme: 'dark' } })));
    assert.equal(f.storage.get(NOTES), original);
    assert.equal(f.storage.get('theme'), undefined);
    await authorize(f);
    f.handler = url => url.includes('alt=media') ? json({ notes: bad }) : json({ files: [{ id: 'remote' }] });
    await assert.rejects(f.sync());
    assert.equal(f.storage.get(NOTES), original);
    assert.equal(f.calls.some(call => call.init.method), false);
  });
}

test('stale editor refuses save and sync preflight after another tab writes or clears', async () => {
  const f = fixture();
  f.storage.set(NOTES, JSON.stringify([note('original')]));
  const old = f.api.createNotesEditor();
  const current = f.api.createNotesEditor();
  await current.save([note('newer')]);
  assert.throws(() => old.check(), /changed|cleared/);
  await assert.rejects(old.save([note('stale')]), /latest/);
  assert.equal(f.api.readNotes()[0].id, 'newer');
  old.reload();
  await f.api.clearPreferences();
  assert.throws(() => old.check(), /changed|cleared/);
  await assert.rejects(old.save([note('resurrected')]), /latest/);
  assert.equal(f.storage.get(NOTES), undefined);
  assert.equal(old.reload().length, 0);
});

test('editor serializes rapid saves without overwriting an intervening external edit', async () => {
  const f = fixture();
  const editor = f.api.createNotesEditor();
  const a = editor.save([note('a')]);
  const b = editor.save([note('b')]);
  assert.equal(editor.pending, true);
  await Promise.all([a, b]);
  assert.equal(editor.pending, false);
  assert.equal(f.api.readNotes()[0].id, 'b');
  const pending = editor.save([note('old')]);
  f.storage.set(NOTES, JSON.stringify([note('external')]));
  await assert.rejects(pending, /changed/);
  assert.equal(f.api.readNotes()[0].id, 'external');
});

const uploadedDocument = call => JSON.parse(call.init.body.split('Content-Type: application/json\r\n\r\n')[1].split('\r\n--')[0]);

test('concurrent independent snapshots are retained then merged, including duplicate legacy names', async () => {
  const a = fixture();
  const b = fixture();
  await Promise.all([authorize(a), authorize(b)]);
  a.storage.set(NOTES, JSON.stringify([note('a')]));
  b.storage.set(NOTES, JSON.stringify([note('b')]));
  await Promise.all([a.sync(), b.sync()]);
  const aUpload = a.calls.find(call => call.init.method);
  const bUpload = b.calls.find(call => call.init.method);
  assert.equal(aUpload.init.method, 'POST');
  assert.equal(bUpload.init.method, 'POST');
  assert.notEqual(aUpload.init.body.match(/oriz-snapshot-[^"]+/)[0], bUpload.init.body.match(/oriz-snapshot-[^"]+/)[0]);
  const stored = { legacyA: uploadedDocument(aUpload), legacyB: uploadedDocument(bUpload) };
  a.handler = (url, init) => init.method ? json({ id: 'joined' }) : url.includes('alt=media')
    ? json(stored[new URL(url).pathname.split('/').at(-1)])
    : json({ files: [{ id: 'legacyA' }, { id: 'legacyB' }] });
  await a.sync();
  assert.deepEqual(Array.from(a.api.readNotes(), n => n.id).sort(), ['a', 'b']);
  assert.equal(a.calls.filter(call => call.init.method === 'PATCH').length, 0);
  assert.equal(stored.legacyA.notes[0].id, 'a');
  assert.equal(stored.legacyB.notes[0].id, 'b');
});

for (const remoteDeleted of [true, false]) {
  test(`tombstone wins against ${remoteDeleted ? 'local' : 'remote'} stale later edits`, async () => {
    const f = fixture();
    await authorize(f);
    const deleted = { ...note('same'), title: '', body: '', deleted: true };
    const later = note('same', '2026-05-01T00:00:00.000Z');
    f.storage.set(NOTES, JSON.stringify([remoteDeleted ? later : deleted]));
    f.handler = (url, init) => init.method ? json({ id: 'snapshot' }) : url.includes('alt=media')
      ? json({ notes: [remoteDeleted ? deleted : later] }) : json({ files: [{ id: 'remote' }] });
    assert.match(await f.sync(), /Synced 0 notes/);
    assert.equal(f.api.readNotes()[0].deleted, true);
    assert.equal(f.api.readNotes()[0].body, '');
    assert.equal(uploadedDocument(f.calls.at(-1)).notes[0].deleted, true);
  });
}

test('same-time conflicting edits reject without uploading or replacing local data', async () => {
  const f = fixture();
  await authorize(f);
  const original = JSON.stringify([note('same')]);
  f.storage.set(NOTES, original);
  f.handler = url => url.includes('alt=media') ? json({ notes: [{ ...note('same'), body: 'Different edit' }] }) : json({ files: [{ id: 'remote' }] });
  await assert.rejects(f.sync(), /same timestamp/);
  assert.equal(f.storage.get(NOTES), original);
  assert.equal(f.calls.some(call => call.init.method), false);
});

test('settings restoration chooses each newest non-null field and preserves explicit local values', async () => {
  const f = fixture();
  await authorize(f);
  const snapshots = {
    oldest: { notes: [], saved: '2026-01-01T00:00:00.000Z', settings: { theme: 'light', textSize: 'large' } },
    newest: { notes: [], saved: '2026-03-01T00:00:00.000Z', settings: { theme: 'dark', textSize: null } },
    middle: { notes: [], saved: '2026-02-01T00:00:00.000Z', settings: { theme: null, textSize: 'small' } },
  };
  f.handler = (url, init) => init.method ? json({ id: 'snapshot' }) : url.includes('alt=media')
    ? json(snapshots[new URL(url).pathname.split('/').at(-1)]) : json({ files: Object.keys(snapshots).map(id => ({ id })) });
  await f.sync();
  assert.equal(f.storage.get('theme'), 'dark');
  assert.equal(f.storage.get('oriz-text-size'), 'small');
  f.storage.set('theme', 'system');
  f.storage.set('oriz-text-size', 'normal');
  await f.sync();
  assert.equal(f.storage.get('theme'), 'system');
  assert.equal(f.storage.get('oriz-text-size'), 'normal');
});

test('explicit system theme survives import, upload and restoration on another device', async () => {
  const source = fixture();
  await source.api.importPreferences(JSON.stringify({ settings: { theme: 'system' }, notes: [] }));
  assert.equal(source.storage.get('theme'), 'system');
  assert.equal(source.calls.length + source.tokens.length, 0);
  await authorize(source);
  await source.sync();
  const snapshot = uploadedDocument(source.calls.at(-1));
  assert.equal(snapshot.settings.theme, 'system');

  const target = fixture();
  await authorize(target);
  target.handler = (url, init) => init.method ? json({ id: 'snapshot' }) : url.includes('alt=media')
    ? json(snapshot) : json({ files: [{ id: 'remote' }] });
  await target.sync();
  assert.equal(target.storage.get('theme'), 'system');
});

for (const listing of [
  { files: [], nextPageToken: 'more' }, { files: [], incompleteSearch: true },
  { files: Array.from({ length: 32 }, (_, i) => ({ id: `file-${i}` })) },
  { files: [{ id: 'duplicate' }, { id: 'duplicate' }] },
]) {
  test('incomplete, capped, or duplicate-ID listings stop without writes', async () => {
    const f = fixture();
    await authorize(f);
    f.handler = () => json(listing);
    await assert.rejects(f.sync(), /limit|incomplete|duplicate/);
    assert.equal(f.calls.length, 1);
  });
}

for (const claimed of [true, false]) {
  test(`oversized ${claimed ? 'declared' : 'streamed'} response is bounded before upload`, async () => {
    const f = fixture();
    await authorize(f);
    f.handler = () => new Response('x'.repeat(1024 * 1024 + 1), claimed ? { headers: { 'Content-Length': String(1024 * 1024 + 1) } } : {});
    await assert.rejects(f.sync(), /size limit/);
    assert.equal(f.calls.length, 1);
    assert.equal(f.storage.get(SYNC), undefined);
  });
}

for (const phase of ['read', 'body', 'upload', 'upload-body']) {
  test(`full deadline aborts stalled ${phase} with no replay`, async () => {
    const f = fixture();
    await authorize(f);
    const original = JSON.stringify([note('local')]);
    f.storage.set(NOTES, original);
    const entered = Promise.withResolvers();
    f.handler = (_url, init) => {
      const upload = !!init.method;
      if (upload !== phase.startsWith('upload')) return json({ files: [] });
      entered.resolve(init.signal);
      if (phase.includes('body')) return new Response(new ReadableStream({ start() {} }));
      return new Promise(() => {});
    };
    const pending = f.sync();
    const rejection = assert.rejects(pending, phase.startsWith('upload') ? /timed out.*upload.*may have accepted/ : /timed out/);
    const signal = await entered.promise;
    [...f.timers.values()].find(timer => timer.ms === 150000).callback();
    await rejection;
    assert.equal(signal.aborted, true);
    assert.equal(f.storage.get(NOTES), original);
    assert.equal(f.calls.length, phase.startsWith('upload') ? 2 : 1);
  });
}

const orders = [ ['a', 'b', 'c'], ['a', 'c', 'b'], ['b', 'a', 'c'], ['b', 'c', 'a'], ['c', 'a', 'b'], ['c', 'b', 'a'] ];
for (const resolution of ['tombstone', 'newer edit', 'unresolved tie']) {
  for (const order of orders) {
    test(`complete merge resolves ${resolution} independently of order ${order.join('/')}`, async () => {
      const f = fixture();
      await authorize(f);
      const original = JSON.stringify([note('local')]);
      f.storage.set(NOTES, original);
      const a = { ...note('shared'), body: 'First edit' };
      const b = { ...note('shared'), body: 'Conflicting edit' };
      const c = resolution === 'tombstone'
        ? { ...note('shared', '2025-01-01T00:00:00.000Z'), title: '', body: '', deleted: true }
        : note('shared', resolution === 'newer edit' ? '2026-02-01T00:00:00.000Z' : '2025-01-01T00:00:00.000Z');
      const candidates = { a, b, c };
      f.handler = (url, init) => init.method ? json({ id: 'combined' }) : url.includes('alt=media')
        ? json({ notes: [candidates[new URL(url).pathname.split('/').at(-1)]] })
        : json({ files: order.map(id => ({ id })) });
      if (resolution === 'unresolved tie') {
        await assert.rejects(f.sync(), /same timestamp/);
        assert.equal(f.storage.get(NOTES), original);
        assert.equal(f.calls.some(call => call.init.method), false);
      } else {
        await f.sync();
        assert.deepEqual(JSON.parse(JSON.stringify(f.api.readNotes().find(n => n.id === 'shared'))), c);
        assert.equal(f.calls.filter(call => call.init.method).length, 1);
      }
    });
  }
}

test('local tombstone resolves conflicting retained snapshots before any conflict is reported', async () => {
  const f = fixture();
  await authorize(f);
  f.storage.set(NOTES, JSON.stringify([{ ...note('shared'), title: '', body: '', deleted: true }]));
  f.handler = (url, init) => init.method ? json({ id: 'combined' }) : url.includes('alt=media')
    ? json({ notes: [{ ...note('shared'), body: url.includes('/a?') ? 'A' : 'B' }] })
    : json({ files: [{ id: 'a' }, { id: 'b' }] });
  await f.sync();
  assert.equal(f.api.readNotes()[0].deleted, true);
});

test('declared-size rejection cancels its stream without waiting for cancellation to settle', async () => {
  const f = fixture();
  await authorize(f);
  let cancelled = false;
  f.handler = () => new Response(new ReadableStream({
    cancel() { cancelled = true; return new Promise(() => {}); },
  }), { headers: { 'Content-Length': String(1024 * 1024 + 1) } });
  await assert.rejects(f.sync(), /size limit/);
  assert.equal(cancelled, true);
  assert.equal(f.calls.length, 1);
});

test('aggregate byte budget stops before upload although every snapshot is within its individual limit', async () => {
  const f = fixture();
  await authorize(f);
  const original = JSON.stringify([note('local')]);
  f.storage.set(NOTES, original);
  const large = { notes: Array.from({ length: 14 }, (_, i) => ({ ...note(`retained-${i}`), body: 'x'.repeat(64000) })) };
  assert.ok(new TextEncoder().encode(JSON.stringify(large)).byteLength < 1024 * 1024);
  let reads = 0;
  let cancelled = 0;
  f.handler = url => {
    if (!url.includes('alt=media')) return json({ files: Array.from({ length: 5 }, (_, i) => ({ id: `file-${i}` })) });
    reads++;
    const overBudget = reads === 5;
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode(JSON.stringify(large))); },
      pull(controller) { if (!overBudget) controller.close(); },
      cancel() { cancelled++; },
    }));
  };
  await assert.rejects(f.sync(), /size limit/);
  assert.equal(reads, 5);
  assert.equal(cancelled, 1);
  assert.equal(f.storage.get(NOTES), original);
  assert.equal(f.calls.some(call => call.init.method), false);
});

test('equivalent complete snapshot is reused while missing remote data still requires a new snapshot', async () => {
  const f = fixture();
  await authorize(f);
  const snapshot = { version: 2, notes: [note('one')], settings: { theme: 'dark', textSize: 'large' }, saved: '2026-01-01T00:00:00.000Z' };
  f.handler = (url, init) => init.method ? json({ id: 'updated' }) : url.includes('alt=media')
    ? json(snapshot) : json({ files: [{ id: 'retained' }] });
  assert.match(await f.sync(), /No new Drive snapshot/);
  assert.equal(f.calls.some(call => call.init.method), false);
  assert.equal(f.storage.get('theme'), 'dark');
  assert.equal(f.api.readNotes()[0].id, 'one');
  f.storage.set(NOTES, JSON.stringify([note('one'), note('two')]));
  await f.sync();
  assert.equal(f.calls.filter(call => call.init.method).length, 1);
  assert.equal(uploadedDocument(f.calls.at(-1)).notes.length, 2);
});

test('matching old settings snapshot is not reused when the remote winner is different', async () => {
  const f = fixture();
  await authorize(f);
  f.storage.set('theme', 'dark');
  const snapshots = {
    old: { version: 2, notes: [], settings: { theme: 'dark', textSize: null }, saved: '2025-01-01T00:00:00.000Z' },
    new: { version: 2, notes: [], settings: { theme: 'light', textSize: null }, saved: '2025-02-01T00:00:00.000Z' },
  };
  f.handler = (url, init) => init.method ? json({ id: 'latest' }) : url.includes('alt=media')
    ? json(snapshots[new URL(url).pathname.split('/').at(-1)]) : json({ files: [{ id: 'old' }, { id: 'new' }] });
  await f.sync();
  assert.equal(f.calls.filter(call => call.init.method).length, 1);
  assert.equal(uploadedDocument(f.calls.at(-1)).settings.theme, 'dark');
});

test('independent editor modules contend on the shared lock without overwriting the winning save', async () => {
  const storage = new Map([[NOTES, JSON.stringify([note('initial')])]]);
  let held = false;
  const locks = { async request(name, options, callback) {
    assert.equal(name, 'oriz-notes-write');
    assert.equal(options.ifAvailable, true);
    if (held) return callback(null);
    held = true;
    try { return await callback({ name }); } finally { held = false; }
  } };
  const a = fixture({ storage, locks });
  const b = fixture({ storage, locks });
  const editorA = a.api.createNotesEditor();
  const editorB = b.api.createNotesEditor();
  const results = await Promise.allSettled([editorA.save([note('winner')]), editorB.save([note('stale')])]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].status, 'rejected');
  assert.match(results[1].reason.message, /another tab/);
  assert.equal(a.api.readNotes()[0].id, 'winner');
  assert.throws(() => editorB.check(), /changed|cleared/);
});

test('preference writes share the note lock and preserve values on contention', async () => {
  let held = false;
  const locks = { async request(name, options, callback) {
    assert.equal(name, 'oriz-notes-write');
    assert.equal(options.ifAvailable, true);
    if (held) return callback(null);
    held = true;
    try { return await callback({ name }); } finally { held = false; }
  } };
  const storage = new Map([[NOTES, JSON.stringify([note('initial')])], ['theme', 'light']]);
  const a = fixture({ storage, locks });
  const b = fixture({ storage, locks });
  const editor = a.api.createNotesEditor();
  // Editor saves enter their serialized lane on a microtask; hold its lock
  // explicitly before racing a preference write instead of assuming call order.
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const request = locks.request;
  locks.request = async (name, options, callback) => request(name, options, async lock => {
    const result = callback(lock);
    if (lock) { entered.resolve(); await release.promise; }
    return result;
  });
  const saving = editor.save([note('saved')]);
  await entered.promise;
  await assert.rejects(b.api.savePreference('theme', 'dark'), /another tab/);
  assert.equal(storage.get('theme'), 'light');
  release.resolve();
  await saving;
  assert.equal(a.api.readNotes()[0].id, 'saved');
  await b.api.savePreference('theme', 'dark');
  assert.equal(storage.get('theme'), 'dark');
  b.blockedWrite = 'oriz-text-size';
  await assert.rejects(b.api.savePreference('oriz-text-size', 'large'), /blocked saving/);
  assert.equal(storage.get('oriz-text-size'), undefined);
});

test('preference and import compare versions inside the lock before replacing data', async () => {
  const storage = new Map([['theme', 'light'], [NOTES, JSON.stringify([note('original')])]]);
  const locks = { async request(_name, _options, callback) {
    storage.set('theme', 'system');
    return callback({ name: 'oriz-notes-write' });
  } };
  const f = fixture({ storage, locks });
  await assert.rejects(f.api.savePreference('theme', 'dark'), /changed in another tab/);
  storage.set('theme', 'light');
  await assert.rejects(f.api.importPreferences(JSON.stringify({ notes: [note('imported')], settings: { theme: 'dark' } })), /changed during import/);
  assert.equal(storage.get('theme'), 'system');
  assert.equal(f.api.readNotes()[0].id, 'original');
});

for (const invalid of [
  { notes: [], settings: { theme: 'invalid' } },
  { notes: [], version: 99 }, { notes: [], saved: 'invalid' }, { notes: [], unexpected: true },
]) {
  test('invalid complete snapshot stops without replacing or uploading', async () => {
    const f = fixture();
    await authorize(f);
    f.storage.set(NOTES, JSON.stringify([note('local')]));
    f.handler = url => url.includes('alt=media') ? json(invalid) : json({ files: [{ id: 'remote' }] });
    await assert.rejects(f.sync());
    assert.equal(f.api.readNotes()[0].id, 'local');
    assert.equal(f.calls.some(call => call.init.method), false);
  });
}
