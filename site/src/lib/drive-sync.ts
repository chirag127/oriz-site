// Google Drive appDataFolder sync, run fully in the browser with Google Identity Services.
// The file lives in the user's own hidden app folder. We have no server; the token stays in memory.
import { NOTES_KEY, parseNotes, readKey, readNotes, SYNC_KEY, TEXT_SIZE_KEY, writeKey } from './prefs';

export const CLIENT_ID: string = import.meta.env.PUBLIC_GOOGLE_CLIENT_ID ?? '';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'oriz-sync.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

interface TokenResponse {
  access_token?: string;
  error?: string;
  expires_in?: number;
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string }): void;
  callback: (r: TokenResponse) => void;
}
declare global {
  interface Window {
    google?: {
      accounts: { oauth2: { initTokenClient(c: object): TokenClient; revoke(t: string, cb?: () => void): void } };
    };
  }
}

let token = '';
let expires = 0;

export const syncAvailable = () => CLIENT_ID.length > 0;

function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => fail(new Error('Could not load Google sign-in.'));
    document.head.appendChild(s);
  });
}

export async function signIn(): Promise<void> {
  if (!syncAvailable()) throw new Error('Google sync is not set up on this site yet.');
  if (token && Date.now() < expires) return;
  await loadGis();
  await new Promise<void>((ok, fail) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r: TokenResponse) => {
        if (r.error || !r.access_token) return fail(new Error(`Google sign-in failed: ${r.error ?? 'no token'}`));
        token = r.access_token;
        expires = Date.now() + ((r.expires_in ?? 3600) - 60) * 1000;
        ok();
      },
      error_callback: (e: { message?: string }) => fail(new Error(e.message ?? 'Google sign-in was closed.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function signOut(): void {
  if (token) window.google?.accounts.oauth2.revoke(token);
  token = '';
  expires = 0;
}

async function api(url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Google Drive error ${r.status}.`);
  return r;
}

async function findFile(): Promise<string | null> {
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${FILE}'`, fields: 'files(id)' });
  const j = (await (await api(`${API}?${q}`)).json()) as { files?: { id: string }[] };
  return j.files?.[0]?.id ?? null;
}

interface Payload {
  settings: { theme: string | null; textSize: string | null };
  notes: unknown;
  saved: string;
}

function localPayload(): Payload {
  return {
    settings: { theme: readKey('theme'), textSize: readKey(TEXT_SIZE_KEY) },
    notes: readNotes(),
    saved: new Date().toISOString(),
  };
}

/** Merges Drive and this device: notes join by id with the newest edit winning; settings come from this device. */
export async function syncNow(): Promise<string> {
  await signIn();
  const id = await findFile();
  const local = localPayload();
  let notes = parseNotes(local.notes);
  if (id) {
    const remote = (await (await api(`${API}/${id}?alt=media`)).json()) as Partial<Payload>;
    const byId = new Map(notes.map(n => [n.id, n]));
    for (const n of parseNotes(remote.notes)) {
      const mine = byId.get(n.id);
      if (!mine || n.updated > mine.updated) byId.set(n.id, n);
    }
    notes = [...byId.values()].sort((a, b) => (a.updated < b.updated ? 1 : -1));
    if (!readKey('theme') && remote.settings?.theme) writeKey('theme', remote.settings.theme);
    if (!readKey(TEXT_SIZE_KEY) && remote.settings?.textSize) writeKey(TEXT_SIZE_KEY, remote.settings.textSize);
  }
  writeKey(NOTES_KEY, JSON.stringify(notes));
  const body = JSON.stringify({ ...localPayload(), notes });
  const meta = id ? {} : { name: FILE, parents: ['appDataFolder'] };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', new Blob([body], { type: 'application/json' }));
  await api(id ? `${UPLOAD}/${id}?uploadType=multipart` : `${UPLOAD}?uploadType=multipart`, {
    method: id ? 'PATCH' : 'POST',
    body: form,
  });
  writeKey(SYNC_KEY, 'on');
  return `Synced ${notes.length} note${notes.length === 1 ? '' : 's'} with your Google Drive.`;
}
