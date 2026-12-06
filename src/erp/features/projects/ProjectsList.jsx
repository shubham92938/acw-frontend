import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { useList, useListParams } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { Card, Progress } from '@erp/components/ui/primitives';
import { PageHeader, PillTabs } from '@erp/components/ui/page';
import { DataTable, Pagination } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Button } from '@erp/components/ui/button';
import { EnumSelect, UserSelect } from '@erp/components/shared/pickers';
import { date } from '@erp/lib/format';
import { humanize, qs } from '@erp/lib/utils';
import { openFile } from '@erp/lib/api';
import { PROJECT_TYPES, TYPE_LABELS } from './constants';

const GROUPS = [
  { id: '', label: 'All' },
  { id: 'enquiry,planning,design,quotation,approved', label: 'Pre-construction', keys: ['enquiry', 'planning', 'design', 'quotation', 'approved'] },
  { id: 'in_progress', label: 'In progress', keys: ['in_progress'] },
  { id: 'on_hold', label: 'On hold', keys: ['on_hold'] },
  { id: 'completed', label: 'Completed', keys: ['completed'] },
  { id: 'handed_over', label: 'Handed over', keys: ['handed_over'] },
  { id: 'cancelled', label: 'Cancelled', keys: ['cancelled'] },
];

export default function ProjectsList() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, set] = useListParams({ limit: 20 });
  const q = useList('projects', '/projects', params);
  useEffect(() => { document.title = 'Projects · ACW ERP'; }, []);
  const counts = q.data?.meta?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const columns = useMemo(() => [
    { id: 'name', header: 'Project', cell: (p) => <div className="max-w-64"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-muted">{p.code} · {TYPE_LABELS[p.projectType] || humanize(p.projectType)}</p></div> },
    { id: 'customer', header: 'Customer', cell: (p) => <div><p>{p.customer?.name}</p><p className="text-xs text-muted">{p.city || ''}</p></div> },
    { id: 'manager', header: 'Manager', cell: (p) => p.manager?.name || <span className="text-muted">—</span> },
    { id: 'progress', header: 'Stages', cell: (p) => <div className="w-32"><Progress value={p.progress} /><p className="mt-1 text-xs text-muted tabular">{p.progress}% · {p.stagesDone}/{p.stagesTotal} done</p></div> },
    { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    { id: 'expectedCompletionDate', header: 'Target', cell: (p) => <span className={p.expectedCompletionDate && new Date(p.expectedCompletionDate) < new Date() && !['completed', 'handed_over', 'cancelled'].includes(p.status) ? 'font-semibold text-danger' : 'text-muted'}>{date(p.expectedCompletionDate)}</span> },
  ], []);

  return (
    <>
      <PageHeader title="Projects" description={can('projects:view_all') ? 'All construction and design projects.' : 'Projects you manage or are assigned to.'}
        actions={<>
          <Button variant="outline" onClick={() => openFile(`/projects${qs({ q: params.q, status: params.status, format: 'csv' })}`, { download: true })}><Download /> Export CSV</Button>
          {can('projects:create') && <Button onClick={() => navigate('/projects/new')}><Plus /> New project</Button>}
        </>} />
      <PillTabs className="mb-4" value={params.status || ''} onChange={(s) => set({ status: s })}
        tabs={GROUPS.map((g) => ({ id: g.id, label: g.label, count: g.keys ? g.keys.reduce((s, k) => s + (counts[k] || 0), 0) : total }))} />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
          <SearchInput value={params.q || ''} onChange={(v) => set({ q: v })} placeholder="Search project, code, city…" className="sm:max-w-sm" />
          <EnumSelect className="sm:w-48" options={PROJECT_TYPES} labels={TYPE_LABELS} placeholder="All types" value={params.projectType || ''} onChange={(e) => set({ projectType: e.target.value })} aria-label="Filter by type" />
          {can('projects:view_all') && <UserSelect className="sm:w-48" placeholder="Any manager" value={params.manager || ''} onChange={(e) => set({ manager: e.target.value })} aria-label="Filter by manager" />}
        </div>
        <DataTable columns={columns} data={q.data?.data} isLoading={q.isPending} error={q.error} onRetry={q.refetch} onRowClick={(p) => navigate(`/projects/${p._id}`)}
          empty={<EmptyState title={params.q || params.status ? 'No projects match these filters' : 'No projects yet'} description={can('projects:view_all') ? 'Create a project for a customer, or convert a website enquiry.' : 'You’ll see projects here once you’re assigned to one.'} action={can('projects:create') && !params.q && <Button size="sm" onClick={() => navigate('/projects/new')}><Plus /> New project</Button>} />}
          mobileCard={(p) => <div><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-muted">{p.code} · {p.customer?.name}</p></div><StatusBadge status={p.status} /></div><Progress value={p.progress} className="mt-2.5" /></div>} />
        <Pagination meta={q.data?.meta} onPage={(pg) => set({ page: pg })} />
      </Card>
    </>
  );
}
