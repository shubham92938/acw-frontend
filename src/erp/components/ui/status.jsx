import { cn, humanize } from '@erp/lib/utils';

const TONES = {
  green: 'bg-soft text-primary',
  success: 'bg-emerald-50 text-success',
  amber: 'bg-amber-50 text-warning',
  red: 'bg-red-50 text-danger',
  blue: 'bg-blue-50 text-info',
  grey: 'bg-canvas text-muted border border-line',
  dark: 'bg-charcoal text-white',
};

const MAP = {
  // generic
  active: 'success', inactive: 'grey', invited: 'blue', suspended: 'red',
  draft: 'grey', pending: 'amber', approved: 'success', rejected: 'red', archived: 'grey', cancelled: 'grey',
  // projects
  enquiry: 'blue', planning: 'blue', design: 'blue', quotation: 'amber', in_progress: 'green', on_hold: 'amber', completed: 'success', handed_over: 'dark',
  // enquiries
  new: 'blue', contacted: 'amber', site_visit_scheduled: 'amber', quoted: 'green', converted: 'success', spam: 'red', lead: 'blue',
  // designs
  under_review: 'amber', revision_requested: 'red',
  // stages / tasks
  not_started: 'grey', completion_requested: 'amber', todo: 'grey', blocked: 'red', skipped: 'grey',
  // invoices / payments
  issued: 'blue', partially_paid: 'amber', paid: 'success', overdue: 'red', recorded: 'success', voided: 'red',
  // estimates
  sent: 'blue', expired: 'grey', superseded: 'grey', correction_requested: 'red', rescheduled: 'amber',
  // site
  submitted: 'amber', reviewed: 'blue', open: 'red', resolved: 'success', closed: 'grey', scheduled: 'blue', missed: 'red',
  requested: 'amber', estimated: 'blue', customer_approved: 'success', customer_rejected: 'red',
  // comms
  queued: 'grey', failed: 'red', not_configured: 'amber', logged: 'grey', delivered: 'success', read: 'success',
  // priority / severity
  low: 'grey', medium: 'amber', high: 'red', critical: 'red', urgent: 'red',
  present: 'success', absent: 'red', half_day: 'amber', leave: 'blue', holiday: 'grey',
  // materials
  unbilled: 'amber', invoiced: 'blue', not_billable: 'grey', finalized: 'success', delivery: 'green', return: 'amber', correction: 'red', over_supplied: 'red', unplanned: 'amber',
};

export function StatusBadge({ status, label, tone, className, dot = false }) {
  if (!status && !label) return null;
  const t = TONES[tone || MAP[status] || 'grey'];
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', t, className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {label || humanize(status)}
    </span>
  );
}

export const Badge = ({ tone = 'grey', className, children }) => <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold', TONES[tone], className)}>{children}</span>;
