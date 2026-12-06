import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Archive, ArchiveRestore, ArrowLeft, Check, CheckCircle2, FileText, LayoutGrid, MessageSquareWarning, Pencil, Send, Upload, UserCheck, X } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';
import { api, openFile, toFormData } from '@erp/lib/api';
import { Card, CardHeader, DescriptionList, Field, Input, Skeleton, Textarea } from '@erp/components/ui/primitives';
import { StatusBadge } from '@erp/components/ui/status';
import { ErrorState, NotFoundState } from '@erp/components/ui/states';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { DrawingViewer, isImage, isPdf } from '@erp/components/shared/DrawingViewer';
import { ago, date, dateTime, isoDay } from '@erp/lib/format';
import { cn, humanize } from '@erp/lib/utils';
import { APPROVAL_METHODS, CATEGORY_LABELS, DESIGN_CATEGORIES, DESIGN_FLOORS, FLOOR_LABELS } from './constants';
import { NewVersionDialog } from './UploadDesignDialog';

const ACTION_COPY = {
  submit: { title: 'Submit for review', desc: 'The project manager is notified to review this version.', label: 'Submit', note: false },
  approve: { title: 'Approve this version', desc: 'Approved versions are locked; changes need a new version.', label: 'Approve', note: false },
  reject: { title: 'Reject this version', desc: 'Explain why — the designer is notified.', label: 'Reject', note: true, danger: true },
  request_revision: { title: 'Request revision', desc: 'Describe what must change. The designer uploads a new version.', label: 'Request revision', note: true },
  archive: { title: 'Archive drawing', desc: 'Hidden from the workspace. All versions are kept and it can be restored.', label: 'Archive', note: false, danger: true },
  restore: { title: 'Restore drawing', desc: 'Returns the drawing to draft.', label: 'Restore', note: false },
};
const LOG_LABEL = { submitted: 'Submitted for review', approved: 'Approved', rejected: 'Rejected', revision_requested: 'Revision requested', archived: 'Archived', customer_approved: 'Customer approved', customer_rejected: 'Customer requested changes' };

