// Browser-only preferences for the root pages. Everything lives in localStorage on this device.
// Every read and write is wrapped, because storage can be blocked (private window, site data cleared).

export const TEXT_SIZE_KEY = 'oriz-text-size';
export const SYNC_KEY = 'oriz-sync';
export const NOTES_KEY = 'oriz-notes';

export const TEXT_SIZES = [
  { id: 'small', label: 'Small', percent: 90 },
  { id: 'normal', label: 'Normal', percent: 100 },
  { id: 'large', label: 'Large', percent: 115 },
  { id: 'xlarge', label: 'Extra large', percent: 130 },
] as const;

export type TextSizeId = (typeof TEXT_SIZES)[number]['id'];

export function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeKey(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readTextSize(): TextSizeId {
  const v = readKey(TEXT_SIZE_KEY);
  return TEXT_SIZES.some(s => s.id === v) ? (v as TextSizeId) : 'normal';
}

export function applyTextSize(id: TextSizeId): void {
  const size = TEXT_SIZES.find(s => s.id === id) ?? TEXT_SIZES[1];
  document.documentElement.style.fontSize = size.id === 'normal' ? '' : `${size.percent}%`;
}

export const MAX_DATA_BYTES = 1024 * 1024;
export const MAX_NOTES = 1000;
export const NOTES_LOCK = 'oriz-notes-write';

export interface Note {
  id: string;
  title: string;
  body: string;
  updated: string;
  deleted?: true;
}

/** Validate the entire document; never silently drop malformed or duplicate records. */
export function parseNotes(raw: unknown): Note[] {
  if (!Array.isArray(raw) || raw.length > MAX_NOTES) throw new Error('Notes must be a list of at most 1000 records.');
  const ids = new Set<string>();
  const notes = raw.map(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid note record.');
    const n = value as Partial<Note>;
    if (Object.keys(n).some(key => !['id', 'title', 'body', 'updated', 'deleted'].includes(key))) throw new Error('Unsupported note field. No notes were replaced.');
    if (typeof n.id !== 'string' || !n.id || n.id.length > 128 || ids.has(n.id)
        || typeof n.title !== 'string' || n.title.length > 512
        || typeof n.body !== 'string' || n.body.length > 65536
        || typeof n.updated !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(n.updated)
        || !Number.isFinite(Date.parse(n.updated)) || new Date(n.updated).toISOString() !== n.updated
        || (n.deleted !== undefined && n.deleted !== true)
        || (n.deleted && (n.title !== '' || n.body !== ''))) throw new Error('Invalid or duplicate note. No notes were replaced.');
    ids.add(n.id);
    return { id: n.id, title: n.title, body: n.body, updated: n.updated, ...(n.deleted ? { deleted: true as const } : {}) };
  });
  if (new TextEncoder().encode(JSON.stringify(notes)).byteLength > MAX_DATA_BYTES) throw new Error('Notes exceed the 1 MiB limit.');
  return notes;
}

export interface LocalSettings { theme: string | null; textSize: string | null }
export function parseSettings(raw: unknown): LocalSettings {
  if (raw === undefined) return { theme: null, textSize: null };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid settings.');
  const s = raw as Partial<LocalSettings>;
  if (Object.keys(s).some(key => !['theme', 'textSize', 'sync'].includes(key))) throw new Error('Unsupported settings field.');
  if ((s.theme != null && !['light', 'dark', 'system'].includes(s.theme))
      || (s.textSize != null && !TEXT_SIZES.some(size => size.id === s.textSize))) throw new Error('Invalid theme or text size.');
  return { theme: s.theme ?? null, textSize: s.textSize ?? null };
}

export function readNoteSnapshot(): { raw: string | null; notes: Note[] } {
  const raw = localStorage.getItem(NOTES_KEY);
  if (raw !== null && new TextEncoder().encode(raw).byteLength > MAX_DATA_BYTES) throw new Error('Stored notes exceed the 1 MiB limit.');
  return { raw, notes: raw === null ? [] : parseNotes(JSON.parse(raw)) };
}

export function readNotes(): Note[] {
  return readNoteSnapshot().notes;
}

/** All whole-array writers share this same-origin lock and compare the loaded version. */
export async function saveNotes(expected: string | null, notes: Note[], signal?: AbortSignal): Promise<string> {
  const raw = JSON.stringify(parseNotes(notes));
  if (!navigator.locks) throw new Error('This browser cannot safely coordinate note writes. Export your notes.');
  return navigator.locks.request(NOTES_LOCK, { ifAvailable: true }, lock => {
    if (!lock) throw new Error('Notes are being saved in another tab. Try again.');
    if (signal?.aborted) throw signal.reason;
    if (localStorage.getItem(NOTES_KEY) !== expected) throw new Error('Saved notes changed in another tab. Export your draft or load the latest saved notes.');
    if (!writeKey(NOTES_KEY, raw)) throw new Error('This browser blocked saving notes. Your draft is still on this page.');
    return raw;
  });
}

