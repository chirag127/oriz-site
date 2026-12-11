import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';

export interface SearchItem { title: string; href: string; group: string }

export default function HomeSearch({ items }: { items: SearchItem[] }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && document.activeElement === document.body)) {
        e.preventDefault(); ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return items.filter((i) => i.title.toLowerCase().includes(s) || i.group.toLowerCase().includes(s)).slice(0, 8);
  }, [q, items]);
  return (
    <div className="relative mx-auto w-full max-w-xl text-left">
      <label htmlFor="home-search" className="sr-only">Search tools and guides</label>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        ref={ref} id="home-search" type="search" autoComplete="off" value={q}
        role="combobox" aria-expanded={results.length > 0} aria-controls="home-search-list"
        placeholder="Search tools and guides"
        onChange={(e) => { setQ(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && results[active]) window.location.href = results[active].href;
          if (e.key === 'Escape') setQ('');
        }}
        className="h-12 w-full rounded-xl border bg-background pl-12 pr-16 text-base shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <kbd className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 text-xs text-muted-foreground sm:block">Ctrl K</kbd>
      {q.trim() && (
        <ul id="home-search-list" role="listbox" className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No matches</li>}
          {results.map((r, i) => (
            <li key={r.href} role="option" aria-selected={i === active}>
              <a href={r.href} className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${i === active ? 'bg-muted' : ''} hover:bg-muted`}>
                <span>{r.title}</span><span className="text-xs text-muted-foreground">{r.group}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
