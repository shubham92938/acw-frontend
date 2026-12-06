import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { useList, useListParams } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile } from '@erp/lib/api';
import { Card, Input, Select } from '@erp/components/ui/primitives';
import { DataTable, Pagination } from '@erp/components/ui/data-table';
import { KpiCard } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { date, money, qty } from '@erp/lib/format';
import { humanize, qs } from '@erp/lib/utils';
import { BILLING_STATUSES, SUPPLY_TYPES } from './constants';
import { RecordSupplyDialog, SupplyDrawer } from './SupplyDialogs';

export default function SuppliesTab({ projectId }) {
  const { can } = useAuth();
  const [params, set] = useListParams({ limit: 30 });
  const { tab, ...rest } = params; // eslint-disable-line no-unused-vars
  const query = projectId ? { ...rest, project: projectId } : rest;
  const q = useList('material-supplies', '/material-supplies', query);
  const projects = useQuery({ queryKey: ['options', 'projects-all'], queryFn: () => api('/projects/options'), staleTime: 60_000, enabled: !projectId });
  const [recording, setRecording] = useState(false);
  const [openId, setOpenId] = useState(null);
  const sum = q.data?.meta?.summary;
  const columns = useMemo(() => [
    { id: 'supplyDate', header: 'Date', cell: (s) => <div><p className="whitespace-nowrap">{date(s.supplyDate)}</p><p className="text-xs text-muted">{s.code}</p></div> },
    ...(projectId ? [] : [{ id: 'project', header: 'Project', cell: (s) => <span className="line-clamp-1">{s.project?.name}</span> }]),
    { id: 'material', header: 'Material', cell: (s) => <div><p className="font-semibold">{s.materialSnapshot?.name}</p>{s.type !== 'delivery' && <StatusBadge status={s.type} />}</div> },
    { id: 'qtyMilli', header: 'Qty', headerClassName: 'text-right', className: 'text-right', cell: (s) => <span className={`tabular ${s.qtyMilli < 0 ? 'text-danger' : ''}`}>{qty(s.qtyMilli)} <span className="text-muted">{s.materialSnapshot?.unit}</span></span> },
    { id: 'amount', header: 'Amount', headerClassName: 'text-right', className: 'text-right', cell: (s) => <span className="tabular">{money(s.amount)}{s.transportCharge ? <span className="block text-xs text-muted">+{money(s.transportCharge)} transport</span> : null}</span> },
    { id: 'supplierName', header: 'Supplier / challan', cell: (s) => <div><p>{s.supplierName || '—'}</p><p className="text-xs text-muted">{s.challanNumber || ''}</p></div> },
    { id: 'billingStatus', header: 'Billing', cell: (s) => <StatusBadge status={s.billingStatus} label={s.invoice ? `Invoiced · ${s.invoice.number}` : undefined} /> },
  ], [projectId]);
  const filtered = ['q', 'type', 'billingStatus', 'from', 'to', 'project'].some((k) => params[k]);
  return (
    <>
      {sum && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <KpiCard label="Supplied value" value={money(sum.amount, { compact: true })} sub={`${sum.count} entr${sum.count === 1 ? 'y' : 'ies'}${filtered ? ' (filtered)' : ''}`} />
          <KpiCard label="Transport" value={money(sum.transport, { compact: true })} />
          <KpiCard label="Not yet invoiced" value={money(sum.unbilled, { compact: true })} tone={sum.unbilled ? 'warning' : undefined} />
        </div>
      )}
      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 xl:flex-row xl:items-center">
          <SearchInput value={params.q || ''} onChange={(v) => set({ q: v })} placeholder="Ref, challan, supplier, material…" className="xl:max-w-xs" />
          {!projectId && <Select aria-label="Project" className="xl:w-56" value={params.project || ''} onChange={(e) => set({ project: e.target.value })}><option value="">All projects</option>{(projects.data || []).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</Select>}
          <EnumSelect aria-label="Type" className="xl:w-36" options={SUPPLY_TYPES} placeholder="All types" value={params.type || ''} onChange={(e) => set({ type: e.target.value })} />
          <EnumSelect aria-label="Billing" className="xl:w-40" options={BILLING_STATUSES} placeholder="Any billing" value={params.billingStatus || ''} onChange={(e) => set({ billingStatus: e.target.value })} />
          <div className="flex items-center gap-2"><Input aria-label="From" type="date" className="xl:w-36" value={params.from || ''} onChange={(e) => set({ from: e.target.value })} /><span className="text-muted">–</span><Input aria-label="To" type="date" className="xl:w-36" value={params.to || ''} onChange={(e) => set({ to: e.target.value })} /></div>
          <div className="flex gap-2 xl:ml-auto">
            {can('materialSupplies:export') && <Button variant="outline" onClick={() => openFile(`/material-supplies${qs({ ...query, page: undefined, limit: undefined, format: 'csv' })}`, { download: true })}><Download /> CSV</Button>}
            {can('materialSupplies:create') && <Button onClick={() => setRecording(true)}><Plus /> Record supply</Button>}
          </div>
        </div>
        <DataTable columns={columns} data={q.data?.data} isLoading={q.isPending} error={q.error} onRetry={q.refetch} onRowClick={(s) => setOpenId(s._id)}
          empty={<EmptyState title={filtered ? 'No supply records match' : 'No material supplied yet'} description="Record each delivery with its challan. Returns and corrections keep the history auditable." action={can('materialSupplies:create') && !filtered && <Button size="sm" onClick={() => setRecording(true)}><Plus /> Record supply</Button>} />}
          mobileCard={(s) => <div className="flex justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold">{s.materialSnapshot?.name}</p><p className="text-xs text-muted">{date(s.supplyDate)} · {s.project?.name}</p></div><span className="text-sm tabular">{qty(s.qtyMilli)} {s.materialSnapshot?.unit}</span></div>} />
        <Pagination meta={q.data?.meta} onPage={(p) => set({ page: p })} />
      </Card>
      {recording && <RecordSupplyDialog projectId={projectId || params.project} onClose={() => setRecording(false)} />}
      {openId && <SupplyDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
