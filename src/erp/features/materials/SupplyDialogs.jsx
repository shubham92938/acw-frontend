import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile, toFormData } from '@erp/lib/api';
import { DescriptionList, Field, Input, Select, Skeleton, Textarea } from '@erp/components/ui/primitives';
import { StatusBadge } from '@erp/components/ui/status';
import { ErrorState } from '@erp/components/ui/states';
import { Drawer, Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { date, dateTime, isoDay, money, qty } from '@erp/lib/format';
import { cn, humanize } from '@erp/lib/utils';
import { DECIMAL, clean } from './constants';

const TYPE_HELP = {
  delivery: 'Material received at site.',
  return: 'Material sent back — reduces the supplied quantity.',
  correction: 'Fixes an earlier entry. Use a negative quantity to reduce. A reason is required.',
};

/** Records an actual delivery / return / correction against a project. */
export function RecordSupplyDialog({ projectId, materialId, onClose }) {
  const projects = useQuery({ queryKey: ['options', 'projects'], queryFn: () => api('/projects/options?active=true'), staleTime: 60_000 });
  const materials = useQuery({ queryKey: ['options', 'materials'], queryFn: () => api('/materials/options'), staleTime: 60_000 });
  const suppliers = useGet(['suppliers', 'options'], '/suppliers');
  const [v, setV] = useState({ project: projectId || '', material: materialId || '', type: 'delivery', quantity: '', rate: '', transportCharge: '', supplyDate: isoDay(), supplier: '', supplierName: '', challanNumber: '', deliveryNotes: '', correctionReason: '', billingStatus: 'unbilled' });
  const [files, setFiles] = useState([]);
  const [touched, setTouched] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const plan = useGet(['material-plan', v.project], v.project ? `/material-plans/${v.project}` : null, { retry: false });
  const mat = (materials.data || []).find((m) => m._id === v.material);
  const planRow = plan.data?.rows?.find((r) => String(r.material) === v.material);
  const defaultRate = planRow?.planItem ? planRow.projectRate : mat?.currentRate;
  const q = clean(v.quantity);
  const errors = {
    project: !v.project && 'Select a project', material: !v.material && 'Select a material',
    quantity: !(DECIMAL.test(q) && Number(q) !== 0 && (v.type === 'correction' || Number(q) > 0)) && (v.type === 'correction' ? 'Enter a non-zero quantity' : 'Enter a quantity above 0'),
    rate: v.rate && !DECIMAL.test(clean(v.rate)) && 'Enter a valid rate', transportCharge: v.transportCharge && !DECIMAL.test(clean(v.transportCharge)) && 'Enter a valid amount',
    supplyDate: (!v.supplyDate || v.supplyDate > isoDay()) && 'Date cannot be in the future',
    correctionReason: v.type === 'correction' && !v.correctionReason.trim() && 'A reason is required for corrections',
    files: files.some((f) => f.size > 10 * 1048576) && 'Each document must be under 10 MB',
  };
  const valid = !Object.values(errors).some(Boolean);
  const m = useApiMutation(() => api('/material-supplies', { method: 'POST', body: toFormData({ ...v, quantity: q, rate: clean(v.rate), transportCharge: clean(v.transportCharge) }, { documents: files }) }), {
    invalidate: ['material-supplies', 'material-plan', 'materials-comparison', 'material', 'project', 'dashboard'],
    success: (d) => `${d.code} recorded${d.unplanned ? ' — note: this material is not in the project plan' : ''}`, onSuccess: onClose,
  });
  const err = (k) => (touched ? errors[k] || undefined : undefined);
  const amount = DECIMAL.test(q) && (v.rate ? DECIMAL.test(clean(v.rate)) : defaultRate !== undefined) ? Math.round(Number(q) * (v.rate ? Number(clean(v.rate)) * 100 : defaultRate)) * (v.type === 'return' ? -1 : 1) : null;
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title="Record material supply" description="Actual material at site. This is not stock — nothing is held in a warehouse."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => { setTouched(true); if (valid) m.mutate(); }}>Record supply</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-3 gap-2 sm:col-span-2" role="radiogroup" aria-label="Entry type">
          {['delivery', 'return', 'correction'].map((t) => (
            <label key={t} className={cn('cursor-pointer rounded-xl border p-2.5 text-center text-sm font-semibold', v.type === t ? 'border-primary bg-soft/40 text-primary' : 'border-line')}>
              <input type="radio" name="stype" className="sr-only" checked={v.type === t} onChange={() => setV((x) => ({ ...x, type: t }))} />{humanize(t)}
            </label>
          ))}
          <p className="col-span-3 text-xs text-muted">{TYPE_HELP[v.type]}</p>
        </div>
        <Field label="Project" htmlFor="rs-proj" required error={err('project')}>
          <Select id="rs-proj" value={v.project} onChange={set('project')} disabled={Boolean(projectId)}><option value="">{projects.isPending ? 'Loading…' : 'Select project'}</option>{(projects.data || []).map((p) => <option key={p._id} value={p._id}>{p.name} · {p.code}</option>)}</Select>
        </Field>
        <Field label="Material" htmlFor="rs-mat" required error={err('material')}>
          <Select id="rs-mat" value={v.material} onChange={set('material')}><option value="">{materials.isPending ? 'Loading…' : 'Select material'}</option>{(materials.data || []).map((x) => <option key={x._id} value={x._id}>{x.name} ({x.unit})</option>)}</Select>
        </Field>
        {planRow && (
          <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted sm:col-span-2">
            {planRow.planItem ? <>Planned <strong className="text-charcoal">{qty(planRow.plannedQtyMilli)}</strong> · supplied <strong className="text-charcoal">{qty(planRow.suppliedQtyMilli)}</strong> · remaining <strong className={planRow.overSupplied ? 'text-danger' : 'text-charcoal'}>{qty(planRow.remainingQtyMilli)}</strong> {planRow.unit}</> : 'Not in this project’s plan — it will be recorded as unplanned supply.'}
          </p>
        )}
        {!planRow && v.project && v.material && plan.isSuccess && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-warning sm:col-span-2">This material isn’t in the project’s plan. It will be recorded and flagged as unplanned supply.</p>}
        <Field label={`Quantity${mat ? ` (${mat.unit})` : ''}`} htmlFor="rs-qty" required error={err('quantity')}><Input id="rs-qty" inputMode="decimal" value={v.quantity} onChange={set('quantity')} placeholder={v.type === 'correction' ? 'e.g. -5' : ''} /></Field>
        <Field label="Supply date" htmlFor="rs-date" required error={err('supplyDate')}><Input id="rs-date" type="date" max={isoDay()} value={v.supplyDate} onChange={set('supplyDate')} /></Field>
        <Field label="Rate (₹ per unit)" htmlFor="rs-rate" hint={defaultRate !== undefined ? `Leave blank to use ${planRow?.planItem ? 'plan' : 'catalogue'} rate ${money(defaultRate)}` : undefined} error={err('rate')}><Input id="rs-rate" inputMode="decimal" value={v.rate} onChange={set('rate')} /></Field>
        <Field label="Transport charge (₹)" htmlFor="rs-tr" error={err('transportCharge')}><Input id="rs-tr" inputMode="decimal" value={v.transportCharge} onChange={set('transportCharge')} /></Field>
        <Field label="Supplier" htmlFor="rs-sup">
          <Select id="rs-sup" value={v.supplier} onChange={set('supplier')}><option value="">Not listed / type below</option>{(suppliers.data || []).filter((s) => s.status === 'active').map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select>
        </Field>
        {!v.supplier ? <Field label="Supplier name" htmlFor="rs-sname"><Input id="rs-sname" value={v.supplierName} onChange={set('supplierName')} /></Field> : <span className="hidden sm:block" />}
        <Field label="Challan / bill number" htmlFor="rs-ch"><Input id="rs-ch" value={v.challanNumber} onChange={set('challanNumber')} /></Field>
        <Field label="Billing" htmlFor="rs-bill" hint="Unbilled supply can be added to a customer invoice."><EnumSelect id="rs-bill" options={['unbilled', 'not_billable']} value={v.billingStatus} onChange={set('billingStatus')} /></Field>
        {v.type === 'correction' && <Field label="Reason for correction" htmlFor="rs-why" required error={err('correctionReason')} className="sm:col-span-2"><Input id="rs-why" value={v.correctionReason} onChange={set('correctionReason')} /></Field>}
        <Field label="Delivery notes" htmlFor="rs-notes" className="sm:col-span-2"><Textarea id="rs-notes" rows={2} value={v.deliveryNotes} onChange={set('deliveryNotes')} /></Field>
        <Field label="Challan / delivery documents" htmlFor="rs-docs" hint="Up to 5 · PDF or photos" error={err('files')} className="sm:col-span-2">
          <input id="rs-docs" type="file" multiple accept=".pdf,image/*" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary" />
        </Field>
      </div>
      {amount !== null && <p className="mt-4 rounded-xl bg-soft/50 px-4 py-2.5 text-sm">Material value ≈ <strong className="tabular">{money(amount)}</strong>{v.transportCharge && DECIMAL.test(clean(v.transportCharge)) ? <> + transport <strong className="tabular">{money(Math.round(Number(clean(v.transportCharge)) * 100))}</strong></> : null} <span className="text-xs text-muted">(final amount is calculated by the server)</span></p>}
    </Modal>
  );
}

export function SupplyDrawer({ id, onClose }) {
  const { can } = useAuth();
  const q = useGet(['material-supply', id], `/material-supplies/${id}`);
  const [edit, setEdit] = useState(null);
  const s = q.data;
  const m = useApiMutation(() => api(`/material-supplies/${id}`, { method: 'PATCH', body: edit }), { invalidate: [['material-supply', id], 'material-supplies'], success: 'Supply details updated', onSuccess: () => setEdit(null) });
  const editable = s && can('materialSupplies:edit') && s.billingStatus !== 'invoiced';
  const items = useMemo(() => s && [
    ['Project', `${s.project.name} (${s.project.code})`], ['Date', date(s.supplyDate)], ['Type', humanize(s.type)],
    ['Quantity', `${qty(s.qtyMilli)} ${s.materialSnapshot.unit}`], ['Rate', `${money(s.rate)} / ${s.materialSnapshot.unit}`], ['Amount', money(s.amount)], ['Transport', money(s.transportCharge)],
    ['Supplier', s.supplier?.name || s.supplierName], ['Challan', s.challanNumber], ['Billing', <StatusBadge key="b" status={s.billingStatus} />], ['Invoice', s.invoice?.number],
    ['Recorded by', `${s.recordedBy?.name || '—'} · ${dateTime(s.createdAt)}`], s.correctionReason && ['Correction reason', s.correctionReason], ['Delivery notes', s.deliveryNotes],
  ], [s]);
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={s ? `${s.code} · ${s.materialSnapshot.name}` : 'Supply record'} description={s ? 'Supply records can’t be deleted — record a return or correction instead.' : undefined}
      footer={editable && !edit && <Button variant="outline" onClick={() => setEdit({ challanNumber: s.challanNumber || '', supplierName: s.supplierName || '', deliveryNotes: s.deliveryNotes || '', billingStatus: s.billingStatus })}>Edit details</Button>}>
      {q.isPending ? <Skeleton className="h-64" /> : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : edit ? (
        <div className="space-y-4">
          <Field label="Challan / bill number" htmlFor="se-ch"><Input id="se-ch" value={edit.challanNumber} onChange={(e) => setEdit({ ...edit, challanNumber: e.target.value })} /></Field>
          <Field label="Supplier name" htmlFor="se-sn"><Input id="se-sn" value={edit.supplierName} onChange={(e) => setEdit({ ...edit, supplierName: e.target.value })} /></Field>
          <Field label="Billing" htmlFor="se-bill"><EnumSelect id="se-bill" options={['unbilled', 'not_billable']} value={edit.billingStatus} onChange={(e) => setEdit({ ...edit, billingStatus: e.target.value })} /></Field>
          <Field label="Delivery notes" htmlFor="se-dn"><Textarea id="se-dn" rows={3} value={edit.deliveryNotes} onChange={(e) => setEdit({ ...edit, deliveryNotes: e.target.value })} /></Field>
          <p className="text-xs text-muted">Quantity and rate can’t be edited — record a correction entry so the history stays auditable.</p>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Save</Button></div>
        </div>
      ) : (
        <div className="space-y-6">
          <DescriptionList items={items} />
          <section>
            <h3 className="mb-2 text-sm font-bold">Documents</h3>
            {s.documents?.length ? (
              <ul className="space-y-1.5">{s.documents.map((d) => <li key={d._id}><button type="button" onClick={() => openFile(`/files/${d._id}`)} className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left text-sm hover:bg-canvas"><FileText className="size-4 text-primary" /><span className="truncate">{d.originalName}</span></button></li>)}</ul>
            ) : <p className="text-sm text-muted">No documents attached.</p>}
          </section>
        </div>
      )}
    </Drawer>
  );
}
