import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { useList, useListParams } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { Card } from '@erp/components/ui/primitives';
import { PageHeader, PillTabs } from '@erp/components/ui/page';
import { DataTable, Pagination } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { ago, dateTime } from '@erp/lib/format';
import { humanize, qs } from '@erp/lib/utils';
import { openFile } from '@erp/lib/api';
import { ENQUIRY_SOURCES, STATUS_LABELS } from './constants';
import { NewEnquiryDialog } from './NewEnquiryDialog';

const TABS = ['', 'new', 'contacted', 'site_visit_scheduled', 'quoted', 'converted', 'closed', 'spam'];

export default function EnquiriesList() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, set] = useListParams({ limit: 20 });
  const [creating, setCreating] = useState(false);
  const q = useList('enquiries', '/enquiries', params);
  useEffect(() => { document.title = 'Enquiries · ACW ERP'; }, []);
  const counts = q.data?.meta?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const columns = useMemo(() => [
    { id: 'reference', header: 'Reference', cell: (e) => <span className="font-semibold text-primary">{e.reference}</span> },
    { id: 'name', header: 'Contact', cell: (e) => <div><p className="font-semibold">{e.name}</p><p className="text-xs text-muted">{e.phone}{e.email ? ` · ${e.email}` : ''}</p></div> },
    { id: 'service', header: 'Requirement', cell: (e) => <div className="max-w-56"><p className="truncate">{e.service || e.subject || '—'}</p><p className="truncate text-xs text-muted">{[e.location, e.budgetRange].filter(Boolean).join(' · ')}</p></div> },
    { id: 'source', header: 'Source', cell: (e) => <span className="text-muted">{humanize(e.source)}</span> },
    { id: 'assignedTo', header: 'Assigned', cell: (e) => e.assignedTo?.name || <span className="text-muted">—</span> },
    { id: 'status', header: 'Status', cell: (e) => <StatusBadge status={e.status} label={STATUS_LABELS[e.status]} /> },
    { id: 'submittedAt', header: 'Received', cell: (e) => <span className="whitespace-nowrap text-muted" title={dateTime(e.submittedAt)}>{ago(e.submittedAt)}</span> },
  ], []);

  return (
    <>
      <PageHeader title="Enquiries" description="Quote requests and contact messages from the website, plus enquiries recorded by the team."
        actions={<>
          {can('enquiries:export', 'enquiries:view') && <Button variant="outline" onClick={() => openFile(`/enquiries${qs({ ...params, page: undefined, limit: undefined, format: 'csv' })}`, { download: true })}><Download /> Export CSV</Button>}
          {can('enquiries:create') && <Button onClick={() => setCreating(true)}><Plus /> Record enquiry</Button>}
        </>} />
      <PillTabs className="mb-4" value={params.status || ''} onChange={(s) => set({ status: s })}
        tabs={TABS.map((s) => ({ id: s, label: s ? (STATUS_LABELS[s] || humanize(s)) : 'All', count: s ? counts[s] || 0 : total }))} />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
          <SearchInput value={params.q || ''} onChange={(v) => set({ q: v })} placeholder="Search reference, name, phone, location…" className="sm:max-w-sm" />
          <EnumSelect className="sm:w-48" options={ENQUIRY_SOURCES} placeholder="All sources" value={params.source || ''} onChange={(e) => set({ source: e.target.value })} aria-label="Filter by source" />
        </div>
        <DataTable columns={columns} data={q.data?.data} isLoading={q.isPending} error={q.error} onRetry={q.refetch} onRowClick={(e) => navigate(`/enquiries/${e._id}`)}
          empty={<EmptyState title={params.q || params.status || params.source ? 'No enquiries match these filters' : 'No enquiries yet'} description="Requests submitted from the public website’s quote and contact forms appear here automatically." />}
          mobileCard={(e) => <div><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{e.name}</p><p className="text-xs text-muted">{e.reference} · {ago(e.submittedAt)}</p></div><StatusBadge status={e.status} label={STATUS_LABELS[e.status]} /></div><p className="mt-1.5 truncate text-sm text-charcoal/80">{e.service || e.subject}</p></div>} />
        <Pagination meta={q.data?.meta} onPage={(p) => set({ page: p })} />
      </Card>
      {creating && <NewEnquiryDialog open onOpenChange={setCreating} onCreated={(e) => navigate(`/enquiries/${e._id}`)} />}
    </>
  );
}
