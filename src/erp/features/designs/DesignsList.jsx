import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, Upload } from 'lucide-react';
import { useList, useListParams } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';
import { Card, Select, Skeleton } from '@erp/components/ui/primitives';
import { PageHeader, PillTabs } from '@erp/components/ui/page';
import { Pagination } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState, ErrorState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { DrawingThumb } from '@erp/components/shared/DrawingViewer';
import { ago } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';
import { CATEGORY_LABELS, DESIGN_CATEGORIES, DESIGN_FLOORS, DESIGN_STATUSES, FLOOR_LABELS } from './constants';
import { UploadDesignDialog } from './UploadDesignDialog';

export default function DesignsList() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, set] = useListParams({ limit: 24 });
  const [uploading, setUploading] = useState(false);
  const q = useList('designs', '/designs', params);
  const projects = useQuery({ queryKey: ['options', 'projects-all'], queryFn: () => api('/projects/options'), staleTime: 60_000 });
  useEffect(() => { document.title = 'House Design & Plans · ACW ERP'; }, []);
  const counts = q.data?.meta?.counts || {};
  const total = Object.entries(counts).filter(([k]) => k !== 'archived').reduce((a, [, b]) => a + b, 0);

  return (
    <>
      <PageHeader title="House Design & Plans" description="Floor-wise drawings with versions, internal review and customer approval."
        actions={<>
          {params.project && <Button variant="outline" onClick={() => navigate(`/designs/project/${params.project}`)}><LayoutGrid /> Floor-wise workspace</Button>}
          {can('designs:create') && <Button onClick={() => setUploading(true)}><Upload /> Upload drawing</Button>}
        </>} />
      <PillTabs className="mb-4" value={params.status || ''} onChange={(s) => set({ status: s })}
        tabs={[{ id: '', label: 'All', count: total }, ...DESIGN_STATUSES.map((s) => ({ id: s, label: humanize(s), count: counts[s] || 0 }))]} />
      <Card className="mb-4 flex flex-col gap-3 p-4 lg:flex-row">
        <SearchInput value={params.q || ''} onChange={(v) => set({ q: v })} placeholder="Search title or code…" className="lg:max-w-xs" />
        <Select aria-label="Project" className="lg:w-64" value={params.project || ''} onChange={(e) => set({ project: e.target.value })}>
          <option value="">All projects</option>{(projects.data || []).map((p) => <option key={p._id} value={p._id}>{p.name} · {p.code}</option>)}
        </Select>
        <EnumSelect aria-label="Category" className="lg:w-44" options={DESIGN_CATEGORIES} labels={CATEGORY_LABELS} placeholder="All categories" value={params.category || ''} onChange={(e) => set({ category: e.target.value })} />
        <EnumSelect aria-label="Floor" className="lg:w-40" options={DESIGN_FLOORS} labels={FLOOR_LABELS} placeholder="All floors" value={params.floor || ''} onChange={(e) => set({ floor: e.target.value })} />
      </Card>
      {q.isError ? <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card> : q.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-64" />)}</div>
      ) : !q.data.data.length ? (
        <Card><EmptyState title={Object.keys(params).some((k) => !['page', 'limit'].includes(k) && params[k]) ? 'No drawings match these filters' : 'No drawings yet'} description="Upload floor plans, elevations, structural and MEP drawings per project and floor." action={can('designs:create') && <Button size="sm" onClick={() => setUploading(true)}><Upload /> Upload drawing</Button>} /></Card>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {q.data.data.map((d) => <li key={d._id}><DesignCard d={d} showProject /></li>)}
          </ul>
          <Card className="mt-4"><Pagination meta={q.data.meta} onPage={(p) => set({ page: p })} /></Card>
        </>
      )}
      {uploading && <UploadDesignDialog open onOpenChange={setUploading} projectId={params.project} onCreated={(d) => navigate(`/designs/${d._id}`)} />}
    </>
  );
}

export function DesignCard({ d, showProject }) {
  return (
    <Link to={`/designs/${d._id}`} className="group block overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition-shadow hover:shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-primary">
      <div className="relative aspect-[4/3] overflow-hidden border-b border-line"><DrawingThumb file={d.currentFiles?.[0]} className="transition-transform duration-300 group-hover:scale-[1.03]" />
        <span className="absolute left-2.5 top-2.5 rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-bold tabular">{d.currentVersion}</span>
        {d.currentFiles?.length > 1 && <span className="absolute right-2.5 top-2.5 rounded-md bg-charcoal/80 px-2 py-0.5 text-[11px] font-semibold text-white">{d.currentFiles.length} files</span>}
      </div>
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2"><p className="line-clamp-2 font-semibold leading-snug">{d.title}</p><StatusBadge status={d.status} /></div>
        <p className="mt-1 text-xs text-muted">{d.code} · {CATEGORY_LABELS[d.category] || humanize(d.category)} · {FLOOR_LABELS[d.floor] || humanize(d.floor)}</p>
        {showProject && d.project && <p className="mt-0.5 truncate text-xs text-muted">{d.project.name}</p>}
        <p className="mt-1.5 text-[11px] text-muted">{d.versionCount} version{d.versionCount === 1 ? '' : 's'} · updated {ago(d.updatedAt)}{d.designer ? ` · ${d.designer.name}` : ''}</p>
      </div>
    </Link>
  );
}
