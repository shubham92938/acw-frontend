import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from 'radix-ui';
import { useQuery } from '@tanstack/react-query';
import { Building2, Calculator, FileText, Inbox, Loader2, Package, PencilRuler, Search, Users, Wallet, CornerDownLeft } from 'lucide-react';
import { api } from '@erp/lib/api';
import { NAV_GROUPS, filterNav } from '@erp/lib/nav';
import { useAuth } from '@erp/auth/AuthProvider';
import { Kbd } from '@erp/components/ui/primitives';
import { cn } from '@erp/lib/utils';

const ICONS = { project: Building2, customer: Users, invoice: FileText, enquiry: Inbox, material: Package, design: PencilRuler, estimate: Calculator, payment: Wallet };

export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return [open, setOpen];
}

export function CommandPalette({ open, onOpenChange }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const { can } = useAuth();
  const listRef = useRef(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 200); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (!open) { setQ(''); setDebounced(''); } }, [open]);
  const search = useQuery({ queryKey: ['search', debounced], queryFn: () => api(`/search?q=${encodeURIComponent(debounced)}`), enabled: debounced.length >= 2, staleTime: 30_000 });

  const pages = NAV_GROUPS.flatMap((g) => filterNav(g.items, can)).filter((i) => !q || i.label.toLowerCase().includes(q.toLowerCase())).slice(0, debounced.length >= 2 ? 3 : 8)
    .map((i) => ({ id: `nav-${i.to}`, title: i.label, subtitle: 'Go to page', href: i.to, icon: i.icon }));
  const results = [...(search.data || []).map((r) => ({ ...r, id: `${r.type}-${r.id}`, icon: ICONS[r.type] || Search })), ...pages];
  useEffect(() => setActive(0), [debounced, search.data]);

  const go = (r) => { onOpenChange(false); navigate(r.href); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active]); }
  };
  useEffect(() => { listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-charcoal/40 animate-fade-in" />
        <Dialog.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-pop)] focus:outline-none" onKeyDown={onKey}>
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Dialog.Description className="sr-only">Search projects, customers, invoices, enquiries and pages</Dialog.Description>
          <div className="flex items-center gap-3 border-b border-line px-4">
            {search.isFetching ? <Loader2 className="size-4 animate-spin text-muted" /> : <Search className="size-4 text-muted" aria-hidden />}
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects, customers, invoices, enquiries…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted/70" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={results[active]?.id} />
            <Kbd>Esc</Kbd>
          </div>
          <ul id="cmdk-list" ref={listRef} role="listbox" className="max-h-[55vh] overflow-y-auto p-2">
            {debounced.length >= 2 && !search.isFetching && !search.data?.length && <li className="px-3 py-6 text-center text-sm text-muted">No records match “{debounced}”.</li>}
            {results.map((r, i) => (
              <li key={r.id} id={r.id} role="option" aria-selected={i === active} data-index={i}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(r)} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left', i === active && 'bg-soft/70')}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-primary"><r.icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{r.title}</span><span className="block truncate text-xs capitalize text-muted">{r.subtitle}</span></span>
                  {i === active && <CornerDownLeft className="size-3.5 text-muted" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
