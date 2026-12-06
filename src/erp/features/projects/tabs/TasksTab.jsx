import { useMemo, useState } from 'react';
import { Check, Flag, History, Pencil, Plus, Send, Trash2, X, Image as ImageIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile } from '@erp/lib/api';
import { Card, Checkbox, Field, Input, Select, Skeleton, Textarea } from '@erp/components/ui/primitives';
import { PillTabs } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { ConfirmDialog, Drawer } from '@erp/components/ui/dialog';
import { EmptyState, ErrorState } from '@erp/components/ui/states';
import { Button } from '@erp/components/ui/button';
import { EnumSelect, useUserOptions } from '@erp/components/shared/pickers';
import { ago, date, isoDay } from '@erp/lib/format';
import { cn } from '@erp/lib/utils';
import { TASK_STATUSES } from '../constants';
import { DecisionDialog, HistoryDrawer, RequestCompletionDialog } from './StagesTab';

const FILTERS = [
  { id: 'open', label: 'Open', match: (t) => ['todo', 'in_progress'].includes(t.status) },
  { id: 'review', label: 'Awaiting approval', match: (t) => t.status === 'completion_requested' },
  { id: 'completed', label: 'Completed', match: (t) => t.status === 'completed' },
  { id: 'all', label: 'All', match: () => true },
];

