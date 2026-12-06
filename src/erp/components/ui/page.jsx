import { cn } from '@erp/lib/utils';
import { Card } from './primitives';

export function PageHeader({ title, description, actions, children, className }) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold sm:text-[1.65rem]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function KpiCard({ label, value, sub, tone, icon: Icon, className }) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {Icon && <Icon className="size-4 text-muted" aria-hidden />}
      </div>
      <p className={cn('mt-2 font-display text-[1.65rem] font-extrabold leading-none tabular', tone === 'warning' && 'text-warning', tone === 'danger' && 'text-danger', tone === 'success' && 'text-success')}>{value}</p>
      {sub && <div className="mt-2.5 text-xs text-muted">{sub}</div>}
    </Card>
  );
}

/** Pill tabs with optional counts (reference style). */
export function PillTabs({ tabs, value, onChange, className, label = 'Filter' }) {
  return (
    <div role="tablist" aria-label={label} className={cn('flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1 scrollbar-thin', className)}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors', value === t.id ? 'bg-primary text-white' : 'text-muted hover:text-charcoal')}>
          {t.label}
          {t.count !== undefined && t.count !== null && <span className={cn('rounded-full px-1.5 text-[11px] tabular', value === t.id ? 'bg-white/20' : 'bg-canvas')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Numbered section card used by long forms (reference: numbered two-column cards). */
export function FormSection({ step, title, description, children, className }) {
  return (
    <Card className={cn('p-5 sm:p-6', className)}>
      <div className="mb-5 flex items-start gap-3">
        {step && <span className="grid size-7 shrink-0 place-items-center rounded-full bg-soft text-xs font-bold text-primary">{step}</span>}
        <div><h2 className="text-[15px] font-bold">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted">{description}</p>}</div>
      </div>
      {children}
    </Card>
  );
}
