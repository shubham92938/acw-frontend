import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, ArrowLeft, Building2, Mail, MapPin, MessageCircle, Paperclip, Pencil, Phone, Plus } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';
import { api, openFile } from '@erp/lib/api';
import { Avatar, Card, CardHeader, DescriptionList, Skeleton } from '@erp/components/ui/primitives';
import { KpiCard, PillTabs } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState, ErrorState, NotFoundState } from '@erp/components/ui/states';
import { ConfirmDialog } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { LedgerTable } from '@erp/components/shared/LedgerTable';
import { ago, date, dateTime, money } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';
import { CustomerFormDialog } from './CustomerForm';

export default function CustomerDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'overview';
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const q = useGet(['customer', id], `/customers/${id}`);
  useCrumb(q.data?.name);
  useEffect(() => { if (q.data) document.title = `${q.data.name} · Customers · ACW ERP`; }, [q.data]);
  const archive = useApiMutation((force) => api(`/customers/${id}/archive`, { method: 'POST', body: force ? { force: true } : {} }), {
    invalidate: ['customers', ['customer', id]], success: (c) => (c.status === 'archived' ? 'Customer archived' : 'Customer restored'), onSuccess: () => setArchiving(false),
  });

  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-16 w-96" /><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;
  if (q.error?.status === 404) return <NotFoundState message="This customer doesn’t exist." backTo="/customers" backLabel="Back to customers" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const c = q.data;
  const f = c.financials;
  const wa = c.phone?.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');
  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'projects', label: 'Projects', count: c.projects.length },
    can('ledger:view') && { id: 'ledger', label: 'Ledger' },
    c.estimates && { id: 'estimates', label: 'Estimates', count: c.estimates.length },
    c.communications && { id: 'communication', label: 'Communication' },
    c.documents && { id: 'documents', label: 'Documents', count: c.documents.length },
  ].filter(Boolean);
  const addr = [c.address?.line1, c.address?.city, c.address?.state, c.address?.pincode].filter(Boolean).join(', ');

  return (
    <>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />Customers</Link>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={c.name} className="size-14 text-base" />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold">{c.name}<StatusBadge status={c.status} /></h1>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted"><span>{c.code}</span><span className="inline-flex items-center gap-1"><Phone className="size-3.5" />{c.phone}</span>{c.email && <span className="inline-flex items-center gap-1"><Mail className="size-3.5" />{c.email}</span>}{c.address?.city && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{c.address.city}</span>}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><a href={`tel:${c.phone}`}><Phone /> Call</a></Button>
          {wa && <Button asChild variant="outline" size="sm"><a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>}
          {can('customers:edit') && <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil /> Edit</Button>}
          {can('customers:delete') && <Button variant="outline" size="sm" onClick={() => (c.status === 'archived' ? archive.mutate(false) : setArchiving(true))}>{c.status === 'archived' ? <><ArchiveRestore /> Restore</> : <><Archive /> Archive</>}</Button>}
          {can('projects:create') && c.status !== 'archived' && <Button size="sm" onClick={() => navigate(`/projects/new?customer=${c._id}`)}><Plus /> New project</Button>}
        </div>
      </div>

      {f && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Total billed" value={money(f.billed, { compact: true })} sub={f.credited ? `${money(f.credited, { compact: true })} credited` : 'Issued invoices'} />
          <KpiCard label="Received" value={money(f.received, { compact: true })} sub="Recorded payments" />
          <KpiCard label="Outstanding" value={money(f.outstanding, { compact: true })} tone={f.outstanding > 0 ? 'warning' : undefined} sub="Across open invoices" />
          <KpiCard label="Advance available" value={money(f.advanceAvailable, { compact: true })} sub="Unallocated payments" />
        </div>
      )}

      <PillTabs className="mb-4" label="Customer sections" value={tab} onChange={(t) => setSp({ tab: t }, { replace: true })} tabs={tabs} />

      {tab === 'overview' && (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Customer details" />
            <div className="p-5">
              <DescriptionList items={[
                ['Mobile', c.phone], ['Alternate phone', c.alternatePhone], ['Email', c.email], ['GSTIN', c.gstin], ['Address', addr],
                ['Source', humanize(c.source)], ['Relationship manager', c.assignedManager?.name],
                ['From enquiry', c.enquiry ? <Link className="text-primary hover:underline" to={`/enquiries/${c.enquiry._id}`}>{c.enquiry.reference}</Link> : null],
                f && ['Opening balance', `${money(c.openingBalance)}${c.openingBalanceDate ? ` as of ${date(c.openingBalanceDate)}` : ''}`],
                ['Customer since', date(c.createdAt)],
              ]} />
              {c.notes && <div className="mt-5 whitespace-pre-line rounded-xl bg-canvas p-4 text-sm">{c.notes}</div>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Projects" action={<button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setSp({ tab: 'projects' })}>View all</button>} />
            <ProjectList projects={c.projects.slice(0, 5)} finance={Boolean(f)} />
          </Card>
        </div>
      )}
      {tab === 'projects' && <Card><ProjectList projects={c.projects} finance={Boolean(f)} /></Card>}
      {tab === 'ledger' && <Card className="overflow-hidden"><LedgerTable customerId={c._id} /></Card>}
      {tab === 'estimates' && (
        <Card>
          {c.estimates.length ? (
            <ul className="divide-y divide-line">{c.estimates.map((e) => <li key={e._id}><Link to={`/estimates/${e._id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-canvas"><span className="min-w-0 flex-1"><span className="block font-semibold">{e.number} · {e.title}</span><span className="text-xs text-muted">{date(e.createdAt)}</span></span><span className="font-semibold tabular">{money(e.total)}</span><StatusBadge status={e.status} /></Link></li>)}</ul>
          ) : <EmptyState title="No estimates" description="Estimates and quotations prepared for this customer appear here." action={can('estimates:create') && <Button size="sm" onClick={() => navigate(`/estimates/new?customer=${c._id}`)}><Plus /> New estimate</Button>} />}
        </Card>
      )}
      {tab === 'communication' && (
        <Card>
          {c.communications.length ? (
            <ul className="divide-y divide-line">{c.communications.map((m) => <li key={m._id} className="flex gap-3 px-5 py-3.5"><MessageCircle className="mt-0.5 size-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{humanize(m.channel)} · {humanize(m.direction || 'outbound')} <StatusBadge status={m.status} className="ml-1" /></p><p className="mt-0.5 line-clamp-2 text-sm text-charcoal/80">{m.message || m.subject || m.templateName}</p><p className="mt-1 text-xs text-muted">{m.sentBy?.name ? `${m.sentBy.name} · ` : ''}{dateTime(m.createdAt)}</p></div></li>)}</ul>
          ) : <EmptyState icon={MessageCircle} title="No communication logged" description="Calls, WhatsApp messages and emails logged for this customer appear here." />}
        </Card>
      )}
      {tab === 'documents' && (
        <Card>
          {c.documents.length ? (
            <ul className="divide-y divide-line">{c.documents.map((d) => <li key={d._id}><button type="button" onClick={() => openFile(`/files/${d._id}`)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-canvas"><Paperclip className="size-4 text-primary" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{d.originalName}</span><span className="text-xs text-muted">{humanize(d.category)} · {ago(d.createdAt)}</span></span></button></li>)}</ul>
          ) : <EmptyState icon={Paperclip} title="No documents" description="Agreements, ID proofs and other files linked to this customer appear here." />}
        </Card>
      )}

      {editing && <CustomerFormDialog open onOpenChange={setEditing} customer={c} />}
      <ConfirmDialog open={archiving} onOpenChange={setArchiving} title={`Archive ${c.name}?`} confirmLabel="Archive" loading={archive.isPending}
        description="Archived customers are hidden from lists and pickers. Their projects, invoices and ledger are kept and the customer can be restored at any time."
        onConfirm={() => archive.mutate(false)} />
    </>
  );
}

function ProjectList({ projects, finance }) {
  if (!projects.length) return <EmptyState compact icon={Building2} title="No projects yet" />;
  return (
    <ul className="divide-y divide-line">
      {projects.map((p) => (
        <li key={p._id}>
          <Link to={`/projects/${p._id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-canvas">
            <Building2 className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="text-xs text-muted">{p.code} · {humanize(p.projectType)}{p.city ? ` · ${p.city}` : ''}</span></span>
            {finance && p.budget > 0 && <span className="hidden text-sm tabular text-muted sm:block">{money(p.budget, { compact: true })}</span>}
            <StatusBadge status={p.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
