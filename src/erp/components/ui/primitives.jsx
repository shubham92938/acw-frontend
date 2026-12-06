import { forwardRef } from 'react';
import { cn } from '@erp/lib/utils';

export const Card = ({ className, ...p }) => <div className={cn('rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]', className)} {...p} />;
export const CardHeader = ({ title, description, action, className, children }) => (
  <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4', className)}>
    <div className="min-w-0">
      {title && <h2 className="text-[15px] font-bold">{title}</h2>}
      {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      {children}
    </div>
    {action}
  </div>
);
export const Skeleton = ({ className }) => <div aria-hidden className={cn('animate-pulse rounded-md bg-line/70', className)} />;
export const Divider = ({ className }) => <hr className={cn('border-line', className)} />;
export const Kbd = ({ children }) => <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-sans text-[10px] font-semibold text-muted">{children}</kbd>;

export function Field({ label, htmlFor, required, error, hint, children, className }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label && <label htmlFor={htmlFor} className="text-[13px] font-semibold text-charcoal">{label}{required && <span className="text-danger" aria-hidden> *</span>}</label>}
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p role="alert" className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

export const inputClass = 'h-10 w-full min-w-0 rounded-[10px] border border-line bg-white px-3 text-sm text-charcoal placeholder:text-muted/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:bg-canvas disabled:text-muted aria-[invalid=true]:border-danger';
export const Input = forwardRef(({ className, ...p }, ref) => <input ref={ref} className={cn(inputClass, className)} {...p} />);
export const Textarea = forwardRef(({ className, ...p }, ref) => <textarea ref={ref} className={cn(inputClass, 'h-auto min-h-20 py-2.5', className)} {...p} />);
export const Select = forwardRef(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn(inputClass, 'appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%236B746F%27 stroke-width=%272%27%3E%3Cpath d=%27m4 6 4 4 4-4%27/%3E%3C/svg%3E")] bg-[right_0.6rem_center] bg-no-repeat pr-9', className)} {...p}>{children}</select>
));
export const Checkbox = forwardRef(({ className, label, ...p }, ref) => (
  <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm', className)}>
    <input ref={ref} type="checkbox" className="size-4 rounded accent-[#174C3C]" {...p} />{label}
  </label>
));

export function Avatar({ name, className }) {
  const ini = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-white', className)}>{ini}</span>;
}

export function Progress({ value = 0, className, tone = 'primary' }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className={cn('h-1.5 w-full overflow-hidden rounded-full bg-line', className)}>
      <div className={cn('h-full rounded-full transition-[width]', tone === 'warning' ? 'bg-warning' : tone === 'danger' ? 'bg-danger' : 'bg-primary')} style={{ width: `${v}%` }} />
    </div>
  );
}

export function DescriptionList({ items, className, cols = 2 }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-4', cols === 3 ? 'sm:grid-cols-3' : cols === 1 ? '' : 'sm:grid-cols-2', className)}>
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt>
          <dd className="mt-1 break-words text-sm font-medium">{v === undefined || v === null || v === '' ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  );
}