/** Work assignment: tasks & milestones per stage, assigned to staff and labour, with completion approval. */
export function TasksTab({ project }) {
  const { can, user } = useAuth();
  const q = useGet(['tasks', project._id], `/projects/${project._id}/tasks`);
  const [filter, setFilter] = useState('open');
  const [editing, setEditing] = useState(null);
  const [requesting, setRequesting] = useState(null);
  const [deciding, setDeciding] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const inv = [['tasks', project._id], ['project', project._id], 'dashboard'];
  const del = useApiMutation((tid) => api(`/projects/${project._id}/tasks/${tid}`, { method: 'DELETE' }), { invalidate: inv, success: 'Task deleted', onSuccess: () => setDeleting(null) });
  const tasks = q.data || [];
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, tasks.filter(f.match).length])), [tasks]);
  if (q.isPending) return <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const canEdit = can('projects:edit', 'siteOps:edit');
  const canApprove = can('projects:approve', 'siteOps:approve');
  const shown = tasks.filter(FILTERS.find((f) => f.id === filter).match);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <PillTabs value={filter} onChange={setFilter} label="Task filter" tabs={FILTERS.map((f) => ({ ...f, count: counts[f.id] }))} />
        {canEdit && <Button size="sm" className="ml-auto" onClick={() => setEditing({})}><Plus /> Assign work</Button>}
      </div>
      <Card className="overflow-hidden">
        {!shown.length ? <EmptyState title={filter === 'open' ? 'No open work' : 'Nothing here'} description="Assign work to supervisors and labour against a stage. Completion is approved before it counts as done." /> : (
          <ul className="divide-y divide-line">
            {shown.map((t) => {
              const overdue = t.dueDate && new Date(t.dueDate) < new Date() && !['completed', 'cancelled'].includes(t.status);
              const mine = t.assignedUsers?.some((u) => u._id === user?._id);
              return (
                <li key={t._id} className={cn('flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5', t.status === 'completion_requested' && 'bg-amber-50/50')}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.isMilestone && <Flag className="size-4 text-primary" aria-label="Milestone" />}
                      <p className="font-semibold">{t.title}</p>
                      <StatusBadge status={t.status} />
                      {mine && <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold text-primary">Assigned to you</span>}
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
                      {t.stage && <span>Stage: {t.stage.name}</span>}
                      <span className={overdue ? 'font-semibold text-danger' : ''}>Due {date(t.dueDate)}{overdue ? ' · overdue' : ''}</span>
                      {t.assignedUsers?.length > 0 && <span>Staff: {t.assignedUsers.map((u) => u.name).join(', ')}</span>}
                      {t.assignedLabour?.length > 0 && <span>Labour: {t.assignedLabour.map((l) => l.name).join(', ')}</span>}
                      {t.approvedBy && <span>Approved by {t.approvedBy.name}</span>}
                    </p>
                    {t.description && <p className="mt-1.5 text-sm text-charcoal/80">{t.description}</p>}
                    {t.status === 'completion_requested' && (
                      <div className="mt-2.5 rounded-xl border border-warning/30 bg-white p-3 text-sm">
                        <p><strong>{t.completion?.requestedBy?.name}</strong> marked this done {ago(t.completion?.requestedAt)}</p>
                        {t.completion?.note && <p className="mt-1 text-charcoal/80">“{t.completion.note}”</p>}
                        {t.completion?.photos?.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{t.completion.photos.map((ph, k) => <button key={ph} type="button" onClick={() => openFile(`/files/${ph}`)} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs hover:bg-canvas"><ImageIcon className="size-3" />Photo {k + 1}</button>)}</div>}
                        {canApprove && <div className="mt-2.5 flex gap-2"><Button size="sm" onClick={() => setDeciding({ t, approve: true })}><Check /> Approve</Button><Button size="sm" variant="outline" onClick={() => setDeciding({ t, approve: false })}><X /> Return</Button></div>}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {['todo', 'in_progress'].includes(t.status) && (mine || canEdit) && !canApprove && <Button size="xs" variant="soft" onClick={() => setRequesting(t)}><Send /> Mark done</Button>}
                    {canEdit && <Button size="icon" variant="ghost" aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)}><Pencil /></Button>}
                    <Button size="icon" variant="ghost" aria-label="History" onClick={() => setHistoryOf(t)}><History /></Button>
                    {can('projects:edit') && t.status !== 'completed' && <Button size="icon" variant="ghost" aria-label={`Delete ${t.title}`} onClick={() => setDeleting(t)}><Trash2 className="text-danger" /></Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {editing && <TaskDrawer project={project} task={editing._id ? editing : null} canApprove={canApprove} invalidate={inv} onClose={() => setEditing(null)} />}
      {requesting && <RequestCompletionDialog path={`/projects/${project._id}/tasks/${requesting._id}/request-completion`} title={`Mark done · ${requesting.title}`} invalidate={inv} onClose={() => setRequesting(null)} />}
      {deciding && <DecisionDialog path={`/projects/${project._id}/tasks/${deciding.t._id}/decision`} name={deciding.t.title} approve={deciding.approve} invalidate={inv} onClose={() => setDeciding(null)} />}
      {historyOf && <HistoryDrawer title={historyOf.title} history={historyOf.history} onClose={() => setHistoryOf(null)} />}
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)} title={`Delete “${deleting?.title}”?`} description="This removes the work assignment. Completed work cannot be deleted." confirmLabel="Delete" loading={del.isPending} onConfirm={() => del.mutate(deleting._id)} />
    </>
  );
}

function TaskDrawer({ project, task, canApprove, invalidate, onClose }) {
  const { can } = useAuth();
  const users = useUserOptions();
  const labour = useQuery({ queryKey: ['options', 'labour'], queryFn: () => api('/labour?status=active&limit=100'), enabled: can('labour:view'), staleTime: 300_000, select: (d) => d?.data || d || [] });
  const [v, setV] = useState({
    title: task?.title || '', description: task?.description || '', stage: task?.stage?._id || '', isMilestone: Boolean(task?.isMilestone),
    assignedUsers: (task?.assignedUsers || []).map((u) => u._id), assignedLabour: (task?.assignedLabour || []).map((l) => l._id),
    startDate: task?.startDate ? isoDay(task.startDate) : '', dueDate: task?.dueDate ? isoDay(task.dueDate) : '', status: task?.status || 'todo',
  });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const toggle = (k, id) => setV((x) => ({ ...x, [k]: x[k].includes(id) ? x[k].filter((i) => i !== id) : [...x[k], id] }));
  const m = useApiMutation((body) => (task ? api(`/projects/${project._id}/tasks/${task._id}`, { method: 'PATCH', body }) : api(`/projects/${project._id}/tasks`, { method: 'POST', body })), { invalidate, success: task ? 'Task updated' : 'Work assigned — assignees notified', onSuccess: onClose });
  const statuses = TASK_STATUSES.filter((s) => s !== 'completion_requested' || task?.status === s).filter((s) => canApprove || s !== 'completed' || task?.status === s);
  const save = () => { const body = { ...v }; if (task && body.status === task.status) delete body.status; if (!can('labour:view')) delete body.assignedLabour; m.mutate(body); };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={task ? 'Edit work assignment' : 'Assign work'} description={project.name}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={v.title.trim().length < 2} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Title" htmlFor="tk-title" required><Input id="tk-title" value={v.title} onChange={set('title')} placeholder="e.g. Plinth beam shuttering" /></Field>
        <Field label="Stage" htmlFor="tk-stage"><Select id="tk-stage" value={v.stage} onChange={set('stage')}><option value="">No stage</option>{project.stages.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start" htmlFor="tk-start"><Input id="tk-start" type="date" value={v.startDate} onChange={set('startDate')} /></Field>
          <Field label="Due" htmlFor="tk-due"><Input id="tk-due" type="date" value={v.dueDate} onChange={set('dueDate')} /></Field>
        </div>
        {task && <Field label="Status" htmlFor="tk-status"><EnumSelect id="tk-status" options={statuses} value={v.status} onChange={set('status')} /></Field>}
        <Checkbox label="Milestone" checked={v.isMilestone} onChange={(e) => setV((x) => ({ ...x, isMilestone: e.target.checked }))} />
        <Field label="Assign staff" htmlFor="tk-users">
          <div id="tk-users" className="max-h-40 space-y-0.5 overflow-y-auto rounded-[10px] border border-line p-2 scrollbar-thin">
            {(users.data || []).map((u) => <label key={u._id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-canvas"><input type="checkbox" className="size-4 accent-[#174C3C]" checked={v.assignedUsers.includes(u._id)} onChange={() => toggle('assignedUsers', u._id)} /><span className="flex-1">{u.name}</span><span className="text-xs text-muted">{u.role?.name}</span></label>)}
          </div>
        </Field>
        {can('labour:view') && (
          <Field label="Assign labour" htmlFor="tk-labour" hint={labour.data?.length === 0 ? 'No active labour records yet — add them under Site Management.' : undefined}>
            {labour.data?.length > 0 && <div id="tk-labour" className="max-h-40 space-y-0.5 overflow-y-auto rounded-[10px] border border-line p-2 scrollbar-thin">
              {labour.data.map((l) => <label key={l._id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-canvas"><input type="checkbox" className="size-4 accent-[#174C3C]" checked={v.assignedLabour.includes(l._id)} onChange={() => toggle('assignedLabour', l._id)} /><span className="flex-1">{l.name}</span><span className="text-xs capitalize text-muted">{l.category}</span></label>)}
            </div>}
          </Field>
        )}
        <Field label="Instructions" htmlFor="tk-desc"><Textarea id="tk-desc" rows={3} value={v.description} onChange={set('description')} /></Field>
      </div>
    </Drawer>
  );
}
