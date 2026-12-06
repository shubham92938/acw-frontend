import { useEffect, useSyncExternalStore } from 'react';
import { Link, useLocation, useMatches } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

// Detail pages can replace the generic last crumb ("Enquiry") with a record label ("ENQ-2026-0001").
const labels = new Map();
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
let version = 0;

export function useCrumb(label) {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!label) return undefined;
    labels.set(pathname, label); version++; emit();
    return () => { labels.delete(pathname); version++; emit(); };
  }, [pathname, label]);
}

export function Breadcrumbs() {
  useSyncExternalStore(subscribe, () => version);
  const matches = useMatches().filter((m) => m.handle?.crumb);
  if (!matches.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {matches.map((m, i) => {
          const last = i === matches.length - 1;
          const base = typeof m.handle.crumb === 'function' ? m.handle.crumb(m) : m.handle.crumb;
          const label = (last && labels.get(m.pathname.replace(/\/$/, '') || '/')) || labels.get(m.pathname) || base;
          return (
            <li key={m.id} className="flex min-w-0 items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />}
              {last ? <span aria-current="page" className="truncate font-semibold text-charcoal">{label}</span> : <Link to={m.pathname} className="truncate text-muted hover:text-charcoal">{label}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
