// Optional, browser-only Drive appDataFolder access. Tokens never leave memory.
import { MAX_DATA_BYTES, NOTES_KEY, NOTES_LOCK, parseNotes, parseSettings, readNoteSnapshot, SYNC_KEY, TEXT_SIZE_KEY, writeKey, type Note, type LocalSettings } from './prefs';

export const CLIENT_ID: string = (import.meta.env.PUBLIC_GOOGLE_CLIENT_ID ?? '').trim();
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'oriz-sync.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

interface TokenResponse {
  access_token?: string;
  scope?: string;
  error?: string;
  expires_in?: number;
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string }): void;
}
declare global {
  interface Window {
    google?: {
      accounts: { oauth2: {
        initTokenClient(c: {
          client_id: string; scope: string; include_granted_scopes: boolean;
          callback(r: TokenResponse): void; error_callback(): void;
        }): TokenClient;
        hasGrantedAllScopes(r: TokenResponse, scope: string): boolean;
        revoke(t: string, cb: (r: { successful?: boolean }) => void): void;
      } };
    };
  }
}

let token = '';
let expires = 0;
let session = new AbortController();
let gisFlight: Promise<void> | undefined;
let authFlight: Promise<void> | undefined;
let syncFlight: Promise<string> | undefined;
let disconnectFlight: Promise<string> | undefined;

export const syncAvailable = () => CLIENT_ID.length > 0;
export const syncAuthorized = () => !!token && Date.now() < expires;

function assertOrigin(): void {
  const { protocol, hostname } = window.location;
  const loopback = hostname === 'localhost' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname);
  if (protocol !== 'https:' && !(protocol === 'http:' && loopback)) {
    throw new Error('Google sync requires HTTPS (or a loopback development address).');
  }
}

function assertCurrent(signal: AbortSignal): void {
  if (signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('Sync cancelled. Your local notes have not been replaced.');
}

function cancellable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  const cancel = () => reject(signal.reason instanceof Error ? signal.reason : new Error('Sync cancelled. Your local notes have not been replaced.'));
  if (signal.aborted) cancel();
  else signal.addEventListener('abort', cancel, { once: true });
  work.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel));
  return promise;
}

function loadGis(signal: AbortSignal): Promise<void> {
  if (gisFlight) return gisFlight;
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const script = document.createElement('script');
  let settled = false;
  const finish = (error?: Error) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    script.onload = script.onerror = null;
    if (error) { script.remove(); reject(error); } else resolve();
  };
  const cancel = () => finish(new Error('Google sign-in loading cancelled.'));
  const timer = setTimeout(() => finish(new Error('Google sign-in took too long to load. Try again.')), 15000);
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  script.onload = () => finish(window.google?.accounts.oauth2 ? undefined : new Error('Google sign-in did not load.'));
  script.onerror = () => finish(new Error('Could not load Google sign-in. Try again.'));
  signal.addEventListener('abort', cancel, { once: true });
  document.head.appendChild(script);
  const flight = promise.finally(() => { if (gisFlight === flight) gisFlight = undefined; });
  gisFlight = flight;
  return flight;
}

/** Call only from a consent button. Loading GIS never opens a popup asynchronously. */
export function signIn(): Promise<void> {
  if (disconnectFlight) return Promise.reject(new Error('Google access is being disconnected. Wait before authorizing again.'));
  if (authFlight) return authFlight;
  if (!syncAvailable()) return Promise.reject(new Error('Google sync is not set up on this site yet.'));
  try { assertOrigin(); } catch (error) { return Promise.reject(error); }
  if (syncAuthorized()) return Promise.resolve();
  token = '';
  expires = 0;
  const signal = session.signal;
  let pending: Promise<void>;
  const oauth = window.google?.accounts.oauth2;
  if (!oauth) {
    pending = loadGis(signal).then(() => {
      assertCurrent(signal);
      // A second click preserves the browser's user activation for Google's popup.
      throw new Error('Google sign-in is ready. Choose sync again to authorize access.');
    });
  } else {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    pending = promise;
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (error) reject(error); else resolve();
    };
    const cancel = () => finish(new Error('Google sign-in cancelled.'));
    const timer = setTimeout(() => finish(new Error('Google sign-in timed out. Choose sync to try again.')), 120000);
    signal.addEventListener('abort', cancel, { once: true });
    try {
      const client = oauth.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        include_granted_scopes: false,
        callback: r => {
          if (settled || signal.aborted) return;
          if (!r || r.error) { finish(new Error('Google Drive access was not granted.')); return; }
          if (typeof r.scope !== 'string' || !r.scope.split(/\s+/).includes(SCOPE) || !oauth.hasGrantedAllScopes(r, SCOPE)) {
            finish(new Error('Google Drive app-data permission is required to sync.')); return;
          }
          if (typeof r.access_token !== 'string' || !r.access_token.trim() || /\s/.test(r.access_token)) {
            finish(new Error('Google did not return a valid access token.')); return;
          }
          if (typeof r.expires_in !== 'number' || !Number.isFinite(r.expires_in) || r.expires_in <= 0
              || !Number.isFinite(Date.now() + r.expires_in * 1000)) {
            finish(new Error('Google did not return a valid token lifetime.')); return;
          }
          token = r.access_token;
          expires = Date.now() + r.expires_in * 1000;
          finish();
        },
        error_callback: () => finish(new Error('Google sign-in was closed or could not open. Choose sync to try again.')),
      });
      client.requestAccessToken({ prompt: 'consent' });
    } catch {
      finish(new Error('Google sign-in could not start. Choose sync to try again.'));
    }
  }
  const flight = pending.finally(() => { if (authFlight === flight) authFlight = undefined; });
  authFlight = flight;
  return flight;
}

