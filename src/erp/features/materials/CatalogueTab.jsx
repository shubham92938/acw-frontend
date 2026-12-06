import { useMemo, useState } from 'react';
import { Download, ImagePlus, Pencil, Plus, TrendingUp } from 'lucide-react';
import { useApiMutation, useGet, useList, useListParams } from '@erp/hooks/useApi';
import { useAuth } from '@erp/auth/AuthProvider';
import { api, openFile, toFormData } from '@erp/lib/api';
import { Card, Checkbox, DescriptionList, Field, Input, Select, Skeleton, Textarea } from '@erp/components/ui/primitives';
import { DataTable, Pagination } from '@erp/components/ui/data-table';
import { StatusBadge } from '@erp/components/ui/status';
import { EmptyState, ErrorState } from '@erp/components/ui/states';
import { SearchInput } from '@erp/components/ui/search-input';
import { Drawer, Modal } from '@erp/components/ui/dialog';
import { Button } from '@erp/components/ui/button';
import { EnumSelect } from '@erp/components/shared/pickers';
import { date, dateTime, isoDay, money, qty, toRupeeInput } from '@erp/lib/format';
import { humanize, qs } from '@erp/lib/utils';
import { DECIMAL, MATERIAL_CATEGORIES, UNITS, clean } from './constants';

export const materialImage = (id) => `/api/v1/public/files/${id}`;

export default function CatalogueTab() {
  const { can } = useAuth();
  const [params, set] = useListParams({ limit: 50 });
  const { tab, ...query } = params; // eslint-disable-line no-unused-vars
  const q = useList('materials', '/materials', query);
  const [openId, setOpenId] = useState(null);
  const [editing, setEditing] = useState(null);
  const counts = q.data?.meta?.counts || {};
  const columns = useMemo(() => [
    { id: 'name', header: 'Material', cell: (m) => <div className="flex items-center gap-3">
      <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-canvas ring-1 ring-line">{m.image ? <img src={materialImage(m.image)} alt="" className="size-full object-cover" loading="lazy" /> : null}</span>
      <div className="min-w-0"><p className="font-semibold">{m.name}</p><p className="text-xs text-muted">{m.code}{m.brand ? ` · ${m.brand}` : ''}{m.grade ? ` · ${m.grade}` : ''}</p></div></div> },
    { id: 'category', header: 'Category', cell: (m) => humanize(m.category) },
    { id: 'currentRate', header: 'Current rate', headerClassName: 'text-right', className: 'text-right', cell: (m) => <span className="tabular font-semibold">{money(m.currentRate)}<span className="font-normal text-muted"> / {humanize(m.unit)}</span></span> },
    { id: 'rateUpdatedAt', header: 'Rate updated', cell: (m) => <span className="text-muted">{date(m.rateUpdatedAt)}</span> },
    { id: 'preferredSupplier', header: 'Preferred supplier', cell: (m) => m.preferredSupplier?.name || <span className="text-muted">—</span> },
    { id: 'status', header: 'Status', cell: (m) => <StatusBadge status={m.status} /> },
  ], []);

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
        <SearchInput value={params.q || ''} onChange={(v) => set({ q: v })} placeholder="Search name, code, brand…" className="lg:max-w-xs" />
        <Select aria-label="Category" className="lg:w-48" value={params.category || ''} onChange={(e) => set({ category: e.target.value })}>
          <option value="">All categories</option>{MATERIAL_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}{counts[c] ? ` (${counts[c]})` : ''}</option>)}
        </Select>
        <EnumSelect aria-label="Status" className="lg:w-36" options={['active', 'inactive']} placeholder="Any status" value={params.status || ''} onChange={(e) => set({ status: e.target.value })} />
        <div className="flex gap-2 lg:ml-auto">
          {can('materials:export') && <Button variant="outline" onClick={() => openFile(`/materials${qs({ ...query, page: undefined, limit: undefined, format: 'csv' })}`, { download: true })}><Download /> CSV</Button>}
          {can('materials:create') && <Button onClick={() => setEditing({})}><Plus /> Add material</Button>}
        </div>
      </div>
      <DataTable columns={columns} data={q.data?.data} isLoading={q.isPending} error={q.error} onRetry={q.refetch} onRowClick={(m) => setOpenId(m._id)}
        empty={<EmptyState title={params.q || params.category ? 'No materials match these filters' : 'The catalogue is empty'} description="Add the materials you buy with their current rate. Project plans take a snapshot of the rate, so later changes never alter saved plans, estimates or invoices." action={can('materials:create') && <Button size="sm" onClick={() => setEditing({})}><Plus /> Add material</Button>} />}
        mobileCard={(m) => <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold">{m.name}</p><p className="text-xs text-muted">{m.code} · {humanize(m.category)}</p></div><span className="text-sm font-semibold tabular">{money(m.currentRate)}/{m.unit}</span></div>} />
      <Pagination meta={q.data?.meta} onPage={(p) => set({ page: p })} />
      {openId && <MaterialDrawer id={openId} onClose={() => setOpenId(null)} onEdit={(m) => setEditing(m)} />}
      {editing && <MaterialFormDialog material={editing._id ? editing : null} onClose={() => setEditing(null)} onSaved={(m) => setOpenId(m._id)} />}
    </Card>
  );
}

