import { Button } from '@chirag127/oriz-shell/ui/button';
import { Card, CardContent } from '@chirag127/oriz-shell/ui/card';
import { Input } from '@chirag127/oriz-shell/ui/input';
import { Label } from '@chirag127/oriz-shell/ui/label';
import { Textarea } from '@chirag127/oriz-shell/ui/textarea';
import { useEffect, useRef, useState } from 'react';
import { syncAvailable, syncNow } from '../lib/drive-sync';
import { downloadFile, readKey, SYNC_KEY, type Note, NOTES_KEY, readNotes, writeKey } from '../lib/prefs';

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export default function NotesApp() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('');
  const first = useRef(true);

  useEffect(() => {
    const loaded = readNotes();
    setNotes(loaded);
    setActiveId(loaded[0]?.id ?? null);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false;
      return;
    }
    if (!writeKey(NOTES_KEY, JSON.stringify(notes))) setStatus('This browser blocked storage, so notes are not saved.');
  }, [notes, ready]);

  const active = notes.find(n => n.id === activeId) ?? null;

  const add = () => {
    const n: Note = { id: newId(), title: '', body: '', updated: new Date().toISOString() };
    setNotes(all => [n, ...all]);
    setActiveId(n.id);
  };

  const patch = (id: string, change: Partial<Pick<Note, 'title' | 'body'>>) =>
    setNotes(all => all.map(n => (n.id === id ? { ...n, ...change, updated: new Date().toISOString() } : n)));

  const remove = (id: string) => {
    if (!window.confirm('Delete this note? This cannot be undone.')) return;
    const rest = notes.filter(n => n.id !== id);
    setNotes(rest);
    setActiveId(rest[0]?.id ?? null);
  };

  const sync = async () => {
    try {
      setStatus(await syncNow());
      const merged = readNotes();
      first.current = true;
      setNotes(merged);
      setActiveId(id => id ?? merged[0]?.id ?? null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Sync failed.');
    }
  };

  const exportJson = () => {
    downloadFile('oriz-notes.json', JSON.stringify(notes, null, 2), 'application/json');
    setStatus('Exported oriz-notes.json.');
  };

  const exportText = () => {
    const text = notes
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
            <Button onClick={add}>New note</Button>
            {ready && syncAvailable() && readKey(SYNC_KEY) === 'on' && (
              <Button variant="outline" onClick={() => void sync()}>
                Sync with Drive
              </Button>
            )}
            <Button variant="outline" onClick={exportJson} disabled={notes.length === 0}>
              Export JSON
            </Button>
            <Button variant="outline" onClick={exportText} disabled={notes.length === 0}>
              Export Markdown
            </Button>
          </div>
          {ready && notes.length === 0 && (
            <p className="text-sm text-muted-foreground">No notes yet. Press New note.</p>
          )}
          <ul className="flex flex-col gap-1" aria-label="Your notes">
            {notes.map(n => (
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
                  value={active.title}
                  onChange={e => patch(active.id, { title: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="note-body">Note</Label>
                <Textarea
                  id="note-body"
                  className="min-h-64"
                  value={active.body}
                  onChange={e => patch(active.id, { body: e.target.value })}
                />
              </div>
              <div>
                <Button variant="destructive" onClick={() => remove(active.id)}>
                  Delete note
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Pick a note, or create a new one.</p>
          )}
        </CardContent>
      </Card>

      <p role="status" aria-live="polite" className="min-w-0 wrap-anywhere text-sm text-muted-foreground lg:col-span-2">
        {status}
      </p>
    </div>
  );
}
