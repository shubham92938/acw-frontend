import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowRight, CalendarClock, CheckSquare, ClipboardCheck, Inbox, Plus } from 'lucide-react';
import { useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { Card, CardHeader, Progress } from '@erp/components/ui/primitives';
import { KpiCard, PageHeader } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState, ErrorState, PageLoader } from '@erp/components/ui/states';
import { Button } from '@erp/components/ui/button';
import { DataTable } from '@erp/components/ui/data-table';
import { ago, date, dateTime, money } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';

const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleString('en-IN', { month: 'short' });

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
      <p className="mb-1 font-semibold">{monthLabel(label)}</p>
      {payload.map((p) => <p key={p.dataKey} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}: <strong className="tabular">{money(p.value, { whole: true })}</strong></p>)}
    </div>
  );
}

export default function Dashboard() {
  const { user, can } = useAuth();
  const navigate = useNavigate();
  const q = useGet('dashboard', '/dashboard', { refetchInterval: 120_000 });
  useEffect(() => { document.title = 'Dashboard · ACW ERP'; }, []);
  if (q.isPending) return <PageLoader />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const d = q.data;
  const f = d.finance;
  const c = d.projects.counts || {};
  const preActive = (c.planning || 0) + (c.design || 0) + (c.quotation || 0) + (c.approved || 0);
  const approvals = Object.entries(d.approvals || {}).filter(([, n]) => n > 0);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const columns = [
    { id: 'name', header: 'Project', cell: (p) => <div><p className="font-semibold">{p.name}</p><p className="text-xs text-muted">{p.code}</p></div> },
    { id: 'customer', header: 'Customer', cell: (p) => p.customer?.name || '—' },
    { id: 'progress', header: 'Progress', cell: (p) => <div className="w-28"><Progress value={p.progress} /><p className="mt-1 text-xs text-muted tabular">{p.progress}%</p></div> },
    { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    { id: 'expectedCompletionDate', header: 'Target', cell: (p) => <span className="text-muted">{date(p.expectedCompletionDate)}</span> },
  ];

  return (
    <>
      <PageHeader
        title={`${greet}, ${user?.name?.split(' ')[0] || ''}`}
        description={`${date(new Date(), 'EEEE, dd MMMM yyyy')} · Overview of projects, sites and finances`}
        actions={can('projects:create') && <Button onClick={() => navigate('/projects/new')}><Plus /> New project</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Active projects" value={d.projects.active} sub={<span><StatusBadge status="in_progress" label={`${d.projects.active} in progress`} /> <span className="ml-1">{preActive} in pre-construction</span></span>} />
        {d.newEnquiryCount !== null && <KpiCard label="New enquiries" value={d.newEnquiryCount} sub={<Link to="/enquiries?status=new" className="font-semibold text-primary hover:underline">Open inbox →</Link>} />}
        {f ? (
          <>
            <KpiCard label="Outstanding receivables" value={money(f.outstanding, { compact: true })} tone={f.overdue > 0 ? 'warning' : undefined} sub={`${f.openInvoices} open invoice${f.openInvoices === 1 ? '' : 's'} · ${money(f.overdue, { compact: true })} overdue`} />
            <KpiCard label="Collected this month" value={money(f.collectedThisMonth, { compact: true })} sub={`Billed ${money(f.billedThisMonth, { compact: true })} · Expenses ${money(f.expensesThisMonth, { compact: true })}`} />
          </>
        ) : (
          <>
            <KpiCard label="Open site issues" value={d.site.openIssues} tone={d.site.openIssues ? 'warning' : undefined} sub={<Link to="/site/issues" className="font-semibold text-primary hover:underline">View issues →</Link>} />
            <KpiCard label="Open delays" value={d.site.openDelays} sub={<Link to="/site/delays" className="font-semibold text-primary hover:underline">Delay tracker →</Link>} />
          </>
        )}
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title="Active projects & site progress" description="Average stage progress across current projects" action={<Button asChild variant="soft" size="sm"><Link to="/projects">View all {d.projects.total} <ArrowRight /></Link></Button>} />
          <DataTable columns={columns} data={d.projects.list} onRowClick={(p) => navigate(`/projects/${p._id}`)} dense
            empty={<EmptyState compact title="No active projects" description="Projects in planning, design or construction will appear here." action={can('projects:create') && <Button size="sm" onClick={() => navigate('/projects/new')}><Plus /> Create project</Button>} />}
            mobileCard={(p) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-muted">{p.customer?.name}</p><Progress value={p.progress} className="mt-2" /></div><StatusBadge status={p.status} /></div>} />
        </Card>

        {f ? (
          <Card>
            <CardHeader title="Collections vs expenses" description="Last 6 months · approved expenses" />
            <div className="h-64 px-2 py-4">
              {f.cashflow.some((m) => m.collected || m.expenses) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={f.cashflow} barGap={4} margin={{ left: 0, right: 8, top: 4 }}>
                    <CartesianGrid vertical={false} stroke="#E5E9E5" />
                    <XAxis dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} fontSize={11} stroke="#6B746F" />
                    <YAxis tickFormatter={(v) => money(v, { compact: true })} tickLine={false} axisLine={false} fontSize={11} stroke="#6B746F" width={64} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F6F7F4' }} />
                    <Bar dataKey="collected" name="Collected" fill="#174C3C" radius={[4, 4, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="expenses" name="Expenses" fill="#B9D8C8" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <EmptyState compact title="No transactions yet" description="Payments and approved expenses will be charted here." />}
            </div>
          </Card>
        ) : (
          <Card>
            <CardHeader title="My tasks" />
            <TaskList tasks={d.myTasks} />
          </Card>
        )}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Pending approvals" description="Items waiting for your decision" />
          {approvals.length ? (
            <ul className="divide-y divide-line">
              {approvals.map(([k, n]) => {
                const meta = { dprs: ['Daily site reports', '/site/reports?status=submitted'], designs: ['Designs under review', '/designs?status=under_review'], expenses: ['Expenses pending', '/expenses?status=pending'], completions: ['Stage / task completions', '/projects?approvals=1'] }[k];
                return <li key={k}><Link to={meta[1]} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><ClipboardCheck className="size-4 text-primary" /><span className="flex-1 text-sm font-medium">{meta[0]}</span><span className="rounded-full bg-amber-50 px-2 text-xs font-bold text-warning tabular">{n}</span></Link></li>;
              })}
            </ul>
          ) : <EmptyState compact icon={CheckSquare} title="Nothing to approve" />}
        </Card>

        <Card>
          <CardHeader title="Upcoming site visits" description="Next 7 days" />
          {d.upcomingVisits.length ? (
            <ul className="divide-y divide-line">
              {d.upcomingVisits.map((v) => <li key={v._id}><Link to={`/site/visits/${v._id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><CalendarClock className="size-4 text-primary" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{v.project?.name}</span><span className="block text-xs text-muted">{v.visitor?.name || humanize(v.purpose)}</span></span><span className="text-xs font-semibold tabular">{dateTime(v.scheduledAt)}</span></Link></li>)}
            </ul>
          ) : <EmptyState compact icon={CalendarClock} title="No visits scheduled" />}
        </Card>

        {d.enquiries?.length > 0 || d.newEnquiryCount !== null ? (
          <Card>
            <CardHeader title="Recent website enquiries" action={<Link to="/enquiries" className="text-xs font-semibold text-primary hover:underline">Inbox</Link>} />
            {d.enquiries.length ? (
              <ul className="divide-y divide-line">
                {d.enquiries.map((e) => <li key={e._id}><Link to={`/enquiries/${e._id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><Inbox className="size-4 text-primary" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{e.name}</span><span className="block truncate text-xs text-muted">{e.reference} · {e.service || 'General enquiry'}</span></span><span className="text-xs text-muted">{ago(e.submittedAt)}</span></Link></li>)}
              </ul>
            ) : <EmptyState compact icon={Inbox} title="No new enquiries" description="Quote requests from the website will appear here instantly." />}
          </Card>
        ) : f ? (
          <Card><CardHeader title="My tasks" /><TaskList tasks={d.myTasks} /></Card>
        ) : null}
      </div>

      {f && (f.overdueInvoices.length > 0 || f.dueSoon.length > 0) && (
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <InvoiceList title="Overdue invoices" items={f.overdueInvoices} tone="danger" />
          <InvoiceList title="Due in the next 7 days" items={f.dueSoon} />
        </div>
      )}

      <Card className="mt-5">
        <CardHeader title="Recent activity" />
        {d.recentActivity.length ? (
          <ul className="divide-y divide-line">
            {d.recentActivity.map((a) => <li key={a._id} className="flex gap-3 px-5 py-3 text-sm"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" /><span className="min-w-0 flex-1">{a.actorName && a.summary?.startsWith(a.actorName) ? <span className="text-charcoal/80"><strong className="font-semibold text-charcoal">{a.actorName}</strong>{a.summary.slice(a.actorName.length)}</span> : <><strong className="font-semibold">{a.actorName || 'System'}</strong> <span className="text-charcoal/80">{a.summary}</span></>}</span><span className="shrink-0 text-xs text-muted">{ago(a.createdAt)}</span></li>)}
          </ul>
        ) : <EmptyState compact title="No activity yet" />}
      </Card>
    </>
  );
}

function TaskList({ tasks }) {
  if (!tasks?.length) return <EmptyState compact icon={CheckSquare} title="No open tasks assigned to you" />;
  return (
    <ul className="divide-y divide-line">
      {tasks.map((t) => <li key={t._id}><Link to={`/projects/${t.project?._id}/tasks`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><CheckSquare className="size-4 text-primary" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{t.title}</span><span className="block truncate text-xs text-muted">{t.project?.name}</span></span><span className="text-xs text-muted">{date(t.dueDate)}</span></Link></li>)}
    </ul>
  );
}

function InvoiceList({ title, items, tone }) {
  return (
    <Card>
      <CardHeader title={<span className="inline-flex items-center gap-2">{tone === 'danger' && <AlertTriangle className="size-4 text-danger" />}{title}</span>} />
      {items.length ? (
        <ul className="divide-y divide-line">
          {items.map((i) => <li key={i._id}><Link to={`/invoices/${i._id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{i.number}</span><span className="block truncate text-xs text-muted">{i.customerSnapshot?.name}</span></span><span className="text-right"><span className="block text-sm font-semibold tabular">{money(i.outstanding)}</span><span className={`block text-xs ${tone === 'danger' ? 'text-danger' : 'text-muted'}`}>Due {date(i.dueDate)}</span></span></Link></li>)}
        </ul>
      ) : <EmptyState compact title="None" />}
    </Card>
  );
}
