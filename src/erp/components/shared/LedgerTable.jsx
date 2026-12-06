import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileText } from 'lucide-react';
import { useGet } from '@erp/hooks/useApi';
import { openFile } from '@erp/lib/api';
import { date, money } from '@erp/lib/format';
import { qs } from '@erp/lib/utils';
import { Button } from '@erp/components/ui/button';
import { Input, Skeleton } from '@erp/components/ui/primitives';
import { EmptyState, ErrorState } from '@erp/components/ui/states';

const LINK = { invoice: (id) => `/invoices/${id}`, invoice_cancelled: (id) => `/invoices/${id}`, payment: (id) => `/payments/${id}`, payment_voided: (id) => `/payments/${id}` };

/** Customer statement: running balance computed on the server (debit = billed, credit = received). */
export function LedgerTable({ customerId, projectId }) {
  const [range, setRange] = useState({ from: '', to: '' });
  const params = { project: projectId, from: range.from || undefined, to: range.to || undefined };
  const q = useGet(['ledger', customerId, params], `/ledger/${customerId}${qs(params)}`);
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
        <label className="text-xs font-semibold text-muted">From<Input type="date" className="mt-1 w-40" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
        <label className="text-xs font-semibold text-muted">To<Input type="date" className="mt-1 w-40" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => openFile(`/ledger/${customerId}${qs({ ...params, format: 'csv' })}`, { download: true })}><Download /> CSV</Button>
          <Button variant="outline" size="sm" onClick={() => openFile(`/ledger/${customerId}/pdf${qs(params)}`)}><FileText /> Statement PDF</Button>
        </div>
      </div>
      {q.isPending ? <div className="space-y-2 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div> : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : (
        <>
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
            {[['Opening', q.data.openingBalance], ['Billed (Dr)', q.data.totals.debit], ['Received (Cr)', q.data.totals.credit], ['Closing balance', q.data.closingBalance]].map(([k, v]) => (
              <div key={k} className="bg-white px-4 py-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{k}</p><p className={`mt-0.5 font-display text-lg font-bold tabular ${k === 'Closing balance' && v > 0 ? 'text-warning' : ''}`}>{money(v)}</p></div>
            ))}
          </div>
          {q.data.advanceAvailable > 0 && <p className="border-b border-line bg-soft/40 px-4 py-2 text-sm">Unallocated advance available: <strong className="tabular">{money(q.data.advanceAvailable)}</strong></p>}
          {q.data.entries.length ? (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr className="border-b border-line bg-canvas/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted"><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Reference</th><th className="px-4 py-2.5">Description</th><th className="px-4 py-2.5 text-right">Debit</th><th className="px-4 py-2.5 text-right">Credit</th><th className="px-4 py-2.5 text-right">Balance</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {q.data.entries.map((e, i) => (
                    <tr key={`${e.type}-${e.id || i}-${i}`}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted">{date(e.date)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold">{LINK[e.type] && e.id ? <Link className="text-primary hover:underline" to={LINK[e.type](e.id)}>{e.ref}</Link> : e.ref}</td>
                      <td className="px-4 py-2.5">{e.description}</td>
                      <td className="px-4 py-2.5 text-right tabular">{e.debit ? money(e.debit) : ''}</td>
                      <td className="px-4 py-2.5 text-right tabular text-success">{e.credit ? money(e.credit) : ''}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular">{money(e.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState compact title="No ledger entries in this period" description="Issued invoices, payments, credit notes and adjustments appear here." />}
        </>
      )}
    </div>
  );
}
