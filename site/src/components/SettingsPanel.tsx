import { applyTheme, readTheme, type ThemeChoice, writeTheme } from '@chirag127/oriz-shell/client';
import { Button } from '@chirag127/oriz-shell/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@chirag127/oriz-shell/ui/card';
import { Label } from '@chirag127/oriz-shell/ui/label';
import { useEffect, useState } from 'react';
import {
  applyTextSize,
  downloadFile,
  NOTES_KEY,
  readKey,
  readNotes,
  readTextSize,
  SYNC_KEY,
  TEXT_SIZE_KEY,
  TEXT_SIZES,
  type TextSizeId,
  writeKey,
} from '../lib/prefs';
import { signOut, syncAvailable, syncNow } from '../lib/drive-sync';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

export default function SettingsPanel() {
  const [theme, setTheme] = useState<ThemeChoice>('system');
  const [size, setSize] = useState<TextSizeId>('normal');
  const [sync, setSync] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    setTheme(readTheme());
    setSize(readTextSize());
    setSync(readKey(SYNC_KEY) === 'on');
  }, []);

  const pickTheme = (id: ThemeChoice) => {
    writeTheme(id);
    applyTheme(document.documentElement, id, window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(id);
    setStatus(`Theme set to ${id}.`);
  };

  const pickSize = (id: TextSizeId) => {
    writeKey(TEXT_SIZE_KEY, id === 'normal' ? null : id);
    applyTextSize(id);
    setSize(id);
    setStatus(`Text size set to ${TEXT_SIZES.find(s => s.id === id)?.label.toLowerCase()}.`);
  };

  const toggleSync = async () => {
    if (sync) {
      signOut();
      writeKey(SYNC_KEY, null);
      setSync(false);
      setStatus('Sync is off. Your Drive copy stays until you remove the app in your Google account.');
      return;
    }
    try {
      setStatus('Opening Google sign-in...');
      setStatus(await syncNow());
      setSync(true);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Sync failed.');
    }
  };

  const runSync = async () => {
    try {
      setStatus(await syncNow());
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Sync failed.');
    }
  };

  const exportAll = () => {
    const data = {
      app: 'oriz',
      exported: new Date().toISOString(),
      settings: { theme: readTheme(), textSize: readTextSize(), sync: readKey(SYNC_KEY) === 'on' },
      notes: readNotes(),
    };
    downloadFile('oriz-settings.json', JSON.stringify(data, null, 2), 'application/json');
    setStatus('Exported oriz-settings.json to your downloads.');
  };

  const importAll = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as {
        settings?: { theme?: ThemeChoice; textSize?: TextSizeId; sync?: boolean };
        notes?: unknown;
      };
      const s = data.settings ?? {};
      if (s.theme === 'light' || s.theme === 'dark' || s.theme === 'system') pickTheme(s.theme);
      if (TEXT_SIZES.some(t => t.id === s.textSize)) pickSize(s.textSize as TextSizeId);
      if (typeof s.sync === 'boolean') {
        writeKey(SYNC_KEY, s.sync ? 'on' : null);
        setSync(s.sync);
      }
      if (Array.isArray(data.notes)) writeKey(NOTES_KEY, JSON.stringify(data.notes));
      setStatus('Imported settings and notes from the file.');
    } catch {
      setStatus('That file is not a valid Oriz export.');
    }
  };

  const clearAll = () => {
    if (!window.confirm('Clear all Oriz settings and notes stored in this browser?')) return;
    for (const k of ['theme', TEXT_SIZE_KEY, SYNC_KEY, NOTES_KEY]) writeKey(k, null);
    applyTextSize('normal');
    applyTheme(document.documentElement, 'system', window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme('system');
    setSize('normal');
    setSync(false);
    setStatus('Cleared. This browser is back to the defaults.');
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
                onClick={() => pickTheme(t.id)}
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
                onClick={() => pickSize(s.id)}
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
            Off by default. When on, you choose to back up settings and notes to your own Google Drive. Nothing is sent
            until you sign in. The copy is a hidden app file in your own Drive; we have no server.
            {!syncAvailable() && ' Google sign-in is not set up on this site yet.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <input
            id="sync-toggle"
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={sync}
            disabled={!syncAvailable()}
            onChange={() => void toggleSync()}
          />
          <Label className="min-w-0 flex-1 leading-relaxed" htmlFor="sync-toggle">Sync my settings and notes (Google Drive)</Label>
          {sync && syncAvailable() && (
            <Button variant="outline" onClick={() => void runSync()}>
              Sync now
            </Button>
          )}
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
                accept="application/json,.json"
                className="sr-only"
                onChange={e => {
                  void importAll(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </Button>
          <Button variant="destructive" onClick={clearAll}>
            Clear everything
          </Button>
        </CardContent>
      </Card>

      <p role="status" aria-live="polite" className="min-w-0 wrap-anywhere text-sm text-muted-foreground lg:col-span-2">
        {status}
      </p>
    </div>
  );
}
