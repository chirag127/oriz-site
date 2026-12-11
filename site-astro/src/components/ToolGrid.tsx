import { useEffect, useMemo, useState } from 'react';
import { Star, History, Combine, Scissors, Minimize2, Images, ImagePlus, RotateCw, ArrowUpDown, Trash2, FileOutput, FileText, Image, Lock, LockOpen, ReceiptIndianRupee, FileUser } from 'lucide-react';
const ICONS: Record<string, any> = { Combine, Scissors, Minimize2, Images, ImagePlus, RotateCw, ArrowUpDown, Trash2, FileOutput, FileText, Image, Lock, LockOpen, ReceiptIndianRupee, FileUser };

export interface GridTool { title: string; href: string; desc: string; tag: string; icon: string }

const KEY_FAV = 'oriz-fav';
const KEY_RECENT = 'oriz-recent';
const read = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

export default function ToolGrid({ tools }: { tools: GridTool[] }) {
  const tags = useMemo(() => ['All', ...Array.from(new Set(tools.map((t) => t.tag)))], [tools]);
  const [tag, setTag] = useState('All');
  const [fav, setFav] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { setFav(read(KEY_FAV)); setRecent(read(KEY_RECENT)); }, []);
  const toggle = (href: string) => {
    const next = fav.includes(href) ? fav.filter((h) => h !== href) : [...fav, href];
    setFav(next); write(KEY_FAV, next);
  };
  const visit = (href: string) => write(KEY_RECENT, [href, ...read(KEY_RECENT).filter((h) => h !== href)].slice(0, 4));
  const byHref = (h: string) => tools.find((t) => t.href === h);
  const shortcuts = [...new Set([...fav, ...recent])].map(byHref).filter(Boolean).slice(0, 4) as GridTool[];
  const shown = tag === 'All' ? tools : tag === 'Starred' ? tools.filter((t) => fav.includes(t.href)) : tools.filter((t) => t.tag === tag);
  const chip = (t: string) => `inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition ${tag === t ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`;
  const Tile = ({ t }: { t: GridTool }) => (
    <li className="relative">
      <a href={t.href} onClick={() => visit(t.href)} className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 pr-11 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {(() => { const I = ICONS[t.icon] ?? FileText; return <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><I className="size-5" aria-hidden="true" /></span>; })()}
        <span className="min-w-0">
          <span className="block text-base font-semibold leading-6">{t.title}</span>
          <span className="mt-0.5 line-clamp-2 block text-sm leading-6 text-muted-foreground">{t.desc}</span>
        </span>
      </a>
      <button type="button" onClick={() => toggle(t.href)} aria-pressed={fav.includes(t.href)} aria-label={`${fav.includes(t.href) ? 'Unstar' : 'Star'} ${t.title}`}
        className="absolute right-1 top-1 inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Star className={`size-4 ${fav.includes(t.href) ? 'fill-primary text-primary' : ''}`} aria-hidden="true" />
      </button>
    </li>
  );
  return (
    <div className="space-y-6">
      {shortcuts.length > 0 && (
        <div>
          <h3 className="mb-3 inline-flex items-center gap-2 text-base font-semibold"><History className="size-4 text-primary" aria-hidden="true" />Your tools</h3>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{shortcuts.map((t) => <Tile key={t.href} t={t} />)}</ul>
        </div>
      )}
      <div role="toolbar" aria-label="Filter tools" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[...tags, ...(fav.length ? ['Starred'] : [])].map((t) => (
          <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(t)} className={`${chip(t)} shrink-0`}>{t}</button>
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{shown.map((t) => <Tile key={t.href} t={t} />)}</ul>
    </div>
  );
}
