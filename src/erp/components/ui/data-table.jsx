import { useMemo } from 'react';
import { useTable, tableFeatures } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Skeleton } from './primitives';
import { EmptyState, ErrorState } from './states';
import { Button } from './button';
import { cn } from '@erp/lib/utils';

const features = tableFeatures({});
const EMPTY = [];

/**
 * Server-paginated table. `columns`: [{ id, header, cell: (row) => node, className, headerClassName }].
 * Uses TanStack Table v9 core for header/row models; rendering stays semantic HTML.
 */
export function DataTable({ columns, data, isLoading, error, onRetry, onRowClick, empty, rowKey = (r) => r._id, mobileCard, className, dense }) {
  const tableColumns = useMemo(() => columns.map((c) => ({ id: c.id, header: () => c.header, accessorFn: (row) => row[c.id], cell: (info) => (c.cell ? c.cell(info.row.original) : info.getValue() ?? '—'), meta: c })), [columns]);
  const table = useTable({ features, columns: tableColumns, data: data || EMPTY, getRowId: (row, i) => String(rowKey(row) ?? i) });

  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  const rows = table.getRowModel().rows;
  return (
    <div className={className}>
      <div className={cn('overflow-x-auto scrollbar-thin', mobileCard && 'hidden md:block')}>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id} className="border-b border-line bg-canvas/60">
                {g.headers.map((h) => (
                  <th key={h.id} scope="col" className={cn('whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted', h.column.columnDef.meta?.headerClassName)}>
                    <table.FlexRender header={h} />
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-line">
            {isLoading && Array.from({ length: 6 }).map((_, i) => (
              <tr key={`sk${i}`}>{columns.map((c) => <td key={c.id} className="px-4 py-3.5"><Skeleton className="h-4 w-3/4" /></td>)}</tr>
            ))}
            {!isLoading && rows.map((row) => (
              <tr key={row.id} onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onRowClick(row.original); } } : undefined}
                className={cn('transition-colors', onRowClick && 'cursor-pointer hover:bg-canvas/70 focus-visible:bg-soft/50 focus-visible:outline-none')}>
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className={cn('px-4 align-middle', dense ? 'py-2.5' : 'py-3.5', cell.column.columnDef.meta?.className)}>
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mobileCard && (
        <ul className="divide-y divide-line md:hidden">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <li key={i} className="p-4"><Skeleton className="h-12" /></li>)}
          {!isLoading && (data || []).map((r) => (
            <li key={rowKey(r)}>
              <button type="button" disabled={!onRowClick} onClick={() => onRowClick?.(r)} className="block w-full p-4 text-left hover:bg-canvas/60">{mobileCard(r)}</button>
            </li>
          ))}
        </ul>
      )}
      {!isLoading && rows.length === 0 && (empty || <EmptyState compact title="Nothing here yet" />)}
    </div>
  );
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.total <= meta.limit) return null;
  const pages = Math.ceil(meta.total / meta.limit);
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.total, meta.page * meta.limit);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted">
      <span className="tabular">{from}–{to} of {meta.total}</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" onClick={() => onPage(meta.page - 1)} disabled={meta.page <= 1} aria-label="Previous page"><ChevronLeft /></Button>
        <span className="px-2 tabular">{meta.page} / {pages}</span>
        <Button variant="outline" size="icon" onClick={() => onPage(meta.page + 1)} disabled={meta.page >= pages} aria-label="Next page"><ChevronRight /></Button>
      </div>
    </nav>
  );
}