function MaterialDrawer({ id, onClose, onEdit }) {
  const { can } = useAuth();
  const q = useGet(['material', id], `/materials/${id}`);
  const [rating, setRating] = useState(false);
  const img = useApiMutation((file) => api(`/materials/${id}/image`, { method: 'POST', body: toFormData({}, { image: [file] }) }), { invalidate: [['material', id], 'materials'], success: 'Image updated' });
  const m = q.data;
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={m ? m.name : 'Material'} description={m ? `${m.code} · ${humanize(m.category)}` : undefined}
      footer={m && can('materials:edit') && <><Button variant="outline" onClick={() => { onEdit(m); onClose(); }}><Pencil /> Edit</Button><Button onClick={() => setRating(true)}><TrendingUp /> Update rate</Button></>}>
      {q.isPending ? <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-24" /></div> : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : (
        <div className="space-y-6">
          <div className="flex gap-4">
            <div className="relative size-28 shrink-0 overflow-hidden rounded-xl bg-canvas ring-1 ring-line">
              {m.image && <img src={materialImage(m.image)} alt={m.name} className="size-full object-cover" />}
              {can('materials:edit') && (
                <label className="absolute inset-x-0 bottom-0 flex cursor-pointer items-center justify-center gap-1 bg-charcoal/70 py-1 text-[11px] font-semibold text-white hover:bg-charcoal/85">
                  <ImagePlus className="size-3.5" />{img.isPending ? 'Uploading…' : m.image ? 'Replace' : 'Add image'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) img.mutate(f); e.target.value = ''; }} />
                </label>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-muted">Current rate</p>
              <p className="font-display text-2xl font-extrabold tabular">{money(m.currentRate)}<span className="text-sm font-medium text-muted"> / {humanize(m.unit)}</span></p>
              <p className="text-xs text-muted">Updated {date(m.rateUpdatedAt)}</p>
              <StatusBadge className="mt-2" status={m.status} />
            </div>
          </div>
          <DescriptionList items={[['Brand', m.brand], ['Grade / spec', m.grade], ['Preferred supplier', m.preferredSupplier?.name], ['On public catalogue', m.showOnPublicSite ? 'Yes' : 'No'], ['Description', m.description], ['Notes', m.notes]]} />
          <section>
            <h3 className="mb-2 text-sm font-bold">Rate history</h3>
            <ol className="divide-y divide-line rounded-xl border border-line">
              {[...m.rateHistory].reverse().map((r) => (
                <li key={r._id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <div><p className="tabular font-semibold">{r.previousRate === null || r.previousRate === undefined ? '' : <span className="font-normal text-muted line-through">{money(r.previousRate)}</span>} {money(r.newRate)}</p><p className="text-xs text-muted">{r.note || '—'} · {r.updatedBy?.name || 'System'}</p></div>
                  <span className="shrink-0 text-xs text-muted">{date(r.effectiveDate || r.at)}</span>
                </li>
              ))}
            </ol>
            <p className="mt-1.5 text-xs text-muted">Changing the catalogue rate never alters saved project plans, estimates or invoices.</p>
          </section>
          <section>
            <h3 className="mb-2 text-sm font-bold">Supplied to projects</h3>
            {m.usage.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line">{m.usage.map((u) => <li key={u._id} className="flex justify-between gap-3 px-3.5 py-2.5 text-sm"><span>{u.project.name} <span className="text-muted">· {u.project.code}</span></span><span className="tabular">{qty(u.qty)} {m.unit}</span></li>)}</ul>
            ) : <p className="text-sm text-muted">Not supplied to any project yet.</p>}
          </section>
        </div>
      )}
      {rating && m && <RateDialog material={m} onClose={() => setRating(false)} />}
    </Drawer>
  );
}

function RateDialog({ material: m, onClose }) {
  const [rate, setRate] = useState(toRupeeInput(m.currentRate));
  const [note, setNote] = useState('');
  const [eff, setEff] = useState(isoDay());
  const valid = DECIMAL.test(clean(rate)) && Number(clean(rate)) >= 0;
  const mu = useApiMutation(() => api(`/materials/${m._id}/rate`, { method: 'POST', body: { rate: clean(rate), note, effectiveDate: eff } }), { invalidate: [['material', m._id], 'materials'], success: 'Rate updated', onSuccess: onClose });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={`Update rate · ${m.name}`} description={`Current ${money(m.currentRate)} / ${m.unit}. Existing plans keep their snapshot.`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!valid} loading={mu.isPending} onClick={() => mu.mutate()}>Save rate</Button></>}>
      <div className="space-y-4">
        <Field label={`New rate (₹ per ${m.unit})`} htmlFor="rt-rate" required error={rate && !valid ? 'Enter a valid amount' : undefined}><Input id="rt-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
        <Field label="Effective from" htmlFor="rt-eff"><Input id="rt-eff" type="date" value={eff} onChange={(e) => setEff(e.target.value)} /></Field>
        <Field label="Reason / note" htmlFor="rt-note"><Input id="rt-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Dealer price revision" /></Field>
      </div>
    </Modal>
  );
}

