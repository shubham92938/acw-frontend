import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useApiMutation } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';
import { Card, CardHeader, Field, Input, Progress, Textarea } from '@erp/components/ui/primitives';
import { StatusBadge } from '@erp/components/ui/status';
import { Button } from '@erp/components/ui/button';
import { dateTime, isoDay } from '@erp/lib/format';

/** Handover: final inspection, checklist, keys/documents received by the customer. */
export function HandoverTab({ project: p }) {
  const { can } = useAuth();
  const editable = can('projects:edit') && ['in_progress', 'completed'].includes(p.status);
  const defaults = useQuery({ queryKey: ['handover-defaults'], queryFn: () => api('/projects/handover-defaults'), staleTime: Infinity, enabled: !p.handover?.checklist?.length });
  const h = p.handover || {};
  const [v, setV] = useState(() => ({
    checklist: h.checklist?.length ? h.checklist.map(({ item, done }) => ({ item, done })) : [], handoverDate: h.handoverDate ? isoDay(h.handoverDate) : '', receivedBy: h.receivedBy || '',
    notes: h.notes || '', finalInspectionDate: h.finalInspectionDate ? isoDay(h.finalInspectionDate) : '', finalInspectionNotes: h.finalInspectionNotes || '',
  }));
  const [newItem, setNewItem] = useState('');
  useEffect(() => { if (defaults.data && !v.checklist.length) setV((x) => ({ ...x, checklist: defaults.data })); }, [defaults.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useApiMutation((body) => api(`/projects/${p._id}/handover`, { method: 'PUT', body }), { invalidate: [['project', p._id], 'projects', 'dashboard'], success: (r, b) => (b.status === 'completed' ? 'Handover completed' : 'Handover saved') });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const done = v.checklist.filter((c) => c.done).length;
  const allDone = v.checklist.length > 0 && done === v.checklist.length;
  const ready = p.status === 'completed';
  const save = (status) => m.mutate({ ...v, status });

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <Card>
        <CardHeader title="Handover checklist" description={`${done} of ${v.checklist.length} items complete`} action={<StatusBadge status={h.status || 'not_started'} />} />
        <div className="px-5 pt-4"><Progress value={v.checklist.length ? (done / v.checklist.length) * 100 : 0} /></div>
        <ul className="divide-y divide-line p-2">
          {v.checklist.map((c, i) => (
            <li key={i} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-canvas">
              <input type="checkbox" id={`ho-${i}`} disabled={!editable} className="size-4 accent-[#174C3C]" checked={c.done} onChange={(e) => setV((x) => ({ ...x, checklist: x.checklist.map((y, j) => (j === i ? { ...y, done: e.target.checked } : y)) }))} />
              <label htmlFor={`ho-${i}`} className={`flex-1 text-sm ${c.done ? 'text-muted line-through' : ''}`}>{c.item}</label>
              {editable && <button type="button" onClick={() => setV((x) => ({ ...x, checklist: x.checklist.filter((_, j) => j !== i) }))} className="rounded p-1 text-muted hover:text-danger" aria-label={`Remove ${c.item}`}><Trash2 className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
        {editable && (
          <form className="flex gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); if (newItem.trim()) { setV((x) => ({ ...x, checklist: [...x.checklist, { item: newItem.trim(), done: false }] })); setNewItem(''); } }}>
            <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add checklist item" aria-label="New checklist item" maxLength={200} />
            <Button type="submit" variant="outline" size="md"><Plus /> Add</Button>
          </form>
        )}
      </Card>
      <div className="space-y-5">
        <Card>
          <CardHeader title="Final inspection & handover" />
          <div className="space-y-4 p-5">
            <Field label="Final inspection date" htmlFor="ho-insp"><Input id="ho-insp" type="date" disabled={!editable} value={v.finalInspectionDate} onChange={set('finalInspectionDate')} /></Field>
            <Field label="Inspection notes / snag list" htmlFor="ho-inspn"><Textarea id="ho-inspn" rows={3} disabled={!editable} value={v.finalInspectionNotes} onChange={set('finalInspectionNotes')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Handover date" htmlFor="ho-date"><Input id="ho-date" type="date" disabled={!editable} value={v.handoverDate} onChange={set('handoverDate')} /></Field>
              <Field label="Received by" htmlFor="ho-recv"><Input id="ho-recv" disabled={!editable} value={v.receivedBy} onChange={set('receivedBy')} placeholder="Customer name" /></Field>
            </div>
            <Field label="Handover notes" htmlFor="ho-notes" hint="Keys, warranties and documents handed over"><Textarea id="ho-notes" rows={3} disabled={!editable} value={v.notes} onChange={set('notes')} /></Field>
            {h.recordedBy && <p className="text-xs text-muted">Last recorded by {h.recordedBy.name}{h.handoverDate ? ` · ${dateTime(h.handoverDate)}` : ''}</p>}
          </div>
          {editable && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line p-4">
              <Button variant="outline" loading={m.isPending && m.variables?.status === 'prepared'} onClick={() => save('prepared')}>Save draft</Button>
              <Button disabled={!allDone || !v.handoverDate || !v.receivedBy.trim() || !ready} loading={m.isPending && m.variables?.status === 'completed'} onClick={() => save('completed')}><CheckCircle2 /> Complete handover</Button>
            </div>
          )}
        </Card>
        {!['in_progress', 'completed', 'handed_over'].includes(p.status) && <p className="rounded-xl bg-canvas p-3 text-xs text-muted">The handover can be prepared once construction is <strong>In progress</strong>.</p>}
        {editable && !ready && <p className="rounded-xl bg-canvas p-3 text-xs text-muted">You can prepare the checklist now. Completing the handover requires the project status to be <strong>Completed</strong>; it then moves to <strong>Handed over</strong> automatically.</p>}
        {p.status === 'handed_over' && <p className="rounded-xl bg-soft/50 p-3 text-sm text-primary">Project handed over{h.receivedBy ? ` to ${h.receivedBy}` : ''}. This record is now read-only.</p>}
        {editable && ready && !allDone && <p className="rounded-xl bg-canvas p-3 text-xs text-muted">Tick every checklist item and fill in the handover date and recipient to complete the handover.</p>}
      </div>
    </div>
  );
}
