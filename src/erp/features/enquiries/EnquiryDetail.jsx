import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Building2, Mail, MessageCircle, Paperclip, Phone, UserCheck } from 'lucide-react';
import { useGet, useApiMutation } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile } from '@erp/lib/api';
import { Card, CardHeader, DescriptionList, Field, Textarea, Avatar, Skeleton } from '@erp/components/ui/primitives';
import { PageHeader } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { ErrorState, NotFoundState } from '@erp/components/ui/states';
import { Button } from '@erp/components/ui/button';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { ago, dateTime } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';
import { ENQUIRY_STATUSES, STATUS_LABELS } from './constants';
import { ConvertEnquiryDialog } from './ConvertEnquiryDialog';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';

export default function EnquiryDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const navigate = useNavigate();
  const q = useGet(['enquiry', id], `/enquiries/${id}`);
  const [note, setNote] = useState('');
  const [converting, setConverting] = useState(false);
  useCrumb(q.data?.reference);
  useEffect(() => { if (q.data) document.title = `${q.data.reference} · Enquiries · ACW ERP`; }, [q.data]);
  const inv = ['enquiries', ['enquiry', id], 'dashboard', 'enquiry-count'];
  const update = useApiMutation((body) => api(`/enquiries/${id}`, { method: 'PATCH', body }), { invalidate: inv, success: 'Enquiry updated' });
  const addNote = useApiMutation((text) => api(`/enquiries/${id}/notes`, { method: 'POST', body: { text } }), { invalidate: [['enquiry', id]], success: 'Note added', onSuccess: () => setNote('') });

  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-64" /></div>;
  if (q.error?.status === 404) return <NotFoundState message="This enquiry doesn’t exist or was removed." backTo="/enquiries" backLabel="Back to enquiries" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const e = q.data;
  const editable = can('enquiries:edit');
  const wa = e.phone?.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1');

  return (
    <>
      <Link to="/enquiries" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />Enquiries</Link>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">{e.name}<StatusBadge status={e.status} label={STATUS_LABELS[e.status]} /></span>}
        description={`${e.reference} · received ${dateTime(e.submittedAt)} via ${humanize(e.source)}`}
        actions={<>
          <Button asChild variant="outline"><a href={`tel:${e.phone}`}><Phone /> Call</a></Button>
          {wa && <Button asChild variant="outline"><a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>}
          {!e.customer && can('customers:create') && e.status !== 'spam' && <Button onClick={() => setConverting(true)}><UserCheck /> Convert to customer</Button>}
        </>} />

      {e.duplicates?.length > 0 && (
        <div role="status" className="mb-5 flex gap-3 rounded-xl border border-warning/30 bg-amber-50 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />
          <div>
            <p className="font-semibold">Possible existing customer</p>
            <p className="mt-0.5 text-charcoal/80">The phone number or email matches {e.duplicates.map((d, i) => <span key={d._id}>{i > 0 && ', '}<Link className="font-semibold text-primary hover:underline" to={`/customers/${d._id}`}>{d.name} ({d.code})</Link></span>)}. You can link this enquiry to that customer when converting.</p>
          </div>
        </div>
      )}
      {e.customer && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-primary/20 bg-soft/50 p-4 text-sm">
          <UserCheck className="size-5 text-primary" />
          <span>Converted {e.convertedAt && ago(e.convertedAt)} to customer <Link to={`/customers/${e.customer._id}`} className="font-semibold text-primary hover:underline">{e.customer.name} ({e.customer.code})</Link></span>
          {e.project && <span className="inline-flex items-center gap-1">· <Building2 className="size-4 text-primary" />project <Link to={`/projects/${e.project._id}`} className="font-semibold text-primary hover:underline">{e.project.code}</Link></span>}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Requirement" />
            <div className="p-5">
              <DescriptionList items={[
                ['Service', e.service || e.services?.join(', ')], ['Project type', e.projectType && humanize(e.projectType)], ['Location', e.location], ['Plot size', e.plotSize],
                ['Budget range', e.budgetRange], ['Preferred contact', humanize(e.preferredContact)], e.subject && ['Subject', e.subject], e.referenceItem && ['Enquired about', e.referenceItem],
                e.sourcePage && ['Submitted from', e.sourcePage],
              ]} />
              {e.description && <div className="mt-5 rounded-xl bg-canvas p-4 text-sm leading-relaxed whitespace-pre-line">{e.description}</div>}
              {e.attachments?.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Attachments</p>
                  <ul className="flex flex-wrap gap-2">{e.attachments.map((f) => <li key={f._id}><button type="button" onClick={() => openFile(`/files/${f._id}`)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-canvas"><Paperclip className="size-3.5" />{f.originalName}</button></li>)}</ul>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Follow-up notes" description="Internal notes — never visible to the customer" />
            {editable && (
              <form className="border-b border-line p-5" onSubmit={(ev) => { ev.preventDefault(); if (note.trim()) addNote.mutate(note.trim()); }}>
                <Field label="Add a note" htmlFor="note"><Textarea id="note" rows={3} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Called the customer, site visit planned for Saturday…" maxLength={2000} /></Field>
                <div className="mt-3 flex justify-end"><Button type="submit" size="sm" loading={addNote.isPending} disabled={!note.trim()}>Add note</Button></div>
              </form>
            )}
            {e.notes?.length ? (
              <ol className="divide-y divide-line">
                {[...e.notes].reverse().map((n) => (
                  <li key={n._id} className="flex gap-3 px-5 py-4">
                    <Avatar name={n.by?.name} className="size-8 text-xs" />
                    <div className="min-w-0 flex-1"><p className="text-sm"><strong>{n.by?.name || 'Team member'}</strong> <span className="text-xs text-muted">· {ago(n.at)}</span></p><p className="mt-1 whitespace-pre-line text-sm text-charcoal/85">{n.text}</p></div>
                  </li>
                ))}
              </ol>
            ) : <p className="px-5 py-6 text-sm text-muted">No notes yet.</p>}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Contact" />
            <ul className="space-y-3 p-5 text-sm">
              <li className="flex items-center gap-2.5"><Phone className="size-4 text-muted" /><a className="font-medium hover:text-primary" href={`tel:${e.phone}`}>{e.phone}</a></li>
              {e.email && <li className="flex items-center gap-2.5"><Mail className="size-4 text-muted" /><a className="truncate font-medium hover:text-primary" href={`mailto:${e.email}`}>{e.email}</a></li>}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Pipeline" />
            <div className="space-y-4 p-5">
              <Field label="Status" htmlFor="status">
                <EnumSelect id="status" disabled={!editable || update.isPending} value={e.status} labels={STATUS_LABELS}
                  options={ENQUIRY_STATUSES.filter((s) => s !== 'converted' || e.customer)} onChange={(ev) => update.mutate({ status: ev.target.value })} />
              </Field>
              <Field label="Assigned to" htmlFor="assign">
                <UserSelect id="assign" disabled={!editable || update.isPending} value={e.assignedTo?._id || ''} onChange={(ev) => update.mutate({ assignedTo: ev.target.value || null })} />
              </Field>
              {!editable && <p className="text-xs text-muted">You have view-only access to enquiries.</p>}
            </div>
          </Card>
        </div>
      </div>
      {converting && <ConvertEnquiryDialog enquiry={e} open onOpenChange={setConverting} onDone={(r) => navigate(r.project ? `/projects/${r.project._id}` : `/customers/${r.customer._id}`)} />}
    </>
  );
}
