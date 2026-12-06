import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CalendarDays, ClipboardList, FileText, FolderOpen, HardHat, MapPin, Package, Pencil, PencilRuler, Receipt, User } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';
import { api } from '@erp/lib/api';
import { Card, CardHeader, DescriptionList, Field, Progress, Skeleton, Textarea } from '@erp/components/ui/primitives';
import { PillTabs } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { ErrorState, NotFoundState } from '@erp/components/ui/states';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { ago, date, money } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';
import { TYPE_LABELS } from './constants';
import { StagesTab } from './tabs/StagesTab';
import { TasksTab } from './tabs/TasksTab';
import { HandoverTab } from './tabs/HandoverTab';
import { ActivityTab } from './tabs/ActivityTab';

const TABS = ['overview', 'stages', 'tasks', 'handover', 'activity'];

export default function ProjectDetail() {
  const { id, tab: rawTab } = useParams();
  const tab = TABS.includes(rawTab) ? rawTab : 'overview';
  const navigate = useNavigate();
  const { can } = useAuth();
  const q = useGet(['project', id], `/projects/${id}`);
  const [statusOpen, setStatusOpen] = useState(false);
  useCrumb(q.data?.name);
  useEffect(() => { if (q.data) document.title = `${q.data.name} · Projects · ACW ERP`; }, [q.data]);

  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-20" /><Skeleton className="h-10 w-96" /><Skeleton className="h-80" /></div>;
  if (q.error?.status === 404) return <NotFoundState message="This project doesn’t exist." backTo="/projects" backLabel="Back to projects" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const p = q.data;
  const c = p.counts;
  const overdue = p.expectedCompletionDate && new Date(p.expectedCompletionDate) < new Date() && !['completed', 'handed_over', 'cancelled'].includes(p.status);
  const pendingApprovals = p.stages.filter((s) => s.status === 'completion_requested').length;

  return (
    <>
      <Link to="/projects" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />Projects</Link>
      <Card className="mb-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold">{p.name}</h1>
              <StatusBadge status={p.status} />
              {p.isPublic && <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold text-primary">On public website</span>}
            </div>
            <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span>{p.code} · {TYPE_LABELS[p.projectType] || humanize(p.projectType)}{p.configuration ? ` · ${p.configuration}` : ''}</span>
              {can('customers:view') ? <Link to={`/customers/${p.customer._id}`} className="inline-flex items-center gap-1 hover:text-primary"><User className="size-3.5" />{p.customer.name}</Link> : <span className="inline-flex items-center gap-1"><User className="size-3.5" />{p.customer.name}</span>}
              {(p.city || p.siteAddress) && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{p.city || p.siteAddress}</span>}
              <span className={`inline-flex items-center gap-1 ${overdue ? 'font-semibold text-danger' : ''}`}><CalendarDays className="size-3.5" />Target {date(p.expectedCompletionDate)}{overdue ? ' · overdue' : ''}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('projects:edit') && p.allowedTransitions.length > 0 && <Button variant="outline" size="sm" onClick={() => setStatusOpen(true)}>Change status</Button>}
            {can('projects:edit') && <Button variant="outline" size="sm" onClick={() => navigate(`/projects/${p._id}/edit`)}><Pencil /> Edit</Button>}
          </div>
        </div>
        <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-[2fr_1fr_1fr_1fr]">
          <div>
            <div className="flex justify-between text-xs font-semibold"><span className="text-muted">Overall progress</span><span className="tabular">{p.progress}%</span></div>
            <Progress value={p.progress} className="mt-2 h-2" />
            <p className="mt-1.5 text-xs text-muted">Current stage: <strong className="text-charcoal">{p.currentStage?.name || '—'}</strong></p>
          </div>
          <Mini label="Manager" value={p.manager?.name || 'Unassigned'} />
          <Mini label="Open tasks" value={c.openTasks} />
          <Mini label="Open issues / delays" value={`${c.openIssues} / ${c.openDelays}`} warn={c.openIssues + c.openDelays > 0} />
        </div>
      </Card>

      {pendingApprovals > 0 && can('projects:approve', 'siteOps:approve') && (
        <button type="button" onClick={() => navigate(`/projects/${p._id}/stages`)} className="mb-5 flex w-full items-center gap-3 rounded-xl border border-warning/30 bg-amber-50 p-3.5 text-left text-sm">
          <AlertTriangle className="size-4 text-warning" /><span className="flex-1"><strong>{pendingApprovals} stage completion request{pendingApprovals > 1 ? 's' : ''}</strong> waiting for your approval.</span><span className="font-semibold text-primary">Review →</span>
        </button>
      )}

      <PillTabs className="mb-4" label="Project sections" value={tab} onChange={(t) => navigate(t === 'overview' ? `/projects/${p._id}` : `/projects/${p._id}/${t}`, { replace: true })}
        tabs={[{ id: 'overview', label: 'Overview' }, { id: 'stages', label: 'Stage tracker', count: p.stages.length }, { id: 'tasks', label: 'Work & tasks', count: c.openTasks }, { id: 'handover', label: 'Handover' }, { id: 'activity', label: 'Activity' }]} />

      {tab === 'overview' && <Overview p={p} />}
      {tab === 'stages' && <StagesTab project={p} />}
      {tab === 'tasks' && <TasksTab project={p} />}
      {tab === 'handover' && <HandoverTab project={p} />}
      {tab === 'activity' && <ActivityTab project={p} />}
      {statusOpen && <StatusDialog project={p} onOpenChange={setStatusOpen} />}
    </>
  );
}

