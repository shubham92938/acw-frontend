import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCircle2, Circle, Clock, History, Image as ImageIcon, Pause, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile, toFormData } from '@erp/lib/api';
import { Card, Field, Input, Progress, Skeleton, Textarea } from '@erp/components/ui/primitives';
import { StatusBadge } from '@erp/components/ui/status';
import { ConfirmDialog, Drawer, Modal } from '@erp/components/ui/dialog';
import { EmptyState, ErrorState } from '@erp/components/ui/states';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { ago, date, dateTime, isoDay } from '@erp/lib/format';
import { cn, humanize } from '@erp/lib/utils';
import { STAGE_STATUSES } from '../constants';

const ICON = { completed: CheckCircle2, in_progress: Clock, completion_requested: Send, on_hold: Pause, not_started: Circle };
const TONE = { completed: 'bg-success text-white', in_progress: 'bg-primary text-white', completion_requested: 'bg-warning text-white', on_hold: 'bg-line text-muted', not_started: 'bg-white text-muted ring-1 ring-line' };

/** Stage tracker: 16 default stages + custom ones, with progress, approvals and full history. */
export function StagesTab({ project }) {
  const { can } = useAuth();
  const q = useGet(['stages', project._id], `/projects/${project._id}/stages`);
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [requesting, setRequesting] = useState(null);
  const [deciding, setDeciding] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const inv = [['stages', project._id], ['project', project._id], 'projects', 'dashboard'];
  const reorder = useApiMutation((order) => api(`/projects/${project._id}/stages/reorder`, { method: 'PUT', body: { order } }), { invalidate: inv, silent: true });
  const del = useApiMutation((sid) => api(`/projects/${project._id}/stages/${sid}`, { method: 'DELETE' }), { invalidate: inv, success: 'Stage removed', onSuccess: () => setDeleting(null) });

  if (q.isPending) return <div className="space-y-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20" />)}</div>;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const stages = q.data;
  const canEdit = can('projects:edit', 'siteOps:edit');
  const canStructure = can('projects:edit');
  const canApprove = can('projects:approve', 'siteOps:approve');
  const canRequest = can('siteOps:create', 'projects:edit');
  const move = (i, dir) => { const ids = stages.map((s) => s._id); [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]]; reorder.mutate(ids); };
  const done = stages.filter((s) => s.status === 'completed').length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted"><strong className="text-charcoal">{done}</strong> of {stages.length} stages completed</p>
        {canStructure && <Button size="sm" variant="soft" className="ml-auto" onClick={() => setAdding(true)}><Plus /> Add custom stage</Button>}
      </div>
      {!stages.length ? <Card><EmptyState title="No stages" description="Add the construction stages for this project." /></Card> : (
        <Card className="overflow-hidden">
          <ol className="relative">
            {stages.map((s, i) => {
              const Icon = ICON[s.status] || Circle;
              const late = s.plannedEnd && new Date(s.plannedEnd) < new Date() && s.status !== 'completed';
              return (
                <li key={s._id} className={cn('relative flex gap-4 border-b border-line px-4 py-4 last:border-0 sm:px-5', s.status === 'completion_requested' && 'bg-amber-50/50')}>
                  {i < stages.length - 1 && <span className="absolute bottom-0 left-[33px] top-12 w-px bg-line sm:left-[37px]" aria-hidden />}
                  <span className={cn('relative z-10 grid size-9 shrink-0 place-items-center rounded-full', TONE[s.status])}><Icon className="size-4" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold"><span className="mr-1.5 text-xs text-muted tabular">{String(i + 1).padStart(2, '0')}</span>{s.name}</p>
                      <StatusBadge status={s.status} />
                      {late && <span className="text-xs font-semibold text-danger">Behind plan</span>}
                    </div>
                    <div className="mt-2 flex items-center gap-3"><Progress value={s.progress} className="max-w-xs" tone={late ? 'warning' : 'primary'} /><span className="text-xs font-semibold tabular">{s.progress}%</span></div>
                    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
                      <span>Planned {date(s.plannedStart, 'dd MMM')} – {date(s.plannedEnd, 'dd MMM yy')}</span>
                      {(s.actualStart || s.actualEnd) && <span>Actual {date(s.actualStart, 'dd MMM')} – {s.actualEnd ? date(s.actualEnd, 'dd MMM yy') : 'ongoing'}</span>}
                      {s.responsible?.length > 0 && <span>Responsible: {s.responsible.map((r) => r.name).join(', ')}</span>}
                      {s.approvedBy && <span>Approved by {s.approvedBy.name}{s.approvedAt ? ` · ${date(s.approvedAt)}` : ''}</span>}
                    </p>
                    {s.status === 'completion_requested' && (
                      <div className="mt-3 rounded-xl border border-warning/30 bg-white p-3 text-sm">
                        <p><strong>{s.completionRequest?.by?.name || 'Site team'}</strong> requested completion {ago(s.completionRequest?.at)}</p>
                        {s.completionRequest?.note && <p className="mt-1 text-charcoal/80">“{s.completionRequest.note}”</p>}
                        {s.photos?.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{s.photos.map((ph, k) => <button key={ph} type="button" onClick={() => openFile(`/files/${ph}`)} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs hover:bg-canvas"><ImageIcon className="size-3" />Photo {k + 1}</button>)}</div>}
                        {canApprove && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => setDeciding({ stage: s, approve: true })}><Check /> Approve</Button><Button size="sm" variant="outline" onClick={() => setDeciding({ stage: s, approve: false })}><X /> Return for rework</Button></div>}
                      </div>
                    )}
                    {s.notes && <p className="mt-2 text-sm text-charcoal/80">{s.notes}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-start">
                    {canRequest && !['completed', 'completion_requested'].includes(s.status) && !canApprove && <Button size="xs" variant="soft" onClick={() => setRequesting(s)}><Send /> Request completion</Button>}
                    {canEdit && <Button size="icon" variant="ghost" aria-label={`Update ${s.name}`} onClick={() => setEditing(s)}><Pencil /></Button>}
                    <Button size="icon" variant="ghost" aria-label={`History of ${s.name}`} onClick={() => setHistoryOf(s)}><History /></Button>
                    {canStructure && (
                      <div className="hidden flex-col sm:flex">
                        <button type="button" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)} className="rounded p-0.5 text-muted hover:bg-canvas disabled:opacity-30" aria-label="Move up"><ArrowUp className="size-3.5" /></button>
                        <button type="button" disabled={i === stages.length - 1 || reorder.isPending} onClick={() => move(i, 1)} className="rounded p-0.5 text-muted hover:bg-canvas disabled:opacity-30" aria-label="Move down"><ArrowDown className="size-3.5" /></button>
                      </div>
                    )}
                    {canStructure && s.status === 'not_started' && !s.progress && <Button size="icon" variant="ghost" aria-label={`Remove ${s.name}`} onClick={() => setDeleting(s)}><Trash2 className="text-danger" /></Button>}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
      {(editing || adding) && <StageDrawer project={project} stage={editing} canApprove={canApprove} canStructure={canStructure} onClose={() => { setEditing(null); setAdding(false); }} invalidate={inv} />}
      {requesting && <RequestCompletionDialog path={`/projects/${project._id}/stages/${requesting._id}/request-completion`} title={`Request completion · ${requesting.name}`} invalidate={inv} onClose={() => setRequesting(null)} />}
      {deciding && <DecisionDialog path={`/projects/${project._id}/stages/${deciding.stage._id}/decision`} name={deciding.stage.name} approve={deciding.approve} invalidate={inv} onClose={() => setDeciding(null)} />}
      {historyOf && <HistoryDrawer title={historyOf.name} history={historyOf.history} onClose={() => setHistoryOf(null)} />}
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)} title={`Remove “${deleting?.name}”?`} description="Only stages that haven’t started can be removed." confirmLabel="Remove stage" loading={del.isPending} onConfirm={() => del.mutate(deleting._id)} />
    </>
  );
}

function StageDrawer({ project, stage, canApprove, canStructure, onClose, invalidate }) {
  const [v, setV] = useState({
    name: stage?.name || '', description: stage?.description || '', status: stage?.status || 'not_started', progress: stage?.progress ?? 0,
    plannedStart: stage?.plannedStart ? isoDay(stage.plannedStart) : '', plannedEnd: stage?.plannedEnd ? isoDay(stage.plannedEnd) : '',
    actualStart: stage?.actualStart ? isoDay(stage.actualStart) : '', actualEnd: stage?.actualEnd ? isoDay(stage.actualEnd) : '', notes: stage?.notes || '',
  });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useApiMutation((body) => (stage ? api(`/projects/${project._id}/stages/${stage._id}`, { method: 'PATCH', body }) : api(`/projects/${project._id}/stages`, { method: 'POST', body })), { invalidate, success: stage ? 'Stage updated' : 'Stage added', onSuccess: onClose });
  const statuses = STAGE_STATUSES.filter((s) => s !== 'completion_requested' || stage?.status === 'completion_requested').filter((s) => canApprove || s !== 'completed' || stage?.status === 'completed');
  const save = () => {
    const body = { ...v, progress: Number(v.progress) };
    if (!canStructure) { delete body.name; delete body.description; }
    if (stage && body.status === stage.status) delete body.status;
    m.mutate(body);
  };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={stage ? stage.name : 'Add custom stage'} description={stage ? 'Update progress, dates and notes' : 'Added at the end of the stage list; reorder with the arrows.'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={v.name.trim().length < 2} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        {canStructure && <Field label="Stage name" htmlFor="sg-name" required><Input id="sg-name" value={v.name} onChange={set('name')} /></Field>}
        {stage && (
          <>
            <Field label="Status" htmlFor="sg-status" hint={!canApprove ? 'Marking complete needs approval — use “Request completion”.' : undefined}><EnumSelect id="sg-status" options={statuses} value={v.status} onChange={set('status')} /></Field>
            <Field label={`Progress · ${v.progress}%`} htmlFor="sg-prog"><input id="sg-prog" type="range" min={0} max={canApprove ? 100 : 99} step={5} value={v.progress} onChange={set('progress')} className="w-full accent-[#174C3C]" /></Field>
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Planned start" htmlFor="sg-ps"><Input id="sg-ps" type="date" value={v.plannedStart} onChange={set('plannedStart')} /></Field>
          <Field label="Planned end" htmlFor="sg-pe"><Input id="sg-pe" type="date" value={v.plannedEnd} onChange={set('plannedEnd')} /></Field>
          {stage && <Field label="Actual start" htmlFor="sg-as"><Input id="sg-as" type="date" value={v.actualStart} onChange={set('actualStart')} /></Field>}
          {stage && <Field label="Actual end" htmlFor="sg-ae"><Input id="sg-ae" type="date" value={v.actualEnd} onChange={set('actualEnd')} /></Field>}
        </div>
        {canStructure && <Field label="Description" htmlFor="sg-desc"><Textarea id="sg-desc" rows={2} value={v.description} onChange={set('description')} /></Field>}
        <Field label="Notes" htmlFor="sg-notes"><Textarea id="sg-notes" rows={3} value={v.notes} onChange={set('notes')} /></Field>
      </div>
    </Drawer>
  );
}

export function RequestCompletionDialog({ path, title, invalidate, onClose }) {
  const [note, setNote] = useState('');
  const [files, setFiles] = useState([]);
  const m = useApiMutation(() => api(path, { method: 'POST', body: toFormData({ note }, { photos: files }) }), { invalidate, success: 'Completion requested — approvers have been notified', onSuccess: onClose });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={title} description="An approver reviews the work before it is marked complete."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}><Send /> Send request</Button></>}>
      <div className="space-y-4">
        <Field label="Completion note" htmlFor="rc-note"><Textarea id="rc-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="What was completed, any pending snags…" /></Field>
        <Field label="Site photos" htmlFor="rc-photos" hint="Up to 10 images (JPG, PNG, WebP)">
          <input id="rc-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary" />
        </Field>
        {files.length > 0 && <p className="text-xs text-muted">{files.length} photo{files.length > 1 ? 's' : ''} selected</p>}
      </div>
    </Modal>
  );
}

export function DecisionDialog({ path, name, approve, invalidate, onClose }) {
  const [note, setNote] = useState('');
  const m = useApiMutation(() => api(path, { method: 'POST', body: { approve, note: note.trim() || undefined } }), { invalidate, success: approve ? 'Completion approved' : 'Returned for rework', onSuccess: onClose });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={approve ? `Approve “${name}”?` : `Return “${name}” for rework?`} description={approve ? 'The work will be marked complete at 100%.' : 'The requester is notified with your note.'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={approve ? 'primary' : 'danger'} disabled={!approve && !note.trim()} loading={m.isPending} onClick={() => m.mutate()}>{approve ? 'Approve' : 'Return'}</Button></>}>
      <Field label={approve ? 'Note (optional)' : 'What needs to be fixed?'} htmlFor="dc-note" required={!approve}><Textarea id="dc-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></Field>
    </Modal>
  );
}

export function HistoryDrawer({ title, history = [], onClose }) {
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`History · ${title}`} description="Every change is recorded and cannot be edited.">
      {!history.length ? <p className="text-sm text-muted">No history recorded.</p> : (
        <ol className="space-y-4 border-l border-line pl-4">
          {[...history].reverse().map((h, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-primary ring-4 ring-white" aria-hidden />
              <p className="text-sm font-semibold">{humanize(h.action)}</p>
              <p className="text-xs text-muted">{h.by?.name || 'System'} · {dateTime(h.at)}</p>
              {h.changes?.before && h.changes?.after && <p className="mt-1 text-xs text-charcoal/80">{Object.keys(h.changes.after).filter((k) => String(h.changes.before[k]) !== String(h.changes.after[k])).map((k) => `${humanize(k)}: ${humanize(String(h.changes.before[k] ?? '—'))} → ${humanize(String(h.changes.after[k] ?? '—'))}`).join(' · ')}</p>}
              {h.changes?.from && <p className="mt-1 text-xs text-charcoal/80">{humanize(h.changes.from)} → {humanize(h.changes.to)}</p>}
              {h.note && <p className="mt-1 rounded-lg bg-canvas px-2.5 py-1.5 text-sm">{h.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  );
}
