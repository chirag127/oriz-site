import { applyTheme, readTheme, type ThemeChoice } from '@chirag127/oriz-browser';
import { Button } from '@chirag127/oriz-ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@chirag127/oriz-ui/card';
import { Label } from '@chirag127/oriz-ui/label';
import { useEffect, useRef, useState } from 'react';
import {
  applyTextSize,
  clearPreferences,
  MAX_DATA_BYTES,
  downloadFile,
  importPreferences,
  readNotes,
  readTextSize,
  TEXT_SIZE_KEY,
  TEXT_SIZES,
  type TextSizeId,
  savePreference,
} from '../lib/prefs';
import { signOut, syncAuthorized, syncAvailable, syncNow } from '../lib/drive-sync';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

export default function SettingsPanel() {
  const [theme, setTheme] = useState<ThemeChoice>('light');
  const [size, setSize] = useState<TextSizeId>('normal');
  const [sync, setSync] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const action = useRef(0);

  useEffect(() => {
    const onThemeChange = (event: Event) => {
      const choice = (event as CustomEvent<ThemeChoice>).detail;
      if (choice === 'light' || choice === 'dark' || choice === 'system') setTheme(choice);
    };
    document.addEventListener('oriz-theme-change', onThemeChange);
    setTheme(readTheme());
    setSize(readTextSize());
    setSync(syncAuthorized());
    return () => {
      action.current++;
      document.removeEventListener('oriz-theme-change', onThemeChange);
    };
  }, []);

  useEffect(() => {
    if (!sync) return;
    const timer = window.setInterval(() => setSync(syncAuthorized()), 1000);
    return () => window.clearInterval(timer);
  }, [sync]);

  const pickTheme = async (id: ThemeChoice) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const current = ++action.current;
    try {
      await savePreference('theme', id);
      if (action.current !== current) return;
      applyTheme(document.documentElement, id, window.matchMedia('(prefers-color-scheme: dark)').matches);
      setTheme(id);
      setStatus(`Theme set to ${id}.`);
    } catch (error) {
      if (action.current === current) setStatus(error instanceof Error ? error.message : 'Could not save the theme.');
    } finally {
      if (action.current === current) { working.current = false; setBusy(false); }
    }
  };

  const pickSize = async (id: TextSizeId) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const current = ++action.current;
    try {
      await savePreference(TEXT_SIZE_KEY, id);
      if (action.current !== current) return;
      applyTextSize(id);
      setSize(id);
      setStatus(`Text size set to ${TEXT_SIZES.find(s => s.id === id)?.label.toLowerCase()}.`);
    } catch (error) {
      if (action.current === current) setStatus(error instanceof Error ? error.message : 'Could not save text size.');
    } finally {
      if (action.current === current) { working.current = false; setBusy(false); }
    }
  };

  const stopSync = async () => {
    const current = ++action.current;
    const result = signOut(); // Cancels pending work before waiting for revocation.
    working.current = true;
    setBusy(true);
    setSync(false);
    setStatus('Sync stopped. Checking Google access revocation...');
    const message = await result;
    if (action.current !== current) return;
    working.current = false;
    setBusy(false);
    setStatus(message);
  };

  const runSync = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const current = ++action.current;
    try {
      setStatus('Preparing your manual Google Drive sync...');
      const message = await syncNow({ consent: true });
      if (action.current === current) {
        setStatus(message);
        setTheme(readTheme());
        setSize(readTextSize());
        applyTextSize(readTextSize());
        applyTheme(document.documentElement, readTheme(), window.matchMedia('(prefers-color-scheme: dark)').matches);
      }
    } catch (e) {
      if (action.current === current) setStatus(e instanceof Error ? e.message : 'Sync failed. Your local notes were kept.');
    } finally {
      if (action.current === current) {
        working.current = false;
        setBusy(false);
        setSync(syncAuthorized());
      }
    }
  };

  const exportAll = () => {
    try {
      const data = {
        app: 'oriz',
        exported: new Date().toISOString(),
        settings: { theme: readTheme(), textSize: readTextSize() },
        notes: readNotes(),
      };
      downloadFile('oriz-settings.json', JSON.stringify(data, null, 2), 'application/json');
      setStatus('Exported oriz-settings.json to your downloads.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not read local data for export.');
    }
  };

  const importAll = async (file: File | undefined) => {
    if (!file || working.current) return;
    const current = ++action.current;
    working.current = true;
    setBusy(true);
    try {
      if (file.size > MAX_DATA_BYTES) throw new Error('Import exceeds the 1 MiB limit.');
      const text = await file.text();
      if (action.current !== current) return;
      await importPreferences(text);
      if (action.current !== current) return;
      const importedTheme = readTheme();
      const importedSize = readTextSize();
      applyTheme(document.documentElement, importedTheme, window.matchMedia('(prefers-color-scheme: dark)').matches);
      applyTextSize(importedSize);
      setTheme(importedTheme);
      setSize(importedSize);
      setStatus('Imported local settings and notes. Imported sync preferences are ignored; Google access requires your consent.');
    } catch (e) {
      if (action.current === current) setStatus(e instanceof Error ? e.message : 'Could not import that file.');
    } finally {
      if (action.current === current) { working.current = false; setBusy(false); }
    }
  };

  const clearAll = async () => {
    if (!window.confirm('Clear all Oriz settings and notes stored in this browser?')) return;
    const current = ++action.current;
    const stopped = signOut();
    working.current = true;
    setBusy(true);
    let cleared = false;
    let clearError = '';
    try { cleared = await clearPreferences(); }
    catch (error) { clearError = error instanceof Error ? error.message : 'Could not clear local data.'; }
    if (action.current !== current) return;
    const currentTheme = readTheme();
    const currentSize = readTextSize();
    applyTextSize(currentSize);
    applyTheme(document.documentElement, currentTheme, window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(currentTheme);
    setSize(currentSize);
    setSync(false);
    const result = cleared ? 'Local data cleared.' : clearError || 'Some local data could not be cleared.';
    setStatus(`${result} Checking Google access revocation...`);
    const message = await stopped;
    if (action.current !== current) return;
    working.current = false;
    setBusy(false);
    setStatus(`${result} ${message}`);
  };

  const choice = (active: boolean) => (active ? 'default' : 'outline');

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Theme</CardTitle>
          <CardDescription>System follows your device setting.</CardDescription>
        </CardHeader>
        <CardContent>
          <div role="group" aria-label="Theme" className="flex flex-wrap gap-2">
            {THEMES.map(t => (
              <Button
                key={t.id}
                variant={choice(theme === t.id)}
                aria-pressed={theme === t.id}
                disabled={busy}
                onClick={() => void pickTheme(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Text size</CardTitle>
          <CardDescription>Scales text on every page of this site.</CardDescription>
        </CardHeader>
        <CardContent>
          <div role="group" aria-label="Text size" className="flex flex-wrap gap-2">
            {TEXT_SIZES.map(s => (
              <Button
                key={s.id}
                variant={choice(size === s.id)}
                aria-pressed={size === s.id}
                disabled={busy}
                onClick={() => void pickSize(s.id)}
              >
                {s.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sync</CardTitle>
          <CardDescription>
            Optional and manual. Choosing sync sends your settings and notes to hidden snapshots in your own Google Drive;
            every public tool still works without it. Google access is held only on this page and expires.
            The first click loads Google sign-in; choose sync again when it is ready. Nothing loads on page open.
            {' '}Retained history may contain deleted notes. Sync stops at 32 retained files, 1 MiB per document, or 4 MiB total received.
            There is no supported history compaction or automatic pruning; export your notes before managing retained Drive data.
            {!syncAvailable() && ' Google sign-in is not set up on this site yet.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <input
            id="sync-toggle"
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={sync}
            disabled={!syncAvailable() || busy}
            onChange={() => void (sync ? stopSync() : runSync())}
          />
          <Label className="min-w-0 flex-1 leading-relaxed" htmlFor="sync-toggle">Allow manual sync of settings and notes (Google Drive)</Label>
          {sync && syncAvailable() && (
            <Button variant="outline" disabled={busy} onClick={() => void runSync()}>
              Sync now
            </Button>
          )}
          {busy && <Button variant="outline" onClick={() => void stopSync()}>Cancel sync / disconnect</Button>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>Export a file, bring it back on another device, or clear this browser.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={exportAll}>Export settings and notes</Button>
          <Button variant="outline" asChild>
            <label className="cursor-pointer focus-within:ring-[3px] focus-within:ring-ring/50 focus-within:outline-1 focus-within:outline-ring">
              Import from file
              <input
                type="file"
                disabled={busy}
                accept="application/json,.json"
                className="sr-only"
                onChange={e => {
                  void importAll(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </Button>
          <Button variant="destructive" onClick={() => void clearAll()}>
            Clear everything
          </Button>
        </CardContent>
      </Card>

      <p role="status" aria-live="polite" aria-busy={busy} className="min-w-0 wrap-anywhere text-sm text-muted-foreground lg:col-span-2">
        {status}
      </p>
    </div>
  );
}