/** Preferences and sync restoration share the note lock across all same-origin tabs. */
export async function savePreference(key: 'theme' | typeof TEXT_SIZE_KEY, value: string | null): Promise<void> {
  parseSettings(key === 'theme' ? { theme: value } : { textSize: value });
  const expected = localStorage.getItem(key);
  if (!navigator.locks) throw new Error('This browser cannot safely coordinate preference writes.');
  await navigator.locks.request(NOTES_LOCK, { ifAvailable: true }, lock => {
    if (!lock) throw new Error('Preferences are being saved in another tab. Try again.');
    if (localStorage.getItem(key) !== expected) throw new Error('Preferences changed in another tab. Choose your setting again.');
    if (!writeKey(key, value)) throw new Error('This browser blocked saving the preference.');
  });
}

export interface NotesEditor {
  readonly notes: Note[];
  readonly pending: boolean;
  check(): void;
  save(notes: Note[]): Promise<void>;
  reload(): Note[];
}

/** A stale editor never writes again until the user explicitly reloads. */
export function createNotesEditor(): NotesEditor {
  let snapshot = readNoteSnapshot();
  let conflicted = false;
  let pending = 0;
  let lane = Promise.resolve();
  return {
    get notes() { return snapshot.notes; },
    get pending() { return pending > 0; },
    check() {
      if (conflicted || localStorage.getItem(NOTES_KEY) !== snapshot.raw) {
        conflicted = true;
        throw new Error('Saved notes changed or were cleared in another tab. Export your draft or load the latest saved notes.');
      }
    },
    save(notes: Note[]) {
      pending++;
      const work = lane.then(async () => {
        if (conflicted) throw new Error('Load the latest saved notes before editing again.');
        try {
          const raw = await saveNotes(snapshot.raw, notes);
          snapshot = { raw, notes };
        } catch (error) { conflicted = true; throw error; }
      });
      lane = work.then(() => {}, () => {});
      return work.finally(() => { pending--; });
    },
    reload() {
      if (pending) throw new Error('Wait for the current save before loading notes.');
      snapshot = readNoteSnapshot();
      conflicted = false;
      return snapshot.notes;
    },
  };
}

/** Import only validated local data. A file can never grant Drive consent. */
export async function importPreferences(text: string): Promise<void> {
  if (new TextEncoder().encode(text).byteLength > MAX_DATA_BYTES) throw new Error('Import exceeds the 1 MiB limit.');
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('That file is not a valid Oriz export.');
  const { settings, notes } = data as { settings?: unknown; notes?: unknown };
  const validated = notes === undefined ? undefined : parseNotes(notes);
  const prefs = parseSettings(settings);
  const before = readNoteSnapshot();
  const themeBefore = localStorage.getItem('theme');
  const sizeBefore = localStorage.getItem(TEXT_SIZE_KEY);
  if (!navigator.locks) throw new Error('This browser cannot safely coordinate imports.');
  await navigator.locks.request(NOTES_LOCK, { ifAvailable: true }, lock => {
    if (!lock || localStorage.getItem(NOTES_KEY) !== before.raw || localStorage.getItem('theme') !== themeBefore
        || localStorage.getItem(TEXT_SIZE_KEY) !== sizeBefore) throw new Error('Saved data changed during import. Nothing was imported.');
    const changes: [string, string | null][] = [];
    if (validated) changes.push([NOTES_KEY, JSON.stringify(validated)]);
    if (prefs.theme !== null) changes.push(['theme', prefs.theme]);
    if (prefs.textSize !== null) changes.push([TEXT_SIZE_KEY, prefs.textSize]);
    for (const [key, value] of changes) {
      if (!writeKey(key, value)) throw new Error('This browser blocked saving the import. Some preferences may not have been imported.');
    }
  });
}

export async function clearPreferences(): Promise<boolean> {
  if (!navigator.locks) throw new Error('This browser cannot safely coordinate clearing notes.');
  return navigator.locks.request(NOTES_LOCK, { ifAvailable: true }, lock => {
    if (!lock) throw new Error('Notes are being saved in another tab. Try clearing again.');
    let cleared = true;
    for (const key of ['theme', TEXT_SIZE_KEY, SYNC_KEY, NOTES_KEY]) if (!writeKey(key, null)) cleared = false;
    return cleared;
  });
}

/** Starts a file download in the browser. Nothing is sent anywhere. */
export function downloadFile(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
