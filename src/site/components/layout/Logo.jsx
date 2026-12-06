import { Link } from 'react-router-dom';
import { cn } from '@site/lib/utils';

export function LogoMark({ className }) {
  return (
    <span className={cn('grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-white', className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M4 11 12 4.5 20 11v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z" /></svg>
    </span>
  );
}

export function Logo({ light = false, compact = false }) {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="ACW — Ajay Construction Works, home">
      <LogoMark className={light ? 'bg-primary ring-1 ring-white/15' : ''} />
      <span className="leading-tight">
        <span className={cn('block font-display text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-charcoal')}>ACW</span>
        {!compact && <span className={cn('block text-[11px] font-semibold uppercase tracking-[0.08em]', light ? 'text-white/60' : 'text-muted')}>Ajay Construction Works</span>}
      </span>
    </Link>
  );
}
