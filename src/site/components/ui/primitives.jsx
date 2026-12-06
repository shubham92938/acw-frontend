import { cn } from '@site/lib/utils';

export const Card = ({ className, ...p }) => <div className={cn('rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]', className)} {...p} />;

export const Eyebrow = ({ className, ...p }) => <span className={cn('inline-flex items-center rounded-full bg-soft px-3 py-1 text-xs font-semibold text-primary', className)} {...p} />;

export const Skeleton = ({ className }) => <div aria-hidden className={cn('animate-pulse rounded-lg bg-line/70', className)} />;

export function SectionHeading({ eyebrow, title, description, align = 'left', action, as: H = 'h2' }) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', align === 'center' && 'items-center text-center sm:flex-col sm:items-center')}>
      <div className={cn('max-w-2xl', align === 'center' && 'mx-auto')}>
        {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
        <H className="text-2xl font-bold sm:text-3xl">{title}</H>
        {description && <p className="mt-2 text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, children }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      {Icon && <span className="mb-4 grid size-12 place-items-center rounded-xl bg-soft text-primary"><Icon className="size-6" aria-hidden /></span>}
      <h3 className="text-lg font-bold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {children && <div className="mt-5">{children}</div>}
    </Card>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <Card role="alert" className="border-danger/30 bg-red-50/40 px-6 py-10 text-center">
      <h3 className="font-bold text-danger">We couldn’t load this section</h3>
      <p className="mt-1 text-sm text-muted">{error?.message || 'Please try again in a moment.'}</p>
      {onRetry && <button type="button" onClick={onRetry} className="mt-4 text-sm font-semibold text-primary hover:underline">Try again</button>}
    </Card>
  );
}

export function Field({ label, htmlFor, required, error, hint, children, className }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && <label htmlFor={htmlFor} className="text-sm font-semibold text-charcoal">{label}{required && <span className="text-danger" aria-hidden> *</span>}</label>}
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p role="alert" id={`${htmlFor}-error`} className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

export const inputClass = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[15px] text-charcoal placeholder:text-muted/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 aria-[invalid=true]:border-danger';

export const Input = ({ className, ...p }) => <input className={cn(inputClass, className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea className={cn(inputClass, 'h-auto min-h-28 py-3', className)} {...p} />;
export const Select = ({ className, children, ...p }) => <select className={cn(inputClass, 'appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%236B746F%27 stroke-width=%272%27%3E%3Cpath d=%27m4 6 4 4 4-4%27/%3E%3C/svg%3E")] bg-[right_0.85rem_center] bg-no-repeat pr-10', className)} {...p}>{children}</select>;
