import { useEffect, useRef, useState } from 'react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@chirag127/oriz-shell/ui/command';

export interface SearchItem { title: string; href: string; group: string }

export default function HomeSearch({ items }: { items: SearchItem[] }) {
  const [q, setQ] = useState('');
  const [narrow, setNarrow] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement === document.body) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <Command className="mx-auto w-full max-w-2xl rounded-xl border shadow-sm" aria-label="Search Oriz">
      <CommandInput ref={ref} value={q} onValueChange={setQ} placeholder={narrow ? 'Search tools and guides' : 'Search tools, calculators and guides (press /)'} className="h-12 text-base" />
      <CommandList hidden={!q.trim()}>
          <CommandEmpty>Nothing matches.</CommandEmpty>
          {groups.map((g) => (
            <CommandGroup key={g} heading={g}>
              {items.filter((i) => i.group === g).map((i) => (
                <CommandItem key={i.href + i.title} value={`${i.title} ${g}`} onSelect={() => { location.href = i.href; }}>
                  {i.title}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
      </CommandList>
    </Command>
  );
}