export default function DesignDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const q = useGet(['design', id], `/designs/${id}`);
  const [versionId, setVersionId] = useState(null);
  const [fileIdx, setFileIdx] = useState(0);
  const [action, setAction] = useState(null);
  const [dialog, setDialog] = useState(null);
  useCrumb(q.data?.code);
  useEffect(() => { if (q.data) document.title = `${q.data.title} · Designs · ACW ERP`; }, [q.data]);
  useEffect(() => { setVersionId(null); setFileIdx(0); }, [q.data?.currentVersion]);

  if (q.isPending) return <div className="grid gap-5 xl:grid-cols-[1fr_360px]"><Skeleton className="h-[62vh]" /><Skeleton className="h-96" /></div>;
  if (q.error?.status === 404) return <NotFoundState message="This drawing doesn’t exist." backTo="/designs" backLabel="Back to designs" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const d = q.data;
  const current = d.versions.find((v) => v.version === d.currentVersion) || d.versions.at(-1);
  const shown = d.versions.find((v) => v._id === versionId) || current;
  const file = shown?.files?.[fileIdx] || shown?.files?.[0];
  const isCurrent = shown?._id === current?._id;
  const s = d.status;
  const actions = [
    can('designs:edit') && ['draft', 'revision_requested', 'rejected'].includes(s) && 'submit',
    can('designs:approve') && s === 'under_review' && 'approve',
    can('designs:approve') && ['under_review', 'approved'].includes(s) && 'request_revision',
    can('designs:approve') && s === 'under_review' && 'reject',
  ].filter(Boolean);
  const openRevisions = d.revisionRequests.filter((r) => !r.resolvedInVersion);
  const customerDecision = [...d.approvals].reverse().find((a) => a.version === d.currentVersion && a.action.startsWith('customer_'));

  return (
    <>
      <Link to={`/designs/project/${d.project._id}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />{d.project.name} · design workspace</Link>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2.5 text-2xl font-extrabold">{d.title}<StatusBadge status={s} /></h1>
          <p className="mt-1 text-sm text-muted">{d.code} · {CATEGORY_LABELS[d.category] || humanize(d.category)} · {FLOOR_LABELS[d.floor] || humanize(d.floor)} · current {d.currentVersion}{d.approvedVersion ? ` · approved ${d.approvedVersion}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link to={`/designs/project/${d.project._id}`}><LayoutGrid /> Workspace</Link></Button>
          {can('designs:edit') && s !== 'archived' && <Button variant="outline" size="sm" onClick={() => setDialog('edit')}><Pencil /> Details</Button>}
          {can('designs:delete') && s !== 'archived' && <Button variant="outline" size="sm" onClick={() => setAction('archive')}><Archive /> Archive</Button>}
          {can('designs:edit') && s === 'archived' && <Button variant="outline" size="sm" onClick={() => setAction('restore')}><ArchiveRestore /> Restore</Button>}
          {can('designs:edit') && s !== 'archived' && <Button size="sm" onClick={() => setDialog('version')}><Upload /> New version</Button>}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-3">
          {!isCurrent && <div role="status" className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm"><FileText className="size-4 text-muted" />Viewing <strong>{shown.version}</strong> (read-only, {humanize(shown.status)}). <button type="button" className="ml-auto font-semibold text-primary hover:underline" onClick={() => { setVersionId(null); setFileIdx(0); }}>Back to current</button></div>}
          {shown?.files?.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin" role="tablist" aria-label="Files in this version">
              {shown.files.map((f, i) => <button key={f._id} role="tab" aria-selected={i === fileIdx} type="button" onClick={() => setFileIdx(i)} className={cn('shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold', i === fileIdx ? 'border-primary bg-soft text-primary' : 'border-line bg-white text-muted')}>{f.originalName}</button>)}
            </div>
          )}
          <DrawingViewer file={file} />
          <Card>
            <CardHeader title="Versions" description="Every upload is kept. Approved versions are never overwritten." />
            <ol className="divide-y divide-line">
              {[...d.versions].reverse().map((v) => (
                <li key={v._id}>
                  <button type="button" onClick={() => { setVersionId(v._id); setFileIdx(0); }} className={cn('flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-canvas', v._id === shown?._id && 'bg-soft/40')}>
                    <span className="mt-0.5 rounded-md bg-canvas px-2 py-0.5 text-xs font-bold tabular ring-1 ring-line">{v.version}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm"><StatusBadge status={v.version === d.approvedVersion ? 'approved' : v.supersededAt ? 'superseded' : v.status} />{v.version === d.currentVersion && <span className="text-xs font-semibold text-primary">Current</span>}</span>
                      {v.notes && <span className="mt-1 block text-sm text-charcoal/80">{v.notes}</span>}
                      <span className="mt-0.5 block text-xs text-muted">{v.uploadedBy?.name || 'Team'} · {dateTime(v.uploadedAt)} · {v.files.length} file{v.files.length === 1 ? '' : 's'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Review & approval" />
            <div className="space-y-3 p-5">
              <p className="text-sm text-charcoal/80">{{
                draft: 'Draft — submit for review when the drawing is ready.', under_review: 'Waiting for internal review.', revision_requested: 'Changes requested — upload a new version, then resubmit.',
                approved: `Approved internally (${d.approvedVersion}).${customerDecision ? '' : ' Record the customer’s sign-off below.'}`, rejected: 'Rejected — upload a corrected version or resubmit.', archived: 'Archived.',
              }[s]}</p>
              {actions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {actions.map((a) => <Button key={a} size="sm" variant={a === 'approve' || a === 'submit' ? 'primary' : a === 'reject' ? 'danger' : 'outline'} onClick={() => setAction(a)}>
                    {a === 'approve' ? <Check /> : a === 'submit' ? <Send /> : a === 'reject' ? <X /> : <MessageSquareWarning />}{ACTION_COPY[a].label}</Button>)}
                </div>
              )}
              {s === 'approved' && can('designs:approve') && <Button size="sm" variant="soft" className="w-full" onClick={() => setDialog('customer')}><UserCheck /> Record customer decision</Button>}
              {customerDecision && (
                <div className={cn('rounded-xl p-3 text-sm', customerDecision.action === 'customer_approved' ? 'bg-soft/60' : 'bg-amber-50')}>
                  <p className="flex items-center gap-1.5 font-semibold">{customerDecision.action === 'customer_approved' ? <CheckCircle2 className="size-4 text-success" /> : <MessageSquareWarning className="size-4 text-warning" />}{LOG_LABEL[customerDecision.action]}</p>
                  <p className="mt-0.5 text-xs text-muted">{customerDecision.customerApproval?.approverName} · {humanize(customerDecision.customerApproval?.method)} · {date(customerDecision.customerApproval?.date)}</p>
                  {customerDecision.customerApproval?.document && <button type="button" className="mt-1 text-xs font-semibold text-primary hover:underline" onClick={() => openFile(`/files/${customerDecision.customerApproval.document}`)}>View signed document</button>}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Revision requests" description={openRevisions.length ? `${openRevisions.length} open` : 'None open'} action={s !== 'archived' && <Button size="xs" variant="soft" onClick={() => setDialog('revision')}>Add</Button>} />
            {d.revisionRequests.length ? (
              <ul className="divide-y divide-line">
                {[...d.revisionRequests].reverse().map((r) => (
                  <li key={r._id} className="px-5 py-3 text-sm">
                    <p className={r.resolvedInVersion ? 'text-muted' : ''}>{r.note}</p>
                    <p className="mt-0.5 text-xs text-muted">{r.source === 'customer' ? 'Customer' : r.requestedBy?.name || 'Team'} · {ago(r.at)} · {r.resolvedInVersion ? <span className="font-semibold text-success">Resolved in {r.resolvedInVersion}</span> : <span className="font-semibold text-warning">Open</span>}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-4 text-sm text-muted">No revision requests.</p>}
          </Card>

          <Card>
            <CardHeader title="Details" />
            <div className="p-5"><DescriptionList cols={1} items={[
              ['Project', <Link key="p" to={`/projects/${d.project._id}`} className="text-primary hover:underline">{d.project.name} ({d.project.code})</Link>],
              ['Designer', d.designer?.name], ['Scale', d.sheetSpec?.scale], ['Sheet number', d.sheetSpec?.sheetNumber], ['Description', d.description], ['Created', dateTime(d.createdAt)],
            ]} /></div>
          </Card>

          <Card>
            <CardHeader title="Approval history" />
            {d.approvals.length ? (
              <ol className="space-y-4 border-l border-line py-4 pl-4 ml-5 mr-5">
                {[...d.approvals].reverse().map((a) => (
                  <li key={a._id} className="relative">
                    <span className={cn('absolute -left-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-white', a.action.includes('approved') ? 'bg-success' : a.action.includes('reject') || a.action.includes('revision') ? 'bg-warning' : 'bg-primary')} aria-hidden />
                    <p className="text-sm font-semibold">{LOG_LABEL[a.action] || humanize(a.action)} <span className="font-normal text-muted">· {a.version}</span></p>
                    <p className="text-xs text-muted">{a.by?.name || 'Team'} · {dateTime(a.at)}</p>
                    {a.note && <p className="mt-1 rounded-lg bg-canvas px-2.5 py-1.5 text-sm">{a.note}</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="px-5 py-4 text-sm text-muted">No review activity yet.</p>}
          </Card>
        </div>
      </div>

      {action && <ActionDialog design={d} action={action} onClose={() => setAction(null)} />}
      {dialog === 'version' && <NewVersionDialog design={d} onOpenChange={() => setDialog(null)} />}
      {dialog === 'customer' && <CustomerApprovalDialog design={d} onClose={() => setDialog(null)} />}
      {dialog === 'revision' && <RevisionDialog design={d} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && <EditDesignDialog design={d} onClose={() => setDialog(null)} />}
      <span className="sr-only">{isImage(file) ? 'Image drawing' : isPdf(file) ? 'PDF drawing' : ''}</span>
    </>
  );
}

const inv = (d) => [['design', d._id], 'designs', 'design-workspace', 'dashboard', ['project', d.project._id]];

function ActionDialog({ design: d, action, onClose }) {
  const c = ACTION_COPY[action];
  const [note, setNote] = useState('');
  const m = useApiMutation(() => api(`/designs/${d._id}/actions`, { method: 'POST', body: { action, note: note.trim() || undefined } }), { invalidate: inv(d), success: `${c.label} — done`, onSuccess: onClose });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={`${c.title} · ${d.currentVersion}`} description={c.desc}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={c.danger ? 'danger' : 'primary'} disabled={c.note && !note.trim()} loading={m.isPending} onClick={() => m.mutate()}>{c.label}</Button></>}>
      <Field label={c.note ? 'Note (required)' : 'Note (optional)'} htmlFor="da-note" required={c.note}><Textarea id="da-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></Field>
    </Modal>
  );
}

function RevisionDialog({ design: d, onClose }) {
  const { can } = useAuth();
  const [note, setNote] = useState('');
  const [source, setSource] = useState('internal');
  const m = useApiMutation(() => api(`/designs/${d._id}/revision-requests`, { method: 'POST', body: { note: note.trim(), source } }), { invalidate: inv(d), success: 'Revision request added — designer notified', onSuccess: onClose });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title="Add revision request" description={can('designs:approve') ? 'As an approver, this also moves the drawing to “Revision requested”.' : 'The designer is notified.'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={note.trim().length < 3} loading={m.isPending} onClick={() => m.mutate()}>Add request</Button></>}>
      <div className="space-y-4">
        <Field label="Requested by" htmlFor="rv-src"><EnumSelect id="rv-src" options={['internal', 'customer']} labels={{ internal: 'Internal team', customer: 'Customer (recorded by staff)' }} value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        <Field label="What should change?" htmlFor="rv-note" required><Textarea id="rv-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="e.g. Customer wants a pooja room next to the kitchen" /></Field>
      </div>
    </Modal>
  );
}

function CustomerApprovalDialog({ design: d, onClose }) {
  const [v, setV] = useState({ approved: 'true', approverName: '', method: 'in_person', date: isoDay(), note: '' });
  const [file, setFile] = useState(null);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useApiMutation(() => api(`/designs/${d._id}/customer-approval`, { method: 'POST', body: toFormData(v, file ? { document: [file] } : {}) }), { invalidate: inv(d), success: 'Customer decision recorded', onSuccess: onClose });
  const rejected = v.approved === 'false';
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Customer decision · ${d.currentVersion}`} description="Customers don’t log in — staff record the decision with how and when it was given."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={v.approverName.trim().length < 2 || (rejected && !v.note.trim())} loading={m.isPending} onClick={() => m.mutate()}>Save decision</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-2 gap-2 sm:col-span-2">
          {[['true', 'Approved'], ['false', 'Requested changes']].map(([val, label]) => (
            <label key={val} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm font-semibold', v.approved === val ? 'border-primary bg-soft/40' : 'border-line')}>
              <input type="radio" name="cust" className="accent-[#174C3C]" checked={v.approved === val} onChange={() => setV((x) => ({ ...x, approved: val }))} />{label}
            </label>
          ))}
        </div>
        <Field label="Customer / approver name" htmlFor="ca-name" required><Input id="ca-name" value={v.approverName} onChange={set('approverName')} placeholder={d.project?.customer?.name || ''} /></Field>
        <Field label="How was it given?" htmlFor="ca-method"><EnumSelect id="ca-method" options={APPROVAL_METHODS} value={v.method} onChange={set('method')} /></Field>
        <Field label="Date" htmlFor="ca-date"><Input id="ca-date" type="date" max={isoDay()} value={v.date} onChange={set('date')} /></Field>
        <Field label="Signed document / screenshot" htmlFor="ca-doc" hint="Optional · PDF or image"><input id="ca-doc" type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary" /></Field>
        <Field label={rejected ? 'Requested changes (required)' : 'Note'} htmlFor="ca-note" required={rejected} className="sm:col-span-2"><Textarea id="ca-note" rows={3} value={v.note} onChange={set('note')} maxLength={2000} /></Field>
      </div>
    </Modal>
  );
}

function EditDesignDialog({ design: d, onClose }) {
  const [v, setV] = useState({ title: d.title, category: d.category, floor: d.floor, designer: d.designer?._id || '', scale: d.sheetSpec?.scale || '', sheetNumber: d.sheetSpec?.sheetNumber || '', description: d.description || '' });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const locked = d.status === 'approved';
  const m = useApiMutation((body) => api(`/designs/${d._id}`, { method: 'PATCH', body }), { invalidate: inv(d), success: 'Drawing details updated', onSuccess: onClose });
  const save = () => { const body = { ...v }; if (locked) { delete body.category; delete body.floor; } m.mutate(body); };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Drawing details" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={v.title.trim().length < 2} loading={m.isPending} onClick={save}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="ed-title" required className="sm:col-span-2"><Input id="ed-title" value={v.title} onChange={set('title')} /></Field>
        <Field label="Category" htmlFor="ed-cat" hint={locked ? 'Locked while approved' : undefined}><EnumSelect id="ed-cat" disabled={locked} options={DESIGN_CATEGORIES} labels={CATEGORY_LABELS} value={v.category} onChange={set('category')} /></Field>
        <Field label="Floor" htmlFor="ed-floor" hint={locked ? 'Locked while approved' : undefined}><EnumSelect id="ed-floor" disabled={locked} options={DESIGN_FLOORS} labels={FLOOR_LABELS} value={v.floor} onChange={set('floor')} /></Field>
        <Field label="Designer" htmlFor="ed-des"><UserSelect id="ed-des" placeholder="Unassigned" value={v.designer} onChange={set('designer')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Scale" htmlFor="ed-scale"><Input id="ed-scale" value={v.scale} onChange={set('scale')} /></Field>
          <Field label="Sheet no." htmlFor="ed-sheet"><Input id="ed-sheet" value={v.sheetNumber} onChange={set('sheetNumber')} /></Field>
        </div>
        <Field label="Description" htmlFor="ed-desc" className="sm:col-span-2"><Textarea id="ed-desc" rows={3} value={v.description} onChange={set('description')} /></Field>
      </div>
    </Modal>
  );
}