const Mini = ({ label, value, warn }) => (
  <div><p className="text-xs font-semibold text-muted">{label}</p><p className={`mt-1 truncate font-display text-lg font-bold ${warn ? 'text-warning' : ''}`}>{value}</p></div>
);

function Overview({ p }) {
  const { can } = useAuth();
  const f = p.financials;
  const c = p.counts;
  const modules = [
    can('designs:view') && { to: `/designs/project/${p._id}`, icon: PencilRuler, label: 'House designs', value: c.designs, sub: c.designsInReview ? `${c.designsInReview} in review` : 'Floor plans & versions' },
    can('materialPlans:view', 'materialSupplies:view') && { to: can('materialPlans:view') ? `/materials/plans/${p._id}` : `/materials?tab=supply&project=${p._id}`, icon: Package, label: 'Materials', value: humanize(p.materialPlanStatus), sub: 'Plan vs actual supply' },
    can('siteOps:view') && { to: `/site/reports?project=${p._id}`, icon: HardHat, label: 'Daily site reports', value: c.reports, sub: c.upcomingVisits ? `${c.upcomingVisits} visits scheduled` : 'Daily work register' },
    can('siteOps:view') && { to: `/site/change-requests?project=${p._id}`, icon: ClipboardList, label: 'Change requests', value: c.pendingChangeRequests, sub: 'Awaiting decision' },
    can('invoices:view') && { to: `/invoices?project=${p._id}`, icon: FileText, label: 'Invoices', value: f ? money(f.billed, { compact: true }) : '—', sub: f ? `${money(f.outstanding, { compact: true })} outstanding` : '' },
    can('expenses:view') && { to: `/expenses?project=${p._id}`, icon: Receipt, label: 'Expenses', value: f ? money(f.expenses, { compact: true }) : 'Open', sub: f ? 'Approved expenses' : 'Submit & track site expenses' },
    can('documents:view') && { to: `/documents?project=${p._id}`, icon: FolderOpen, label: 'Documents', value: c.documents, sub: 'Agreements, permits, photos' },
  ].filter(Boolean);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {modules.map((m) => (
          <Link key={m.label} to={m.to} className="group rounded-[var(--radius-card)] border border-line bg-white p-4 transition-colors hover:border-primary/40">
            <div className="flex items-center gap-2 text-sm font-semibold text-muted group-hover:text-primary"><m.icon className="size-4" />{m.label}</div>
            <p className="mt-2 font-display text-xl font-bold tabular">{m.value}</p>
            <p className="text-xs text-muted">{m.sub}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Project details" />
          <div className="p-5">
            <DescriptionList items={[
              ['Customer', can('customers:view') ? <Link key="c" className="text-primary hover:underline" to={`/customers/${p.customer._id}`}>{p.customer.name} ({p.customer.code})</Link> : `${p.customer.name} (${p.customer.code})`], ['Customer phone', p.customer.phone],
              ['Site address', p.siteAddress], ['City', p.city], ['Plot area', p.plotArea], ['Plot dimensions', p.plotDimensions], ['Built-up area', p.builtUpArea], ['Floors', p.floors],
              ['Start date', date(p.startDate)], ['Expected completion', date(p.expectedCompletionDate)], p.actualCompletionDate && ['Actual completion', date(p.actualCompletionDate)],
              ['Team', p.team?.length ? p.team.map((t) => t.name).join(', ') : null],
              p.enquiry && ['From enquiry', <Link key="e" className="text-primary hover:underline" to={`/enquiries/${p.enquiry._id}`}>{p.enquiry.reference}</Link>],
            ]} />
            {p.description && <p className="mt-5 whitespace-pre-line rounded-xl bg-canvas p-4 text-sm">{p.description}</p>}
          </div>
        </Card>
        {f ? (
          <Card>
            <CardHeader title="Financial snapshot" description="Computed on the server from issued invoices, payments and approved expenses" />
            <dl className="divide-y divide-line text-sm">
              {[
                p.budget > 0 && ['Budget', p.budget],
                ['Planned material cost', f.plannedMaterialCost], ['Material supplied (value)', f.suppliedMaterialValue], ['Approved expenses', f.expenses],
                ['Approved additional work', f.approvedAdditionalWork], ['Billed', f.billed], ['Received', f.received], ['Outstanding', f.outstanding, f.outstanding > 0], ['Advance available', f.advanceAvailable],
              ].filter(Boolean).map(([k, v, warn]) => (
                <div key={k} className="flex justify-between px-5 py-2.5"><dt className="text-muted">{k}</dt><dd className={`font-semibold tabular ${warn ? 'text-warning' : ''}`}>{money(v)}</dd></div>
              ))}
            </dl>
          </Card>
        ) : (
          <Card>
            <CardHeader title="Recent activity" />
            <ul className="divide-y divide-line">{p.activity.slice(0, 8).map((a) => <li key={a._id} className="px-5 py-3 text-sm"><p>{a.message}</p><p className="text-xs text-muted">{a.actor?.name || 'System'} · {ago(a.createdAt)}</p></li>)}</ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function StatusDialog({ project: p, onOpenChange }) {
  const [to, setTo] = useState(p.allowedTransitions[0]);
  const [note, setNote] = useState('');
  const m = useApiMutation((body) => api(`/projects/${p._id}`, { method: 'PATCH', body }), { invalidate: [['project', p._id], 'projects', 'dashboard'], success: 'Project status updated', onSuccess: () => onOpenChange(false) });
  const needsNote = to === 'cancelled';
  const handoverBlocked = to === 'handed_over' && p.handover?.status !== 'completed';
  return (
    <Modal open onOpenChange={onOpenChange} title="Change project status" description={`Currently ${humanize(p.status)}. Only valid next statuses are listed.`}
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={m.isPending} disabled={(needsNote && !note.trim()) || handoverBlocked} variant={to === 'cancelled' ? 'danger' : 'primary'} onClick={() => m.mutate({ status: to, statusNote: note.trim() || undefined })}>Update status</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          {p.allowedTransitions.map((s) => (
            <label key={s} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm ${to === s ? 'border-primary bg-soft/40' : 'border-line'}`}>
              <input type="radio" name="status" className="accent-[#174C3C]" checked={to === s} onChange={() => setTo(s)} /><StatusBadge status={s} />
            </label>
          ))}
        </div>
        {handoverBlocked && <p className="rounded-lg bg-amber-50 p-3 text-sm text-warning">Complete the handover record (Handover tab) before marking the project as handed over.</p>}
        <Field label={needsNote ? 'Reason for cancellation' : 'Note (optional)'} htmlFor="st-note" required={needsNote}><Textarea id="st-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></Field>
      </div>
    </Modal>
  );
}