/** Local cancellation is immediate; revocation is explicit and its outcome is reported. */
export function signOut(): Promise<string> {
  if (disconnectFlight) return disconnectFlight;
  const previous = token;
  token = '';
  expires = 0;
  session.abort(new Error('Sync cancelled. Your local notes were kept. An upload already accepted by Google cannot be undone.'));
  session = new AbortController();
  authFlight = gisFlight = undefined;
  syncFlight = undefined;
  const cleared = writeKey(SYNC_KEY, null);
  const local = cleared ? 'Sync is off on this page.' : 'Sync is off on this page, but this browser blocked clearing its saved preference.';
  if (!previous) return Promise.resolve(`${local} Manage any existing grant in your Google account. Your Drive copy is not deleted.`);
  const { promise, resolve } = Promise.withResolvers<string>();
  const failed = `${local} Google revocation was not confirmed; remove Oriz access in your Google account. Your Drive copy is not deleted.`;
  const timer = setTimeout(() => resolve(failed), 10000);
  try {
    window.google!.accounts.oauth2.revoke(previous, result => {
      clearTimeout(timer);
      resolve(result?.successful ? `${local} Google access was revoked. Your Drive copy is not deleted.` : failed);
    });
  } catch {
    clearTimeout(timer);
    resolve(failed);
  }
  const flight = promise.finally(() => { if (disconnectFlight === flight) disconnectFlight = undefined; });
  disconnectFlight = flight;
  return flight;
}

function fileId(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error('Google Drive returned an invalid file ID.');
  return encodeURIComponent(raw);
}

async function api(url: string, signal: AbortSignal, init: RequestInit = {}): Promise<Response> {
  assertCurrent(signal);
  assertOrigin();
  const destination = new URL(url);
  if (destination.origin !== 'https://www.googleapis.com' || destination.username || destination.password
      || destination.hash || !/^\/(?:upload\/)?drive\/v3\/files(?:\/[A-Za-z0-9_-]+)?$/.test(destination.pathname)) {
    throw new Error('Unsafe Google Drive destination.');
  }
  if (!syncAuthorized()) {
    token = '';
    expires = 0;
    throw new Error('Google Drive authorization expired. Choose sync to authorize again.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const response = await cancellable(fetch(url, {
    ...init, headers, signal, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
  }), signal);
  assertCurrent(signal);
  if (response.redirected || response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)
      || (response.url && response.url !== url)) throw new Error('Google Drive redirects are not allowed.');
  if (response.status === 401) {
    token = '';
    expires = 0;
    writeKey(SYNC_KEY, null);
    throw new Error('Google Drive authorization is no longer valid. Choose sync to authorize again; the request was not retried.');
  }
  if (!response.ok) throw new Error(`Google Drive error ${response.status}. No local notes were replaced.`);
  return response;
}

function localSnapshot() {
  return { ...readNoteSnapshot(), settings: parseSettings({
    theme: localStorage.getItem('theme'), textSize: localStorage.getItem(TEXT_SIZE_KEY),
  }) };
}

