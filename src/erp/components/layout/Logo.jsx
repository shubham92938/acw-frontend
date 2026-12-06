import { Link } from 'react-router-dom';
import { cn } from '@erp/lib/utils';

export const LogoMark = ({ className }) => (
  <span className={cn('grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-white', className)} aria-hidden>
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M4 11 12 4.5 20 11v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z" /></svg>
  </span>
);

export function Logo({ light, to = '/' }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="ACW ERP home">
      <LogoMark className={light ? 'bg-white/10 ring-1 ring-white/20' : ''} />
      <span className="leading-tight">
        <span className={cn('block font-display text-[17px] font-extrabold tracking-tight', light ? 'text-white' : 'text-charcoal')}>ACW</span>
        <span className={cn('block text-[10px] font-bold uppercase tracking-[0.12em]', light ? 'text-white/60' : 'text-primary')}>Construction ERP</span>
      </span>
    </Link>
  );
}
