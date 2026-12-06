import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { useList, useListParams } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { Avatar, Card } from '@erp/components/ui/primitives';
import { PageHeader, PillTabs } from '@erp/components/ui/page';
import { DataTable, Pagination } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { date, money } from '@erp/lib/format';
import { qs } from '@erp/lib/utils';
import { openFile } from '@erp/lib/api';
import { CUSTOMER_SOURCES, CustomerFormDialog } from './CustomerForm';

export default function CustomersList() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const finance = can('invoices:view', 'payments:view', 'ledger:view');
  const [params, set] = useListParams({ limit: 20 });
  const [creating, setCreating] = useState(false);
  const q = useList('customers', '/customers', params);
  useEffect(() => { document.title = 'Customers · ACW ERP'; }, []);
  const counts = q.data?.meta?.counts || {};

  const columns = useMemo(() => [
    { id: 'name', header: 'Customer', cell: (c) => <div className="flex items-center gap-3"><Avatar name={c.name} className="size-8 bg-soft text-primary" /><div><p className="font-semibold">{c.name}</p><p className="text-xs text-muted">{c.code}</p></div></div> },
    { id: 'phone', header: 'Contact', cell: (c) => <div><p>{c.phone}</p><p className="text-xs text-muted">{c.email || '—'}</p></div> },
    { id: 'city', header: 'City', cell: (c) => c.address?.city || '—' },
    { id: 'projectCount', header: 'Projects', cell: (c) => <span className="tabular">{c.projectCount}{c.activeProjects ? <span className="text-xs text-muted"> · {c.activeProjects} active</span> : ''}</span> },
    ...(finance ? [{ id: 'outstanding', header: 'Outstanding', headerClassName: 'text-right', className: 'text-right', cell: (c) => <span className={`tabular font-semibold ${c.outstanding > 0 ? 'text-warning' : 'text-muted'}`}>{money(c.outstanding)}</span> }] : []),
    { id: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
    { id: 'createdAt', header: 'Added', cell: (c) => <span className="text-muted">{date(c.createdAt)}</span> },
  ], [finance]);

  return (
    <>
      <PageHeader title="Customers" description="Private customer records with projects, estimates, billing and communication history."
        actions={<>
          <Button variant="outline" onClick={() => openFile(`/customers${qs({ q: params.q, status: params.status, source: params.source, format: 'csv' })}`, { download: true })}><Download /> Export CSV</Button>
          {can('customers:create') && <Button onClick={() => setCreating(true)}><Plus /> New customer</Button>}
        </>} />
      <PillTabs className="mb-4" value={params.status || ''} onChange={(s) => set({ status: s })}
        tabs={[{ id: '', label: 'Current' }, { id: 'active', label: 'Active', count: counts.active || 0 }, { id: 'lead', label: 'Leads', count: counts.lead || 0 }, { id: 'inactive', label: 'Inactive', count: counts.inactive || 0 }, { id: 'archived', label: 'Archived', count: counts.archived || 0 }]} />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
          <SearchInput value={params.q || ''} onChange={(v) => set({ q: v })} placeholder="Search name, code, phone, email, city…" className="sm:max-w-sm" />
          <EnumSelect className="sm:w-44" options={CUSTOMER_SOURCES} placeholder="All sources" value={params.source || ''} onChange={(e) => set({ source: e.target.value })} aria-label="Filter by source" />
          <select aria-label="Sort" className="h-10 rounded-[10px] border border-line bg-white px-3 text-sm sm:ml-auto sm:w-44" value={params.sort || '-createdAt'} onChange={(e) => set({ sort: e.target.value })}>
            <option value="-createdAt">Newest first</option><option value="createdAt">Oldest first</option><option value="name">Name A–Z</option><option value="-name">Name Z–A</option>
          </select>
        </div>
        <DataTable columns={columns} data={q.data?.data} isLoading={q.isPending} error={q.error} onRetry={q.refetch} onRowClick={(c) => navigate(`/customers/${c._id}`)}
          empty={<EmptyState title={params.q || params.status ? 'No customers match these filters' : 'No customers yet'} description="Create a customer directly, or convert a website enquiry from the Enquiries inbox." action={can('customers:create') && !params.q && <Button size="sm" onClick={() => setCreating(true)}><Plus /> New customer</Button>} />}
          mobileCard={(c) => <div className="flex items-center gap-3"><Avatar name={c.name} className="bg-soft text-primary" /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{c.name}</p><p className="text-xs text-muted">{c.code} · {c.phone}</p></div>{finance && c.outstanding > 0 ? <span className="text-sm font-semibold text-warning tabular">{money(c.outstanding, { compact: true })}</span> : <StatusBadge status={c.status} />}</div>} />
        <Pagination meta={q.data?.meta} onPage={(p) => set({ page: p })} />
      </Card>
      {creating && <CustomerFormDialog open onOpenChange={setCreating} onSaved={(c) => navigate(`/customers/${c._id}`)} />}
    </>
  );
}
