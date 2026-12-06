import { NavLink } from 'react-router-dom';
import { MOBILE_NAV, filterNav } from '@erp/lib/nav';
import { useAuth } from '@erp/auth/AuthProvider';
import { cn } from '@erp/lib/utils';

export function MobileNav() {
  const { can } = useAuth();
  const items = filterNav(MOBILE_NAV, can);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((i) => (
          <li key={i.to}>
            <NavLink to={i.to} end={i.end} className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold', isActive ? 'text-primary' : 'text-muted')}>
              {({ isActive }) => (<><span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-soft')}><i.icon className="size-[18px]" aria-hidden /></span>{i.label}</>)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