/** Read incrementally so neither an oversized nor a stalled body can exhaust this page. */
async function readJson(response: Response, signal: AbortSignal, budget: { remaining: number }): Promise<unknown> {
  const declared = Number(response.headers.get('Content-Length'));
  if (!response.body) throw new Error('Google Drive returned an empty document.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let bytes = 0;
  try {
    if (declared > MAX_DATA_BYTES || declared > budget.remaining) throw new Error('Drive data exceeds the sync size limit.');
    while (true) {
      const chunk = await cancellable(reader.read(), signal);
      assertCurrent(signal);
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      budget.remaining -= chunk.value.byteLength;
      if (bytes > MAX_DATA_BYTES || budget.remaining < 0) throw new Error('Drive data exceeds the sync size limit.');
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } finally {
    // Cancellation/disposal must not keep the operation waiting for a remote body.
    void reader.cancel().then(() => {}, () => {});
    reader.releaseLock();
  }
}

function mergeNotes(sources: Note[][]): Note[] {
  const byId = new Map<string, { note: Note; conflict: boolean }>();
  // Resolve only after examining every candidate. A later tombstone or newer
  // edit can resolve an earlier tie, independent of Drive's listing order.
  for (const source of sources) {
    for (const note of source) {
      const winner = byId.get(note.id);
      if (!winner || (!winner.note.deleted && note.deleted)
          || (winner.note.deleted === note.deleted && note.updated > winner.note.updated)) {
        byId.set(note.id, { note, conflict: false });
      } else if (!winner.note.deleted && !note.deleted && winner.note.updated === note.updated
          && (winner.note.title !== note.title || winner.note.body !== note.body)) {
        winner.conflict = true;
      }
    }
  }
  const notes: Note[] = [];
  for (const winner of byId.values()) {
    if (winner.conflict) throw new Error('Conflicting note edits have the same timestamp. Both snapshots were kept; export your notes before resolving the conflict.');
    notes.push(winner.note);
  }
  return parseNotes(notes.sort((a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id)));
}

async function performSync(authorization: Promise<void>, signal: AbortSignal, progress: { uploading: boolean }): Promise<string> {
  await authorization;
  assertCurrent(signal);
  const before = localSnapshot();
  if (!navigator.locks) throw new Error('This browser cannot safely coordinate sync writes.');
  // Test persistence without replacing data and without racing another tab's writer.
  await navigator.locks.request(NOTES_LOCK, { ifAvailable: true }, lock => {
    assertCurrent(signal);
    if (!lock || localStorage.getItem(NOTES_KEY) !== before.raw) throw new Error('Local notes changed before sync. Try again.');
    if (!writeKey(NOTES_KEY, before.raw)) throw new Error('This browser blocked saving notes. Nothing was sent to Drive.');
  });
  const budget = { remaining: 4 * MAX_DATA_BYTES };
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `(name='${FILE}' or name contains 'oriz-snapshot-') and trashed=false`, fields: 'files(id),nextPageToken,incompleteSearch', pageSize: '32' });
  const listing = await readJson(await api(`${API}?${q}`, signal), signal, budget) as { files?: { id?: unknown }[]; nextPageToken?: unknown; incompleteSearch?: unknown };
  if (!listing || !Array.isArray(listing.files)) throw new Error('Google Drive returned an invalid file list.');
  if (listing.nextPageToken || listing.incompleteSearch || listing.files.length >= 32) throw new Error('Drive snapshot limit reached or listing incomplete. Export your notes and manage retained snapshots before syncing; nothing was overwritten.');
  const ids = listing.files.map(file => fileId(file?.id));
  if (new Set(ids).size !== ids.length) throw new Error('Google Drive returned duplicate file IDs.');
  const remoteNotes: Note[][] = [];
  const existingSnapshots = new Set<string>();
  const remoteSettings: LocalSettings = { theme: null, textSize: null };
  const settingsVersions = { theme: '', textSize: '' };
  for (const id of ids) {
    const remote = await readJson(await api(`${API}/${id}?alt=media`, signal), signal, budget) as { notes?: unknown; settings?: unknown; saved?: unknown; version?: unknown };
    if (!remote || typeof remote !== 'object' || Array.isArray(remote) || (remote.version !== undefined && remote.version !== 2)
        || Object.keys(remote).some(key => !['version', 'notes', 'settings', 'saved'].includes(key))) throw new Error('Invalid Drive snapshot. Nothing was overwritten.');
    const notes = parseNotes(remote.notes);
    const settings = parseSettings(remote.settings);
    const saved = remote.saved === undefined ? '1970-01-01T00:00:00.000Z' : remote.saved;
    if (typeof saved !== 'string' || !Number.isFinite(Date.parse(saved)) || new Date(saved).toISOString() !== saved) throw new Error('Invalid Drive snapshot timestamp.');
    notes.sort((a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id));
    remoteNotes.push(notes);
    if (remote.version === 2) existingSnapshots.add(JSON.stringify({ notes, settings }));
    // Select the newest non-null value independently for each preference. File ID
    // breaks timestamp ties deterministically, regardless of Drive list ordering.
    const version = `${saved}/${id}`;
    for (const key of ['theme', 'textSize'] as const) {
      if (settings[key] !== null && version > settingsVersions[key]) {
        remoteSettings[key] = settings[key];
        settingsVersions[key] = version;
      }
    }
  }
  assertCurrent(signal);
  const local = localSnapshot();
  if (local.raw !== before.raw) throw new Error('Local notes changed during sync. Your current notes were kept; choose sync again.');
  const notes = mergeNotes([local.notes, ...remoteNotes]);
  const settings = { theme: local.settings.theme ?? remoteSettings.theme, textSize: local.settings.textSize ?? remoteSettings.textSize };
  const unchanged = settings.theme === remoteSettings.theme && settings.textSize === remoteSettings.textSize
    && existingSnapshots.has(JSON.stringify({ notes, settings }));
  const body = JSON.stringify({ version: 2, settings, notes, saved: new Date().toISOString() });
  if (new TextEncoder().encode(body).byteLength > MAX_DATA_BYTES) throw new Error('Merged snapshot exceeds the 1 MiB limit. Nothing was uploaded.');
  // Immutable snapshots avoid the undocumented conditional-update contract in Drive v3.
  // Only skip uploading when a complete existing v2 snapshot already contains
  // the resolved notes and settings, not merely when this device is unchanged.
  if (!unchanged) {
    const boundary = `oriz_${crypto.randomUUID()}`;
    const meta = JSON.stringify({ name: `oriz-snapshot-${crypto.randomUUID()}.json`, parents: ['appDataFolder'] });
    const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
    progress.uploading = true;
    try {
      const uploaded = await readJson(await api(`${UPLOAD}?uploadType=multipart&fields=id`, signal, {
        method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart,
      }), signal, budget) as { id?: unknown };
      fileId(uploaded?.id);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Upload did not complete.';
      throw new Error(`${detail} Google may have accepted a snapshot. Your local notes were kept; no request was retried.`);
    }
  }
  const remoteCopy = unchanged ? 'Drive already has this snapshot' : 'Drive received a snapshot';
  assertCurrent(signal);
  const warning = await navigator.locks.request(NOTES_LOCK, { ifAvailable: true }, lock => {
    assertCurrent(signal);
    const latest = localSnapshot();
    if (!lock || latest.raw !== local.raw || latest.settings.theme !== local.settings.theme || latest.settings.textSize !== local.settings.textSize) {
      throw new Error(`${remoteCopy}, but local data changed during ${unchanged ? 'sync' : 'upload'} and was kept. Choose sync again to merge the latest edits.`);
    }
    if (!writeKey(NOTES_KEY, JSON.stringify(notes))) throw new Error(`${remoteCopy}, but this browser could not save merged notes. Your local notes were kept.`);
    let settingsSaved = true;
    if (local.settings.theme === null && settings.theme !== null) settingsSaved = writeKey('theme', settings.theme);
    if (local.settings.textSize === null && settings.textSize !== null) settingsSaved = writeKey(TEXT_SIZE_KEY, settings.textSize) && settingsSaved;
    return settingsSaved ? '' : ' Some restored settings could not be saved locally.';
  });
  const count = notes.filter(note => !note.deleted).length;
  const remembered = writeKey(SYNC_KEY, 'on');
  return `Synced ${count} note${count === 1 ? '' : 's'} with your Google Drive.${unchanged ? ' No new Drive snapshot was needed.' : ''}${warning}${remembered ? '' : ' This browser could not remember the sync preference.'}`;
}

/** Explicit consent is per manual action; saved/imported preferences never grant access. */
export function syncNow(options: { consent: true }): Promise<string> {
  if (options?.consent !== true) return Promise.reject(new Error('Choose sync to consent to sending settings and notes to Google Drive.'));
  if (syncFlight) return syncFlight;
  const controller = session;
  const signal = controller.signal;
  const progress = { uploading: false };
  const timer = setTimeout(() => {
    controller.abort(new Error(progress.uploading
      ? 'Sync timed out during upload. Google may have accepted the snapshot; your local notes were kept. No request was retried.'
      : 'Sync timed out. Your local notes were kept. Choose sync to try again.'));
    if (session === controller) session = new AbortController();
  }, 150000);
  // Start authorization before awaiting anything, while the click has user activation.
  const authorization = signIn();
  const pending = cancellable(performSync(authorization, signal, progress), signal);
  const flight = pending.finally(() => {
    clearTimeout(timer);
    if (syncFlight === flight) syncFlight = undefined;
  });
  syncFlight = flight;
  return flight;
}
