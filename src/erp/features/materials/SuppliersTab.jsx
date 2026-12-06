import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApiMutation, useGet } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';
import { Card, Field, Input, Textarea } from '@erp/components/ui/primitives';
import { DataTable } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { qs } from '@erp/lib/utils';

export default function SuppliersTab() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const q = useGet(['suppliers', search], `/suppliers${qs({ q: search })}`);
  const [editing, setEditing] = useState(null);
  const canCreate = can('materials:create') || can('materialSupplies:create');
  const columns = useMemo(() => [
    { id: 'name', header: 'Supplier', cell: (s) => <div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted">{s.contactPerson || '—'}</p></div> },
    { id: 'phone', header: 'Contact', cell: (s) => <div><p>{s.phone || '—'}</p><p className="text-xs text-muted">{s.email || ''}</p></div> },
    { id: 'gstin', header: 'GSTIN', cell: (s) => <span className="font-mono text-xs">{s.gstin || '—'}</span> },
    { id: 'address', header: 'Address', cell: (s) => <span className="line-clamp-1 text-muted">{s.address || '—'}</span> },
    { id: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
  ], []);
  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, contact, phone…" className="sm:max-w-xs" />
        {canCreate && <Button className="sm:ml-auto" onClick={() => setEditing({})}><Plus /> Add supplier</Button>}
      </div>
      <DataTable columns={columns} data={q.data} isLoading={q.isPending} error={q.error} onRetry={q.refetch} onRowClick={can('materials:edit') ? (s) => setEditing(s) : undefined}
        empty={<EmptyState title={search ? 'No suppliers match' : 'No suppliers yet'} description="Suppliers can be linked to materials and supply records." action={canCreate && !search && <Button size="sm" onClick={() => setEditing({})}><Plus /> Add supplier</Button>} />}
        mobileCard={(s) => <div className="flex justify-between gap-3"><div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted">{s.phone || '—'}</p></div><StatusBadge status={s.status} /></div>} />
      {editing && <SupplierFormDialog supplier={editing._id ? editing : null} onClose={() => setEditing(null)} />}
    </Card>
  );
}

export function SupplierFormDialog({ supplier, onClose, onSaved }) {
  const [v, setV] = useState({ name: supplier?.name || '', contactPerson: supplier?.contactPerson || '', phone: supplier?.phone || '', email: supplier?.email || '', gstin: supplier?.gstin || '', address: supplier?.address || '', notes: supplier?.notes || '', status: supplier?.status || 'active' });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const [touched, setTouched] = useState(false);
  const errors = {
    name: v.name.trim().length < 2 && 'Enter the supplier name',
    email: v.email && !/^\S+@\S+\.\S+$/.test(v.email) && 'Enter a valid email',
    phone: v.phone && !/^[+\d][\d\s-]{6,19}$/.test(v.phone) && 'Enter a valid phone number',
    gstin: v.gstin && !/^[0-9A-Z]{15}$/i.test(v.gstin) && 'GSTIN has 15 characters',
  };
  const valid = !Object.values(errors).some(Boolean);
  const m = useApiMutation(() => (supplier ? api(`/suppliers/${supplier._id}`, { method: 'PATCH', body: v }) : api('/suppliers', { method: 'POST', body: { ...v, gstin: v.gstin.toUpperCase() } })), {
    invalidate: ['suppliers'], success: supplier ? 'Supplier updated' : 'Supplier added', onSuccess: (d) => { onClose(); onSaved?.(d); },
  });
  const err = (k) => (touched ? errors[k] || undefined : undefined);
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={supplier ? `Edit ${supplier.name}` : 'Add supplier'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => { setTouched(true); if (valid) m.mutate(); }}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Supplier name" htmlFor="sf-name" required error={err('name')} className="sm:col-span-2"><Input id="sf-name" value={v.name} onChange={set('name')} /></Field>
        <Field label="Contact person" htmlFor="sf-cp"><Input id="sf-cp" value={v.contactPerson} onChange={set('contactPerson')} /></Field>
        <Field label="Phone" htmlFor="sf-ph" error={err('phone')}><Input id="sf-ph" type="tel" value={v.phone} onChange={set('phone')} /></Field>
        <Field label="Email" htmlFor="sf-em" error={err('email')}><Input id="sf-em" type="email" value={v.email} onChange={set('email')} /></Field>
        <Field label="GSTIN" htmlFor="sf-gst" error={err('gstin')}><Input id="sf-gst" value={v.gstin} onChange={set('gstin')} maxLength={15} className="uppercase" /></Field>
        <Field label="Address" htmlFor="sf-addr" className="sm:col-span-2"><Textarea id="sf-addr" rows={2} value={v.address} onChange={set('address')} /></Field>
        <Field label="Notes" htmlFor="sf-notes"><Input id="sf-notes" value={v.notes} onChange={set('notes')} /></Field>
        <Field label="Status" htmlFor="sf-st"><EnumSelect id="sf-st" options={['active', 'inactive']} value={v.status} onChange={set('status')} /></Field>
      </div>
    </Modal>
  );
}
