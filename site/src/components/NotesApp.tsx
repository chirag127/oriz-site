import { applyTheme, readTheme } from '@chirag127/oriz-shell/client';
import { Button } from '@chirag127/oriz-shell/ui/button';
import { Card, CardContent } from '@chirag127/oriz-shell/ui/card';
import { Input } from '@chirag127/oriz-shell/ui/input';
import { Label } from '@chirag127/oriz-shell/ui/label';
import { Textarea } from '@chirag127/oriz-shell/ui/textarea';
import { useEffect, useRef, useState } from 'react';
import { signOut, syncAvailable, syncNow } from '../lib/drive-sync';
import { applyTextSize, createNotesEditor, downloadFile, type Note, type NotesEditor, NOTES_KEY, readTextSize } from '../lib/prefs';

const newId = () => crypto.randomUUID();

export default function NotesApp() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const action = useRef(0);
  const editor = useRef<NotesEditor | null>(null);
  const draft = useRef<Note[]>([]);
  const [conflict, setConflict] = useState(false);

  const loadLatest = () => {
    try {
      if (!editor.current) editor.current = createNotesEditor();
      const loaded = editor.current.reload();
      draft.current = loaded;
      setNotes(loaded);
      setActiveId(loaded.find(note => !note.deleted)?.id ?? null);
      setConflict(false);
      setReady(true);
    } catch (error) {
      setConflict(true);
      setStatus(error instanceof Error ? error.message : 'Could not load saved notes.');
    }
  };

  useEffect(() => {
    loadLatest();
    const changed = (event: StorageEvent) => {
      if (event.key !== NOTES_KEY && event.key !== null) return;
      try { editor.current?.check(); }
      catch (error) {
        action.current++;
        if (working.current) void signOut();
        working.current = false;
        setBusy(false);
        setConflict(true);
        setStatus(error instanceof Error ? error.message : 'Saved notes changed. Load the latest saved notes.');
      }
    };
    window.addEventListener('storage', changed);
    return () => { action.current++; window.removeEventListener('storage', changed); };
  }, []);

  const visible = notes.filter(note => !note.deleted);
  const active = visible.find(n => n.id === activeId) ?? null;

  const persist = (next: Note[]) => {
    if (!editor.current || conflict || working.current) return;
    try { editor.current.check(); }
    catch (error) {
      setConflict(true);
      setStatus(error instanceof Error ? error.message : 'Saved notes changed.');
      return;
    }
    draft.current = next;
    setNotes(next);
    void editor.current.save(next).catch(error => {
      setConflict(true);
      setStatus(error instanceof Error ? error.message : 'Could not save notes. Export your draft.');
    });
  };

  const add = () => {
    const n: Note = { id: newId(), title: '', body: '', updated: new Date().toISOString() };
    persist([n, ...draft.current]);
    setActiveId(n.id);
  };

  const patch = (id: string, change: Partial<Pick<Note, 'title' | 'body'>>) =>
    persist(draft.current.map(n => n.id === id && !n.deleted
      ? { ...n, ...change, updated: new Date(Math.max(Date.now(), Date.parse(n.updated) + 1)).toISOString() } : n));

  const remove = (id: string) => {
    if (!window.confirm('Delete this note? Its deletion will reach other devices on your next manual sync. Retained Drive snapshots can still contain older content.')) return;
    persist(draft.current.map(n => n.id === id
      ? { id, title: '', body: '', deleted: true, updated: new Date(Math.max(Date.now(), Date.parse(n.updated) + 1)).toISOString() } : n));
    setActiveId(draft.current.find(n => !n.deleted)?.id ?? null);
  };

  const sync = async () => {
    if (working.current || conflict || !editor.current) return;
    try {
      editor.current.check();
      if (editor.current.pending) { setStatus('Wait for your notes to finish saving, then choose sync again.'); return; }
    } catch (error) {
      setConflict(true);
      setStatus(error instanceof Error ? error.message : 'Saved notes changed.');
      return;
    }
    working.current = true;
    setBusy(true);
    const current = ++action.current;
    try {
      setStatus('Preparing your manual Google Drive sync...');
      const message = await syncNow({ consent: true });
      if (action.current !== current) return;
      setStatus(message);
      loadLatest();
      applyTextSize(readTextSize());
      applyTheme(document.documentElement, readTheme(), window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (e) {
      if (action.current === current) setStatus(e instanceof Error ? e.message : 'Sync failed. Your local notes were kept.');
    } finally {
      if (action.current === current) { working.current = false; setBusy(false); }
    }
  };

  const cancelSync = async () => {
    const current = ++action.current;
    const stopped = signOut();
    setStatus('Sync stopped. Your local notes were kept. Checking Google access revocation...');
    const message = await stopped;
    if (action.current !== current) return;
    working.current = false;
    setBusy(false);
    setStatus(message);
  };

  const exportJson = () => {
    downloadFile('oriz-notes.json', JSON.stringify(notes, null, 2), 'application/json');
    setStatus('Exported oriz-notes.json.');
  };

  const exportText = () => {
    const text = visible
      .map(n => `# ${n.title || 'Untitled'}\n(${n.updated.slice(0, 10)})\n\n${n.body}\n`)
      .join('\n---\n\n');
    downloadFile('oriz-notes.md', text, 'text/markdown');
    setStatus('Exported oriz-notes.md.');
  };

  const label = (n: Note) => n.title.trim() || n.body.trim().split('\n')[0]?.slice(0, 40) || 'Untitled';

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Card className="min-w-0">
        <CardContent className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={add} disabled={busy || conflict || !ready}>New note</Button>
            {conflict && <Button variant="outline" disabled={busy} onClick={loadLatest}>Load latest saved notes</Button>}
            {ready && syncAvailable() && (
              <Button variant="outline" disabled={busy || conflict} onClick={() => void sync()}>
                Authorize / sync with Drive
              </Button>
            )}
            {busy && <Button variant="outline" onClick={() => void cancelSync()}>Cancel sync / disconnect</Button>}
            <Button variant="outline" onClick={exportJson} disabled={notes.length === 0}>
              Export JSON
            </Button>
            <Button variant="outline" onClick={exportText} disabled={notes.length === 0}>
              Export Markdown
            </Button>
          </div>
          {syncAvailable() && <p className="text-sm text-muted-foreground">Optional: sync sends settings and notes to your Google Drive. The first click loads Google sign-in; choose sync again when ready. Local notes work without Google. Retained history may contain deleted notes. Sync stops at 32 retained files, 1 MiB per document, or 4 MiB total received. There is no supported history compaction or automatic pruning; export your notes before managing retained Drive data.</p>}
          {ready && visible.length === 0 && (
            <p className="text-sm text-muted-foreground">No notes yet. Press New note.</p>
          )}
          <ul className="flex flex-col gap-1" aria-label="Your notes">
            {visible.map(n => (
              <li key={n.id}>
                <Button
                  variant={n.id === activeId ? 'default' : 'ghost'}
                  className="h-auto w-full justify-start py-2 text-left whitespace-normal"
                  aria-current={n.id === activeId ? 'true' : undefined}
                  onClick={() => setActiveId(n.id)}
                >
                  <span className="flex min-w-0 flex-col items-start">
                    <span className="max-w-full wrap-anywhere font-medium">{label(n)}</span>
                    <span className="text-xs opacity-70">{n.updated.slice(0, 10)}</span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardContent className="flex min-w-0 flex-col gap-3">
          {active ? (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="note-title">Title</Label>
                <Input
                  id="note-title"
                  disabled={busy || conflict}
                  value={active.title}
                  onChange={e => patch(active.id, { title: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="note-body">Note</Label>
                <Textarea
                  id="note-body"
                  disabled={busy || conflict}
                  className="min-h-64"
                  value={active.body}
                  onChange={e => patch(active.id, { body: e.target.value })}
                />
              </div>
              <div>
                <Button variant="destructive" disabled={busy || conflict} onClick={() => remove(active.id)}>
                  Delete note
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Pick a note, or create a new one.</p>
          )}
        </CardContent>
      </Card>

      <p role="status" aria-live="polite" aria-busy={busy} className="min-w-0 wrap-anywhere text-sm text-muted-foreground lg:col-span-2">
        {status}
      </p>
    </div>
  );
}
