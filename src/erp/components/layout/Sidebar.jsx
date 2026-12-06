import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Logo } from './Logo';
import { NAV_GROUPS, filterNav } from '@erp/lib/nav';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';
import { cn } from '@erp/lib/utils';

export function NavList({ onNavigate }) {
  const { can, company } = useAuth();
  const enquiries = useQuery({ queryKey: ['enquiry-count'], queryFn: () => api('/enquiries?status=new&limit=1'), enabled: can('enquiries:view'), refetchInterval: 120_000, select: (d) => d?.meta?.total ?? 0 });
  return (
    <nav aria-label="Main" className="flex flex-col gap-4">
      {NAV_GROUPS.map((g) => {
        const items = filterNav(g.items, can);
        if (!items.length) return null;
        return (
          <div key={g.label || 'main'}>
            {g.label && <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-muted/80">{g.label}</p>}
            <ul className="space-y-0.5">
              {items.map((i) => (
                <li key={i.to}>
                  <NavLink to={i.to} end={i.end} onClick={onNavigate}
                    className={({ isActive }) => cn('group flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13.5px] font-medium transition-colors', isActive ? 'bg-soft font-semibold text-primary' : 'text-charcoal/80 hover:bg-canvas hover:text-charcoal')}>
                    <i.icon className="size-[18px] shrink-0" aria-hidden />
                    <span className="flex-1 truncate">{i.label}</span>
                    {i.badge === 'enquiries' && enquiries.data > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-white tabular" aria-label={`${enquiries.data} new`}>{enquiries.data}</span>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <p className="sr-only">{company?.displayName}</p>
    </nav>
  );
}

export function Sidebar() {
  const { company } = useAuth();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col border-r border-line bg-white lg:flex">
      <div className="flex h-16 items-center border-b border-line px-5"><Logo /></div>
      <div className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin"><NavList /></div>
      <div className="m-3 rounded-xl border border-line bg-canvas px-3 py-2.5">
        <p className="truncate text-xs font-semibold">{company?.displayName || 'ACW — Ajay Construction Works'}</p>
        <p className="text-[11px] text-muted">Private ERP · Staff only</p>
      </div>
    </aside>
  );
}
