import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Download } from 'lucide-react';
import { useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile } from '@erp/lib/api';
import { Card, Progress, Select, Skeleton } from '@erp/components/ui/primitives';
import { EmptyState, ErrorState } from '@erp/components/ui/states';
import { Button } from '@erp/components/ui/button';
import { StatusBadge } from '@erp/components/ui/status';
import { money } from '@erp/lib/format';

/** Planned vs supplied across projects (from the comparison report). */
export default function PlansTab() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [pick, setPick] = useState('');
  const q = useGet(['materials-comparison'], '/materials/comparison');
  const projects = useQuery({ queryKey: ['options', 'projects'], queryFn: () => api('/projects/options?active=true'), staleTime: 60_000 });
  return (
    <>
      <Card className="mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <p className="text-sm font-semibold">Open a project’s material plan</p>
        <Select aria-label="Project" className="sm:w-72" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Select project…</option>{(projects.data || []).map((p) => <option key={p._id} value={p._id}>{p.name} · {p.code}</option>)}
        </Select>
        <Button disabled={!pick} onClick={() => navigate(`/materials/plans/${pick}`)}>Open plan <ArrowRight /></Button>
        {can('materialPlans:export') && <Button variant="outline" className="sm:ml-auto" onClick={() => openFile('/materials/comparison?format=csv', { download: true })}><Download /> Planned vs supplied CSV</Button>}
      </Card>
      {q.isPending ? <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-40" />)}</div> : q.isError ? <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card> : !q.data.length ? (
        <Card><EmptyState title="No material plans yet" description="Pick a project above and add the materials it needs. Each line locks in the rate at the time of planning." /></Card>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {q.data.map(({ project: p, rows, totals }) => {
            const pct = totals.plannedValue ? Math.min(100, Math.round((totals.suppliedValue / totals.plannedValue) * 100)) : 0;
            return (
              <li key={p._id}>
                <Link to={`/materials/plans/${p._id}`} className="block rounded-[var(--radius-card)] border border-line bg-white p-5 transition-shadow hover:shadow-[var(--shadow-card)]">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-muted">{p.code} · {rows.length} material{rows.length === 1 ? '' : 's'}</p></div><StatusBadge status={p.status} /></div>
                  <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div><p className="text-xs text-muted">Planned</p><p className="font-semibold tabular">{money(totals.plannedValue, { compact: true })}</p></div>
                    <div><p className="text-xs text-muted">Supplied</p><p className="font-semibold tabular">{money(totals.suppliedValue, { compact: true })}</p></div>
                    <div><p className="text-xs text-muted">Variance</p><p className={`font-semibold tabular ${totals.variance > 0 ? 'text-danger' : ''}`}>{totals.variance > 0 ? '+' : ''}{money(totals.variance, { compact: true })}</p></div>
                  </div>
                  <Progress className="mt-3" value={pct} tone={totals.variance > 0 ? 'warning' : 'primary'} />
                  <p className="mt-2 text-xs text-muted">{pct}% of planned value supplied{totals.overSuppliedItems ? <> · <span className="font-semibold text-danger">{totals.overSuppliedItems} over-supplied / unplanned</span></> : ''}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
