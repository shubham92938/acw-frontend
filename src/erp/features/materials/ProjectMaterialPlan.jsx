import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Download, History, Lock, LockOpen, Pencil, Plus, Trash2, Truck, X } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';
import { api, openFile } from '@erp/lib/api';
import { Card, CardHeader, Field, Input, Progress, Select, Skeleton } from '@erp/components/ui/primitives';
import { KpiCard } from '@erp/components/ui/page';
import { DataTable } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState, ErrorState, NotFoundState } from '@erp/components/ui/states';
import { ConfirmDialog, Drawer, Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { date, dateTime, money, qty, toRupeeInput } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';
import { DECIMAL, clean } from './constants';
import { RecordSupplyDialog } from './SupplyDialogs';
import SuppliesTab from './SuppliesTab';

/** Project material plan: planned (rate snapshot) vs actually supplied. remaining = planned − supplied. */
export default function ProjectMaterialPlan() {
  const { projectId } = useParams();
  const { can } = useAuth();
  const q = useGet(['material-plan', projectId], `/material-plans/${projectId}`);
  const [dialog, setDialog] = useState(null);
  useCrumb(q.data ? `${q.data.project.code} plan` : null);
  useEffect(() => { if (q.data) document.title = `Material plan · ${q.data.project.name} · ACW ERP`; }, [q.data]);
  const status = useApiMutation((s) => api(`/material-plans/${projectId}/status`, { method: 'PUT', body: { status: s } }), { invalidate: [['material-plan', projectId], 'project'], success: (d) => (d.materialPlanStatus === 'finalized' ? 'Plan finalised' : 'Plan reopened for editing'), onSuccess: () => setDialog(null) });
  const remove = useApiMutation((id) => api(`/material-plans/items/${id}`, { method: 'DELETE' }), { invalidate: [['material-plan', projectId], 'materials-comparison'], success: 'Removed from plan', onSuccess: () => setDialog(null) });

  const finalized = q.data?.project.materialPlanStatus === 'finalized';
  const canChange = (perm) => can(perm) && (!finalized || can('materialPlans:approve'));
  const columns = useMemo(() => [
    { id: 'material', header: 'Material', cell: (r) => <div><p className="font-semibold">{r.materialSnapshot?.name}</p><p className="text-xs text-muted">{r.materialSnapshot?.code}{r.materialSnapshot?.brand ? ` · ${r.materialSnapshot.brand}` : ''}</p>{r.unplanned && <StatusBadge className="mt-1" status="unplanned" label="Unplanned supply" />}</div> },
    { id: 'planned', header: 'Planned', headerClassName: 'text-right', className: 'text-right', cell: (r) => <span className="tabular">{r.unplanned ? '—' : qty(r.plannedQtyMilli)} <span className="text-muted">{r.unit}</span></span> },
    { id: 'supplied', header: 'Supplied', headerClassName: 'text-right', className: 'text-right', cell: (r) => <span className="tabular">{qty(r.suppliedQtyMilli)}</span> },
    { id: 'remaining', header: 'Remaining', headerClassName: 'text-right', className: 'text-right', cell: (r) => <span className={`tabular font-semibold ${r.overSupplied ? 'text-danger' : ''}`}>{r.overSupplied && <AlertTriangle className="mr-1 inline size-3.5" aria-label="Over-supplied" />}{qty(r.remainingQtyMilli)}</span> },
    { id: 'progress', header: 'Progress', cell: (r) => r.progressPercent === null ? <span className="text-xs text-muted">—</span> : <div className="w-28"><Progress value={Math.min(100, r.progressPercent)} tone={r.overSupplied ? 'danger' : 'primary'} /><p className="mt-1 text-[11px] text-muted tabular">{r.progressPercent}%</p></div> },
    { id: 'rate', header: 'Plan rate', headerClassName: 'text-right', className: 'text-right', cell: (r) => r.unplanned ? <span className="text-muted">—</span> : <div className="tabular"><p>{money(r.projectRate)}</p>{r.currentCatalogueRate !== undefined && r.currentCatalogueRate !== r.projectRate && <p className="text-[11px] text-muted" title="Current catalogue rate">catalogue {money(r.currentCatalogueRate)}</p>}</div> },
    { id: 'value', header: 'Planned / supplied value', headerClassName: 'text-right', className: 'text-right', cell: (r) => <div className="tabular"><p>{money(r.plannedValue)}</p><p className={`text-xs ${r.suppliedValue > r.plannedValue ? 'text-danger' : 'text-muted'}`}>{money(r.suppliedValue)}</p></div> },
    { id: 'actions', header: <span className="sr-only">Actions</span>, className: 'text-right', cell: (r) => (
      <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        {can('materialSupplies:create') && <Button size="icon" variant="ghost" aria-label={`Record supply of ${r.materialSnapshot?.name}`} onClick={() => setDialog({ type: 'supply', material: String(r.material) })}><Truck /></Button>}
        {r.planItem && canChange('materialPlans:edit') && <Button size="icon" variant="ghost" aria-label={`Edit ${r.materialSnapshot?.name}`} onClick={() => setDialog({ type: 'edit', row: r })}><Pencil /></Button>}
        {r.planItem && canChange('materialPlans:delete') && <Button size="icon" variant="ghost" aria-label={`Remove ${r.materialSnapshot?.name}`} disabled={r.suppliedQtyMilli !== 0 || r.deliveries > 0} title={r.deliveries ? 'Has supply records — set the planned quantity instead' : undefined} onClick={() => setDialog({ type: 'remove', row: r })}><Trash2 /></Button>}
      </div>
    ) },
  ], [can, finalized]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-14 w-96" /><div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-80" /></div>;
  if (q.error?.status === 404) return <NotFoundState message="This project doesn’t exist or you don’t have access." backTo="/materials?tab=plans" backLabel="Back to plans" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const { project, rows, totals, history } = q.data;

  return (
    <>
      <Link to={`/projects/${project._id}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />{project.name}</Link>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2.5 text-2xl font-extrabold">Material plan<StatusBadge status={project.materialPlanStatus || 'draft'} label={finalized ? 'Finalised' : 'Draft'} /></h1>
          <p className="mt-1 text-sm text-muted">{project.name} · {project.code}{finalized && project.materialPlanFinalizedAt ? ` · finalised ${date(project.materialPlanFinalizedAt)}${project.materialPlanFinalizedBy ? ` by ${project.materialPlanFinalizedBy.name}` : ''}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setDialog({ type: 'history' })}><History /> History</Button>
          {can('materialPlans:export') && <Button variant="outline" size="sm" onClick={() => openFile(`/materials/comparison?project=${project._id}&format=csv`, { download: true })}><Download /> CSV</Button>}
          {can('materialPlans:approve') && (finalized
            ? <Button variant="outline" size="sm" onClick={() => setDialog({ type: 'reopen' })}><LockOpen /> Reopen</Button>
            : <Button variant="outline" size="sm" disabled={!rows.some((r) => r.planItem)} onClick={() => setDialog({ type: 'finalize' })}><Lock /> Finalise plan</Button>)}
          {can('materialSupplies:create') && <Button variant="soft" size="sm" onClick={() => setDialog({ type: 'supply' })}><Truck /> Record supply</Button>}
          {canChange('materialPlans:create') && <Button size="sm" onClick={() => setDialog({ type: 'add' })}><Plus /> Add materials</Button>}
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Planned value" value={money(totals.plannedValue, { compact: true })} sub={`${rows.filter((r) => r.planItem).length} planned lines`} />
        <KpiCard label="Supplied value" value={money(totals.suppliedValue, { compact: true })} sub={`+ ${money(totals.transport, { compact: true })} transport`} />
        <KpiCard label="Variance (supplied − planned)" value={`${totals.variance > 0 ? '+' : ''}${money(totals.variance, { compact: true })}`} tone={totals.variance > 0 ? 'danger' : undefined} />
        <KpiCard label="Over-supplied / unplanned" value={totals.overSuppliedItems} tone={totals.overSuppliedItems ? 'warning' : 'success'} sub={totals.unbilledAmount ? `${money(totals.unbilledAmount, { compact: true })} supplied but not invoiced` : 'All supply invoiced or not billable'} />
      </div>
      {finalized && !can('materialPlans:approve') && <p className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm"><Lock className="size-4 text-muted" />The plan is finalised. Ask a project manager to reopen it for changes. Supply can still be recorded.</p>}

      <Card className="mb-6">
        <CardHeader title="Planned vs supplied" description="Rates are locked when a line is added — catalogue changes don’t affect this plan." />
        <DataTable dense columns={columns} data={rows} rowKey={(r) => r.planItem || `u-${r.material}`}
          empty={<EmptyState title="No materials planned" description="Add the materials this project needs with planned quantities. The current catalogue rate is captured as a snapshot." action={canChange('materialPlans:create') && <Button size="sm" onClick={() => setDialog({ type: 'add' })}><Plus /> Add materials</Button>} />}
          mobileCard={(r) => <div><div className="flex justify-between gap-3"><p className="font-semibold">{r.materialSnapshot?.name}</p><span className={`text-sm font-semibold tabular ${r.overSupplied ? 'text-danger' : ''}`}>{qty(r.remainingQtyMilli)} left</span></div><p className="text-xs text-muted">{qty(r.suppliedQtyMilli)} of {qty(r.plannedQtyMilli)} {r.unit} supplied</p></div>} />
      </Card>

      {can('materialSupplies:view') && <section><h2 className="mb-3 font-display text-lg font-bold">Supply records</h2><SuppliesTab projectId={project._id} /></section>}

      {dialog?.type === 'add' && <AddItemsDialog projectId={project._id} existing={rows.filter((r) => r.planItem).map((r) => String(r.material))} onClose={() => setDialog(null)} />}
      {dialog?.type === 'edit' && <EditItemDialog row={dialog.row} projectId={project._id} onClose={() => setDialog(null)} />}
      {dialog?.type === 'supply' && <RecordSupplyDialog projectId={project._id} materialId={dialog.material} onClose={() => setDialog(null)} />}
      <ConfirmDialog open={dialog?.type === 'remove'} onOpenChange={(o) => !o && setDialog(null)} title={`Remove ${dialog?.row?.materialSnapshot?.name || ''}?`} description="The line is cancelled and kept in the plan history." confirmLabel="Remove" loading={remove.isPending} onConfirm={() => remove.mutate(dialog.row.planItem)} />
      <ConfirmDialog open={dialog?.type === 'finalize'} onOpenChange={(o) => !o && setDialog(null)} tone="primary" title="Finalise material plan?" description="Only users who can approve plans will be able to change it afterwards. Supply can still be recorded." confirmLabel="Finalise" loading={status.isPending} onConfirm={() => status.mutate('finalized')} />
      <ConfirmDialog open={dialog?.type === 'reopen'} onOpenChange={(o) => !o && setDialog(null)} tone="primary" title="Reopen for editing?" description="The plan goes back to draft so the team can change quantities and rates." confirmLabel="Reopen" loading={status.isPending} onConfirm={() => status.mutate('draft')} />
      <Drawer open={dialog?.type === 'history'} onOpenChange={(o) => !o && setDialog(null)} title="Plan history" description="Every addition, change and removal with who made it.">
        {history.length ? (
          <ol className="space-y-3">
            {history.map((h, i) => (
              <li key={i} className="rounded-xl border border-line p-3 text-sm">
                <p className="font-semibold">{h.material} <span className="font-normal text-muted">· {humanize(h.action)}</span></p>
                {h.changes?.before && <p className="mt-0.5 text-xs text-muted tabular">Qty {qty(h.changes.before.plannedQtyMilli)} → {qty(h.changes.after?.plannedQtyMilli)} · rate {money(h.changes.before.projectRate)} → {money(h.changes.after?.projectRate)}</p>}
                {h.action === 'added' && h.changes && <p className="mt-0.5 text-xs text-muted tabular">Qty {qty(h.changes.plannedQtyMilli)} @ {money(h.changes.projectRate)}</p>}
                {h.note && <p className="mt-1 rounded-lg bg-canvas px-2.5 py-1.5">{h.note}</p>}
                <p className="mt-1 text-xs text-muted">{h.by?.name || 'Team'} · {dateTime(h.at)}</p>
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-muted">No changes recorded yet.</p>}
      </Drawer>
    </>
  );
}

const blankRow = () => ({ key: Math.random().toString(36).slice(2), material: '', plannedQty: '', projectRate: '', notes: '' });

function AddItemsDialog({ projectId, existing, onClose }) {
  const materials = useQuery({ queryKey: ['options', 'materials'], queryFn: () => api('/materials/options'), staleTime: 60_000 });
  const [rows, setRows] = useState([blankRow()]);
  const [touched, setTouched] = useState(false);
  const byId = Object.fromEntries((materials.data || []).map((m) => [m._id, m]));
  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const chosen = rows.map((r) => r.material).filter(Boolean);
  const rowErr = (r) => ({
    material: !r.material && 'Select', plannedQty: !(DECIMAL.test(clean(r.plannedQty)) && Number(clean(r.plannedQty)) > 0) && 'Qty > 0',
    projectRate: r.projectRate && !(DECIMAL.test(clean(r.projectRate)) && Number(clean(r.projectRate)) >= 0) && 'Invalid',
  });
  const valid = rows.every((r) => !Object.values(rowErr(r)).some(Boolean));
  const total = rows.reduce((t, r) => { const m = byId[r.material]; const qn = Number(clean(r.plannedQty)); const rate = r.projectRate ? Number(clean(r.projectRate)) * 100 : m?.currentRate; return m && qn > 0 && rate >= 0 ? t + Math.round(qn * rate) : t; }, 0);
  const mu = useApiMutation(() => api(`/material-plans/${projectId}/items`, { method: 'POST', body: { items: rows.map((r) => ({ material: r.material, plannedQty: clean(r.plannedQty), projectRate: clean(r.projectRate), notes: r.notes })) } }), {
    invalidate: [['material-plan', projectId], 'materials-comparison', 'project'], success: (d) => `${d.length} material${d.length === 1 ? '' : 's'} added to the plan`, onSuccess: onClose,
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="xl" title="Add materials to plan" description="Leave the rate blank to lock in today’s catalogue rate. A custom rate is recorded as an override."
      footer={<><span className="mr-auto text-sm text-muted">Estimated planned value <strong className="text-charcoal tabular">{money(total)}</strong></span><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mu.isPending} onClick={() => { setTouched(true); if (valid) mu.mutate(); }}>Add {rows.length} line{rows.length === 1 ? '' : 's'}</Button></>}>
      <div className="space-y-3">
        {rows.map((r, i) => {
          const m = byId[r.material]; const e = touched ? rowErr(r) : {};
          return (
            <div key={r.key} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-start">
              <Field label={i === 0 ? 'Material' : <span className="sm:sr-only">Material</span>} htmlFor={`ai-m-${r.key}`} error={e.material || undefined}>
                <Select id={`ai-m-${r.key}`} value={r.material} onChange={(ev) => setRow(r.key, { material: ev.target.value })}>
                  <option value="">{materials.isPending ? 'Loading…' : 'Select material'}</option>
                  {(materials.data || []).filter((x) => !existing.includes(x._id) && (x._id === r.material || !chosen.includes(x._id))).map((x) => <option key={x._id} value={x._id}>{x.name}{x.brand ? ` · ${x.brand}` : ''}</option>)}
                </Select>
              </Field>
              <Field label={i === 0 ? `Qty${m ? ` (${m.unit})` : ''}` : <span className="sm:sr-only">Quantity</span>} htmlFor={`ai-q-${r.key}`} error={e.plannedQty || undefined}><Input id={`ai-q-${r.key}`} inputMode="decimal" value={r.plannedQty} onChange={(ev) => setRow(r.key, { plannedQty: ev.target.value })} /></Field>
              <Field label={i === 0 ? 'Rate (₹)' : <span className="sm:sr-only">Rate</span>} htmlFor={`ai-r-${r.key}`} error={e.projectRate || undefined}><Input id={`ai-r-${r.key}`} inputMode="decimal" value={r.projectRate} placeholder={m ? toRupeeInput(m.currentRate) : ''} onChange={(ev) => setRow(r.key, { projectRate: ev.target.value })} /></Field>
              <Field label={i === 0 ? 'Notes' : <span className="sm:sr-only">Notes</span>} htmlFor={`ai-n-${r.key}`}><Input id={`ai-n-${r.key}`} value={r.notes} onChange={(ev) => setRow(r.key, { notes: ev.target.value })} /></Field>
              <Button size="icon" variant="ghost" className={i === 0 ? 'sm:mt-6' : ''} aria-label="Remove line" disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><X /></Button>
            </div>
          );
        })}
        <Button variant="soft" size="sm" disabled={rows.length >= 50} onClick={() => setRows((rs) => [...rs, blankRow()])}><Plus /> Add another line</Button>
      </div>
    </Modal>
  );
}

function EditItemDialog({ row, projectId, onClose }) {
  const [v, setV] = useState({ plannedQty: String(row.plannedQtyMilli / 1000), projectRate: toRupeeInput(row.projectRate), notes: row.notes || '', reason: '' });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const errors = {
    plannedQty: !(DECIMAL.test(clean(v.plannedQty)) && Number(clean(v.plannedQty)) >= 0) && 'Enter a valid quantity',
    projectRate: !(DECIMAL.test(clean(v.projectRate)) && Number(clean(v.projectRate)) >= 0) && 'Enter a valid rate',
    reason: v.reason.trim().length < 3 && 'A reason is required for plan changes',
  };
  const [touched, setTouched] = useState(false);
  const valid = !Object.values(errors).some(Boolean);
  const rateChanged = toRupeeInput(row.projectRate) !== clean(v.projectRate);
  const mu = useApiMutation(() => api(`/material-plans/items/${row.planItem}`, { method: 'PATCH', body: { plannedQty: clean(v.plannedQty), ...(rateChanged ? { projectRate: clean(v.projectRate) } : {}), notes: v.notes, reason: v.reason.trim() } }), {
    invalidate: [['material-plan', projectId], 'materials-comparison'], success: 'Plan line updated', onSuccess: onClose,
  });
  const err = (k) => (touched ? errors[k] || undefined : undefined);
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={`Edit ${row.materialSnapshot?.name}`} description={`Supplied so far: ${qty(row.suppliedQtyMilli)} ${row.unit}.`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mu.isPending} onClick={() => { setTouched(true); if (valid) mu.mutate(); }}>Save change</Button></>}>
      <div className="space-y-4">
        <Field label={`Planned quantity (${row.unit})`} htmlFor="ei-q" error={err('plannedQty')}><Input id="ei-q" inputMode="decimal" value={v.plannedQty} onChange={set('plannedQty')} /></Field>
        <Field label="Plan rate (₹)" htmlFor="ei-r" error={err('projectRate')} hint={row.currentCatalogueRate !== undefined ? `Current catalogue rate ${money(row.currentCatalogueRate)}` : undefined}><Input id="ei-r" inputMode="decimal" value={v.projectRate} onChange={set('projectRate')} /></Field>
        <Field label="Notes" htmlFor="ei-n"><Input id="ei-n" value={v.notes} onChange={set('notes')} /></Field>
        <Field label="Reason for change" htmlFor="ei-why" required error={err('reason')}><Input id="ei-why" value={v.reason} onChange={set('reason')} placeholder="e.g. Revised after structural drawing v2.0" /></Field>
      </div>
    </Modal>
  );
}
