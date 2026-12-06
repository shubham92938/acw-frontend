import { useState } from 'react';
import { useGet } from '@erp/hooks/useApi';
import { Card, Skeleton } from '@erp/components/ui/primitives';
import { Pagination } from '@erp/components/ui/data-table';
import { EmptyState, ErrorState } from '@erp/components/ui/states';
import { dateTime } from '@erp/lib/format';
import { humanize } from '@erp/lib/utils';

export function ActivityTab({ project }) {
  const [page, setPage] = useState(1);
  const q = useGet(['project-activity', project._id, page], `/projects/${project._id}/activity?page=${page}&limit=30`);
  if (q.isPending) return <Skeleton className="h-64" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={q.refetch} /></Card>;
  const items = q.data?.data || q.data || [];
  return (
    <Card className="overflow-hidden">
      {!items.length ? <EmptyState title="No activity yet" /> : (
        <ol className="divide-y divide-line">
          {items.map((a) => (
            <li key={a._id} className="flex gap-3 px-5 py-3.5">
              <span className="mt-0.5 h-fit shrink-0 rounded-md bg-soft px-2 py-0.5 text-[11px] font-semibold capitalize text-primary">{humanize(a.type)}</span>
              <div className="min-w-0 flex-1"><p className="text-sm">{a.message}</p><p className="mt-0.5 text-xs text-muted">{a.actor?.name || 'System'} · {dateTime(a.createdAt)}</p></div>
            </li>
          ))}
        </ol>
      )}
      {q.data?.meta && <Pagination meta={q.data.meta} onPage={setPage} />}
    </Card>
  );
}
