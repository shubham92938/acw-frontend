import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Upload } from 'lucide-react';
import { useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { useCrumb } from '@erp/components/layout/Breadcrumbs';
import { Card, Skeleton } from '@erp/components/ui/primitives';
import { PageHeader } from '@erp/components/ui/page';
import { StatusBadge } from '@erp/components/ui/status';
import { ErrorState } from '@erp/components/ui/states';
import { Button } from '@erp/components/ui/button';
import { DESIGN_FLOORS, FLOOR_LABELS } from './constants';
import { DesignCard } from './DesignsList';
import { UploadDesignDialog } from './UploadDesignDialog';

/** Floor-wise House Design Workspace for one project (missing reference screen — designed for ACW). */
export default function ProjectDesignWorkspace() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const q = useGet(['design-workspace', projectId], `/designs/workspace/${projectId}`);
  const [upload, setUpload] = useState(null);
  const [showEmpty, setShowEmpty] = useState(false);
  useCrumb(q.data ? `${q.data.project.code} workspace` : null);
  useEffect(() => { if (q.data) document.title = `Designs · ${q.data.project.name} · ACW ERP`; }, [q.data]);
  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-14 w-96" /><Skeleton className="h-72" /></div>;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const { project, floors, summary } = q.data;
  const visible = DESIGN_FLOORS.filter((f) => floors[f].length || (showEmpty && !['all', 'not_applicable'].includes(f)));

  return (
    <>
      <Link to={`/projects/${project._id}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />{project.name}</Link>
      <PageHeader title="House Design Workspace" description={`${project.name} · ${project.code}${project.customer ? ` · ${project.customer.name}` : ''}`}
        actions={<>
          <Button variant="outline" onClick={() => setShowEmpty((s) => !s)}>{showEmpty ? 'Hide empty floors' : 'Show all floors'}</Button>
          {can('designs:create') && <Button onClick={() => setUpload('ground')}><Upload /> Upload drawing</Button>}
        </>}>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-white px-2.5 py-1 font-semibold ring-1 ring-line">{summary.total} drawings</span>
          {['approved', 'under_review', 'revision_requested', 'draft', 'rejected'].filter((s) => summary[s]).map((s) => <StatusBadge key={s} status={s} label={`${summary[s]} ${s.replace(/_/g, ' ')}`} />)}
        </div>
      </PageHeader>

      {!visible.length ? (
        <Card className="px-6 py-14 text-center">
          <p className="font-display text-lg font-bold">No drawings for this project yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Organise plans by floor — site plan, foundation, ground, first floor and so on. Each drawing keeps its full version and approval history.</p>
          {can('designs:create') && <Button className="mt-5" onClick={() => setUpload('site')}><Upload /> Upload the first drawing</Button>}
        </Card>
      ) : (
        <div className="space-y-6">
          {visible.map((f) => (
            <section key={f} aria-labelledby={`floor-${f}`}>
              <div className="mb-3 flex items-center gap-3">
                <h2 id={`floor-${f}`} className="font-display text-lg font-bold">{FLOOR_LABELS[f]}</h2>
                <span className="text-xs text-muted">{floors[f].length} drawing{floors[f].length === 1 ? '' : 's'} · {floors[f].filter((d) => d.status === 'approved').length} approved</span>
                <span className="h-px flex-1 bg-line" />
                {can('designs:create') && <Button size="xs" variant="soft" onClick={() => setUpload(f)}><Plus /> Add</Button>}
              </div>
              {floors[f].length ? (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{floors[f].map((d) => <li key={d._id}><DesignCard d={d} /></li>)}</ul>
              ) : <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No drawings for this floor yet.</p>}
            </section>
          ))}
        </div>
      )}
      {upload && <UploadDesignDialog open onOpenChange={(o) => !o && setUpload(null)} projectId={project._id} floor={upload} onCreated={(d) => navigate(`/designs/${d._id}`)} />}
    </>
  );
}
