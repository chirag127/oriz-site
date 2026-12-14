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

export interface Note {
  id: string;
  title: string;
  body: string;
  updated: string;
}

export function parseNotes(raw: unknown): Note[] {
  if (!Array.isArray(raw)) return [];
  const out: Note[] = [];
  for (const v of raw) {
    const n = (v ?? {}) as Partial<Note>;
    if (typeof n.id === 'string' && typeof n.body === 'string') {
      out.push({
        id: n.id,
        title: typeof n.title === 'string' ? n.title : '',
        body: n.body,
        updated: typeof n.updated === 'string' ? n.updated : new Date().toISOString(),
      });
    }
  }
  return out;
}

export function readNotes(): Note[] {
  const text = readKey(NOTES_KEY);
  if (!text) return [];
  try {
    return parseNotes(JSON.parse(text) as unknown);
  } catch {
    return [];
  }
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