export function MaterialFormDialog({ material, onClose, onSaved }) {
  const suppliers = useGet(['suppliers', 'options'], '/suppliers');
  const [v, setV] = useState(() => ({
    name: material?.name || '', category: material?.category || 'cement', unit: material?.unit || 'bag', currentRate: toRupeeInput(material?.currentRate) || '',
    brand: material?.brand || '', grade: material?.grade || '', preferredSupplier: material?.preferredSupplier?._id || material?.preferredSupplier || '', status: material?.status || 'active',
    description: material?.description || '', notes: material?.notes || '', showOnPublicSite: Boolean(material?.showOnPublicSite), publicIndicativePrice: toRupeeInput(material?.publicIndicativePrice) || '',
  }));
  const [touched, setTouched] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const errors = {
    name: v.name.trim().length < 2 && 'Enter the material name',
    currentRate: !(DECIMAL.test(clean(v.currentRate)) && Number(clean(v.currentRate)) >= 0) && 'Enter a valid rate',
    publicIndicativePrice: v.publicIndicativePrice && !DECIMAL.test(clean(v.publicIndicativePrice)) && 'Enter a valid amount',
  };
  const valid = !Object.values(errors).some(Boolean);
  const m = useApiMutation(() => {
    const body = { ...v, currentRate: clean(v.currentRate), publicIndicativePrice: clean(v.publicIndicativePrice) };
    return material ? api(`/materials/${material._id}`, { method: 'PATCH', body }) : api('/materials', { method: 'POST', body });
  }, { invalidate: ['materials', 'material'], success: material ? 'Material updated' : 'Material added', onSuccess: (d) => { onClose(); onSaved?.(d); } });
  const err = (k) => (touched ? errors[k] || undefined : undefined);
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title={material ? `Edit ${material.name}` : 'Add material'} description={material ? 'Rate changes made here are recorded in the rate history.' : 'Rates are in rupees per unit (stored in paise on the server).'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => { setTouched(true); if (valid) m.mutate(); }}>{material ? 'Save changes' : 'Add material'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Material name" htmlFor="mf-name" required error={err('name')} className="sm:col-span-2"><Input id="mf-name" value={v.name} onChange={set('name')} placeholder="e.g. OPC 53 grade cement" /></Field>
        <Field label="Category" htmlFor="mf-cat"><EnumSelect id="mf-cat" options={MATERIAL_CATEGORIES} value={v.category} onChange={set('category')} /></Field>
        <Field label="Unit" htmlFor="mf-unit"><EnumSelect id="mf-unit" options={UNITS} value={v.unit} onChange={set('unit')} /></Field>
        <Field label="Current rate (₹ per unit)" htmlFor="mf-rate" required error={err('currentRate')}><Input id="mf-rate" inputMode="decimal" value={v.currentRate} onChange={set('currentRate')} /></Field>
        <Field label="Preferred supplier" htmlFor="mf-sup"><Select id="mf-sup" value={v.preferredSupplier} onChange={set('preferredSupplier')}><option value="">None</option>{(suppliers.data || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select></Field>
        <Field label="Brand" htmlFor="mf-brand"><Input id="mf-brand" value={v.brand} onChange={set('brand')} /></Field>
        <Field label="Grade / specification" htmlFor="mf-grade"><Input id="mf-grade" value={v.grade} onChange={set('grade')} /></Field>
        <Field label="Description" htmlFor="mf-desc" className="sm:col-span-2"><Textarea id="mf-desc" rows={2} value={v.description} onChange={set('description')} /></Field>
        <Field label="Status" htmlFor="mf-status"><EnumSelect id="mf-status" options={['active', 'inactive']} value={v.status} onChange={set('status')} /></Field>
        <Field label="Internal notes" htmlFor="mf-notes"><Input id="mf-notes" value={v.notes} onChange={set('notes')} /></Field>
        <div className="space-y-3 rounded-xl border border-line p-3.5 sm:col-span-2">
          <Checkbox label="Show on the public materials catalogue" checked={v.showOnPublicSite} onChange={set('showOnPublicSite')} />
          {v.showOnPublicSite && <Field label="Indicative price shown publicly (₹, optional)" htmlFor="mf-pub" error={err('publicIndicativePrice')} hint="Leave blank to show “price on request”."><Input id="mf-pub" inputMode="decimal" value={v.publicIndicativePrice} onChange={set('publicIndicativePrice')} /></Field>}
        </div>
      </div>
      {material && <p className="mt-3 text-xs text-muted">Last rate update {dateTime(material.rateUpdatedAt)}.</p>}
    </Modal>
  );
}
